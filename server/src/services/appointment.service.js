import crypto from 'node:crypto';
import {
  Appointment,
  Organization,
  QueueSession,
  QueueTicket,
  Service,
  ServiceDailyCapacity,
  ServiceSchedule,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  ALLOWED_APPOINTMENT_TRANSITIONS,
  APPOINTMENT_STATUSES,
  DEFAULT_APPOINTMENT_POLICY,
  ORGANIZATION_STATUSES,
  QUEUE_TICKET_STATUSES,
  USER_ROLES,
} from '../utils/constants.js';
import {
  addDaysToDateString,
  getBusinessDateForTimezone,
  getOrganizationTimezone,
  getWeekdayForDateString,
  minutesToTimeString,
  timeStringToMinutes,
  zonedDateTimeToUtc,
} from '../utils/date.js';
import { buildScopeFilter, isEntityWithinStaffScope } from '../utils/scope.js';
import {
  formatCapacityDoc,
  getEffectiveScheduleForService,
  getOrInitDailyCapacity,
  releaseSharedCapacity,
  releaseSlotCapacity,
  reserveSharedCapacity,
  reserveSlotCapacity,
} from './capacity.service.js';
import { emitCapacityEvent } from '../realtime/events.js';

const generateAppointmentReference = (dateStr) => {
  const yymmdd = dateStr.replace(/-/g, '').slice(2);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `APT-${yymmdd}-${rand}`;
};

const hydrateAppointmentQuery = (query) =>
  query
    .populate('organization', 'name slug timezone status')
    .populate('branch', 'name branchCode city address')
    .populate('department', 'name departmentCode')
    .populate('service', 'name serviceCode estimatedDuration bufferTime price')
    .populate('customer', 'name email phone')
    .populate('checkedInBy', 'name email role')
    .populate('cancelledBy', 'name email role')
    .populate('noShowBy', 'name email role')
    .populate('handledBy', 'name email role');

const getVerifiedPublicService = async (serviceId) => {
  const service = await Service.findById(serviceId)
    .populate('organization', 'name slug status isActive timezone appointmentPolicy')
    .populate('branch', 'name branchCode city address isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();

  if (
    !service ||
    !service.isActive ||
    !service.organization ||
    service.organization.status !== ORGANIZATION_STATUSES.APPROVED ||
    !service.organization.isActive ||
    !service.branch?.isActive ||
    !service.department?.isActive
  ) {
    throw ApiError.notFound('Service is not available for booking', 'SERVICE_UNAVAILABLE');
  }

  return service;
};

const buildSlotsForDate = async (service, dateStr, schedule) => {
  const timezone = getOrganizationTimezone(service.organization);
  const today = getBusinessDateForTimezone(timezone);
  const maxDate = addDaysToDateString(today, schedule.advanceBookingDays);

  if (dateStr < today) {
    return {
      bookable: false,
      reason: 'Cannot book appointments in the past.',
      slots: [],
      dailyCapacity: formatCapacityDoc(null, schedule.dailyCapacity),
    };
  }

  if (dateStr > maxDate) {
    return {
      bookable: false,
      reason: `Appointments can be booked up to ${schedule.advanceBookingDays} days in advance.`,
      slots: [],
      dailyCapacity: formatCapacityDoc(null, schedule.dailyCapacity),
    };
  }

  const capDoc = await ServiceDailyCapacity.findOne({
    service: service._id,
    businessDate: dateStr,
  }).lean();
  const dailyCapacity = formatCapacityDoc(capDoc, schedule.dailyCapacity);
  if (!capDoc) {
    dailyCapacity.totalCapacity = schedule.dailyCapacity;
    dailyCapacity.remainingCapacity = schedule.dailyCapacity;
  }

  if (!schedule.isAcceptingAppointments) {
    return {
      bookable: false,
      reason: 'This service is not currently accepting appointments.',
      slots: [],
      dailyCapacity,
    };
  }

  if (Array.isArray(schedule.blockedDates) && schedule.blockedDates.includes(dateStr)) {
    return {
      bookable: false,
      reason: 'This date is blocked for appointments.',
      slots: [],
      dailyCapacity,
    };
  }

  const weekday = getWeekdayForDateString(dateStr);
  if (!Array.isArray(schedule.workingDays) || !schedule.workingDays.includes(weekday)) {
    return {
      bookable: false,
      reason: 'Service is closed on this day of the week.',
      slots: [],
      dailyCapacity,
    };
  }

  const openMin = timeStringToMinutes(schedule.openTime);
  const closeMin = timeStringToMinutes(schedule.closeTime);
  const duration = Number(schedule.slotDurationMinutes) || 30;
  const maxPerSlot = Number(schedule.maxAppointmentsPerSlot) || 1;
  const blockedSlotSet = new Set(
    (schedule.blockedSlots || [])
      .filter((b) => b.date === dateStr)
      .map((b) => b.startTime)
  );

  const activeRows = await Appointment.aggregate([
    {
      $match: {
        service: service._id,
        appointmentDate: dateStr,
        status: { $in: ACTIVE_APPOINTMENT_STATUSES },
      },
    },
    { $group: { _id: '$startTime', count: { $sum: 1 } } },
  ]);
  const slotCountMap = new Map(activeRows.map((r) => [r._id, r.count]));

  const nowMs = Date.now();
  const minNoticeMs = (Number(schedule.minBookingNoticeMinutes) || 0) * 60 * 1000;
  const slots = [];

  for (let startMin = openMin; startMin + duration <= closeMin; startMin += duration) {
    const startTime = minutesToTimeString(startMin);
    const endTime = minutesToTimeString(startMin + duration);
    const scheduledAt = zonedDateTimeToUtc(dateStr, startTime, timezone);
    const bookedCount = slotCountMap.get(startTime) || 0;
    const remainingSlotCapacity = Math.max(0, maxPerSlot - bookedCount);
    const isBlocked = blockedSlotSet.has(startTime);
    const isPastNotice = scheduledAt.getTime() < nowMs + minNoticeMs;

    let reason = '';
    if (isBlocked) reason = 'Blocked';
    else if (isPastNotice) reason = 'Notice window passed';
    else if (dailyCapacity.remainingCapacity <= 0) reason = 'Daily capacity full';
    else if (remainingSlotCapacity <= 0) reason = 'Slot full';

    slots.push({
      startTime,
      endTime,
      scheduledAt,
      maxAppointmentsPerSlot: maxPerSlot,
      bookedCount,
      remainingSlotCapacity,
      available: !isBlocked && !isPastNotice && remainingSlotCapacity > 0 && dailyCapacity.remainingCapacity > 0,
      reason,
    });
  }

  return {
    bookable: true,
    reason: '',
    timezone,
    today,
    slots,
    dailyCapacity,
  };
};

/* ---------- Public / Customer ---------- */

export const getServiceAvailability = async (serviceId, dateParam) => {
  const service = await getVerifiedPublicService(serviceId);
  const timezone = getOrganizationTimezone(service.organization);
  const today = getBusinessDateForTimezone(timezone);
  const targetDate = dateParam || today;
  const schedule = await getEffectiveScheduleForService(service, service.organization);
  const availability = await buildSlotsForDate(service, targetDate, schedule);

  return {
    service: {
      _id: service._id,
      name: service.name,
      serviceCode: service.serviceCode,
      estimatedDuration: service.estimatedDuration,
      price: service.price,
      organization: {
        _id: service.organization._id,
        name: service.organization.name,
        timezone,
      },
      branch: service.branch,
      department: service.department,
    },
    appointmentDate: targetDate,
    schedule: {
      workingDays: schedule.workingDays,
      openTime: schedule.openTime,
      closeTime: schedule.closeTime,
      slotDurationMinutes: schedule.slotDurationMinutes,
      maxAppointmentsPerSlot: schedule.maxAppointmentsPerSlot,
      advanceBookingDays: schedule.advanceBookingDays,
      minBookingNoticeMinutes: schedule.minBookingNoticeMinutes,
      cancellationDeadlineMinutes: schedule.cancellationDeadlineMinutes,
      checkInWindowBeforeMinutes: schedule.checkInWindowBeforeMinutes,
      gracePeriodMinutes: schedule.gracePeriodMinutes,
      isAcceptingAppointments: schedule.isAcceptingAppointments,
    },
    ...availability,
  };
};

export const bookAppointment = async (
  customerUser,
  { serviceId, appointmentDate, startTime, notes = '' }
) => {
  const service = await getVerifiedPublicService(serviceId);
  const timezone = getOrganizationTimezone(service.organization);
  const schedule = await getEffectiveScheduleForService(service, service.organization);

  const availability = await buildSlotsForDate(service, appointmentDate, schedule);
  if (!availability.bookable) {
    throw ApiError.conflict(availability.reason || 'Date is not available for booking', 'DATE_UNAVAILABLE');
  }

  const targetSlot = availability.slots.find((s) => s.startTime === startTime);
  if (!targetSlot) {
    throw ApiError.badRequest('Invalid time slot for this service schedule', 'INVALID_SLOT');
  }

  if (!targetSlot.available) {
    throw ApiError.conflict(
      targetSlot.reason ? `Selected slot is unavailable (${targetSlot.reason})` : 'Selected slot is unavailable',
      'SLOT_UNAVAILABLE'
    );
  }

  const existingActive = await Appointment.findOne({
    customer: customerUser._id,
    service: service._id,
    appointmentDate,
    startTime,
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
  })
    .select('_id appointmentReference')
    .lean();

  if (existingActive) {
    throw ApiError.conflict(
      `You already have an active appointment (${existingActive.appointmentReference}) for this slot.`,
      'DUPLICATE_APPOINTMENT'
    );
  }

  // Reserve 1 unit of shared daily capacity atomically before creating the appointment.
  await reserveSharedCapacity(
    service,
    appointmentDate,
    'appointment',
    schedule.dailyCapacity
  );

  let slotReserved = false;
  try {
    // Atomically reserve 1 unit of individual slot capacity (concurrency-safe).
    await reserveSlotCapacity(
      service,
      appointmentDate,
      startTime,
      schedule.maxAppointmentsPerSlot
    );
    slotReserved = true;

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const ref = generateAppointmentReference(appointmentDate);
      try {
        created = await Appointment.create({
          appointmentReference: ref,
          organization: service.organization._id,
          branch: service.branch._id,
          department: service.department._id,
          service: service._id,
          customer: customerUser._id,
          appointmentDate,
          startTime,
          endTime: targetSlot.endTime,
          scheduledAt: targetSlot.scheduledAt,
          status: APPOINTMENT_STATUSES.CONFIRMED,
          notes: notes?.trim() || '',
          statusHistory: [
            {
              status: APPOINTMENT_STATUSES.CONFIRMED,
              changedBy: customerUser._id,
              note: 'Appointment booked by customer',
            },
          ],
        });
        break;
      } catch (err) {
        if (err?.code === 11000 && err?.keyPattern?.appointmentReference) {
          continue;
        }
        if (err?.code === 11000) {
          throw ApiError.conflict(
            'You already have an active appointment for this slot.',
            'DUPLICATE_APPOINTMENT'
          );
        }
        throw err;
      }
    }

    if (!created) {
      throw ApiError.internal('Could not generate a unique appointment reference', 'REF_GEN_FAILED');
    }

    const hydrated = await hydrateAppointmentQuery(Appointment.findById(created._id)).lean();
    return hydrated;
  } catch (err) {
    // Always release reserved slot + shared daily capacity if booking fails.
    if (slotReserved) {
      await releaseSlotCapacity(service._id, appointmentDate, startTime);
    }
    await releaseSharedCapacity(service._id, appointmentDate, 'appointment');
    throw err;
  }
};

export const getMyAppointments = async (customerId, { scope = 'all' } = {}) => {
  const filter = { customer: customerId };
  if (scope === 'upcoming') {
    filter.status = { $in: ACTIVE_APPOINTMENT_STATUSES };
  } else if (scope === 'past') {
    filter.status = { $nin: ACTIVE_APPOINTMENT_STATUSES };
  }

  const items = await hydrateAppointmentQuery(
    Appointment.find(filter).sort({ appointmentDate: -1, startTime: -1, createdAt: -1 })
  ).lean();

  return items;
};

export const getMyAppointmentById = async (customerId, appointmentId) => {
  const appt = await hydrateAppointmentQuery(
    Appointment.findOne({ _id: appointmentId, customer: customerId })
  ).lean();

  if (!appt) {
    throw ApiError.notFound('Appointment not found', 'APPOINTMENT_NOT_FOUND');
  }

  return appt;
};

export const customerCheckInAppointment = async (customerUser, appointmentId) => {
  const appt = await Appointment.findOne({
    _id: appointmentId,
    customer: customerUser._id,
  }).populate('organization', 'timezone appointmentPolicy');

  if (!appt) {
    throw ApiError.notFound('Appointment not found', 'APPOINTMENT_NOT_FOUND');
  }

  if (appt.status !== APPOINTMENT_STATUSES.CONFIRMED) {
    throw ApiError.conflict(
      `Only CONFIRMED appointments can be checked in (current status: ${appt.status})`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const timezone = getOrganizationTimezone(appt.organization);
  const today = getBusinessDateForTimezone(timezone);
  if (appt.appointmentDate !== today) {
    throw ApiError.conflict(
      `Check-in is only allowed on the appointment date (${appt.appointmentDate}; today is ${today})`,
      'CHECKIN_DATE_MISMATCH'
    );
  }

  const schedule = await getEffectiveScheduleForService({ _id: appt.service }, appt.organization);
  const nowMs = Date.now();
  const earliestMs = appt.scheduledAt.getTime() - schedule.checkInWindowBeforeMinutes * 60 * 1000;
  const latestMs = appt.scheduledAt.getTime() + schedule.gracePeriodMinutes * 60 * 1000;

  if (nowMs < earliestMs) {
    throw ApiError.conflict(
      `Check-in opens ${schedule.checkInWindowBeforeMinutes} minutes before your scheduled time.`,
      'CHECKIN_TOO_EARLY'
    );
  }

  if (nowMs > latestMs) {
    throw ApiError.conflict(
      'The check-in grace period for this appointment has expired. Please contact staff.',
      'CHECKIN_WINDOW_EXPIRED'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: APPOINTMENT_STATUSES.CONFIRMED },
    {
      $set: {
        status: APPOINTMENT_STATUSES.CHECKED_IN,
        checkedInAt: now,
        checkedInBy: customerUser._id,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.CHECKED_IN,
          changedAt: now,
          changedBy: customerUser._id,
          note: 'Checked in by customer',
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

export const customerCancelAppointment = async (customerUser, appointmentId, reason = '') => {
  const appt = await Appointment.findOne({
    _id: appointmentId,
    customer: customerUser._id,
  }).populate('organization', 'timezone appointmentPolicy');

  if (!appt) {
    throw ApiError.notFound('Appointment not found', 'APPOINTMENT_NOT_FOUND');
  }

  if (
    ![
      APPOINTMENT_STATUSES.CONFIRMED,
      APPOINTMENT_STATUSES.CHECKED_IN,
      APPOINTMENT_STATUSES.WAITING,
    ].includes(appt.status)
  ) {
    throw ApiError.conflict(
      `Cannot cancel an appointment in '${appt.status}' status`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const schedule = await getEffectiveScheduleForService({ _id: appt.service }, appt.organization);
  const cutoffMs = appt.scheduledAt.getTime() - schedule.cancellationDeadlineMinutes * 60 * 1000;
  if (Date.now() > cutoffMs) {
    throw ApiError.conflict(
      `Cancellations must be made at least ${schedule.cancellationDeadlineMinutes} minutes before the scheduled time.`,
      'CANCELLATION_DEADLINE_PASSED'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: appt.status, capacityReleased: false },
    {
      $set: {
        status: APPOINTMENT_STATUSES.CANCELLED,
        cancelledAt: now,
        cancelledBy: customerUser._id,
        cancellationReason: reason?.trim() || 'Cancelled by customer',
        capacityReleased: true,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.CANCELLED,
          changedAt: now,
          changedBy: customerUser._id,
          note: reason?.trim() || 'Cancelled by customer',
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  await Promise.all([
    releaseSharedCapacity(appt.service, appt.appointmentDate, 'appointment'),
    releaseSlotCapacity(appt.service, appt.appointmentDate, appt.startTime),
  ]);
  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

/* ---------- Staff / Org Admin Operational Management ---------- */

const getAuthorizedAppointmentOrThrow = async (actor, organizationId, appointmentId) => {
  const appt = await Appointment.findOne({
    _id: appointmentId,
    organization: organizationId,
  }).populate('organization', 'timezone appointmentPolicy');

  if (!appt || !isEntityWithinStaffScope(actor, appt.branch, appt.department)) {
    throw ApiError.notFound('Appointment not found', 'APPOINTMENT_NOT_FOUND');
  }

  return appt;
};

export const listManagedAppointments = async (actor, organizationId, query = {}) => {
  const filter = buildScopeFilter(actor, organizationId);

  if (query.date) filter.appointmentDate = query.date;
  if (query.status) filter.status = query.status;
  if (query.serviceId) filter.service = query.serviceId;
  if (query.branchId && actor.role === USER_ROLES.ORGANIZATION_ADMIN) {
    filter.branch = query.branchId;
  }
  if (query.departmentId && actor.role === USER_ROLES.ORGANIZATION_ADMIN) {
    filter.department = query.departmentId;
  }

  let items = await hydrateAppointmentQuery(
    Appointment.find(filter).sort({ appointmentDate: 1, startTime: 1, createdAt: 1 }).limit(250)
  ).lean();

  if (query.search) {
    const q = query.search.trim().toLowerCase();
    items = items.filter(
      (a) =>
        a.appointmentReference?.toLowerCase().includes(q) ||
        a.customer?.name?.toLowerCase().includes(q) ||
        a.customer?.email?.toLowerCase().includes(q) ||
        a.service?.name?.toLowerCase().includes(q)
    );
  }

  return items;
};

export const getManagedAppointmentById = async (actor, organizationId, appointmentId) => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);
  return hydrateAppointmentQuery(Appointment.findById(appt._id)).lean();
};

export const staffCheckInAppointment = async (actor, organizationId, appointmentId) => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);

  if (appt.status !== APPOINTMENT_STATUSES.CONFIRMED) {
    throw ApiError.conflict(
      `Only CONFIRMED appointments can be checked in (current status: ${appt.status})`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const timezone = getOrganizationTimezone(appt.organization);
  const today = getBusinessDateForTimezone(timezone);
  if (appt.appointmentDate !== today) {
    throw ApiError.conflict(
      `Check-in is only permitted on the appointment date (${appt.appointmentDate}; today is ${today})`,
      'CHECKIN_DATE_MISMATCH'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: APPOINTMENT_STATUSES.CONFIRMED },
    {
      $set: {
        status: APPOINTMENT_STATUSES.CHECKED_IN,
        checkedInAt: now,
        checkedInBy: actor._id,
        handledBy: actor._id,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.CHECKED_IN,
          changedAt: now,
          changedBy: actor._id,
          note: `Checked in by ${actor.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

export const staffStartServingAppointment = async (
  actor,
  organizationId,
  appointmentId,
  counterLabel = ''
) => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);

  if (![APPOINTMENT_STATUSES.CHECKED_IN, APPOINTMENT_STATUSES.WAITING].includes(appt.status)) {
    throw ApiError.conflict(
      `Appointment must be CHECKED_IN or WAITING to start serving (current status: ${appt.status})`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const [servingTicket, servingAppt] = await Promise.all([
    QueueTicket.findOne({
      service: appt.service,
      branch: appt.branch,
      status: QUEUE_TICKET_STATUSES.SERVING,
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    })
      .select('tokenNumber')
      .lean(),
    Appointment.findOne({
      service: appt.service,
      appointmentDate: appt.appointmentDate,
      status: APPOINTMENT_STATUSES.SERVING,
      _id: { $ne: appt._id },
    })
      .select('appointmentReference')
      .lean(),
  ]);

  if (servingTicket || servingAppt) {
    throw ApiError.conflict(
      `Another patient (${servingTicket?.tokenNumber || servingAppt?.appointmentReference}) is currently being served.`,
      'ACTIVE_SERVING_EXISTS'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: appt.status },
    {
      $set: {
        status: APPOINTMENT_STATUSES.SERVING,
        servingStartedAt: now,
        handledBy: actor._id,
        counterLabel: counterLabel?.trim() || appt.counterLabel || null,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.SERVING,
          changedAt: now,
          changedBy: actor._id,
          note: `Serving started by ${actor.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  await QueueSession.updateOne(
    { service: appt.service, branch: appt.branch, businessDate: appt.appointmentDate },
    { $set: { currentServingAppointment: updated._id } }
  );

  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

export const staffCompleteAppointment = async (actor, organizationId, appointmentId) => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);

  if (appt.status !== APPOINTMENT_STATUSES.SERVING) {
    throw ApiError.conflict(
      `Only SERVING appointments can be completed (current status: ${appt.status})`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: APPOINTMENT_STATUSES.SERVING },
    {
      $set: {
        status: APPOINTMENT_STATUSES.COMPLETED,
        completedAt: now,
        handledBy: actor._id,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.COMPLETED,
          changedAt: now,
          changedBy: actor._id,
          note: `Completed by ${actor.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  await QueueSession.updateOne(
    {
      service: appt.service,
      branch: appt.branch,
      businessDate: appt.appointmentDate,
      currentServingAppointment: updated._id,
    },
    { $set: { currentServingAppointment: null } }
  );

  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

export const staffMarkAppointmentNoShow = async (actor, organizationId, appointmentId) => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);

  const allowed = ALLOWED_APPOINTMENT_TRANSITIONS[appt.status] || [];
  if (!allowed.includes(APPOINTMENT_STATUSES.NO_SHOW)) {
    throw ApiError.conflict(
      `Cannot mark appointment NO_SHOW from status '${appt.status}'`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const schedule = await getEffectiveScheduleForService({ _id: appt.service }, appt.organization);
  const releaseCapacity = Boolean(schedule.releaseCapacityOnNoShow);

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: appt.status, capacityReleased: false },
    {
      $set: {
        status: APPOINTMENT_STATUSES.NO_SHOW,
        noShowAt: now,
        noShowBy: actor._id,
        handledBy: actor._id,
        capacityReleased: releaseCapacity,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.NO_SHOW,
          changedAt: now,
          changedBy: actor._id,
          note: `Marked NO_SHOW by ${actor.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  if (releaseCapacity) {
    await Promise.all([
      releaseSharedCapacity(appt.service, appt.appointmentDate, 'appointment'),
      releaseSlotCapacity(appt.service, appt.appointmentDate, appt.startTime),
    ]);
  }

  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

export const staffCancelAppointment = async (actor, organizationId, appointmentId, reason = '') => {
  const appt = await getAuthorizedAppointmentOrThrow(actor, organizationId, appointmentId);

  const allowed = ALLOWED_APPOINTMENT_TRANSITIONS[appt.status] || [];
  if (!allowed.includes(APPOINTMENT_STATUSES.CANCELLED)) {
    throw ApiError.conflict(
      `Cannot cancel appointment in '${appt.status}' status`,
      'INVALID_APPOINTMENT_TRANSITION'
    );
  }

  const now = new Date();
  const updated = await Appointment.findOneAndUpdate(
    { _id: appt._id, status: appt.status, capacityReleased: false },
    {
      $set: {
        status: APPOINTMENT_STATUSES.CANCELLED,
        cancelledAt: now,
        cancelledBy: actor._id,
        cancellationReason: reason?.trim() || `Cancelled by ${actor.role}`,
        handledBy: actor._id,
        capacityReleased: true,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.CANCELLED,
          changedAt: now,
          changedBy: actor._id,
          note: reason?.trim() || `Cancelled by ${actor.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Appointment status changed concurrently', 'APPOINTMENT_CONFLICT');
  }

  await Promise.all([
    releaseSharedCapacity(appt.service, appt.appointmentDate, 'appointment'),
    releaseSlotCapacity(appt.service, appt.appointmentDate, appt.startTime),
  ]);
  return hydrateAppointmentQuery(Appointment.findById(updated._id)).lean();
};

/* ---------- Schedule & Capacity Configuration ---------- */

const getAuthorizedServiceOrThrow = async (actor, organizationId, serviceId) => {
  const service = await Service.findOne({ _id: serviceId, organization: organizationId })
    .populate('organization', 'name timezone appointmentPolicy')
    .populate('branch', 'name branchCode')
    .populate('department', 'name departmentCode')
    .lean();

  if (!service || !isEntityWithinStaffScope(actor, service.branch._id, service.department._id)) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }

  return service;
};

export const getManagedServiceSchedule = async (actor, organizationId, serviceId) => {
  const service = await getAuthorizedServiceOrThrow(actor, organizationId, serviceId);
  const schedule = await getEffectiveScheduleForService(service, service.organization);
  const today = getBusinessDateForTimezone(getOrganizationTimezone(service.organization));
  const capDoc = await ServiceDailyCapacity.findOne({
    service: service._id,
    businessDate: today,
  }).lean();
  const capacity = formatCapacityDoc(capDoc, schedule.dailyCapacity);
  if (!capDoc) {
    capacity.totalCapacity = schedule.dailyCapacity;
    capacity.remainingCapacity = schedule.dailyCapacity;
  }

  return {
    service,
    schedule,
    today,
    capacity,
  };
};

export const upsertManagedServiceSchedule = async (
  actor,
  organizationId,
  serviceId,
  payload
) => {
  const service = await getAuthorizedServiceOrThrow(actor, organizationId, serviceId);
  const existing = await ServiceSchedule.findOne({ service: service._id }).lean();
  const currentEffective = await getEffectiveScheduleForService(service, service.organization);

  const openTime = payload.openTime || currentEffective.openTime;
  const closeTime = payload.closeTime || currentEffective.closeTime;
  if (timeStringToMinutes(openTime) >= timeStringToMinutes(closeTime)) {
    throw ApiError.badRequest('openTime must be earlier than closeTime', 'INVALID_SCHEDULE_HOURS');
  }

  const requestedDailyCapacity =
    payload.dailyCapacity !== undefined ? Number(payload.dailyCapacity) : currentEffective.dailyCapacity;

  const effectiveAdminMax =
    actor.role === USER_ROLES.ORGANIZATION_ADMIN && payload.adminMaxDailyCapacity !== undefined
      ? payload.adminMaxDailyCapacity
      : existing?.adminMaxDailyCapacity ?? null;

  if (
    actor.role === USER_ROLES.STAFF &&
    effectiveAdminMax !== null &&
    requestedDailyCapacity > effectiveAdminMax
  ) {
    throw ApiError.forbidden(
      `Staff cannot set daily capacity above the Organization Admin ceiling (${effectiveAdminMax}).`,
      'CAPACITY_LIMIT_EXCEEDED'
    );
  }

  const updateData = {
    organization: organizationId,
    branch: service.branch._id,
    department: service.department._id,
    service: service._id,
    workingDays: payload.workingDays ?? currentEffective.workingDays,
    openTime,
    closeTime,
    slotDurationMinutes: payload.slotDurationMinutes ?? currentEffective.slotDurationMinutes,
    maxAppointmentsPerSlot: payload.maxAppointmentsPerSlot ?? currentEffective.maxAppointmentsPerSlot,
    dailyCapacity: requestedDailyCapacity,
    adminMaxDailyCapacity: effectiveAdminMax,
    advanceBookingDays: payload.advanceBookingDays ?? currentEffective.advanceBookingDays,
    minBookingNoticeMinutes: payload.minBookingNoticeMinutes ?? currentEffective.minBookingNoticeMinutes,
    cancellationDeadlineMinutes:
      payload.cancellationDeadlineMinutes ?? currentEffective.cancellationDeadlineMinutes,
    checkInWindowBeforeMinutes:
      payload.checkInWindowBeforeMinutes ?? currentEffective.checkInWindowBeforeMinutes,
    gracePeriodMinutes: payload.gracePeriodMinutes ?? currentEffective.gracePeriodMinutes,
    releaseCapacityOnNoShow: payload.releaseCapacityOnNoShow ?? currentEffective.releaseCapacityOnNoShow,
    isAcceptingAppointments:
      payload.isAcceptingAppointments ?? currentEffective.isAcceptingAppointments,
    blockedDates: payload.blockedDates ?? currentEffective.blockedDates,
    updatedBy: actor._id,
  };

  const saved = await ServiceSchedule.findOneAndUpdate(
    { service: service._id },
    { $set: updateData },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();

  // Sync today's capacity doc if already initialized (never below consumed count).
  const today = getBusinessDateForTimezone(getOrganizationTimezone(service.organization));
  const capDoc = await getOrInitDailyCapacity(service, today, saved.dailyCapacity);
  emitCapacityEvent({
    organizationId: service.organization?._id || service.organization,
    branchId: service.branch?._id || service.branch,
    departmentId: service.department?._id || service.department,
    serviceId: service._id,
    businessDate: today,
    capacity: formatCapacityDoc(capDoc, saved.dailyCapacity),
  });

  return saved;
};

export const blockServiceSlot = async (
  actor,
  organizationId,
  serviceId,
  { date, startTime, reason = '' }
) => {
  const service = await getAuthorizedServiceOrThrow(actor, organizationId, serviceId);
  const current = await getEffectiveScheduleForService(service, service.organization);

  const existingBlocked = current.blockedSlots || [];
  const alreadyBlocked = existingBlocked.some(
    (b) => b.date === date && b.startTime === startTime
  );
  if (alreadyBlocked) {
    return current;
  }

  const nextBlocked = [...existingBlocked, { date, startTime, reason: reason?.trim() || '' }];
  const saved = await ServiceSchedule.findOneAndUpdate(
    { service: service._id },
    {
      $setOnInsert: {
        organization: organizationId,
        branch: service.branch._id,
        department: service.department._id,
        service: service._id,
        dailyCapacity: current.dailyCapacity,
      },
      $set: { blockedSlots: nextBlocked, updatedBy: actor._id },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  return saved;
};

export const unblockServiceSlot = async (actor, organizationId, serviceId, { date, startTime }) => {
  const service = await getAuthorizedServiceOrThrow(actor, organizationId, serviceId);
  const saved = await ServiceSchedule.findOneAndUpdate(
    { service: service._id },
    {
      $pull: { blockedSlots: { date, startTime } },
      $set: { updatedBy: actor._id },
    },
    { returnDocument: 'after' }
  ).lean();

  return saved || getEffectiveScheduleForService(service, service.organization);
};

/* ---------- Organization Admin Policy & Reports ---------- */

export const getOrganizationAppointmentPolicy = async (organizationId) => {
  const org = await Organization.findById(organizationId).select('name timezone appointmentPolicy').lean();
  if (!org) throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');

  return {
    timezone: getOrganizationTimezone(org),
    appointmentPolicy: {
      ...DEFAULT_APPOINTMENT_POLICY,
      ...(org.appointmentPolicy || {}),
    },
  };
};

export const updateOrganizationAppointmentPolicy = async (organizationId, payload) => {
  const org = await Organization.findById(organizationId);
  if (!org) throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');

  org.appointmentPolicy = {
    ...DEFAULT_APPOINTMENT_POLICY,
    ...(org.appointmentPolicy?.toObject ? org.appointmentPolicy.toObject() : org.appointmentPolicy || {}),
    ...payload,
  };
  await org.save();

  return {
    timezone: getOrganizationTimezone(org),
    appointmentPolicy: org.appointmentPolicy,
  };
};

export const getOrganizationAppointmentReports = async (organizationId, dateParam) => {
  const org = await Organization.findById(organizationId).select('timezone appointmentPolicy').lean();
  if (!org) throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');

  const targetDate = dateParam || getBusinessDateForTimezone(getOrganizationTimezone(org));

  const [statusRows, services, capDocs] = await Promise.all([
    Appointment.aggregate([
      { $match: { organization: org._id, appointmentDate: targetDate } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Service.find({ organization: org._id, isActive: true })
      .populate('branch', 'name branchCode')
      .populate('department', 'name departmentCode')
      .lean(),
    ServiceDailyCapacity.find({ organization: org._id, businessDate: targetDate }).lean(),
  ]);

  const statusCounts = {};
  for (const s of Object.values(APPOINTMENT_STATUSES)) statusCounts[s] = 0;
  for (const r of statusRows) statusCounts[r._id] = r.count;

  const schedules = await ServiceSchedule.find({ organization: org._id }).lean();
  const scheduleMap = new Map(schedules.map((s) => [String(s.service), s]));
  const capMap = new Map(capDocs.map((c) => [String(c.service), c]));

  let totalDailyCapacity = 0;
  let totalAppointmentsBooked = 0;
  let totalWalkInsJoined = 0;

  const serviceBreakdown = services.map((svc) => {
    const sched = scheduleMap.get(String(svc._id));
    const defaultCap = sched?.dailyCapacity || org.appointmentPolicy?.defaultDailyCapacity || 20;
    const cap = formatCapacityDoc(capMap.get(String(svc._id)), defaultCap);
    totalDailyCapacity += cap.totalCapacity;
    totalAppointmentsBooked += cap.appointmentsBooked;
    totalWalkInsJoined += cap.walkInsJoined;
    return {
      serviceId: svc._id,
      serviceName: svc.name,
      serviceCode: svc.serviceCode,
      branch: svc.branch,
      department: svc.department,
      ...cap,
    };
  });

  return {
    businessDate: targetDate,
    statusCounts,
    totals: {
      totalDailyCapacity,
      totalAppointmentsBooked,
      totalWalkInsJoined,
      totalRemainingCapacity: Math.max(
        0,
        totalDailyCapacity - totalAppointmentsBooked - totalWalkInsJoined
      ),
    },
    serviceBreakdown,
  };
};

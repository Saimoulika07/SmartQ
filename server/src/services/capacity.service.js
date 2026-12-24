import { ServiceDailyCapacity, ServiceSchedule, ServiceSlotCapacity } from '../models/index.js';
import { emitCapacityEvent } from '../realtime/events.js';
import { ApiError } from '../utils/ApiError.js';
import { DEFAULT_APPOINTMENT_POLICY } from '../utils/constants.js';

export const buildEffectiveSchedule = (scheduleDoc, orgDoc) => {
  const policy = {
    ...DEFAULT_APPOINTMENT_POLICY,
    ...(orgDoc?.appointmentPolicy || {}),
  };

  if (!scheduleDoc) {
    return {
      isDefault: true,
      workingDays: [1, 2, 3, 4, 5, 6],
      openTime: '09:00',
      closeTime: '17:00',
      slotDurationMinutes: policy.defaultSlotDurationMinutes,
      maxAppointmentsPerSlot: policy.defaultMaxPerSlot,
      dailyCapacity: policy.defaultDailyCapacity,
      adminMaxDailyCapacity: null,
      advanceBookingDays: policy.advanceBookingDays,
      minBookingNoticeMinutes: policy.minBookingNoticeMinutes,
      cancellationDeadlineMinutes: policy.cancellationDeadlineMinutes,
      checkInWindowBeforeMinutes: policy.checkInWindowBeforeMinutes,
      gracePeriodMinutes: policy.gracePeriodMinutes,
      releaseCapacityOnNoShow: policy.releaseCapacityOnNoShow,
      isAcceptingAppointments: true,
      blockedDates: [],
      blockedSlots: [],
    };
  }

  return {
    ...scheduleDoc,
    isDefault: false,
  };
};

export const getEffectiveScheduleForService = async (serviceDoc, orgDoc) => {
  const scheduleDoc = await ServiceSchedule.findOne({ service: serviceDoc._id }).lean();
  return buildEffectiveSchedule(scheduleDoc, orgDoc);
};

export const getOrInitDailyCapacity = async (serviceDoc, businessDate, dailyCapacityLimit) => {
  const targetTotal = Math.max(1, Number(dailyCapacityLimit) || DEFAULT_APPOINTMENT_POLICY.defaultDailyCapacity);

  try {
    const doc = await ServiceDailyCapacity.findOneAndUpdate(
      { service: serviceDoc._id, businessDate },
      {
        $setOnInsert: {
          organization: serviceDoc.organization?._id || serviceDoc.organization,
          branch: serviceDoc.branch?._id || serviceDoc.branch,
          department: serviceDoc.department?._id || serviceDoc.department,
          service: serviceDoc._id,
          businessDate,
          totalCapacity: targetTotal,
          appointmentReservedCount: 0,
          walkInReservedCount: 0,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    if (doc.totalCapacity !== targetTotal) {
      const consumed = doc.appointmentReservedCount + doc.walkInReservedCount;
      const safeTotal = Math.max(targetTotal, consumed);
      if (safeTotal !== doc.totalCapacity) {
        const updated = await ServiceDailyCapacity.findByIdAndUpdate(
          doc._id,
          { $set: { totalCapacity: safeTotal } },
          { returnDocument: 'after' }
        );
        if (updated) return updated;
      }
    }

    return doc;
  } catch (err) {
    if (err?.code === 11000) {
      return ServiceDailyCapacity.findOne({ service: serviceDoc._id, businessDate });
    }
    throw err;
  }
};

export const reserveSharedCapacity = async (
  serviceDoc,
  businessDate,
  allocationType,
  dailyCapacityLimit
) => {
  const field =
    allocationType === 'appointment' ? 'appointmentReservedCount' : 'walkInReservedCount';

  await getOrInitDailyCapacity(serviceDoc, businessDate, dailyCapacityLimit);

  const updated = await ServiceDailyCapacity.findOneAndUpdate(
    {
      service: serviceDoc._id,
      businessDate,
      $expr: {
        $lt: [{ $add: ['$appointmentReservedCount', '$walkInReservedCount'] }, '$totalCapacity'],
      },
    },
    { $inc: { [field]: 1 } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      'No remaining daily capacity for this service on the selected date.',
      'CAPACITY_EXHAUSTED'
    );
  }

  const snapshot = formatCapacityDoc(updated);
  emitCapacityEvent({
    organizationId: updated.organization,
    branchId: updated.branch,
    departmentId: updated.department,
    serviceId: updated.service,
    businessDate,
    capacity: snapshot,
  });
  return snapshot;
};

export const releaseSharedCapacity = async (serviceId, businessDate, allocationType) => {
  const field =
    allocationType === 'appointment' ? 'appointmentReservedCount' : 'walkInReservedCount';

  const updated = await ServiceDailyCapacity.findOneAndUpdate(
    {
      service: serviceId,
      businessDate,
      [field]: { $gt: 0 },
    },
    { $inc: { [field]: -1 } },
    { returnDocument: 'after' }
  );

  if (!updated) return null;
  const snapshot = formatCapacityDoc(updated);
  emitCapacityEvent({
    organizationId: updated.organization,
    branchId: updated.branch,
    departmentId: updated.department,
    serviceId: updated.service,
    businessDate,
    capacity: snapshot,
  });
  return snapshot;
};

export const getOrInitSlotCapacity = async (
  serviceDoc,
  appointmentDate,
  startTime,
  maxAppointmentsLimit
) => {
  const targetMax = Math.max(
    1,
    Number(maxAppointmentsLimit) || DEFAULT_APPOINTMENT_POLICY.defaultMaxPerSlot
  );

  try {
    const doc = await ServiceSlotCapacity.findOneAndUpdate(
      { service: serviceDoc._id, appointmentDate, startTime },
      {
        $setOnInsert: {
          organization: serviceDoc.organization?._id || serviceDoc.organization,
          service: serviceDoc._id,
          appointmentDate,
          startTime,
          maxAppointments: targetMax,
          bookedCount: 0,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    if (doc.maxAppointments !== targetMax) {
      const safeMax = Math.max(targetMax, doc.bookedCount);
      if (safeMax !== doc.maxAppointments) {
        const updated = await ServiceSlotCapacity.findByIdAndUpdate(
          doc._id,
          { $set: { maxAppointments: safeMax } },
          { returnDocument: 'after' }
        );
        if (updated) return updated;
      }
    }

    return doc;
  } catch (err) {
    if (err?.code === 11000) {
      return ServiceSlotCapacity.findOne({ service: serviceDoc._id, appointmentDate, startTime });
    }
    throw err;
  }
};

export const reserveSlotCapacity = async (
  serviceDoc,
  appointmentDate,
  startTime,
  maxAppointmentsLimit
) => {
  await getOrInitSlotCapacity(serviceDoc, appointmentDate, startTime, maxAppointmentsLimit);

  const updated = await ServiceSlotCapacity.findOneAndUpdate(
    {
      service: serviceDoc._id,
      appointmentDate,
      startTime,
      $expr: { $lt: ['$bookedCount', '$maxAppointments'] },
    },
    { $inc: { bookedCount: 1 } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Selected time slot is now full.', 'SLOT_FULL');
  }

  return updated;
};

export const releaseSlotCapacity = async (serviceId, appointmentDate, startTime) =>
  ServiceSlotCapacity.findOneAndUpdate(
    {
      service: serviceId,
      appointmentDate,
      startTime,
      bookedCount: { $gt: 0 },
    },
    { $inc: { bookedCount: -1 } },
    { returnDocument: 'after' }
  );

export const formatCapacityDoc = (doc, fallbackTotal = DEFAULT_APPOINTMENT_POLICY.defaultDailyCapacity) => {
  if (!doc) {
    const total = Math.max(1, Number(fallbackTotal) || DEFAULT_APPOINTMENT_POLICY.defaultDailyCapacity);
    return {
      totalCapacity: total,
      appointmentsBooked: 0,
      walkInsJoined: 0,
      consumedCapacity: 0,
      remainingCapacity: total,
    };
  }

  const totalCapacity = doc.totalCapacity;
  const appointmentsBooked = doc.appointmentReservedCount || 0;
  const walkInsJoined = doc.walkInReservedCount || 0;
  const consumedCapacity = appointmentsBooked + walkInsJoined;
  const remainingCapacity = Math.max(0, totalCapacity - consumedCapacity);

  return {
    totalCapacity,
    appointmentsBooked,
    walkInsJoined,
    consumedCapacity,
    remainingCapacity,
  };
};

export const getCapacitySnapshotsForServices = async (serviceDocs, businessDate) => {
  if (!serviceDocs.length) return new Map();

  const serviceIds = serviceDocs.map((s) => s._id);
  const [schedules, capacities] = await Promise.all([
    ServiceSchedule.find({ service: { $in: serviceIds } }).lean(),
    ServiceDailyCapacity.find({ service: { $in: serviceIds }, businessDate }).lean(),
  ]);

  const scheduleMap = new Map(schedules.map((s) => [String(s.service), s]));
  const capacityMap = new Map(capacities.map((c) => [String(c.service), c]));

  const result = new Map();
  for (const svc of serviceDocs) {
    const schedule = buildEffectiveSchedule(scheduleMap.get(String(svc._id)), svc.organization);
    const capDoc = capacityMap.get(String(svc._id));
    const snapshot = formatCapacityDoc(capDoc, schedule.dailyCapacity);
    // If no capDoc exists yet, reflect the latest schedule.dailyCapacity
    if (!capDoc) {
      snapshot.totalCapacity = schedule.dailyCapacity;
      snapshot.remainingCapacity = schedule.dailyCapacity;
    }
    result.set(String(svc._id), {
      capacity: snapshot,
      schedule,
    });
  }

  return result;
};

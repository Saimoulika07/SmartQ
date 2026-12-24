import {
  Appointment,
  Branch,
  Department,
  Organization,
  QueueSession,
  QueueTicket,
  Service,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  ACTIVE_TICKET_STATUSES,
  ALLOWED_SESSION_TRANSITIONS,
  APPOINTMENT_STATUSES,
  DEFAULT_APPOINTMENT_POLICY,
  ELIGIBLE_QUEUE_APPOINTMENT_STATUSES,
  ORGANIZATION_STATUSES,
  QUEUE_SESSION_STATUSES,
  QUEUE_TICKET_STATUSES,
  USER_ROLES,
} from '../utils/constants.js';
import { escapeRegex } from '../utils/security.js';
import { getBusinessDateForTimezone, getOrganizationTimezone } from '../utils/date.js';
import {
  buildScopeFilter,
  getNormalizedStaffScope,
  isEntityWithinStaffScope,
} from '../utils/scope.js';
import {
  getCapacitySnapshotsForServices,
  getEffectiveScheduleForService,
  releaseSharedCapacity,
  reserveSharedCapacity,
} from './capacity.service.js';

export const getTodayBusinessDate = (organization = null) =>
  getBusinessDateForTimezone(getOrganizationTimezone(organization));

const formatTokenNumber = (prefix, seq) => `${prefix}-${String(seq).padStart(3, '0')}`;

const hydrateTicketQuery = (query) =>
  query
    .populate('organization', 'name slug timezone')
    .populate('branch', 'name branchCode city')
    .populate('department', 'name departmentCode')
    .populate('service', 'name serviceCode estimatedDuration bufferTime price')
    .populate('queueSession', 'businessDate status tokenPrefix')
    .populate('customer', 'name email phone isEmailVerified')
    .populate('servedBy', 'name email')
    .populate('requeuedBy', 'name email')
    .populate('requeuedFromTicket', 'tokenNumber status')
    .populate('requeuedToTicket', 'tokenNumber status');

const hydrateSessionQuery = (query) =>
  query
    .populate('organization', 'name slug timezone')
    .populate('branch', 'name branchCode city')
    .populate('department', 'name departmentCode')
    .populate('service', 'name serviceCode estimatedDuration bufferTime price isActive')
    .populate('openedBy', 'name email role')
    .populate('pausedBy', 'name email role')
    .populate('resumedBy', 'name email role')
    .populate('closedBy', 'name email role')
    .populate('reopenedBy', 'name email role')
    .populate('currentCalledTicket', 'tokenNumber tokenSequence status calledAt recallCount lastRecalledAt counterLabel customer')
    .populate('currentServingTicket', 'tokenNumber tokenSequence status servingStartedAt counterLabel customer')
    .populate('currentServingAppointment', 'appointmentReference startTime endTime status servingStartedAt counterLabel customer');

const computeSessionCounts = async (sessionIds) => {
  if (!sessionIds.length) return new Map();

  const rows = await QueueTicket.aggregate([
    { $match: { queueSession: { $in: sessionIds } } },
    {
      $group: {
        _id: { session: '$queueSession', status: '$status' },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = new Map();
  for (const id of sessionIds) {
    map.set(String(id), {
      waiting: 0,
      called: 0,
      serving: 0,
      completed: 0,
      noShow: 0,
      cancelled: 0,
      total: 0,
    });
  }

  for (const row of rows) {
    const bucket = map.get(String(row._id.session));
    if (!bucket) continue;
    bucket.total += row.count;
    switch (row._id.status) {
      case QUEUE_TICKET_STATUSES.WAITING:
        bucket.waiting = row.count;
        break;
      case QUEUE_TICKET_STATUSES.CALLED:
        bucket.called = row.count;
        break;
      case QUEUE_TICKET_STATUSES.SERVING:
        bucket.serving = row.count;
        break;
      case QUEUE_TICKET_STATUSES.COMPLETED:
        bucket.completed = row.count;
        break;
      case QUEUE_TICKET_STATUSES.NO_SHOW:
        bucket.noShow = row.count;
        break;
      case QUEUE_TICKET_STATUSES.CANCELLED:
        bucket.cancelled = row.count;
        break;
      default:
        break;
    }
  }

  return map;
};

const enrichTicketWithPosition = async (ticket) => {
  const sessionId = ticket.queueSession?._id || ticket.queueSession;

  if (ticket.status === QUEUE_TICKET_STATUSES.WAITING) {
    const [aheadCount, currentServing, currentCalled] = await Promise.all([
      QueueTicket.countDocuments({
        queueSession: sessionId,
        status: QUEUE_TICKET_STATUSES.WAITING,
        tokenSequence: { $lt: ticket.tokenSequence },
      }),
      QueueTicket.findOne({
        queueSession: sessionId,
        status: QUEUE_TICKET_STATUSES.SERVING,
      })
        .select('tokenNumber')
        .lean(),
      QueueTicket.findOne({
        queueSession: sessionId,
        status: QUEUE_TICKET_STATUSES.CALLED,
      })
        .sort({ calledAt: -1 })
        .select('tokenNumber')
        .lean(),
    ]);

    return {
      ...ticket,
      customersAhead: aheadCount,
      position: aheadCount + 1,
      currentlyServingToken: currentServing?.tokenNumber || null,
      currentlyCalledToken: currentCalled?.tokenNumber || null,
    };
  }

  if (
    ticket.status === QUEUE_TICKET_STATUSES.CALLED ||
    ticket.status === QUEUE_TICKET_STATUSES.SERVING
  ) {
    return {
      ...ticket,
      customersAhead: 0,
      position: 0,
      currentlyServingToken:
        ticket.status === QUEUE_TICKET_STATUSES.SERVING ? ticket.tokenNumber : null,
      currentlyCalledToken:
        ticket.status === QUEUE_TICKET_STATUSES.CALLED ? ticket.tokenNumber : null,
    };
  }

  return {
    ...ticket,
    customersAhead: null,
    position: null,
    currentlyServingToken: null,
    currentlyCalledToken: null,
  };
};

/* ---------- Public / Customer Services ---------- */

export const listPublicQueueServices = async ({
  page = 1,
  limit = 50,
  organizationId,
  branchId,
  departmentId,
  search = '',
}) => {
  const approvedOrgs = await Organization.find({
    status: ORGANIZATION_STATUSES.APPROVED,
    isActive: true,
    ...(organizationId ? { _id: organizationId } : {}),
  })
    .select('_id name slug timezone appointmentPolicy')
    .lean();

  const orgIds = approvedOrgs.map((o) => o._id);
  const orgDateMap = new Map(
    approvedOrgs.map((o) => [String(o._id), getTodayBusinessDate(o)])
  );
  const defaultBusinessDate =
    organizationId && orgDateMap.has(String(organizationId))
      ? orgDateMap.get(String(organizationId))
      : getTodayBusinessDate();
  if (orgIds.length === 0) {
    return {
      items: [],
      organizations: [],
      businessDate: defaultBusinessDate,
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const [activeBranches, activeDepartments] = await Promise.all([
    Branch.find({
      organization: { $in: orgIds },
      isActive: true,
      ...(branchId ? { _id: branchId } : {}),
    })
      .select('_id')
      .lean(),
    Department.find({
      organization: { $in: orgIds },
      isActive: true,
      ...(branchId ? { branch: branchId } : {}),
      ...(departmentId ? { _id: departmentId } : {}),
    })
      .select('_id')
      .lean(),
  ]);

  const activeBranchIds = activeBranches.map((b) => b._id);
  const activeDeptIds = activeDepartments.map((d) => d._id);

  if (activeBranchIds.length === 0 || activeDeptIds.length === 0) {
    return {
      items: [],
      organizations: approvedOrgs,
      businessDate: defaultBusinessDate,
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const serviceFilter = {
    organization: { $in: orgIds },
    branch: { $in: activeBranchIds },
    department: { $in: activeDeptIds },
    isActive: true,
  };

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    serviceFilter.$or = [{ name: pattern }, { serviceCode: pattern }, { description: pattern }];
  }

  const skip = (page - 1) * limit;
  const [services, total] = await Promise.all([
    Service.find(serviceFilter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .populate('organization', 'name slug timezone appointmentPolicy')
      .populate('branch', 'name branchCode city state')
      .populate('department', 'name departmentCode')
      .lean(),
    Service.countDocuments(serviceFilter),
  ]);

  const uniqueDates = [...new Set([...orgDateMap.values()])];
  const serviceIds = services.map((s) => s._id);
  const [sessions, capacityByService] = await Promise.all([
    QueueSession.find({
      service: { $in: serviceIds },
      businessDate: { $in: uniqueDates },
    }).lean(),
    getCapacitySnapshotsForServices(services, defaultBusinessDate),
  ]);

  const sessionByServiceAndDate = new Map(
    sessions.map((s) => [`${String(s.service)}:${s.businessDate}`, s])
  );
  const countsMap = await computeSessionCounts(sessions.map((s) => s._id));

  const items = services.map((svc) => {
    const orgIdStr = String(svc.organization?._id || svc.organization);
    const serviceDate = orgDateMap.get(orgIdStr) || defaultBusinessDate;
    const session = sessionByServiceAndDate.get(`${String(svc._id)}:${serviceDate}`) || null;
    const counts = session ? countsMap.get(String(session._id)) : null;
    const capInfo = capacityByService.get(String(svc._id));
    return {
      ...svc,
      capacity: capInfo?.capacity || null,
      appointments: {
        isAcceptingAppointments: capInfo?.schedule?.isAcceptingAppointments ?? true,
        slotDurationMinutes: capInfo?.schedule?.slotDurationMinutes ?? 30,
      },
      queue: session
        ? {
            sessionId: session._id,
            businessDate: session.businessDate,
            status: session.status,
            acceptingCustomers:
              session.status === QUEUE_SESSION_STATUSES.OPEN &&
              (capInfo?.capacity?.remainingCapacity ?? 1) > 0,
            waitingCount: counts?.waiting || 0,
          }
        : {
            sessionId: null,
            businessDate: serviceDate,
            status: 'NOT_OPEN',
            acceptingCustomers: false,
            waitingCount: 0,
          },
    };
  });

  return {
    items,
    organizations: approvedOrgs,
    businessDate: defaultBusinessDate,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const joinQueue = async (customerId, serviceId) => {
  const service = await Service.findById(serviceId)
    .populate('organization', 'name slug status isActive timezone appointmentPolicy')
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();

  if (!service || !service.isActive) {
    throw ApiError.notFound('Service not found or inactive', 'SERVICE_NOT_FOUND');
  }

  if (
    !service.organization ||
    service.organization.status !== ORGANIZATION_STATUSES.APPROVED ||
    !service.organization.isActive
  ) {
    throw ApiError.forbidden(
      'This organization is not currently accepting queue customers',
      'ORGANIZATION_UNAVAILABLE'
    );
  }

  if (!service.branch?.isActive || !service.department?.isActive) {
    throw ApiError.conflict(
      'This branch or department is currently inactive',
      'SERVICE_UNAVAILABLE'
    );
  }

  const today = getTodayBusinessDate(service.organization);
  const session = await QueueSession.findOne({
    branch: service.branch._id,
    service: service._id,
    businessDate: today,
  }).lean();

  if (!session) {
    throw ApiError.conflict(
      'Queue is not open for this service today',
      'QUEUE_NOT_OPEN'
    );
  }

  if (session.status === QUEUE_SESSION_STATUSES.PAUSED) {
    throw ApiError.conflict(
      'This queue is currently paused and not accepting new customers',
      'QUEUE_PAUSED'
    );
  }

  if (session.status === QUEUE_SESSION_STATUSES.CLOSED) {
    throw ApiError.conflict(
      'This queue is closed for today',
      'QUEUE_CLOSED'
    );
  }

  // Friendly pre-check for duplicate active ticket (partial unique index enforces atomically on races).
  const existingActive = await QueueTicket.findOne({
    queueSession: session._id,
    customer: customerId,
    status: { $in: ACTIVE_TICKET_STATUSES },
  })
    .select('_id tokenNumber status')
    .lean();

  if (existingActive) {
    throw ApiError.conflict(
      `You already have an active ticket (${existingActive.tokenNumber}) in this queue`,
      'DUPLICATE_ACTIVE_TICKET'
    );
  }

  // Reserve 1 unit of shared daily capacity atomically before issuing a token.
  const schedule = await getEffectiveScheduleForService(service, service.organization);
  await reserveSharedCapacity(service, today, 'walk_in', schedule.dailyCapacity);

  let createdTicket;
  try {
    // Atomically increment counter ONLY if session is still OPEN.
    const updatedSession = await QueueSession.findOneAndUpdate(
      { _id: session._id, status: QUEUE_SESSION_STATUSES.OPEN },
      { $inc: { lastTokenNumber: 1 } },
      { returnDocument: 'after' }
    );

    if (!updatedSession) {
      throw ApiError.conflict(
        'Queue is no longer accepting new customers',
        'QUEUE_NOT_OPEN'
      );
    }

    const tokenSequence = updatedSession.lastTokenNumber;
    const tokenNumber = formatTokenNumber(updatedSession.tokenPrefix, tokenSequence);

    createdTicket = await QueueTicket.create({
      tokenSequence,
      tokenNumber,
      organization: service.organization._id,
      branch: service.branch._id,
      department: service.department._id,
      service: service._id,
      queueSession: session._id,
      customer: customerId,
      status: QUEUE_TICKET_STATUSES.WAITING,
      joinedAt: new Date(),
    });
  } catch (error) {
    await releaseSharedCapacity(service._id, today, 'walk_in');
    if (error?.code === 11000) {
      throw ApiError.conflict(
        'You already have an active ticket in this queue',
        'DUPLICATE_ACTIVE_TICKET'
      );
    }
    throw error;
  }

  const hydrated = await hydrateTicketQuery(QueueTicket.findById(createdTicket._id)).lean();
  return enrichTicketWithPosition(hydrated);
};

export const listCustomerTickets = async (customerId, { includeHistory = false } = {}) => {
  const filter = { customer: customerId };
  if (!includeHistory) {
    filter.status = { $in: ACTIVE_TICKET_STATUSES };
  }

  const tickets = await hydrateTicketQuery(
    QueueTicket.find(filter).sort({ joinedAt: -1 }).limit(50)
  ).lean();

  return Promise.all(tickets.map((t) => enrichTicketWithPosition(t)));
};

export const getCustomerTicketById = async (customerId, ticketId) => {
  const ticket = await hydrateTicketQuery(
    QueueTicket.findOne({ _id: ticketId, customer: customerId })
  ).lean();

  if (!ticket) {
    throw ApiError.notFound('Queue ticket not found', 'TICKET_NOT_FOUND');
  }

  return enrichTicketWithPosition(ticket);
};

export const getCustomerTicketPosition = async (customerId, ticketId) => {
  const ticket = await QueueTicket.findOne({ _id: ticketId, customer: customerId })
    .populate('queueSession', 'businessDate status')
    .lean();

  if (!ticket) {
    throw ApiError.notFound('Queue ticket not found', 'TICKET_NOT_FOUND');
  }

  const enriched = await enrichTicketWithPosition(ticket);
  return {
    ticketId: enriched._id,
    tokenNumber: enriched.tokenNumber,
    status: enriched.status,
    position: enriched.position,
    customersAhead: enriched.customersAhead,
    currentlyServingToken: enriched.currentlyServingToken,
    currentlyCalledToken: enriched.currentlyCalledToken,
    queueStatus: enriched.queueSession?.status || null,
  };
};

export const cancelCustomerTicket = async (customerId, ticketId) => {
  const updated = await QueueTicket.findOneAndUpdate(
    {
      _id: ticketId,
      customer: customerId,
      status: QUEUE_TICKET_STATUSES.WAITING,
    },
    {
      $set: {
        status: QUEUE_TICKET_STATUSES.CANCELLED,
        cancelledAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const existing = await QueueTicket.findOne({ _id: ticketId, customer: customerId })
      .select('status')
      .lean();
    if (!existing) {
      throw ApiError.notFound('Queue ticket not found', 'TICKET_NOT_FOUND');
    }
    throw ApiError.conflict(
      `Only WAITING tickets can be cancelled (current status: ${existing.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const sessionDoc = await QueueSession.findById(updated.queueSession)
    .select('businessDate')
    .lean();
  if (sessionDoc?.businessDate) {
    await releaseSharedCapacity(updated.service, sessionDoc.businessDate, 'walk_in');
  }

  const hydrated = await hydrateTicketQuery(QueueTicket.findById(updated._id)).lean();
  return enrichTicketWithPosition(hydrated);
};

/* ---------- Org Admin / Staff Queue Management ---------- */

export const listAuthorizedServicesForQueues = async (user, organizationId, organization = null) => {
  const filter = {
    ...buildScopeFilter(user, organizationId),
    isActive: true,
  };

  const services = await Service.find(filter)
    .sort({ name: 1 })
    .populate('organization', 'name timezone appointmentPolicy')
    .populate('branch', 'name branchCode city isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();

  const today = getTodayBusinessDate(organization);
  const serviceIds = services.map((s) => s._id);
  const [sessions, capacityByService, apptRows] = await Promise.all([
    QueueSession.find({
      organization: organizationId,
      service: { $in: serviceIds },
      businessDate: today,
    }).lean(),
    getCapacitySnapshotsForServices(services, today),
    Appointment.aggregate([
      {
        $match: {
          organization: organizationId,
          service: { $in: serviceIds },
          appointmentDate: today,
        },
      },
      {
        $group: {
          _id: { service: '$service', status: '$status' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const apptCountMap = new Map();
  for (const row of apptRows) {
    const key = String(row._id.service);
    if (!apptCountMap.has(key)) {
      apptCountMap.set(key, {
        confirmed: 0,
        checkedIn: 0,
        serving: 0,
        completed: 0,
        cancelled: 0,
        noShow: 0,
      });
    }
    const bucket = apptCountMap.get(key);
    if (row._id.status === APPOINTMENT_STATUSES.CONFIRMED) bucket.confirmed = row.count;
    else if (row._id.status === APPOINTMENT_STATUSES.CHECKED_IN) bucket.checkedIn = row.count;
    else if (row._id.status === APPOINTMENT_STATUSES.SERVING) bucket.serving = row.count;
    else if (row._id.status === APPOINTMENT_STATUSES.COMPLETED) bucket.completed = row.count;
    else if (row._id.status === APPOINTMENT_STATUSES.CANCELLED) bucket.cancelled = row.count;
    else if (row._id.status === APPOINTMENT_STATUSES.NO_SHOW) bucket.noShow = row.count;
  }

  const sessionMap = new Map(sessions.map((s) => [String(s.service), s]));
  const countsMap = await computeSessionCounts(sessions.map((s) => s._id));

  return {
    businessDate: today,
    items: services.map((svc) => {
      const session = sessionMap.get(String(svc._id)) || null;
      const capInfo = capacityByService.get(String(svc._id));
      return {
        ...svc,
        capacity: capInfo?.capacity || null,
        appointmentCounts: apptCountMap.get(String(svc._id)) || {
          confirmed: 0,
          checkedIn: 0,
          serving: 0,
          completed: 0,
          cancelled: 0,
          noShow: 0,
        },
        todaySession: session
          ? {
              ...session,
              counts: countsMap.get(String(session._id)),
            }
          : null,
      };
    }),
  };
};

export const openQueueSession = async (
  user,
  organizationId,
  { serviceId, notes = '' },
  organization = null
) => {
  const service = await Service.findOne({
    _id: serviceId,
    organization: organizationId,
  })
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();

  if (!service) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }

  if (!isEntityWithinStaffScope(user, service.branch._id, service.department._id)) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }

  if (!service.isActive || !service.branch.isActive || !service.department.isActive) {
    throw ApiError.conflict(
      'Cannot open queue for an inactive service, branch, or department',
      'SERVICE_INACTIVE'
    );
  }

  const today = getTodayBusinessDate(organization);
  const existing = await QueueSession.findOne({
    branch: service.branch._id,
    service: service._id,
    businessDate: today,
  })
    .select('_id status')
    .lean();

  if (existing) {
    throw ApiError.conflict(
      `A queue session already exists for this service today (status: ${existing.status})`,
      'SESSION_ALREADY_EXISTS'
    );
  }

  const created = await QueueSession.create({
    organization: organizationId,
    branch: service.branch._id,
    department: service.department._id,
    service: service._id,
    businessDate: today,
    status: QUEUE_SESSION_STATUSES.OPEN,
    tokenPrefix: service.serviceCode.toUpperCase(),
    lastTokenNumber: 0,
    openedBy: user._id,
    openedAt: new Date(),
    notes,
  });

  const hydrated = await hydrateSessionQuery(QueueSession.findById(created._id)).lean();
  return {
    ...hydrated,
    counts: {
      waiting: 0,
      called: 0,
      serving: 0,
      completed: 0,
      noShow: 0,
      cancelled: 0,
      total: 0,
    },
  };
};

export const listAuthorizedSessions = async (
  user,
  organizationId,
  query = {},
  organization = null
) => {
  const filter = {
    ...buildScopeFilter(user, organizationId),
    businessDate: query.date || getTodayBusinessDate(organization),
  };

  if (query.status) filter.status = query.status;
  if (query.branchId) {
    const { branchIds } = getNormalizedStaffScope(user);
    if (
      user.role === USER_ROLES.STAFF &&
      !branchIds.map(String).includes(query.branchId)
    ) {
      return { items: [], businessDate: filter.businessDate };
    }
    filter.branch = query.branchId;
  }
  if (query.departmentId) {
    const { deptIds } = getNormalizedStaffScope(user);
    if (
      user.role === USER_ROLES.STAFF &&
      !deptIds.map(String).includes(query.departmentId)
    ) {
      return { items: [], businessDate: filter.businessDate };
    }
    filter.department = query.departmentId;
  }
  if (query.serviceId) filter.service = query.serviceId;

  const sessions = await hydrateSessionQuery(
    QueueSession.find(filter).sort({ createdAt: -1 })
  ).lean();

  const countsMap = await computeSessionCounts(sessions.map((s) => s._id));

  return {
    businessDate: filter.businessDate,
    items: sessions.map((s) => ({
      ...s,
      counts: countsMap.get(String(s._id)),
    })),
  };
};

const getAuthorizedSessionOrThrow = async (user, organizationId, sessionId) => {
  const session = await QueueSession.findOne({
    _id: sessionId,
    organization: organizationId,
  });

  if (!session || !isEntityWithinStaffScope(user, session.branch, session.department)) {
    throw ApiError.notFound('Queue session not found', 'SESSION_NOT_FOUND');
  }

  return session;
};

export const getSessionDetails = async (user, organizationId, sessionId, organization = null) => {
  await getAuthorizedSessionOrThrow(user, organizationId, sessionId);

  const session = await hydrateSessionQuery(QueueSession.findById(sessionId)).lean();
  const currentBusinessDate = getTodayBusinessDate(organization || session.organization);
  const [
    countsMap,
    waitingTickets,
    calledTickets,
    servingTickets,
    noShowTickets,
    historyTickets,
    serviceDoc,
    appointments,
  ] = await Promise.all([
    computeSessionCounts([session._id]),
    hydrateTicketQuery(
      QueueTicket.find({ queueSession: session._id, status: QUEUE_TICKET_STATUSES.WAITING }).sort({
        tokenSequence: 1,
      })
    ).lean(),
    hydrateTicketQuery(
      QueueTicket.find({ queueSession: session._id, status: QUEUE_TICKET_STATUSES.CALLED }).sort({
        calledAt: -1,
      })
    ).lean(),
    hydrateTicketQuery(
      QueueTicket.find({ queueSession: session._id, status: QUEUE_TICKET_STATUSES.SERVING }).sort({
        servingStartedAt: -1,
      })
    ).lean(),
    hydrateTicketQuery(
      QueueTicket.find({
        queueSession: session._id,
        status: QUEUE_TICKET_STATUSES.NO_SHOW,
      })
        .sort({ noShowAt: -1, updatedAt: -1 })
        .limit(50)
    ).lean(),
    hydrateTicketQuery(
      QueueTicket.find({
        queueSession: session._id,
        status: {
          $in: [
            QUEUE_TICKET_STATUSES.COMPLETED,
            QUEUE_TICKET_STATUSES.CANCELLED,
          ],
        },
      })
        .sort({ updatedAt: -1 })
        .limit(30)
    ).lean(),
    Service.findById(session.service?._id || session.service)
      .populate('organization', 'name timezone appointmentPolicy')
      .lean(),
    Appointment.find({
      service: session.service?._id || session.service,
      appointmentDate: session.businessDate,
    })
      .sort({ startTime: 1, createdAt: 1 })
      .populate('customer', 'name email phone isEmailVerified')
      .populate('checkedInBy', 'name role')
      .populate('handledBy', 'name role')
      .lean(),
  ]);

  const capMap = serviceDoc
    ? await getCapacitySnapshotsForServices([serviceDoc], session.businessDate)
    : new Map();
  const capEntry = capMap.get(String(session.service?._id || session.service));

  const appointmentCounts = {
    confirmed: 0,
    checkedIn: 0,
    waiting: 0,
    serving: 0,
    completed: 0,
    cancelled: 0,
    noShow: 0,
  };
  for (const a of appointments) {
    if (a.status === APPOINTMENT_STATUSES.CONFIRMED) appointmentCounts.confirmed += 1;
    else if (a.status === APPOINTMENT_STATUSES.CHECKED_IN) appointmentCounts.checkedIn += 1;
    else if (a.status === APPOINTMENT_STATUSES.WAITING) appointmentCounts.waiting += 1;
    else if (a.status === APPOINTMENT_STATUSES.SERVING) appointmentCounts.serving += 1;
    else if (a.status === APPOINTMENT_STATUSES.COMPLETED) appointmentCounts.completed += 1;
    else if (a.status === APPOINTMENT_STATUSES.CANCELLED) appointmentCounts.cancelled += 1;
    else if (a.status === APPOINTMENT_STATUSES.NO_SHOW) appointmentCounts.noShow += 1;
  }

  return {
    session: {
      ...session,
      currentBusinessDate,
      canReopen:
        (user.role === USER_ROLES.ORGANIZATION_ADMIN || user.role === USER_ROLES.STAFF) &&
        session.status === QUEUE_SESSION_STATUSES.CLOSED &&
        session.businessDate === currentBusinessDate,
      counts: countsMap.get(String(session._id)),
      capacity: capEntry?.capacity || null,
      appointmentCounts,
    },
    appointments,
    waitingTickets: waitingTickets.map((t, index) => ({
      ...t,
      position: index + 1,
      customersAhead: index,
    })),
    calledTickets,
    servingTickets,
    noShowTickets,
    historyTickets,
  };
};

const transitionSessionStatus = async (user, organizationId, sessionId, targetStatus) => {
  const session = await getAuthorizedSessionOrThrow(user, organizationId, sessionId);
  const allowed = ALLOWED_SESSION_TRANSITIONS[session.status] || [];
  if (!allowed.includes(targetStatus)) {
    throw ApiError.conflict(
      `Cannot transition queue session from '${session.status}' to '${targetStatus}'`,
      'INVALID_SESSION_TRANSITION'
    );
  }

  const now = new Date();
  const update = { status: targetStatus };

  if (targetStatus === QUEUE_SESSION_STATUSES.PAUSED) {
    update.pausedAt = now;
    update.pausedBy = user._id;
  } else if (targetStatus === QUEUE_SESSION_STATUSES.OPEN) {
    update.resumedAt = now;
    update.resumedBy = user._id;
  } else if (targetStatus === QUEUE_SESSION_STATUSES.CLOSED) {
    update.closedAt = now;
    update.closedBy = user._id;
  }

  // Atomic check against concurrent transition
  const updated = await QueueSession.findOneAndUpdate(
    { _id: session._id, status: session.status },
    { $set: update },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict('Queue session status changed concurrently. Refresh and retry.', 'SESSION_CONFLICT');
  }

  return getSessionDetails(user, organizationId, session._id);
};

export const pauseQueueSession = (user, organizationId, sessionId) =>
  transitionSessionStatus(user, organizationId, sessionId, QUEUE_SESSION_STATUSES.PAUSED);

export const resumeQueueSession = (user, organizationId, sessionId) =>
  transitionSessionStatus(user, organizationId, sessionId, QUEUE_SESSION_STATUSES.OPEN);

export const closeQueueSession = (user, organizationId, sessionId) =>
  transitionSessionStatus(user, organizationId, sessionId, QUEUE_SESSION_STATUSES.CLOSED);

export const reopenQueueSession = async (user, organizationId, sessionId, organization = null) => {
  if (user.role !== USER_ROLES.ORGANIZATION_ADMIN && user.role !== USER_ROLES.STAFF) {
    throw ApiError.forbidden(
      'Only an Organization Admin or assigned Staff member can reopen a closed queue session',
      'INSUFFICIENT_PERMISSIONS'
    );
  }

  const session = await getAuthorizedSessionOrThrow(user, organizationId, sessionId);

  if (session.status !== QUEUE_SESSION_STATUSES.CLOSED) {
    throw ApiError.conflict(
      `Only CLOSED queue sessions can be reopened (current status: ${session.status})`,
      'INVALID_SESSION_TRANSITION'
    );
  }

  const currentBusinessDate = getTodayBusinessDate(organization);
  if (session.businessDate !== currentBusinessDate) {
    throw ApiError.conflict(
      `Cannot reopen a queue session from a different business date (${session.businessDate}; today is ${currentBusinessDate})`,
      'DIFFERENT_BUSINESS_DATE'
    );
  }

  // Atomic reopen: preserves lastTokenNumber and all existing QueueTicket records/history.
  const updated = await QueueSession.findOneAndUpdate(
    {
      _id: session._id,
      organization: organizationId,
      status: QUEUE_SESSION_STATUSES.CLOSED,
    },
    {
      $set: {
        status: QUEUE_SESSION_STATUSES.OPEN,
        reopenedAt: new Date(),
        reopenedBy: user._id,
      },
      $inc: { reopenCount: 1 },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      'Queue session status changed concurrently. Refresh and retry.',
      'SESSION_CONFLICT'
    );
  }

  return getSessionDetails(user, organizationId, session._id, organization);
};

export const callNextTicket = async (user, organizationId, sessionId, { counterLabel = null } = {}) => {
  const session = await getAuthorizedSessionOrThrow(user, organizationId, sessionId);

  if (session.status !== QUEUE_SESSION_STATUSES.OPEN) {
    throw ApiError.conflict(
      `Queue must be OPEN to call the next customer (current status: ${session.status})`,
      session.status === QUEUE_SESSION_STATUSES.CLOSED ? 'QUEUE_CLOSED' : 'QUEUE_PAUSED'
    );
  }

  // Rule 1: A patient already in SERVING status (walk-in or appointment) must finish first.
  const [servingTicket, servingAppointment, orgDoc] = await Promise.all([
    QueueTicket.findOne({
      queueSession: session._id,
      status: QUEUE_TICKET_STATUSES.SERVING,
    })
      .select('tokenNumber')
      .lean(),
    Appointment.findOne({
      service: session.service,
      appointmentDate: session.businessDate,
      status: APPOINTMENT_STATUSES.SERVING,
    })
      .select('appointmentReference')
      .lean(),
    Organization.findById(organizationId).select('appointmentPolicy').lean(),
  ]);

  if (servingTicket || servingAppointment) {
    throw ApiError.conflict(
      `Finish serving ${servingTicket?.tokenNumber || servingAppointment?.appointmentReference} before calling the next customer.`,
      'ACTIVE_SERVING_EXISTS'
    );
  }

  const maxConsecAppointments =
    orgDoc?.appointmentPolicy?.maxConsecutiveAppointmentsBeforeWalkIn ||
    DEFAULT_APPOINTMENT_POLICY.maxConsecutiveAppointmentsBeforeWalkIn;

  // Find earliest due checked-in appointment and earliest waiting walk-in ticket.
  const now = new Date();
  const [dueAppointment, hasWaitingWalkIn] = await Promise.all([
    Appointment.findOne({
      service: session.service,
      appointmentDate: session.businessDate,
      status: { $in: ELIGIBLE_QUEUE_APPOINTMENT_STATUSES },
      scheduledAt: { $lte: now },
    })
      .sort({ scheduledAt: 1, createdAt: 1 })
      .lean(),
    QueueTicket.exists({
      queueSession: session._id,
      status: QUEUE_TICKET_STATUSES.WAITING,
    }),
  ]);

  const shouldPreferAppointment =
    Boolean(dueAppointment) &&
    (!hasWaitingWalkIn || (session.consecutiveAppointmentsServed || 0) < maxConsecAppointments);

  if (shouldPreferAppointment) {
    const claimedAppt = await Appointment.findOneAndUpdate(
      {
        _id: dueAppointment._id,
        status: { $in: ELIGIBLE_QUEUE_APPOINTMENT_STATUSES },
      },
      {
        $set: {
          status: APPOINTMENT_STATUSES.SERVING,
          servingStartedAt: now,
          handledBy: user._id,
          counterLabel: counterLabel || null,
        },
        $push: {
          statusHistory: {
            status: APPOINTMENT_STATUSES.SERVING,
            changedAt: now,
            changedBy: user._id,
            note: `Called to service via unified queue by ${user.role}`,
          },
        },
      },
      { returnDocument: 'after' }
    );

    if (claimedAppt) {
      await QueueSession.updateOne(
        { _id: session._id },
        {
          $set: { currentServingAppointment: claimedAppt._id },
          $inc: { consecutiveAppointmentsServed: 1 },
        }
      );

      const [appointment, details] = await Promise.all([
        Appointment.findById(claimedAppt._id)
          .populate('customer', 'name email phone isEmailVerified')
          .populate('service', 'name serviceCode')
          .lean(),
        getSessionDetails(user, organizationId, session._id),
      ]);

      return { type: 'appointment', appointment, ticket: null, ...details };
    }
  }

  // Atomically claim the earliest WAITING walk-in ticket.
  const nextTicket = await QueueTicket.findOneAndUpdate(
    {
      queueSession: session._id,
      status: QUEUE_TICKET_STATUSES.WAITING,
    },
    {
      $set: {
        status: QUEUE_TICKET_STATUSES.CALLED,
        calledAt: new Date(),
        servedBy: user._id,
        counterLabel: counterLabel || null,
      },
    },
    {
      sort: { tokenSequence: 1 },
      returnDocument: 'after',
    }
  );

  if (!nextTicket) {
    const details = await getSessionDetails(user, organizationId, session._id);
    return { type: null, ticket: null, appointment: null, ...details };
  }

  await QueueSession.updateOne(
    { _id: session._id },
    {
      $set: {
        currentCalledTicket: nextTicket._id,
        consecutiveAppointmentsServed: 0,
      },
    }
  );

  const [ticket, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(nextTicket._id)).lean(),
    getSessionDetails(user, organizationId, session._id),
  ]);

  return { type: 'ticket', ticket, appointment: null, ...details };
};

export const selectPatientManually = async (
  user,
  organizationId,
  sessionId,
  { targetType, targetId, reason = '', counterLabel = null }
) => {
  const session = await getAuthorizedSessionOrThrow(user, organizationId, sessionId);

  if (session.status !== QUEUE_SESSION_STATUSES.OPEN) {
    throw ApiError.conflict(
      `Queue must be OPEN to select a patient (current status: ${session.status})`,
      session.status === QUEUE_SESSION_STATUSES.CLOSED ? 'QUEUE_CLOSED' : 'QUEUE_PAUSED'
    );
  }

  // Never interrupt a currently serving walk-in or appointment.
  const [servingTicket, servingAppointment, orgDoc] = await Promise.all([
    QueueTicket.findOne({
      queueSession: session._id,
      status: QUEUE_TICKET_STATUSES.SERVING,
    })
      .select('tokenNumber')
      .lean(),
    Appointment.findOne({
      service: session.service,
      appointmentDate: session.businessDate,
      status: APPOINTMENT_STATUSES.SERVING,
    })
      .select('appointmentReference')
      .lean(),
    Organization.findById(organizationId).select('appointmentPolicy').lean(),
  ]);

  if (servingTicket || servingAppointment) {
    throw ApiError.conflict(
      `Finish serving ${servingTicket?.tokenNumber || servingAppointment?.appointmentReference} before selecting another patient.`,
      'ACTIVE_SERVING_EXISTS'
    );
  }

  const now = new Date();
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';
  const maxConsecAppointments =
    orgDoc?.appointmentPolicy?.maxConsecutiveAppointmentsBeforeWalkIn ||
    DEFAULT_APPOINTMENT_POLICY.maxConsecutiveAppointmentsBeforeWalkIn;

  const [dueAppointment, firstWaitingTicket] = await Promise.all([
    Appointment.findOne({
      service: session.service,
      appointmentDate: session.businessDate,
      status: { $in: ELIGIBLE_QUEUE_APPOINTMENT_STATUSES },
      scheduledAt: { $lte: now },
    })
      .sort({ scheduledAt: 1, createdAt: 1 })
      .lean(),
    QueueTicket.findOne({
      queueSession: session._id,
      status: QUEUE_TICKET_STATUSES.WAITING,
    })
      .sort({ tokenSequence: 1 })
      .lean(),
  ]);

  if (targetType === 'ticket') {
    const ticket = await QueueTicket.findOne({
      _id: targetId,
      queueSession: session._id,
    }).lean();

    if (!ticket) {
      throw ApiError.notFound('Queue ticket not found in this session', 'TICKET_NOT_FOUND');
    }

    if (ticket.status !== QUEUE_TICKET_STATUSES.WAITING) {
      throw ApiError.conflict(
        `Ticket ${ticket.tokenNumber} is not eligible for manual selection (status: ${ticket.status})`,
        'INELIGIBLE_PATIENT'
      );
    }

    const dueApptWouldBeNext =
      Boolean(dueAppointment) &&
      (session.consecutiveAppointmentsServed || 0) < maxConsecAppointments;
    const skippedEarlierWalkIn =
      ticket.status === QUEUE_TICKET_STATUSES.WAITING &&
      Boolean(firstWaitingTicket) &&
      String(firstWaitingTicket._id) !== String(ticket._id);
    const isPriorityOverride = dueApptWouldBeNext || skippedEarlierWalkIn;

    if (isPriorityOverride && !cleanReason) {
      throw ApiError.badRequest(
        'A reason is required when overriding the automatic scheduling order.',
        'OVERRIDE_REASON_REQUIRED'
      );
    }

    const claimed = await QueueTicket.findOneAndUpdate(
      {
        _id: ticket._id,
        queueSession: session._id,
        status: QUEUE_TICKET_STATUSES.WAITING,
      },
      {
        $set: {
          status: QUEUE_TICKET_STATUSES.SERVING,
          servingStartedAt: now,
          servedBy: user._id,
          counterLabel: counterLabel || ticket.counterLabel || null,
        },
      },
      { returnDocument: 'after' }
    );

    if (!claimed) {
      throw ApiError.conflict(
        `Ticket ${ticket.tokenNumber} was already claimed concurrently.`,
        'PATIENT_ALREADY_CLAIMED'
      );
    }

    const auditEntry = {
      targetType: 'ticket',
      targetId: claimed._id,
      identifier: claimed.tokenNumber,
      selectedBy: user._id,
      selectedByRole: user.role,
      selectedAt: now,
      isPriorityOverride,
      reason: cleanReason || (isPriorityOverride ? 'Priority override' : 'Eligible manual selection'),
      counterLabel: counterLabel || claimed.counterLabel || null,
    };

    await QueueSession.updateOne(
      { _id: session._id },
      {
        $set: {
          currentServingTicket: claimed._id,
          consecutiveAppointmentsServed: 0,
        },
        $push: { selectionAudits: auditEntry },
      }
    );
    await QueueSession.updateOne(
      { _id: session._id, currentCalledTicket: claimed._id },
      { $set: { currentCalledTicket: null } }
    );

    const [hydratedTicket, details] = await Promise.all([
      hydrateTicketQuery(QueueTicket.findById(claimed._id)).lean(),
      getSessionDetails(user, organizationId, session._id),
    ]);

    return {
      type: 'ticket',
      isPriorityOverride,
      audit: auditEntry,
      ticket: hydratedTicket,
      appointment: null,
      ...details,
    };
  }

  // targetType === 'appointment'
  const appt = await Appointment.findOne({
    _id: targetId,
    service: session.service,
    appointmentDate: session.businessDate,
  }).lean();

  if (!appt) {
    throw ApiError.notFound('Appointment not found for this session', 'APPOINTMENT_NOT_FOUND');
  }

  if (!ELIGIBLE_QUEUE_APPOINTMENT_STATUSES.includes(appt.status)) {
    throw ApiError.conflict(
      `Appointment ${appt.appointmentReference} is not eligible for selection (status: ${appt.status})`,
      'INELIGIBLE_PATIENT'
    );
  }

  const skippedEarlierDueAppt =
    Boolean(dueAppointment) && String(dueAppointment._id) !== String(appt._id);
  const selectedEarlyUnDueAppt = appt.scheduledAt > now;
  const isPriorityOverride = skippedEarlierDueAppt || selectedEarlyUnDueAppt;

  if (isPriorityOverride && !cleanReason) {
    throw ApiError.badRequest(
      'A reason is required when overriding the automatic appointment scheduling order.',
      'OVERRIDE_REASON_REQUIRED'
    );
  }

  const claimedAppt = await Appointment.findOneAndUpdate(
    {
      _id: appt._id,
      service: session.service,
      appointmentDate: session.businessDate,
      status: { $in: ELIGIBLE_QUEUE_APPOINTMENT_STATUSES },
    },
    {
      $set: {
        status: APPOINTMENT_STATUSES.SERVING,
        servingStartedAt: now,
        handledBy: user._id,
        counterLabel: counterLabel || appt.counterLabel || null,
      },
      $push: {
        statusHistory: {
          status: APPOINTMENT_STATUSES.SERVING,
          changedAt: now,
          changedBy: user._id,
          note: isPriorityOverride
            ? `Manual priority override by ${user.role}: ${cleanReason}`
            : `Manual selection by ${user.role}`,
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!claimedAppt) {
    throw ApiError.conflict(
      `Appointment ${appt.appointmentReference} was already claimed concurrently.`,
      'PATIENT_ALREADY_CLAIMED'
    );
  }

  const auditEntry = {
    targetType: 'appointment',
    targetId: claimedAppt._id,
    identifier: claimedAppt.appointmentReference,
    selectedBy: user._id,
    selectedByRole: user.role,
    selectedAt: now,
    isPriorityOverride,
    reason: cleanReason || (isPriorityOverride ? 'Priority override' : 'Eligible manual selection'),
    counterLabel: counterLabel || claimedAppt.counterLabel || null,
  };

  await QueueSession.updateOne(
    { _id: session._id },
    {
      $set: { currentServingAppointment: claimedAppt._id },
      $inc: { consecutiveAppointmentsServed: 1 },
      $push: { selectionAudits: auditEntry },
    }
  );

  const [hydratedAppt, details] = await Promise.all([
    Appointment.findById(claimedAppt._id)
      .populate('customer', 'name email phone isEmailVerified')
      .populate('service', 'name serviceCode')
      .lean(),
    getSessionDetails(user, organizationId, session._id),
  ]);

  return {
    type: 'appointment',
    isPriorityOverride,
    audit: auditEntry,
    appointment: hydratedAppt,
    ticket: null,
    ...details,
  };
};

const getAuthorizedTicketOrThrow = async (user, organizationId, ticketId) => {
  const ticket = await QueueTicket.findOne({
    _id: ticketId,
    organization: organizationId,
  });

  if (!ticket || !isEntityWithinStaffScope(user, ticket.branch, ticket.department)) {
    throw ApiError.notFound('Queue ticket not found', 'TICKET_NOT_FOUND');
  }

  return ticket;
};

export const recallTicket = async (user, organizationId, ticketId) => {
  const ticket = await getAuthorizedTicketOrThrow(user, organizationId, ticketId);

  const updated = await QueueTicket.findOneAndUpdate(
    { _id: ticket._id, status: QUEUE_TICKET_STATUSES.CALLED },
    {
      $set: { lastRecalledAt: new Date(), servedBy: user._id },
      $inc: { recallCount: 1 },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      `Only CALLED tickets can be recalled (current status: ${ticket.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const [hydrated, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(updated._id)).lean(),
    getSessionDetails(user, organizationId, updated.queueSession),
  ]);

  return { ticket: hydrated, ...details };
};

export const startServingTicket = async (user, organizationId, ticketId) => {
  const ticket = await getAuthorizedTicketOrThrow(user, organizationId, ticketId);

  const updated = await QueueTicket.findOneAndUpdate(
    { _id: ticket._id, status: QUEUE_TICKET_STATUSES.CALLED },
    {
      $set: {
        status: QUEUE_TICKET_STATUSES.SERVING,
        servingStartedAt: new Date(),
        servedBy: user._id,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      `Only CALLED tickets can start serving (current status: ${ticket.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  await QueueSession.updateOne(
    { _id: updated.queueSession },
    {
      $set: { currentServingTicket: updated._id },
      ...(String(updated._id) ? {} : {}),
    }
  );
  await QueueSession.updateOne(
    { _id: updated.queueSession, currentCalledTicket: updated._id },
    { $set: { currentCalledTicket: null } }
  );

  const [hydrated, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(updated._id)).lean(),
    getSessionDetails(user, organizationId, updated.queueSession),
  ]);

  return { ticket: hydrated, ...details };
};

export const completeTicket = async (user, organizationId, ticketId) => {
  const ticket = await getAuthorizedTicketOrThrow(user, organizationId, ticketId);

  const updated = await QueueTicket.findOneAndUpdate(
    { _id: ticket._id, status: QUEUE_TICKET_STATUSES.SERVING },
    {
      $set: {
        status: QUEUE_TICKET_STATUSES.COMPLETED,
        completedAt: new Date(),
        servedBy: user._id,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      `Only SERVING tickets can be completed (current status: ${ticket.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  await QueueSession.updateOne(
    { _id: updated.queueSession, currentServingTicket: updated._id },
    { $set: { currentServingTicket: null } }
  );

  const [hydrated, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(updated._id)).lean(),
    getSessionDetails(user, organizationId, updated.queueSession),
  ]);

  return { ticket: hydrated, ...details };
};

export const markTicketNoShow = async (user, organizationId, ticketId) => {
  const ticket = await getAuthorizedTicketOrThrow(user, organizationId, ticketId);

  const updated = await QueueTicket.findOneAndUpdate(
    { _id: ticket._id, status: QUEUE_TICKET_STATUSES.CALLED },
    {
      $set: {
        status: QUEUE_TICKET_STATUSES.NO_SHOW,
        noShowAt: new Date(),
        servedBy: user._id,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw ApiError.conflict(
      `Only CALLED tickets can be marked as no-show (current status: ${ticket.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  await QueueSession.updateOne(
    { _id: updated.queueSession, currentCalledTicket: updated._id },
    { $set: { currentCalledTicket: null } }
  );

  const sessionDoc = await QueueSession.findById(updated.queueSession)
    .populate('organization', 'appointmentPolicy')
    .lean();
  if (sessionDoc) {
    const schedule = await getEffectiveScheduleForService(
      { _id: updated.service },
      sessionDoc.organization
    );
    if (schedule.releaseCapacityOnNoShow && sessionDoc.businessDate) {
      await releaseSharedCapacity(updated.service, sessionDoc.businessDate, 'walk_in');
    }
  }

  const [hydrated, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(updated._id)).lean(),
    getSessionDetails(user, organizationId, updated.queueSession),
  ]);

  return { ticket: hydrated, ...details };
};

export const requeueNoShowTicket = async (user, organizationId, ticketId, organization = null) => {
  const ticket = await getAuthorizedTicketOrThrow(user, organizationId, ticketId);

  if (ticket.status !== QUEUE_TICKET_STATUSES.NO_SHOW) {
    throw ApiError.conflict(
      `Only NO_SHOW tickets can be requeued (current status: ${ticket.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (ticket.requeuedToTicket) {
    throw ApiError.conflict(
      'This no-show ticket has already been requeued',
      'TICKET_ALREADY_REQUEUED'
    );
  }

  const session = await QueueSession.findOne({
    _id: ticket.queueSession,
    organization: organizationId,
  }).lean();

  if (!session) {
    throw ApiError.notFound('Queue session not found', 'SESSION_NOT_FOUND');
  }

  if (session.status === QUEUE_SESSION_STATUSES.PAUSED) {
    throw ApiError.conflict(
      'Cannot requeue into a paused queue session',
      'QUEUE_PAUSED'
    );
  }

  if (session.status !== QUEUE_SESSION_STATUSES.OPEN) {
    throw ApiError.conflict(
      'Cannot requeue into a closed queue session',
      'QUEUE_CLOSED'
    );
  }

  const existingActive = await QueueTicket.findOne({
    queueSession: session._id,
    customer: ticket.customer,
    status: { $in: ACTIVE_TICKET_STATUSES },
  })
    .select('_id tokenNumber')
    .lean();

  if (existingActive) {
    throw ApiError.conflict(
      `Customer already has an active ticket (${existingActive.tokenNumber}) in this queue`,
      'DUPLICATE_ACTIVE_TICKET'
    );
  }

  // Atomic reservation lock on the original NO_SHOW ticket prevents concurrent double-requeue.
  const now = new Date();
  const claimed = await QueueTicket.findOneAndUpdate(
    {
      _id: ticket._id,
      organization: organizationId,
      status: QUEUE_TICKET_STATUSES.NO_SHOW,
      requeuedToTicket: null,
      requeuedBy: null,
    },
    {
      $set: {
        requeuedAt: now,
        requeuedBy: user._id,
      },
    },
    { returnDocument: 'after' }
  );

  if (!claimed) {
    throw ApiError.conflict(
      'This no-show ticket has already been requeued',
      'TICKET_ALREADY_REQUEUED'
    );
  }

  const releaseClaim = () =>
    QueueTicket.updateOne(
      { _id: ticket._id, requeuedToTicket: null },
      { $set: { requeuedAt: null, requeuedBy: null } }
    );

  // Atomically increment session counter ONLY while queue remains OPEN.
  const updatedSession = await QueueSession.findOneAndUpdate(
    { _id: session._id, status: QUEUE_SESSION_STATUSES.OPEN },
    { $inc: { lastTokenNumber: 1 } },
    { returnDocument: 'after' }
  );

  if (!updatedSession) {
    await releaseClaim();
    throw ApiError.conflict(
      'Queue session is no longer open for requeueing',
      'QUEUE_NOT_OPEN'
    );
  }

  const tokenSequence = updatedSession.lastTokenNumber;
  const tokenNumber = formatTokenNumber(updatedSession.tokenPrefix, tokenSequence);

  let newTicket;
  try {
    newTicket = await QueueTicket.create({
      tokenSequence,
      tokenNumber,
      organization: ticket.organization,
      branch: ticket.branch,
      department: ticket.department,
      service: ticket.service,
      queueSession: ticket.queueSession,
      customer: ticket.customer,
      status: QUEUE_TICKET_STATUSES.WAITING,
      joinedAt: new Date(),
      requeuedFromTicket: ticket._id,
    });
  } catch (error) {
    await releaseClaim();
    if (error?.code === 11000) {
      throw ApiError.conflict(
        'Customer already has an active ticket or this ticket was already requeued',
        'DUPLICATE_REQUEUE_OR_ACTIVE_TICKET'
      );
    }
    throw error;
  }

  // Link original NO_SHOW ticket to the new ticket while keeping its NO_SHOW status intact.
  await QueueTicket.updateOne(
    { _id: ticket._id },
    { $set: { requeuedToTicket: newTicket._id } }
  );

  const [originalHydrated, newHydrated, details] = await Promise.all([
    hydrateTicketQuery(QueueTicket.findById(ticket._id)).lean(),
    hydrateTicketQuery(QueueTicket.findById(newTicket._id)).lean(),
    getSessionDetails(user, organizationId, ticket.queueSession, organization),
  ]);

  return {
    originalTicket: originalHydrated,
    ticket: newHydrated,
    ...details,
  };
};

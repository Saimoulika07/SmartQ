import crypto from 'node:crypto';
import { logger } from '../utils/logger.js';
import { getIO } from './socket.js';

export const REALTIME_EVENTS = Object.freeze({
  QUEUE_UPDATED: 'queue:updated',
  APPOINTMENT_UPDATED: 'appointment:updated',
  CAPACITY_UPDATED: 'capacity:updated',
  DASHBOARD_UPDATED: 'dashboard:updated',
  NOTIFICATION_NEW: 'notification:new',
});

const buildEnvelope = (eventType, payload = {}) => ({
  eventId: crypto.randomUUID(),
  eventType,
  timestamp: new Date().toISOString(),
  ...payload,
});

const safeEmit = (rooms, eventName, payload) => {
  const io = getIO();
  if (!io) return;

  const uniqueRooms = [...new Set(rooms.filter(Boolean))];
  if (uniqueRooms.length === 0) return;

  try {
    const envelope = buildEnvelope(eventName, payload);
    let broadcaster = io;
    for (const room of uniqueRooms) {
      broadcaster = broadcaster.to(room);
    }
    broadcaster.emit(eventName, envelope);
  } catch (err) {
    logger.warn(`Socket emit failed for ${eventName}`, { message: err.message });
  }
};

const scopeRooms = ({ organizationId, branchId, departmentId, customerId }) => {
  const rooms = [];
  if (organizationId) rooms.push(`org:${String(organizationId)}`);
  if (organizationId && branchId && departmentId) {
    rooms.push(`scope:${String(organizationId)}:${String(branchId)}:${String(departmentId)}`);
  }
  if (customerId) rooms.push(`user:${String(customerId)}`);
  return rooms;
};

export const emitQueueEvent = ({
  action,
  organizationId,
  branchId,
  departmentId,
  serviceId,
  sessionId,
  ticketId = null,
  tokenNumber = null,
  customerId = null,
  status = null,
  summary = null,
}) => {
  const rooms = scopeRooms({ organizationId, branchId, departmentId, customerId });
  safeEmit(rooms, REALTIME_EVENTS.QUEUE_UPDATED, {
    action,
    organizationId: organizationId ? String(organizationId) : null,
    branchId: branchId ? String(branchId) : null,
    departmentId: departmentId ? String(departmentId) : null,
    serviceId: serviceId ? String(serviceId) : null,
    sessionId: sessionId ? String(sessionId) : null,
    ticketId: ticketId ? String(ticketId) : null,
    tokenNumber,
    status,
    summary,
  });

  if (organizationId) {
    safeEmit([`org:${String(organizationId)}`, 'platform:super_admin'], REALTIME_EVENTS.DASHBOARD_UPDATED, {
      domain: 'queue',
      action,
      organizationId: String(organizationId),
      branchId: branchId ? String(branchId) : null,
    });
  }
};

export const emitAppointmentEvent = ({
  action,
  organizationId,
  branchId,
  departmentId,
  serviceId,
  appointmentId,
  appointmentReference = null,
  appointmentDate = null,
  customerId = null,
  status = null,
}) => {
  const rooms = scopeRooms({ organizationId, branchId, departmentId, customerId });
  safeEmit(rooms, REALTIME_EVENTS.APPOINTMENT_UPDATED, {
    action,
    organizationId: organizationId ? String(organizationId) : null,
    branchId: branchId ? String(branchId) : null,
    departmentId: departmentId ? String(departmentId) : null,
    serviceId: serviceId ? String(serviceId) : null,
    appointmentId: appointmentId ? String(appointmentId) : null,
    appointmentReference,
    appointmentDate,
    status,
  });

  if (organizationId) {
    safeEmit([`org:${String(organizationId)}`, 'platform:super_admin'], REALTIME_EVENTS.DASHBOARD_UPDATED, {
      domain: 'appointment',
      action,
      organizationId: String(organizationId),
      branchId: branchId ? String(branchId) : null,
    });
  }
};

export const emitCapacityEvent = ({
  organizationId,
  branchId,
  departmentId,
  serviceId,
  businessDate,
  capacity,
}) => {
  const rooms = [
    ...scopeRooms({ organizationId, branchId, departmentId }),
    'public:capacity',
  ];
  safeEmit(rooms, REALTIME_EVENTS.CAPACITY_UPDATED, {
    organizationId: organizationId ? String(organizationId) : null,
    branchId: branchId ? String(branchId) : null,
    departmentId: departmentId ? String(departmentId) : null,
    serviceId: serviceId ? String(serviceId) : null,
    businessDate,
    capacity,
  });
};

export const emitDashboardEvent = ({ domain, action, organizationId = null }) => {
  const rooms = ['platform:super_admin'];
  if (organizationId) rooms.push(`org:${String(organizationId)}`);
  safeEmit(rooms, REALTIME_EVENTS.DASHBOARD_UPDATED, {
    domain,
    action,
    organizationId: organizationId ? String(organizationId) : null,
  });
};

export const emitUserNotification = (userId, { type = 'info', title, message }) => {
  if (!userId) return;
  safeEmit([`user:${String(userId)}`], REALTIME_EVENTS.NOTIFICATION_NEW, {
    type,
    title,
    message,
  });
};

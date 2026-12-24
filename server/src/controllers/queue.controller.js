import {
  callNextTicket,
  cancelCustomerTicket,
  closeQueueSession,
  completeTicket,
  getCustomerTicketById,
  getCustomerTicketPosition,
  getSessionDetails,
  joinQueue,
  listAuthorizedServicesForQueues,
  listAuthorizedSessions,
  listCustomerTickets,
  listPublicQueueServices,
  markTicketNoShow,
  openQueueSession,
  pauseQueueSession,
  recallTicket,
  reopenQueueSession,
  requeueNoShowTicket,
  resumeQueueSession,
  selectPatientManually,
  startServingTicket,
} from '../services/queue.service.js';
import {
  emitAppointmentEvent,
  emitQueueEvent,
  emitUserNotification,
} from '../realtime/events.js';
import {
  buildQueueCalledEmail,
  buildQueueJoinedEmail,
} from '../email/templates.js';
import { enqueueEmailNotification } from '../services/emailNotification.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const getId = (val) => val?._id || val || null;

const broadcastTicket = (action, ticket, extra = {}) => {
  if (!ticket) return;
  emitQueueEvent({
    action,
    organizationId: getId(ticket.organization),
    branchId: getId(ticket.branch),
    departmentId: getId(ticket.department),
    serviceId: getId(ticket.service),
    sessionId: getId(ticket.queueSession),
    ticketId: getId(ticket._id),
    tokenNumber: ticket.tokenNumber,
    customerId: getId(ticket.customer),
    status: ticket.status,
    ...extra,
  });
};

const broadcastSession = (action, session) => {
  if (!session) return;
  emitQueueEvent({
    action,
    organizationId: getId(session.organization),
    branchId: getId(session.branch),
    departmentId: getId(session.department),
    serviceId: getId(session.service),
    sessionId: getId(session._id),
    status: session.status,
  });
};

/* Public / Customer */
export const getPublicServices = asyncHandler(async (req, res) => {
  const result = await listPublicQueueServices(req.query);
  return ApiResponse.ok(res, 'Available queue services retrieved', result);
});

export const postJoinQueue = asyncHandler(async (req, res) => {
  const ticket = await joinQueue(req.user._id, req.body.serviceId);
  broadcastTicket('ticket_joined', ticket);
  emitUserNotification(getId(ticket.customer), {
    type: 'success',
    title: 'Joined Queue',
    message: `Your token ${ticket.tokenNumber} has been issued.`,
  });
  if (req.user?.isEmailVerified && req.user?.email) {
    const content = buildQueueJoinedEmail({
      name: req.user.name,
      organizationName: ticket.organization?.name || 'SmartQ',
      branchName: ticket.branch?.name || '',
      serviceName: ticket.service?.name || '',
      tokenNumber: ticket.tokenNumber,
    });
    enqueueEmailNotification({
      recipientEmail: req.user.email,
      recipientUser: req.user._id,
      organization: getId(ticket.organization),
      notificationType: 'queue_joined',
      relatedEntityType: 'queue_ticket',
      relatedEntityId: ticket._id,
      relatedReference: ticket.tokenNumber,
      idempotencyKey: `queue_joined:${String(ticket._id)}`,
      subject: content.subject,
      textBody: content.text,
      htmlBody: content.html,
    }).catch(() => {});
  }
  return ApiResponse.created(res, `Joined queue successfully. Token: ${ticket.tokenNumber}`, {
    ticket,
  });
});

export const getMyTickets = asyncHandler(async (req, res) => {
  const includeHistory = req.query.includeHistory === 'true';
  const items = await listCustomerTickets(req.user._id, { includeHistory });
  return ApiResponse.ok(res, 'Queue tickets retrieved', { items });
});

export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await getCustomerTicketById(req.user._id, req.params.ticketId);
  return ApiResponse.ok(res, 'Queue ticket retrieved', { ticket });
});

export const getTicketPosition = asyncHandler(async (req, res) => {
  const position = await getCustomerTicketPosition(req.user._id, req.params.ticketId);
  return ApiResponse.ok(res, 'Queue position retrieved', position);
});

export const patchCancelTicket = asyncHandler(async (req, res) => {
  const ticket = await cancelCustomerTicket(req.user._id, req.params.ticketId);
  broadcastTicket('ticket_cancelled', ticket);
  return ApiResponse.ok(res, 'Queue ticket cancelled', { ticket });
});

/* Organization Admin / Staff */
export const getManagedServices = asyncHandler(async (req, res) => {
  const result = await listAuthorizedServicesForQueues(
    req.user,
    req.organizationId,
    req.organization
  );
  return ApiResponse.ok(res, 'Authorized queue services retrieved', result);
});

export const postOpenSession = asyncHandler(async (req, res) => {
  const session = await openQueueSession(
    req.user,
    req.organizationId,
    req.body,
    req.organization
  );
  broadcastSession('session_opened', session);
  return ApiResponse.created(res, 'Queue session opened successfully', { session });
});

export const getManagedSessions = asyncHandler(async (req, res) => {
  const result = await listAuthorizedSessions(
    req.user,
    req.organizationId,
    req.query,
    req.organization
  );
  return ApiResponse.ok(res, 'Queue sessions retrieved', result);
});

export const getManagedSessionDetails = asyncHandler(async (req, res) => {
  const result = await getSessionDetails(
    req.user,
    req.organizationId,
    req.params.sessionId,
    req.organization
  );
  return ApiResponse.ok(res, 'Queue session details retrieved', result);
});

export const patchPauseSession = asyncHandler(async (req, res) => {
  const result = await pauseQueueSession(req.user, req.organizationId, req.params.sessionId);
  broadcastSession('session_paused', result.session);
  return ApiResponse.ok(res, 'Queue session paused', result);
});

export const patchResumeSession = asyncHandler(async (req, res) => {
  const result = await resumeQueueSession(req.user, req.organizationId, req.params.sessionId);
  broadcastSession('session_resumed', result.session);
  return ApiResponse.ok(res, 'Queue session resumed', result);
});

export const patchCloseSession = asyncHandler(async (req, res) => {
  const result = await closeQueueSession(req.user, req.organizationId, req.params.sessionId);
  broadcastSession('session_closed', result.session);
  return ApiResponse.ok(res, 'Queue session closed', result);
});

export const patchReopenSession = asyncHandler(async (req, res) => {
  const result = await reopenQueueSession(
    req.user,
    req.organizationId,
    req.params.sessionId,
    req.organization
  );
  broadcastSession('session_reopened', result.session);
  return ApiResponse.ok(
    res,
    'Queue session reopened. Token numbering continues from the previous sequence.',
    result
  );
});

export const postCallNext = asyncHandler(async (req, res) => {
  const result = await callNextTicket(req.user, req.organizationId, req.params.sessionId, req.body);
  if (result.appointment) {
    emitAppointmentEvent({
      action: 'appointment_serving',
      organizationId: getId(result.appointment.organization),
      branchId: getId(result.appointment.branch),
      departmentId: getId(result.appointment.department),
      serviceId: getId(result.appointment.service),
      appointmentId: getId(result.appointment._id),
      appointmentReference: result.appointment.appointmentReference,
      appointmentDate: result.appointment.appointmentDate,
      customerId: getId(result.appointment.customer),
      status: result.appointment.status,
    });
    emitUserNotification(getId(result.appointment.customer), {
      type: 'info',
      title: 'Appointment Called',
      message: `Your appointment ${result.appointment.appointmentReference} is now being served.`,
    });
  } else if (result.ticket) {
    broadcastTicket('ticket_called', result.ticket);
    emitUserNotification(getId(result.ticket.customer), {
      type: 'info',
      title: 'Your Token Is Called',
      message: `Token ${result.ticket.tokenNumber} has been called. Please proceed to the counter.`,
    });
    if (result.ticket.customer?.email && result.ticket.customer?.isEmailVerified) {
      const content = buildQueueCalledEmail({
        name: result.ticket.customer.name || 'Customer',
        serviceName: result.ticket.service?.name || '',
        tokenNumber: result.ticket.tokenNumber,
        counterLabel: result.ticket.counterLabel || '',
        isRecall: false,
      });
      enqueueEmailNotification({
        recipientEmail: result.ticket.customer.email,
        recipientUser: getId(result.ticket.customer),
        organization: getId(result.ticket.organization),
        notificationType: 'queue_called',
        relatedEntityType: 'queue_ticket',
        relatedEntityId: result.ticket._id,
        relatedReference: result.ticket.tokenNumber,
        idempotencyKey: `queue_called:${String(result.ticket._id)}`,
        subject: content.subject,
        textBody: content.text,
        htmlBody: content.html,
      }).catch(() => {});
    }
  }
  return ApiResponse.ok(
    res,
    result.appointment
      ? `Serving appointment ${result.appointment.appointmentReference}`
      : result.ticket
      ? `Called token ${result.ticket.tokenNumber}`
      : 'No customers are currently waiting in this queue',
    result
  );
});

export const postSelectPatient = asyncHandler(async (req, res) => {
  const result = await selectPatientManually(
    req.user,
    req.organizationId,
    req.params.sessionId,
    req.validated?.body || req.body
  );
  if (result.appointment) {
    emitAppointmentEvent({
      action: 'appointment_serving',
      organizationId: getId(result.appointment.organization),
      branchId: getId(result.appointment.branch),
      departmentId: getId(result.appointment.department),
      serviceId: getId(result.appointment.service),
      appointmentId: getId(result.appointment._id),
      appointmentReference: result.appointment.appointmentReference,
      appointmentDate: result.appointment.appointmentDate,
      customerId: getId(result.appointment.customer),
      status: result.appointment.status,
    });
  } else if (result.ticket) {
    broadcastTicket('ticket_serving', result.ticket);
    emitUserNotification(getId(result.ticket.customer), {
      type: 'info',
      title: 'Now Serving',
      message: `Token ${result.ticket.tokenNumber} is now being served.`,
    });
  }
  const label = result.appointment?.appointmentReference || result.ticket?.tokenNumber;
  return ApiResponse.ok(
    res,
    result.isPriorityOverride
      ? `Priority override: now serving ${label}`
      : `Manually selected ${label}`,
    result
  );
});

export const postRecallTicket = asyncHandler(async (req, res) => {
  const result = await recallTicket(req.user, req.organizationId, req.params.ticketId);
  broadcastTicket('ticket_recalled', result.ticket);
  emitUserNotification(getId(result.ticket.customer), {
    type: 'warning',
    title: 'Token Recalled',
    message: `Token ${result.ticket.tokenNumber} has been recalled.`,
  });
  if (result.ticket.customer?.email && result.ticket.customer?.isEmailVerified) {
    const content = buildQueueCalledEmail({
      name: result.ticket.customer.name || 'Customer',
      serviceName: result.ticket.service?.name || '',
      tokenNumber: result.ticket.tokenNumber,
      counterLabel: result.ticket.counterLabel || '',
      isRecall: true,
    });
    enqueueEmailNotification({
      recipientEmail: result.ticket.customer.email,
      recipientUser: getId(result.ticket.customer),
      organization: getId(result.ticket.organization),
      notificationType: 'queue_recalled',
      relatedEntityType: 'queue_ticket',
      relatedEntityId: result.ticket._id,
      relatedReference: result.ticket.tokenNumber,
      idempotencyKey: `queue_recalled:${String(result.ticket._id)}:${result.ticket.recallCount || 1}`,
      subject: content.subject,
      textBody: content.text,
      htmlBody: content.html,
    }).catch(() => {});
  }
  return ApiResponse.ok(res, `Recalled token ${result.ticket.tokenNumber}`, result);
});

export const patchStartServing = asyncHandler(async (req, res) => {
  const result = await startServingTicket(req.user, req.organizationId, req.params.ticketId);
  broadcastTicket('ticket_serving', result.ticket);
  return ApiResponse.ok(res, `Now serving token ${result.ticket.tokenNumber}`, result);
});

export const patchCompleteTicket = asyncHandler(async (req, res) => {
  const result = await completeTicket(req.user, req.organizationId, req.params.ticketId);
  broadcastTicket('ticket_completed', result.ticket);
  return ApiResponse.ok(res, `Completed token ${result.ticket.tokenNumber}`, result);
});

export const patchNoShowTicket = asyncHandler(async (req, res) => {
  const result = await markTicketNoShow(req.user, req.organizationId, req.params.ticketId);
  broadcastTicket('ticket_no_show', result.ticket);
  return ApiResponse.ok(res, `Marked token ${result.ticket.tokenNumber} as no-show`, result);
});

export const postRequeueTicket = asyncHandler(async (req, res) => {
  const result = await requeueNoShowTicket(
    req.user,
    req.organizationId,
    req.params.ticketId,
    req.organization
  );
  broadcastTicket('ticket_requeued', result.ticket);
  return ApiResponse.created(
    res,
    `No-show token ${result.originalTicket.tokenNumber} requeued as ${result.ticket.tokenNumber}`,
    result
  );
});

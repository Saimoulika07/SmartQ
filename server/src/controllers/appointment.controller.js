import {
  blockServiceSlot,
  bookAppointment,
  customerCancelAppointment,
  customerCheckInAppointment,
  getManagedAppointmentById,
  getManagedServiceSchedule,
  getMyAppointmentById,
  getMyAppointments,
  getOrganizationAppointmentPolicy,
  getOrganizationAppointmentReports,
  getServiceAvailability,
  listManagedAppointments,
  staffCancelAppointment,
  staffCheckInAppointment,
  staffCompleteAppointment,
  staffMarkAppointmentNoShow,
  staffStartServingAppointment,
  unblockServiceSlot,
  updateOrganizationAppointmentPolicy,
  upsertManagedServiceSchedule,
} from '../services/appointment.service.js';
import { emitAppointmentEvent, emitUserNotification } from '../realtime/events.js';
import {
  buildAppointmentCancelledEmail,
  buildAppointmentConfirmationEmail,
} from '../email/templates.js';
import { enqueueEmailNotification } from '../services/emailNotification.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const getId = (val) => val?._id || val || null;

const broadcastAppointment = (action, appointment) => {
  if (!appointment) return;
  emitAppointmentEvent({
    action,
    organizationId: getId(appointment.organization),
    branchId: getId(appointment.branch),
    departmentId: getId(appointment.department),
    serviceId: getId(appointment.service),
    appointmentId: getId(appointment._id),
    appointmentReference: appointment.appointmentReference,
    appointmentDate: appointment.appointmentDate,
    customerId: getId(appointment.customer),
    status: appointment.status,
  });
};

export const getPublicServiceAvailability = asyncHandler(async (req, res) => {
  const data = await getServiceAvailability(
    req.params.serviceId,
    req.validated?.query?.date || req.query.date
  );
  return ApiResponse.ok(res, 'Service appointment availability fetched', data);
});

export const postBookAppointment = asyncHandler(async (req, res) => {
  const appointment = await bookAppointment(req.user, req.validated?.body || req.body);
  broadcastAppointment('appointment_booked', appointment);
  emitUserNotification(getId(appointment.customer), {
    type: 'success',
    title: 'Appointment Booked',
    message: `Your appointment ${appointment.appointmentReference} is confirmed.`,
  });
  if (req.user?.isEmailVerified && req.user?.email) {
    const content = buildAppointmentConfirmationEmail({
      name: req.user.name,
      organizationName: appointment.organization?.name || 'SmartQ',
      branchName: appointment.branch?.name || '',
      serviceName: appointment.service?.name || '',
      appointmentReference: appointment.appointmentReference,
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
    });
    enqueueEmailNotification({
      recipientEmail: req.user.email,
      recipientUser: req.user._id,
      organization: getId(appointment.organization),
      notificationType: 'appointment_confirmed',
      relatedEntityType: 'appointment',
      relatedEntityId: appointment._id,
      relatedReference: appointment.appointmentReference,
      idempotencyKey: `appt_confirmed:${String(appointment._id)}`,
      subject: content.subject,
      textBody: content.text,
      htmlBody: content.html,
    }).catch(() => {});
  }
  return ApiResponse.created(res, 'Appointment booked successfully', { appointment });
});

export const getCustomerAppointments = asyncHandler(async (req, res) => {
  const items = await getMyAppointments(req.user._id, req.validated?.query || req.query);
  return ApiResponse.ok(res, 'Customer appointments fetched', { items });
});

export const getCustomerAppointmentDetails = asyncHandler(async (req, res) => {
  const appointment = await getMyAppointmentById(req.user._id, req.params.appointmentId);
  return ApiResponse.ok(res, 'Appointment details fetched', { appointment });
});

export const patchCustomerCheckIn = asyncHandler(async (req, res) => {
  const appointment = await customerCheckInAppointment(req.user, req.params.appointmentId);
  broadcastAppointment('appointment_checked_in', appointment);
  return ApiResponse.ok(res, 'Appointment checked in successfully', { appointment });
});

export const patchCustomerCancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await customerCancelAppointment(
    req.user,
    req.params.appointmentId,
    req.validated?.body?.reason || ''
  );
  broadcastAppointment('appointment_cancelled', appointment);
  if (req.user?.isEmailVerified && req.user?.email) {
    const content = buildAppointmentCancelledEmail({
      name: req.user.name,
      appointmentReference: appointment.appointmentReference,
      serviceName: appointment.service?.name || '',
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
    });
    enqueueEmailNotification({
      recipientEmail: req.user.email,
      recipientUser: req.user._id,
      organization: getId(appointment.organization),
      notificationType: 'appointment_cancelled',
      relatedEntityType: 'appointment',
      relatedEntityId: appointment._id,
      relatedReference: appointment.appointmentReference,
      idempotencyKey: `appt_cancelled:${String(appointment._id)}`,
      subject: content.subject,
      textBody: content.text,
      htmlBody: content.html,
    }).catch(() => {});
  }
  return ApiResponse.ok(res, 'Appointment cancelled successfully', { appointment });
});

/* ---------- Staff / Organization Admin ---------- */

export const getManagedAppointments = asyncHandler(async (req, res) => {
  const items = await listManagedAppointments(
    req.user,
    req.organizationId,
    req.validated?.query || req.query
  );
  return ApiResponse.ok(res, 'Managed appointments fetched', { items });
});

export const getManagedAppointmentDetails = asyncHandler(async (req, res) => {
  const appointment = await getManagedAppointmentById(
    req.user,
    req.organizationId,
    req.params.appointmentId
  );
  return ApiResponse.ok(res, 'Appointment details fetched', { appointment });
});

export const patchStaffCheckInAppointment = asyncHandler(async (req, res) => {
  const appointment = await staffCheckInAppointment(
    req.user,
    req.organizationId,
    req.params.appointmentId
  );
  broadcastAppointment('appointment_checked_in', appointment);
  emitUserNotification(getId(appointment.customer), {
    type: 'info',
    title: 'Checked In',
    message: `Appointment ${appointment.appointmentReference} has been checked in.`,
  });
  return ApiResponse.ok(res, 'Appointment checked in', { appointment });
});

export const patchStaffStartServingAppointment = asyncHandler(async (req, res) => {
  const appointment = await staffStartServingAppointment(
    req.user,
    req.organizationId,
    req.params.appointmentId,
    req.validated?.body?.counterLabel || ''
  );
  broadcastAppointment('appointment_serving', appointment);
  return ApiResponse.ok(res, 'Appointment serving started', { appointment });
});

export const patchStaffCompleteAppointment = asyncHandler(async (req, res) => {
  const appointment = await staffCompleteAppointment(
    req.user,
    req.organizationId,
    req.params.appointmentId
  );
  broadcastAppointment('appointment_completed', appointment);
  return ApiResponse.ok(res, 'Appointment completed', { appointment });
});

export const patchStaffMarkAppointmentNoShow = asyncHandler(async (req, res) => {
  const appointment = await staffMarkAppointmentNoShow(
    req.user,
    req.organizationId,
    req.params.appointmentId
  );
  broadcastAppointment('appointment_no_show', appointment);
  return ApiResponse.ok(res, 'Appointment marked as no-show', { appointment });
});

export const patchStaffCancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await staffCancelAppointment(
    req.user,
    req.organizationId,
    req.params.appointmentId,
    req.validated?.body?.reason || ''
  );
  broadcastAppointment('appointment_cancelled', appointment);
  return ApiResponse.ok(res, 'Appointment cancelled', { appointment });
});

export const getScheduleForService = asyncHandler(async (req, res) => {
  const data = await getManagedServiceSchedule(
    req.user,
    req.organizationId,
    req.params.serviceId
  );
  return ApiResponse.ok(res, 'Service schedule fetched', data);
});

export const putScheduleForService = asyncHandler(async (req, res) => {
  const schedule = await upsertManagedServiceSchedule(
    req.user,
    req.organizationId,
    req.params.serviceId,
    req.validated?.body || req.body
  );
  return ApiResponse.ok(res, 'Service schedule updated', { schedule });
});

export const postBlockServiceSlot = asyncHandler(async (req, res) => {
  const schedule = await blockServiceSlot(
    req.user,
    req.organizationId,
    req.params.serviceId,
    req.validated?.body || req.body
  );
  return ApiResponse.ok(res, 'Time slot blocked', { schedule });
});

export const deleteBlockServiceSlot = asyncHandler(async (req, res) => {
  const schedule = await unblockServiceSlot(
    req.user,
    req.organizationId,
    req.params.serviceId,
    req.validated?.body || req.body
  );
  return ApiResponse.ok(res, 'Time slot unblocked', { schedule });
});

/* ---------- Organization Admin Policy & Reports ---------- */

export const getOrgAppointmentPolicy = asyncHandler(async (req, res) => {
  const data = await getOrganizationAppointmentPolicy(req.organizationId);
  return ApiResponse.ok(res, 'Organization appointment policy fetched', data);
});

export const patchOrgAppointmentPolicy = asyncHandler(async (req, res) => {
  const data = await updateOrganizationAppointmentPolicy(
    req.organizationId,
    req.validated?.body || req.body
  );
  return ApiResponse.ok(res, 'Organization appointment policy updated', data);
});

export const getOrgAppointmentReports = asyncHandler(async (req, res) => {
  const data = await getOrganizationAppointmentReports(
    req.organizationId,
    req.validated?.query?.date || req.query.date
  );
  return ApiResponse.ok(res, 'Organization appointment report fetched', data);
});

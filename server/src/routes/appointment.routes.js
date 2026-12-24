import { Router } from 'express';
import {
  deleteBlockServiceSlot,
  getCustomerAppointmentDetails,
  getCustomerAppointments,
  getManagedAppointmentDetails,
  getManagedAppointments,
  getOrgAppointmentPolicy,
  getOrgAppointmentReports,
  getPublicServiceAvailability,
  getScheduleForService,
  patchCustomerCancelAppointment,
  patchCustomerCheckIn,
  patchOrgAppointmentPolicy,
  patchStaffCancelAppointment,
  patchStaffCheckInAppointment,
  patchStaffCompleteAppointment,
  patchStaffMarkAppointmentNoShow,
  patchStaffStartServingAppointment,
  postBlockServiceSlot,
  postBookAppointment,
  putScheduleForService,
} from '../controllers/appointment.controller.js';
import {
  authorize,
  requireApprovedOrganization,
  requireAuth,
  requireOrganizationAccess,
  validateRequest,
} from '../middleware/index.js';
import { USER_ROLES } from '../utils/constants.js';
import {
  makeAppointmentIdParam,
  validateAvailabilityQuery,
  validateBlockSlotBody,
  validateBookAppointmentBody,
  validateCancelAppointmentBody,
  validateManageAppointmentsQuery,
  validateMyAppointmentsQuery,
  validateOrgPolicyBody,
  validateScheduleUpsertBody,
  validateStartServingAppointmentBody,
} from '../validators/appointment.validator.js';

const router = Router();
const serviceIdParam = makeAppointmentIdParam('serviceId', 'service');
const appointmentIdParam = makeAppointmentIdParam('appointmentId', 'appointment');

/* ---------- Public Availability & Slots ---------- */
router.get(
  '/availability/:serviceId',
  validateRequest({ params: serviceIdParam, query: validateAvailabilityQuery }),
  getPublicServiceAvailability
);

/* ---------- Organization Admin Policy & Reports ---------- */
const adminRouter = Router();
adminRouter.use(
  requireAuth,
  authorize(USER_ROLES.ORGANIZATION_ADMIN),
  requireOrganizationAccess,
  requireApprovedOrganization
);
adminRouter.get('/policy', getOrgAppointmentPolicy);
adminRouter.patch('/policy', validateRequest({ body: validateOrgPolicyBody }), patchOrgAppointmentPolicy);
adminRouter.get(
  '/reports',
  validateRequest({ query: validateAvailabilityQuery }),
  getOrgAppointmentReports
);
router.use('/admin', adminRouter);

/* ---------- Staff / Organization Admin Appointment & Schedule Management ---------- */
const manageRouter = Router();
manageRouter.use(
  requireAuth,
  authorize(USER_ROLES.ORGANIZATION_ADMIN, USER_ROLES.STAFF),
  requireOrganizationAccess,
  requireApprovedOrganization
);

manageRouter.get(
  '/',
  validateRequest({ query: validateManageAppointmentsQuery }),
  getManagedAppointments
);
manageRouter.get(
  '/schedules/:serviceId',
  validateRequest({ params: serviceIdParam }),
  getScheduleForService
);
manageRouter.put(
  '/schedules/:serviceId',
  validateRequest({ params: serviceIdParam, body: validateScheduleUpsertBody }),
  putScheduleForService
);
manageRouter.post(
  '/schedules/:serviceId/block-slot',
  validateRequest({ params: serviceIdParam, body: validateBlockSlotBody }),
  postBlockServiceSlot
);
manageRouter.delete(
  '/schedules/:serviceId/block-slot',
  validateRequest({ params: serviceIdParam, body: validateBlockSlotBody }),
  deleteBlockServiceSlot
);
manageRouter.get(
  '/:appointmentId',
  validateRequest({ params: appointmentIdParam }),
  getManagedAppointmentDetails
);
manageRouter.patch(
  '/:appointmentId/check-in',
  validateRequest({ params: appointmentIdParam }),
  patchStaffCheckInAppointment
);
manageRouter.patch(
  '/:appointmentId/start-serving',
  validateRequest({ params: appointmentIdParam, body: validateStartServingAppointmentBody }),
  patchStaffStartServingAppointment
);
manageRouter.patch(
  '/:appointmentId/complete',
  validateRequest({ params: appointmentIdParam }),
  patchStaffCompleteAppointment
);
manageRouter.patch(
  '/:appointmentId/no-show',
  validateRequest({ params: appointmentIdParam }),
  patchStaffMarkAppointmentNoShow
);
manageRouter.patch(
  '/:appointmentId/cancel',
  validateRequest({ params: appointmentIdParam, body: validateCancelAppointmentBody }),
  patchStaffCancelAppointment
);

router.use('/manage', manageRouter);

/* ---------- Customer Appointment Endpoints ---------- */
router.post(
  '/',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ body: validateBookAppointmentBody }),
  postBookAppointment
);
router.get(
  '/my',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ query: validateMyAppointmentsQuery }),
  getCustomerAppointments
);
router.get(
  '/:appointmentId',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: appointmentIdParam }),
  getCustomerAppointmentDetails
);
router.patch(
  '/:appointmentId/check-in',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: appointmentIdParam }),
  patchCustomerCheckIn
);
router.patch(
  '/:appointmentId/cancel',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: appointmentIdParam, body: validateCancelAppointmentBody }),
  patchCustomerCancelAppointment
);

export default router;

import { Router } from 'express';
import {
  getManagedSessionDetails,
  getManagedServices,
  getManagedSessions,
  getMyTickets,
  getPublicServices,
  getTicketById,
  getTicketPosition,
  patchCancelTicket,
  patchCloseSession,
  patchCompleteTicket,
  patchNoShowTicket,
  patchPauseSession,
  patchReopenSession,
  patchResumeSession,
  patchStartServing,
  postCallNext,
  postJoinQueue,
  postOpenSession,
  postRecallTicket,
  postRequeueTicket,
  postSelectPatient,
} from '../controllers/queue.controller.js';
import {
  authorize,
  requireApprovedOrganization,
  requireAuth,
  requireOrganizationAccess,
  validateRequest,
} from '../middleware/index.js';
import { USER_ROLES } from '../utils/constants.js';
import {
  makeQueueIdParam,
  validateCallNextBody,
  validateJoinQueueBody,
  validateManageSessionsQuery,
  validateOpenSessionBody,
  validatePublicServicesQuery,
  validateSelectPatientBody,
} from '../validators/queue.validator.js';

const router = Router();
const ticketIdParam = makeQueueIdParam('ticketId', 'ticket');
const sessionIdParam = makeQueueIdParam('sessionId', 'queue session');

/* ---------- Public Service Discovery ---------- */
router.get('/services', validateRequest({ query: validatePublicServicesQuery }), getPublicServices);

/* ---------- Customer Queue Endpoints ---------- */
router.post(
  '/join',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ body: validateJoinQueueBody }),
  postJoinQueue
);
router.get('/my-tickets', requireAuth, authorize(USER_ROLES.CUSTOMER), getMyTickets);
router.get(
  '/tickets/:ticketId',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: ticketIdParam }),
  getTicketById
);
router.get(
  '/tickets/:ticketId/position',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: ticketIdParam }),
  getTicketPosition
);
router.patch(
  '/tickets/:ticketId/cancel',
  requireAuth,
  authorize(USER_ROLES.CUSTOMER),
  validateRequest({ params: ticketIdParam }),
  patchCancelTicket
);

/* ---------- Organization Admin / Staff Queue Management ---------- */
const manageRouter = Router();
manageRouter.use(
  requireAuth,
  authorize(USER_ROLES.ORGANIZATION_ADMIN, USER_ROLES.STAFF),
  requireOrganizationAccess,
  requireApprovedOrganization
);

manageRouter.get('/services', getManagedServices);
manageRouter.get(
  '/sessions',
  validateRequest({ query: validateManageSessionsQuery }),
  getManagedSessions
);
manageRouter.post(
  '/sessions',
  validateRequest({ body: validateOpenSessionBody }),
  postOpenSession
);
manageRouter.get(
  '/sessions/:sessionId',
  validateRequest({ params: sessionIdParam }),
  getManagedSessionDetails
);
manageRouter.patch(
  '/sessions/:sessionId/pause',
  validateRequest({ params: sessionIdParam }),
  patchPauseSession
);
manageRouter.patch(
  '/sessions/:sessionId/resume',
  validateRequest({ params: sessionIdParam }),
  patchResumeSession
);
manageRouter.patch(
  '/sessions/:sessionId/close',
  validateRequest({ params: sessionIdParam }),
  patchCloseSession
);
// Reopening today's closed queue session is allowed for Organization Admins and scoped Staff.
manageRouter.patch(
  '/sessions/:sessionId/reopen',
  validateRequest({ params: sessionIdParam }),
  patchReopenSession
);
manageRouter.post(
  '/sessions/:sessionId/call-next',
  validateRequest({ params: sessionIdParam, body: validateCallNextBody }),
  postCallNext
);
manageRouter.post(
  '/sessions/:sessionId/select-patient',
  validateRequest({ params: sessionIdParam, body: validateSelectPatientBody }),
  postSelectPatient
);

manageRouter.post(
  '/tickets/:ticketId/recall',
  validateRequest({ params: ticketIdParam }),
  postRecallTicket
);
manageRouter.patch(
  '/tickets/:ticketId/start-serving',
  validateRequest({ params: ticketIdParam }),
  patchStartServing
);
manageRouter.patch(
  '/tickets/:ticketId/complete',
  validateRequest({ params: ticketIdParam }),
  patchCompleteTicket
);
manageRouter.patch(
  '/tickets/:ticketId/no-show',
  validateRequest({ params: ticketIdParam }),
  patchNoShowTicket
);
manageRouter.post(
  '/tickets/:ticketId/requeue',
  validateRequest({ params: ticketIdParam }),
  postRequeueTicket
);

router.use('/manage', manageRouter);

export default router;

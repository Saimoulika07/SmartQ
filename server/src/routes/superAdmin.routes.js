import { Router } from 'express';
import {
  approveOrg,
  getDashboard,
  getOrganizationById,
  getOrganizations,
  reactivateOrg,
  rejectOrg,
  suspendOrg,
} from '../controllers/superAdmin.controller.js';
import { authorize, requireAuth, validateRequest } from '../middleware/index.js';
import { USER_ROLES } from '../utils/constants.js';
import {
  validateListOrganizationsQuery,
  validateOptionalReasonBody,
  validateOrganizationIdParam,
  validateRejectOrganizationBody,
} from '../validators/superAdmin.validator.js';

const router = Router();

// All Super Admin endpoints require authentication and super_admin role.
router.use(requireAuth, authorize(USER_ROLES.SUPER_ADMIN));

router.get('/dashboard', getDashboard);
router.get(
  '/organizations',
  validateRequest({ query: validateListOrganizationsQuery }),
  getOrganizations
);
router.get(
  '/organizations/:id',
  validateRequest({ params: validateOrganizationIdParam }),
  getOrganizationById
);
router.patch(
  '/organizations/:id/approve',
  validateRequest({ params: validateOrganizationIdParam, body: validateOptionalReasonBody }),
  approveOrg
);
router.patch(
  '/organizations/:id/reject',
  validateRequest({ params: validateOrganizationIdParam, body: validateRejectOrganizationBody }),
  rejectOrg
);
router.patch(
  '/organizations/:id/suspend',
  validateRequest({ params: validateOrganizationIdParam, body: validateOptionalReasonBody }),
  suspendOrg
);
router.patch(
  '/organizations/:id/reactivate',
  validateRequest({ params: validateOrganizationIdParam, body: validateOptionalReasonBody }),
  reactivateOrg
);

export default router;

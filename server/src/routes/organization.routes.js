import { Router } from 'express';
import {
  getBranch,
  getBranches,
  getDashboard,
  getDepartment,
  getDepartments,
  getOwnOrganization,
  getService,
  getServices,
  getStaff,
  getStaffList,
  patchBranch,
  patchBranchStatus,
  patchDepartment,
  patchDepartmentStatus,
  patchService,
  patchServiceStatus,
  patchStaff,
  patchStaffStatus,
  postBranch,
  postDepartment,
  postService,
  postStaff,
} from '../controllers/organization.controller.js';
import {
  authorize,
  requireApprovedOrganization,
  requireAuth,
  requireOrganizationAccess,
  validateRequest,
} from '../middleware/index.js';
import { USER_ROLES } from '../utils/constants.js';
import {
  makeIdParamValidator,
  validateBranchBody,
  validateCreateStaffBody,
  validateDepartmentBody,
  validateOrgListQuery,
  validateServiceBody,
  validateStatusToggleBody,
  validateUpdateStaffBody,
} from '../validators/organization.validator.js';

const router = Router();

// All routes require an authenticated organization_admin linked to an organization in DB.
router.use(requireAuth, authorize(USER_ROLES.ORGANIZATION_ADMIN), requireOrganizationAccess);

// Accessible for all organization statuses (pending_approval, rejected, suspended, approved).
router.get('/me', getOwnOrganization);

// Every management operation below strictly requires an approved, active organization.
router.use(requireApprovedOrganization);

router.get('/dashboard', getDashboard);

/* Branches */
const branchIdParam = makeIdParamValidator('branchId', 'branch');
router.get('/branches', validateRequest({ query: validateOrgListQuery }), getBranches);
router.post('/branches', validateRequest({ body: validateBranchBody(false) }), postBranch);
router.get('/branches/:branchId', validateRequest({ params: branchIdParam }), getBranch);
router.patch(
  '/branches/:branchId',
  validateRequest({ params: branchIdParam, body: validateBranchBody(true) }),
  patchBranch
);
router.patch(
  '/branches/:branchId/status',
  validateRequest({ params: branchIdParam, body: validateStatusToggleBody }),
  patchBranchStatus
);

/* Departments */
const deptIdParam = makeIdParamValidator('departmentId', 'department');
router.get('/departments', validateRequest({ query: validateOrgListQuery }), getDepartments);
router.post(
  '/departments',
  validateRequest({ body: validateDepartmentBody(false) }),
  postDepartment
);
router.get('/departments/:departmentId', validateRequest({ params: deptIdParam }), getDepartment);
router.patch(
  '/departments/:departmentId',
  validateRequest({ params: deptIdParam, body: validateDepartmentBody(true) }),
  patchDepartment
);
router.patch(
  '/departments/:departmentId/status',
  validateRequest({ params: deptIdParam, body: validateStatusToggleBody }),
  patchDepartmentStatus
);

/* Services */
const serviceIdParam = makeIdParamValidator('serviceId', 'service');
router.get('/services', validateRequest({ query: validateOrgListQuery }), getServices);
router.post('/services', validateRequest({ body: validateServiceBody(false) }), postService);
router.get('/services/:serviceId', validateRequest({ params: serviceIdParam }), getService);
router.patch(
  '/services/:serviceId',
  validateRequest({ params: serviceIdParam, body: validateServiceBody(true) }),
  patchService
);
router.patch(
  '/services/:serviceId/status',
  validateRequest({ params: serviceIdParam, body: validateStatusToggleBody }),
  patchServiceStatus
);

/* Staff */
const staffIdParam = makeIdParamValidator('staffId', 'staff');
router.get('/staff', validateRequest({ query: validateOrgListQuery }), getStaffList);
router.post('/staff', validateRequest({ body: validateCreateStaffBody }), postStaff);
router.get('/staff/:staffId', validateRequest({ params: staffIdParam }), getStaff);
router.patch(
  '/staff/:staffId',
  validateRequest({ params: staffIdParam, body: validateUpdateStaffBody }),
  patchStaff
);
router.patch(
  '/staff/:staffId/status',
  validateRequest({ params: staffIdParam, body: validateStatusToggleBody }),
  patchStaffStatus
);

export default router;

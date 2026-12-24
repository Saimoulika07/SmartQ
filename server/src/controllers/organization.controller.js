import {
  createBranch,
  createDepartment,
  createService,
  createStaff,
  getBranchById,
  getDepartmentById,
  getOrganizationDashboardStats,
  getOwnOrganizationDetails,
  getServiceById,
  getStaffById,
  listBranches,
  listDepartments,
  listServices,
  listStaff,
  setBranchStatus,
  setDepartmentStatus,
  setServiceStatus,
  setStaffStatus,
  updateBranch,
  updateDepartment,
  updateService,
  updateStaff,
} from '../services/organization.service.js';
import { refreshUserRooms } from '../realtime/socket.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOwnOrganization = asyncHandler(async (req, res) => {
  const organization = await getOwnOrganizationDetails(req.organizationId);
  return ApiResponse.ok(res, 'Organization details retrieved', { organization });
});

export const getDashboard = asyncHandler(async (req, res) => {
  const stats = await getOrganizationDashboardStats(req.organizationId);
  return ApiResponse.ok(res, 'Organization dashboard retrieved', stats);
});

/* Branches */
export const getBranches = asyncHandler(async (req, res) => {
  const result = await listBranches(req.organizationId, req.query);
  return ApiResponse.ok(res, 'Branches retrieved', result);
});

export const postBranch = asyncHandler(async (req, res) => {
  const branch = await createBranch(req.organizationId, req.body);
  return ApiResponse.created(res, 'Branch created successfully', { branch });
});

export const getBranch = asyncHandler(async (req, res) => {
  const result = await getBranchById(req.organizationId, req.params.branchId);
  return ApiResponse.ok(res, 'Branch details retrieved', result);
});

export const patchBranch = asyncHandler(async (req, res) => {
  const branch = await updateBranch(req.organizationId, req.params.branchId, req.body);
  return ApiResponse.ok(res, 'Branch updated successfully', { branch });
});

export const patchBranchStatus = asyncHandler(async (req, res) => {
  const branch = await setBranchStatus(req.organizationId, req.params.branchId, req.body.isActive);
  return ApiResponse.ok(
    res,
    req.body.isActive ? 'Branch activated successfully' : 'Branch deactivated successfully',
    { branch }
  );
});

/* Departments */
export const getDepartments = asyncHandler(async (req, res) => {
  const result = await listDepartments(req.organizationId, req.query);
  return ApiResponse.ok(res, 'Departments retrieved', result);
});

export const postDepartment = asyncHandler(async (req, res) => {
  const department = await createDepartment(req.organizationId, req.body);
  return ApiResponse.created(res, 'Department created successfully', { department });
});

export const getDepartment = asyncHandler(async (req, res) => {
  const result = await getDepartmentById(req.organizationId, req.params.departmentId);
  return ApiResponse.ok(res, 'Department details retrieved', result);
});

export const patchDepartment = asyncHandler(async (req, res) => {
  const department = await updateDepartment(
    req.organizationId,
    req.params.departmentId,
    req.body
  );
  return ApiResponse.ok(res, 'Department updated successfully', { department });
});

export const patchDepartmentStatus = asyncHandler(async (req, res) => {
  const department = await setDepartmentStatus(
    req.organizationId,
    req.params.departmentId,
    req.body.isActive
  );
  return ApiResponse.ok(
    res,
    req.body.isActive ? 'Department activated successfully' : 'Department deactivated successfully',
    { department }
  );
});

/* Services */
export const getServices = asyncHandler(async (req, res) => {
  const result = await listServices(req.organizationId, req.query);
  return ApiResponse.ok(res, 'Services retrieved', result);
});

export const postService = asyncHandler(async (req, res) => {
  const service = await createService(req.organizationId, req.body);
  return ApiResponse.created(res, 'Service created successfully', { service });
});

export const getService = asyncHandler(async (req, res) => {
  const service = await getServiceById(req.organizationId, req.params.serviceId);
  return ApiResponse.ok(res, 'Service details retrieved', { service });
});

export const patchService = asyncHandler(async (req, res) => {
  const service = await updateService(req.organizationId, req.params.serviceId, req.body);
  return ApiResponse.ok(res, 'Service updated successfully', { service });
});

export const patchServiceStatus = asyncHandler(async (req, res) => {
  const service = await setServiceStatus(
    req.organizationId,
    req.params.serviceId,
    req.body.isActive
  );
  return ApiResponse.ok(
    res,
    req.body.isActive ? 'Service activated successfully' : 'Service deactivated successfully',
    { service }
  );
});

/* Staff */
export const getStaffList = asyncHandler(async (req, res) => {
  const result = await listStaff(req.organizationId, req.query);
  return ApiResponse.ok(res, 'Staff list retrieved', result);
});

export const postStaff = asyncHandler(async (req, res) => {
  const result = await createStaff(req.organizationId, req.user._id, req.body);
  return ApiResponse.created(
    res,
    'Staff account created. Share the temporary password securely; it will not be shown again.',
    result
  );
});

export const getStaff = asyncHandler(async (req, res) => {
  const staff = await getStaffById(req.organizationId, req.params.staffId);
  return ApiResponse.ok(res, 'Staff details retrieved', { staff });
});

export const patchStaff = asyncHandler(async (req, res) => {
  const staff = await updateStaff(req.organizationId, req.params.staffId, req.body);
  await refreshUserRooms(staff._id);
  return ApiResponse.ok(res, 'Staff account updated successfully', { staff });
});

export const patchStaffStatus = asyncHandler(async (req, res) => {
  const staff = await setStaffStatus(req.organizationId, req.params.staffId, req.body.isActive);
  await refreshUserRooms(staff._id);
  return ApiResponse.ok(
    res,
    req.body.isActive ? 'Staff account activated successfully' : 'Staff account deactivated successfully',
    { staff }
  );
});

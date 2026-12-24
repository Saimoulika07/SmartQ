import {
  approveOrganization,
  getOrganizationDetailsById,
  getSuperAdminDashboardStats,
  listOrganizations,
  reactivateOrganization,
  rejectOrganization,
  suspendOrganization,
} from '../services/superAdmin.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getDashboard = asyncHandler(async (_req, res) => {
  const stats = await getSuperAdminDashboardStats();
  return ApiResponse.ok(res, 'Super Admin dashboard retrieved', stats);
});

export const getOrganizations = asyncHandler(async (req, res) => {
  const result = await listOrganizations(req.query);
  return ApiResponse.ok(res, 'Organizations retrieved', result);
});

export const getOrganizationById = asyncHandler(async (req, res) => {
  const details = await getOrganizationDetailsById(req.params.id);
  return ApiResponse.ok(res, 'Organization details retrieved', details);
});

export const approveOrg = asyncHandler(async (req, res) => {
  const details = await approveOrganization(req.params.id, req.user._id, req.body?.reason);
  return ApiResponse.ok(res, 'Organization approved successfully', details);
});

export const rejectOrg = asyncHandler(async (req, res) => {
  const details = await rejectOrganization(req.params.id, req.user._id, req.body.reason);
  return ApiResponse.ok(res, 'Organization rejected', details);
});

export const suspendOrg = asyncHandler(async (req, res) => {
  const details = await suspendOrganization(req.params.id, req.user._id, req.body?.reason);
  return ApiResponse.ok(res, 'Organization suspended', details);
});

export const reactivateOrg = asyncHandler(async (req, res) => {
  const details = await reactivateOrganization(req.params.id, req.user._id, req.body?.reason);
  return ApiResponse.ok(res, 'Organization reactivated successfully', details);
});

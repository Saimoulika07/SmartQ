import { Organization } from '../models/Organization.model.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ORGANIZATION_STATUSES } from '../utils/constants.js';

/**
 * Resolves the authenticated user's organization strictly from the database-backed
 * user record (never from client-provided request parameters or body fields).
 */
export const requireOrganizationAccess = asyncHandler(async (req, _res, next) => {
  const orgRef = req.user?.organization;
  const orgId = orgRef?._id || orgRef;

  if (!orgId) {
    throw ApiError.forbidden(
      'No organization is associated with this account',
      'ORGANIZATION_NOT_FOUND'
    );
  }

  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw ApiError.forbidden(
      'Associated organization could not be found',
      'ORGANIZATION_NOT_FOUND'
    );
  }

  req.organization = organization;
  req.organizationId = organization._id;
  next();
});

export const requireApprovedOrganization = (req, _res, next) => {
  const org = req.organization;
  if (!org) {
    return next(
      ApiError.forbidden('Organization context is required', 'ORGANIZATION_NOT_FOUND')
    );
  }

  if (org.status === ORGANIZATION_STATUSES.PENDING_APPROVAL) {
    return next(
      ApiError.forbidden(
        'Your organization is pending Super Admin approval. Management features are locked until approved.',
        'ORGANIZATION_PENDING_APPROVAL'
      )
    );
  }

  if (org.status === ORGANIZATION_STATUSES.REJECTED) {
    return next(
      ApiError.forbidden(
        'Your organization registration was rejected. Management features are unavailable.',
        'ORGANIZATION_REJECTED'
      )
    );
  }

  if (org.status === ORGANIZATION_STATUSES.SUSPENDED || !org.isActive) {
    return next(
      ApiError.forbidden(
        'Your organization is currently suspended. Contact SmartQ support.',
        'ORGANIZATION_SUSPENDED'
      )
    );
  }

  return next();
};

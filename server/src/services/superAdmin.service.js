import {
  Branch,
  Department,
  Organization,
  Service,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import {
  ALLOWED_ORG_STATUS_TRANSITIONS,
  ORGANIZATION_STATUSES,
  USER_ROLES,
} from '../utils/constants.js';
import { escapeRegex } from '../utils/security.js';

const assertValidTransition = (organization, targetStatus) => {
  const allowed = ALLOWED_ORG_STATUS_TRANSITIONS[organization.status] || [];
  if (!allowed.includes(targetStatus)) {
    throw ApiError.conflict(
      `Cannot transition organization from '${organization.status}' to '${targetStatus}'`,
      'INVALID_STATUS_TRANSITION'
    );
  }
};

export const getSuperAdminDashboardStats = async () => {
  const [
    statusCounts,
    totalBranches,
    totalDepartments,
    totalServices,
    totalStaff,
    recentPending,
  ] = await Promise.all([
    Organization.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Branch.countDocuments(),
    Department.countDocuments(),
    Service.countDocuments(),
    User.countDocuments({ role: USER_ROLES.STAFF }),
    Organization.find({ status: ORGANIZATION_STATUSES.PENDING_APPROVAL })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('adminUser', 'name email phone')
      .lean(),
  ]);

  const counts = {
    total: 0,
    pending_approval: 0,
    approved: 0,
    rejected: 0,
    suspended: 0,
  };

  for (const row of statusCounts) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
    }
    counts.total += row.count;
  }

  return {
    organizations: counts,
    platform: {
      totalBranches,
      totalDepartments,
      totalServices,
      totalStaff,
    },
    recentPendingOrganizations: recentPending,
  };
};

export const listOrganizations = async ({ page = 1, limit = 20, status = '', search = '' }) => {
  const filter = {};
  if (status) {
    filter.status = status;
  }
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { contactEmail: pattern }, { slug: pattern }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Organization.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('adminUser', 'name email phone isActive lastLogin')
      .populate('approvedBy', 'name email')
      .populate('rejectedBy', 'name email')
      .populate('suspendedBy', 'name email')
      .lean(),
    Organization.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const getOrganizationDetailsById = async (organizationId) => {
  const organization = await Organization.findById(organizationId)
    .populate('adminUser', 'name email phone isActive isEmailVerified lastLogin createdAt')
    .populate('approvedBy', 'name email')
    .populate('rejectedBy', 'name email')
    .populate('suspendedBy', 'name email')
    .populate('reactivatedBy', 'name email')
    .populate('statusHistory.changedBy', 'name email role')
    .lean();

  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  const [branchCount, departmentCount, serviceCount, staffCount] = await Promise.all([
    Branch.countDocuments({ organization: organization._id }),
    Department.countDocuments({ organization: organization._id }),
    Service.countDocuments({ organization: organization._id }),
    User.countDocuments({ organization: organization._id, role: USER_ROLES.STAFF }),
  ]);

  return {
    organization,
    metrics: {
      branches: branchCount,
      departments: departmentCount,
      services: serviceCount,
      staff: staffCount,
    },
  };
};

export const approveOrganization = async (organizationId, superAdminUserId, reason = null) => {
  const organization = await Organization.findById(organizationId);
  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  assertValidTransition(organization, ORGANIZATION_STATUSES.APPROVED);

  const now = new Date();
  organization.status = ORGANIZATION_STATUSES.APPROVED;
  organization.isActive = true;
  organization.approvedBy = superAdminUserId;
  organization.approvedAt = now;
  organization.rejectionReason = null;
  organization.statusHistory.push({
    status: ORGANIZATION_STATUSES.APPROVED,
    changedBy: superAdminUserId,
    reason: reason || 'Approved by Super Admin',
    changedAt: now,
  });

  await organization.save();
  return getOrganizationDetailsById(organization._id);
};

export const rejectOrganization = async (organizationId, superAdminUserId, reason) => {
  const organization = await Organization.findById(organizationId);
  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  assertValidTransition(organization, ORGANIZATION_STATUSES.REJECTED);

  const now = new Date();
  organization.status = ORGANIZATION_STATUSES.REJECTED;
  organization.rejectedBy = superAdminUserId;
  organization.rejectedAt = now;
  organization.rejectionReason = reason;
  organization.statusHistory.push({
    status: ORGANIZATION_STATUSES.REJECTED,
    changedBy: superAdminUserId,
    reason,
    changedAt: now,
  });

  await organization.save();
  return getOrganizationDetailsById(organization._id);
};

export const suspendOrganization = async (organizationId, superAdminUserId, reason = null) => {
  const organization = await Organization.findById(organizationId);
  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  assertValidTransition(organization, ORGANIZATION_STATUSES.SUSPENDED);

  const now = new Date();
  organization.status = ORGANIZATION_STATUSES.SUSPENDED;
  organization.isActive = false;
  organization.suspendedBy = superAdminUserId;
  organization.suspendedAt = now;
  organization.suspensionReason = reason || 'Suspended by Super Admin';
  organization.statusHistory.push({
    status: ORGANIZATION_STATUSES.SUSPENDED,
    changedBy: superAdminUserId,
    reason: reason || 'Suspended by Super Admin',
    changedAt: now,
  });

  await organization.save();
  return getOrganizationDetailsById(organization._id);
};

export const reactivateOrganization = async (organizationId, superAdminUserId, reason = null) => {
  const organization = await Organization.findById(organizationId);
  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  assertValidTransition(organization, ORGANIZATION_STATUSES.APPROVED);

  const now = new Date();
  organization.status = ORGANIZATION_STATUSES.APPROVED;
  organization.isActive = true;
  organization.reactivatedBy = superAdminUserId;
  organization.reactivatedAt = now;
  organization.suspensionReason = null;
  organization.statusHistory.push({
    status: ORGANIZATION_STATUSES.APPROVED,
    changedBy: superAdminUserId,
    reason: reason || 'Reactivated by Super Admin',
    changedAt: now,
  });

  await organization.save();
  return getOrganizationDetailsById(organization._id);
};

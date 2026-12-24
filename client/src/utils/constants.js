export const APP_NAME = 'SmartQ';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'
).replace(/\/+$/, '');

export const APP_ENV = import.meta.env.VITE_APP_ENV || import.meta.env.MODE || 'development';

export const USER_ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ORGANIZATION_ADMIN: 'organization_admin',
  STAFF: 'staff',
  SUPER_ADMIN: 'super_admin',
});

export const ROLE_LABELS = Object.freeze({
  [USER_ROLES.CUSTOMER]: 'Customer',
  [USER_ROLES.ORGANIZATION_ADMIN]: 'Organization Admin',
  [USER_ROLES.STAFF]: 'Staff',
  [USER_ROLES.SUPER_ADMIN]: 'Administrator',
});

export const ORGANIZATION_STATUS_LABELS = Object.freeze({
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
});

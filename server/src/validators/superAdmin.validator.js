import { isMongoObjectId, isNonEmptyString, validatePaginationQuery } from './common.validator.js';
import { ALL_ORGANIZATION_STATUSES } from '../utils/constants.js';

export const validateOrganizationIdParam = (params = {}) => {
  if (!isMongoObjectId(params.id)) {
    return [{ field: 'id', message: 'Invalid organization ID' }];
  }
  return [];
};

export const validateListOrganizationsQuery = (query = {}) => {
  const pagination = validatePaginationQuery(query);
  const errors = [...pagination.errors];
  const value = {
    page: pagination.value.page,
    limit: pagination.value.limit,
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '',
    status: typeof query.status === 'string' ? query.status.trim().toLowerCase() : '',
  };

  if (value.status && !ALL_ORGANIZATION_STATUSES.includes(value.status)) {
    errors.push({
      field: 'status',
      message: `status must be one of: ${ALL_ORGANIZATION_STATUSES.join(', ')}`,
    });
  }

  return { errors, value };
};

export const validateRejectOrganizationBody = (body = {}) => {
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const errors = [];

  if (!isNonEmptyString(reason) || reason.length < 5 || reason.length > 500) {
    errors.push({
      field: 'reason',
      message: 'Rejection reason is required (5–500 characters)',
    });
  }

  return { errors, value: { reason } };
};

export const validateOptionalReasonBody = (body = {}) => {
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  const errors = [];

  if (reason.length > 500) {
    errors.push({ field: 'reason', message: 'Reason cannot exceed 500 characters' });
  }

  return { errors, value: { reason: reason || null } };
};

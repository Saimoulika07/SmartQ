import { isMongoObjectId, validatePaginationQuery } from './common.validator.js';
import { ALL_QUEUE_SESSION_STATUSES } from '../utils/constants.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const makeQueueIdParam = (paramName, label) => (params = {}) => {
  if (!isMongoObjectId(params[paramName])) {
    return [{ field: paramName, message: `Invalid ${label} ID` }];
  }
  return [];
};

export const validatePublicServicesQuery = (query = {}) => {
  const pagination = validatePaginationQuery({ page: query.page, limit: query.limit || '50' });
  const errors = [...pagination.errors];
  const value = {
    page: pagination.value.page,
    limit: pagination.value.limit,
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '',
  };

  for (const field of ['organizationId', 'branchId', 'departmentId']) {
    if (query[field]) {
      if (!isMongoObjectId(query[field])) {
        errors.push({ field, message: `Invalid ${field}` });
      } else {
        value[field] = query[field];
      }
    }
  }

  return { errors, value };
};

export const validateJoinQueueBody = (body = {}) => {
  const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
  if (!isMongoObjectId(serviceId)) {
    return {
      errors: [{ field: 'serviceId', message: 'A valid serviceId is required' }],
      value: {},
    };
  }
  return { errors: [], value: { serviceId } };
};

export const validateOpenSessionBody = (body = {}) => {
  const errors = [];
  const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  if (!isMongoObjectId(serviceId)) {
    errors.push({ field: 'serviceId', message: 'A valid serviceId is required' });
  }
  if (notes.length > 300) {
    errors.push({ field: 'notes', message: 'Notes cannot exceed 300 characters' });
  }

  return { errors, value: { serviceId, notes } };
};

export const validateManageSessionsQuery = (query = {}) => {
  const errors = [];
  const value = {};

  if (query.date) {
    const date = typeof query.date === 'string' ? query.date.trim() : '';
    if (!DATE_PATTERN.test(date)) {
      errors.push({ field: 'date', message: 'date must use YYYY-MM-DD format' });
    } else {
      value.date = date;
    }
  }

  if (query.status) {
    const status = typeof query.status === 'string' ? query.status.trim().toUpperCase() : '';
    if (!ALL_QUEUE_SESSION_STATUSES.includes(status)) {
      errors.push({
        field: 'status',
        message: `status must be one of: ${ALL_QUEUE_SESSION_STATUSES.join(', ')}`,
      });
    } else {
      value.status = status;
    }
  }

  for (const field of ['branchId', 'departmentId', 'serviceId']) {
    if (query[field]) {
      if (!isMongoObjectId(query[field])) {
        errors.push({ field, message: `Invalid ${field}` });
      } else {
        value[field] = query[field];
      }
    }
  }

  return { errors, value };
};

export const validateCallNextBody = (body = {}) => {
  const counterLabel =
    typeof body?.counterLabel === 'string' ? body.counterLabel.trim() : '';
  if (counterLabel.length > 40) {
    return {
      errors: [{ field: 'counterLabel', message: 'Counter label cannot exceed 40 characters' }],
      value: {},
    };
  }
  return { errors: [], value: { counterLabel: counterLabel || null } };
};

export const validateSelectPatientBody = (body = {}) => {
  const errors = [];
  const targetType = typeof body?.targetType === 'string' ? body.targetType.trim() : '';
  const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
  const counterLabel =
    typeof body?.counterLabel === 'string' ? body.counterLabel.trim().slice(0, 40) : '';

  if (!['ticket', 'appointment'].includes(targetType)) {
    errors.push({ field: 'targetType', message: 'targetType must be ticket or appointment' });
  }
  if (!isMongoObjectId(targetId)) {
    errors.push({ field: 'targetId', message: 'A valid targetId is required' });
  }

  return {
    errors,
    value: {
      targetType,
      targetId,
      reason,
      counterLabel: counterLabel || null,
    },
  };
};

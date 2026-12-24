import { ALL_APPOINTMENT_STATUSES } from '../utils/constants.js';
import { isMongoObjectId } from './common.validator.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}$/;

export const makeAppointmentIdParam = (paramName, label) => (params = {}) => {
  if (!isMongoObjectId(params[paramName])) {
    return [{ field: paramName, message: `Invalid ${label} ID` }];
  }
  return [];
};

export const validateAvailabilityQuery = (query = {}) => {
  const errors = [];
  const value = {};
  if (query.date) {
    if (typeof query.date !== 'string' || !DATE_PATTERN.test(query.date.trim())) {
      errors.push({ field: 'date', message: 'date must be YYYY-MM-DD' });
    } else {
      value.date = query.date.trim();
    }
  }
  return { errors, value };
};

export const validateBookAppointmentBody = (body = {}) => {
  const errors = [];
  const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
  const appointmentDate =
    typeof body.appointmentDate === 'string' ? body.appointmentDate.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';

  if (!isMongoObjectId(serviceId)) {
    errors.push({ field: 'serviceId', message: 'A valid serviceId is required' });
  }
  if (!DATE_PATTERN.test(appointmentDate)) {
    errors.push({ field: 'appointmentDate', message: 'appointmentDate must be YYYY-MM-DD' });
  }
  if (!TIME_PATTERN.test(startTime)) {
    errors.push({ field: 'startTime', message: 'startTime must be HH:MM' });
  }

  return {
    errors,
    value: { serviceId, appointmentDate, startTime, notes },
  };
};

export const validateMyAppointmentsQuery = (query = {}) => {
  const scope = ['all', 'upcoming', 'past'].includes(query.scope) ? query.scope : 'all';
  return { errors: [], value: { scope } };
};

export const validateCancelAppointmentBody = (body = {}) => {
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
  return { errors: [], value: { reason } };
};

export const validateStartServingAppointmentBody = (body = {}) => {
  const counterLabel =
    typeof body.counterLabel === 'string' ? body.counterLabel.trim().slice(0, 40) : '';
  return { errors: [], value: { counterLabel } };
};

export const validateManageAppointmentsQuery = (query = {}) => {
  const errors = [];
  const value = {
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '',
  };

  if (query.date) {
    if (!DATE_PATTERN.test(String(query.date).trim())) {
      errors.push({ field: 'date', message: 'date must be YYYY-MM-DD' });
    } else {
      value.date = String(query.date).trim();
    }
  }

  if (query.status) {
    const s = String(query.status).trim().toUpperCase();
    if (!ALL_APPOINTMENT_STATUSES.includes(s)) {
      errors.push({ field: 'status', message: 'Invalid appointment status filter' });
    } else {
      value.status = s;
    }
  }

  for (const field of ['serviceId', 'branchId', 'departmentId']) {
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

export const validateScheduleUpsertBody = (body = {}) => {
  const errors = [];
  const value = {};

  if (body.workingDays !== undefined) {
    if (
      !Array.isArray(body.workingDays) ||
      body.workingDays.length === 0 ||
      !body.workingDays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    ) {
      errors.push({ field: 'workingDays', message: 'workingDays must be a non-empty array of 0-6' });
    } else {
      value.workingDays = [...new Set(body.workingDays)].sort((a, b) => a - b);
    }
  }

  if (body.openTime !== undefined) {
    if (!TIME_PATTERN.test(String(body.openTime))) {
      errors.push({ field: 'openTime', message: 'openTime must be HH:MM' });
    } else {
      value.openTime = String(body.openTime);
    }
  }

  if (body.closeTime !== undefined) {
    if (!TIME_PATTERN.test(String(body.closeTime))) {
      errors.push({ field: 'closeTime', message: 'closeTime must be HH:MM' });
    } else {
      value.closeTime = String(body.closeTime);
    }
  }

  const numericBounds = [
    ['slotDurationMinutes', 5, 240],
    ['maxAppointmentsPerSlot', 1, 50],
    ['dailyCapacity', 1, 1000],
    ['adminMaxDailyCapacity', 1, 1000],
    ['advanceBookingDays', 1, 90],
    ['minBookingNoticeMinutes', 0, 1440],
    ['cancellationDeadlineMinutes', 0, 10080],
    ['checkInWindowBeforeMinutes', 5, 240],
    ['gracePeriodMinutes', 0, 120],
  ];

  for (const [field, min, max] of numericBounds) {
    if (body[field] !== undefined && body[field] !== null && body[field] !== '') {
      const n = Number(body[field]);
      if (!Number.isFinite(n) || n < min || n > max) {
        errors.push({ field, message: `${field} must be between ${min} and ${max}` });
      } else {
        value[field] = Math.floor(n);
      }
    }
  }

  if (body.adminMaxDailyCapacity === null) {
    value.adminMaxDailyCapacity = null;
  }

  if (body.releaseCapacityOnNoShow !== undefined) {
    value.releaseCapacityOnNoShow = Boolean(body.releaseCapacityOnNoShow);
  }
  if (body.isAcceptingAppointments !== undefined) {
    value.isAcceptingAppointments = Boolean(body.isAcceptingAppointments);
  }

  if (body.blockedDates !== undefined) {
    if (
      !Array.isArray(body.blockedDates) ||
      !body.blockedDates.every((d) => typeof d === 'string' && DATE_PATTERN.test(d))
    ) {
      errors.push({ field: 'blockedDates', message: 'blockedDates must be YYYY-MM-DD strings' });
    } else {
      value.blockedDates = [...new Set(body.blockedDates)];
    }
  }

  return { errors, value };
};

export const validateBlockSlotBody = (body = {}) => {
  const errors = [];
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';

  if (!DATE_PATTERN.test(date)) {
    errors.push({ field: 'date', message: 'date must be YYYY-MM-DD' });
  }
  if (!TIME_PATTERN.test(startTime)) {
    errors.push({ field: 'startTime', message: 'startTime must be HH:MM' });
  }

  return { errors, value: { date, startTime, reason } };
};

export const validateOrgPolicyBody = (body = {}) => {
  const errors = [];
  const value = {};
  const numericBounds = [
    ['defaultDailyCapacity', 1, 1000],
    ['defaultSlotDurationMinutes', 5, 240],
    ['defaultMaxPerSlot', 1, 50],
    ['advanceBookingDays', 1, 90],
    ['minBookingNoticeMinutes', 0, 1440],
    ['cancellationDeadlineMinutes', 0, 10080],
    ['checkInWindowBeforeMinutes', 5, 240],
    ['gracePeriodMinutes', 0, 120],
    ['maxConsecutiveAppointmentsBeforeWalkIn', 1, 10],
  ];

  for (const [field, min, max] of numericBounds) {
    if (body[field] !== undefined) {
      const n = Number(body[field]);
      if (!Number.isFinite(n) || n < min || n > max) {
        errors.push({ field, message: `${field} must be between ${min} and ${max}` });
      } else {
        value[field] = Math.floor(n);
      }
    }
  }

  if (body.releaseCapacityOnNoShow !== undefined) {
    value.releaseCapacityOnNoShow = Boolean(body.releaseCapacityOnNoShow);
  }

  return { errors, value };
};

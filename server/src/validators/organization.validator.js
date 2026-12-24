import { isEmail, isMongoObjectId, isNonEmptyString, validatePaginationQuery } from './common.validator.js';
import { isValidPhone } from './auth.validator.js';

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,29}$/;

const parseOptionalBoolean = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return 'invalid';
};

export const makeIdParamValidator = (paramName, label = 'resource') => (params = {}) => {
  if (!isMongoObjectId(params[paramName])) {
    return [{ field: paramName, message: `Invalid ${label} ID` }];
  }
  return [];
};

export const validateStatusToggleBody = (body = {}) => {
  if (typeof body.isActive !== 'boolean') {
    return { errors: [{ field: 'isActive', message: 'isActive must be a boolean' }], value: {} };
  }
  return { errors: [], value: { isActive: body.isActive } };
};

export const validateOrgListQuery = (query = {}) => {
  const pagination = validatePaginationQuery(query);
  const errors = [...pagination.errors];
  const isActive = parseOptionalBoolean(query.isActive);

  if (isActive === 'invalid') {
    errors.push({ field: 'isActive', message: 'isActive must be true or false' });
  }

  const value = {
    page: pagination.value.page,
    limit: pagination.value.limit,
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '',
    ...(typeof isActive === 'boolean' ? { isActive } : {}),
  };

  if (query.branchId) {
    if (!isMongoObjectId(query.branchId)) {
      errors.push({ field: 'branchId', message: 'Invalid branchId filter' });
    } else {
      value.branchId = query.branchId;
    }
  }

  if (query.departmentId) {
    if (!isMongoObjectId(query.departmentId)) {
      errors.push({ field: 'departmentId', message: 'Invalid departmentId filter' });
    } else {
      value.departmentId = query.departmentId;
    }
  }

  return { errors, value };
};

/* ---------- Branch Validators ---------- */

export const validateBranchBody = (isUpdate = false) => (body = {}) => {
  const errors = [];
  const value = {};
  const check = (field) => !isUpdate || Object.prototype.hasOwnProperty.call(body, field);

  if (check('name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isNonEmptyString(name) || name.length < 2 || name.length > 120) {
      errors.push({ field: 'name', message: 'Branch name must be 2–120 characters' });
    } else value.name = name;
  }

  if (check('branchCode')) {
    const code = typeof body.branchCode === 'string' ? body.branchCode.trim().toUpperCase() : '';
    if (!CODE_PATTERN.test(code)) {
      errors.push({
        field: 'branchCode',
        message: 'Branch code must be 2–30 chars (letters, numbers, -, _)',
      });
    } else value.branchCode = code;
  }

  if (check('address')) {
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    if (!isNonEmptyString(address) || address.length < 3 || address.length > 250) {
      errors.push({ field: 'address', message: 'Address must be 3–250 characters' });
    } else value.address = address;
  }

  if (check('city')) {
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    if (!isNonEmptyString(city) || city.length < 2 || city.length > 80) {
      errors.push({ field: 'city', message: 'City must be 2–80 characters' });
    } else value.city = city;
  }

  if (check('state')) {
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    if (!isNonEmptyString(state) || state.length < 2 || state.length > 80) {
      errors.push({ field: 'state', message: 'State must be 2–80 characters' });
    } else value.state = state;
  }

  if (check('pincode')) {
    const pincode = typeof body.pincode === 'string' ? body.pincode.trim() : '';
    if (!isNonEmptyString(pincode) || pincode.length < 3 || pincode.length > 20) {
      errors.push({ field: 'pincode', message: 'Pincode must be 3–20 characters' });
    } else value.pincode = pincode;
  }

  if (check('country')) {
    const raw = typeof body.country === 'string' ? body.country.trim() : '';
    const country = raw || (!isUpdate ? 'India' : '');
    if (!isNonEmptyString(country) || country.length < 2 || country.length > 80) {
      errors.push({ field: 'country', message: 'Country must be 2–80 characters' });
    } else value.country = country;
  }

  if (check('phone')) {
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!isValidPhone(phone)) {
      errors.push({ field: 'phone', message: 'Please provide a valid phone number' });
    } else value.phone = phone;
  }

  if (check('email')) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!isEmail(email)) {
      errors.push({ field: 'email', message: 'Please provide a valid email address' });
    } else value.email = email;
  }

  if (isUpdate && Object.keys(value).length === 0 && errors.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one branch field to update' });
  }

  return { errors, value };
};

/* ---------- Department Validators ---------- */

export const validateDepartmentBody = (isUpdate = false) => (body = {}) => {
  const errors = [];
  const value = {};
  const check = (field) => !isUpdate || Object.prototype.hasOwnProperty.call(body, field);

  if (check('branch')) {
    const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
    if (!isMongoObjectId(branch)) {
      errors.push({ field: 'branch', message: 'A valid branch ID is required' });
    } else value.branch = branch;
  }

  if (check('name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isNonEmptyString(name) || name.length < 2 || name.length > 120) {
      errors.push({ field: 'name', message: 'Department name must be 2–120 characters' });
    } else value.name = name;
  }

  if (check('departmentCode')) {
    const code = typeof body.departmentCode === 'string' ? body.departmentCode.trim().toUpperCase() : '';
    if (!CODE_PATTERN.test(code)) {
      errors.push({
        field: 'departmentCode',
        message: 'Department code must be 2–30 chars (letters, numbers, -, _)',
      });
    } else value.departmentCode = code;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'description')) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > 500) {
      errors.push({ field: 'description', message: 'Description cannot exceed 500 characters' });
    } else value.description = description;
  }

  if (isUpdate && Object.keys(value).length === 0 && errors.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one department field to update' });
  }

  return { errors, value };
};

/* ---------- Service Validators ---------- */

export const validateServiceBody = (isUpdate = false) => (body = {}) => {
  const errors = [];
  const value = {};
  const check = (field) => !isUpdate || Object.prototype.hasOwnProperty.call(body, field);

  if (check('branch')) {
    const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
    if (!isMongoObjectId(branch)) {
      errors.push({ field: 'branch', message: 'A valid branch ID is required' });
    } else value.branch = branch;
  }

  if (check('department')) {
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    if (!isMongoObjectId(department)) {
      errors.push({ field: 'department', message: 'A valid department ID is required' });
    } else value.department = department;
  }

  if (check('name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isNonEmptyString(name) || name.length < 2 || name.length > 120) {
      errors.push({ field: 'name', message: 'Service name must be 2–120 characters' });
    } else value.name = name;
  }

  if (check('serviceCode')) {
    const code = typeof body.serviceCode === 'string' ? body.serviceCode.trim().toUpperCase() : '';
    if (!CODE_PATTERN.test(code)) {
      errors.push({
        field: 'serviceCode',
        message: 'Service code must be 2–30 chars (letters, numbers, -, _)',
      });
    } else value.serviceCode = code;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'description')) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > 500) {
      errors.push({ field: 'description', message: 'Description cannot exceed 500 characters' });
    } else value.description = description;
  }

  if (check('estimatedDuration')) {
    const duration = Number(body.estimatedDuration);
    if (!Number.isFinite(duration) || !Number.isInteger(duration) || duration < 1 || duration > 480) {
      errors.push({
        field: 'estimatedDuration',
        message: 'Estimated duration must be a whole number between 1 and 480 minutes',
      });
    } else value.estimatedDuration = duration;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'bufferTime')) {
    const rawBuffer = body.bufferTime === '' || body.bufferTime === null ? 0 : Number(body.bufferTime);
    if (!Number.isFinite(rawBuffer) || !Number.isInteger(rawBuffer) || rawBuffer < 0 || rawBuffer > 120) {
      errors.push({
        field: 'bufferTime',
        message: 'Buffer time must be a whole number between 0 and 120 minutes',
      });
    } else value.bufferTime = rawBuffer;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'price')) {
    if (body.price === '' || body.price === null || body.price === undefined) {
      value.price = null;
    } else {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) {
        errors.push({ field: 'price', message: 'Price must be a non-negative number' });
      } else value.price = Math.round(price * 100) / 100;
    }
  }

  if (isUpdate && Object.keys(value).length === 0 && errors.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one service field to update' });
  }

  return { errors, value };
};

/* ---------- Staff Validators ---------- */

const validateObjectIdArray = (raw, field, errors) => {
  if (!Array.isArray(raw)) {
    errors.push({ field, message: `${field} must be an array of IDs` });
    return [];
  }
  const unique = [...new Set(raw.map((item) => (typeof item === 'string' ? item.trim() : '')))];
  for (const id of unique) {
    if (!isMongoObjectId(id)) {
      errors.push({ field, message: `Invalid ID in ${field}` });
      return [];
    }
  }
  return unique;
};

export const validateCreateStaffBody = (body = {}) => {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

  if (!isNonEmptyString(name) || name.length < 2 || name.length > 100) {
    errors.push({ field: 'name', message: 'Staff name must be 2–100 characters' });
  }
  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
  }
  if (!isValidPhone(phone)) {
    errors.push({ field: 'phone', message: 'Please provide a valid phone number' });
  }

  const assignedBranches =
    body.assignedBranches !== undefined
      ? validateObjectIdArray(body.assignedBranches, 'assignedBranches', errors)
      : [];

  const assignedDepartments =
    body.assignedDepartments !== undefined
      ? validateObjectIdArray(body.assignedDepartments, 'assignedDepartments', errors)
      : [];

  if (assignedBranches.length === 0) {
    errors.push({
      field: 'assignedBranches',
      message: 'Assign the staff member to at least one branch',
    });
  }

  return {
    errors,
    value: {
      name,
      email,
      phone,
      assignedBranches,
      assignedDepartments,
    },
  };
};

export const validateUpdateStaffBody = (body = {}) => {
  const errors = [];
  const value = {};

  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isNonEmptyString(name) || name.length < 2 || name.length > 100) {
      errors.push({ field: 'name', message: 'Staff name must be 2–100 characters' });
    } else value.name = name;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!isValidPhone(phone)) {
      errors.push({ field: 'phone', message: 'Please provide a valid phone number' });
    } else value.phone = phone;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'assignedBranches')) {
    const branches = validateObjectIdArray(body.assignedBranches, 'assignedBranches', errors);
    if (branches.length === 0) {
      errors.push({
        field: 'assignedBranches',
        message: 'Staff must remain assigned to at least one branch',
      });
    } else {
      value.assignedBranches = branches;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'assignedDepartments')) {
    value.assignedDepartments = validateObjectIdArray(
      body.assignedDepartments,
      'assignedDepartments',
      errors
    );
  }

  if (Object.keys(value).length === 0 && errors.length === 0) {
    errors.push({ field: 'body', message: 'Provide at least one staff field to update' });
  }

  return { errors, value };
};

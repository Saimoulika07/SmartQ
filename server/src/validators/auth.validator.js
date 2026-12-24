import { isEmail, isNonEmptyString } from './common.validator.js';
import {
  ALL_USER_ROLES,
  PUBLIC_REGISTRATION_ROLES,
  USER_ROLES,
} from '../utils/constants.js';

const PHONE_PATTERN = /^[+]?[\d\s\-()]{7,20}$/;
const STRONG_PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,128}$/;

export const isValidPhone = (value) =>
  typeof value === 'string' && PHONE_PATTERN.test(value.trim());

export const isStrongPassword = (value) =>
  typeof value === 'string' && STRONG_PASSWORD_PATTERN.test(value);

export const validateRegisterBody = (body = {}) => {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
  const requestedRole =
    typeof body.role === 'string' && body.role.trim() !== ''
      ? body.role.trim().toLowerCase()
      : USER_ROLES.CUSTOMER;
  const organizationName =
    typeof body.organizationName === 'string' ? body.organizationName.trim() : '';

  if (!isNonEmptyString(name) || name.length < 2 || name.length > 100) {
    errors.push({ field: 'name', message: 'Full name must be between 2 and 100 characters' });
  }

  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
  }

  if (!isValidPhone(phone)) {
    errors.push({ field: 'phone', message: 'Please provide a valid phone number (7–20 digits)' });
  }

  if (!isStrongPassword(password)) {
    errors.push({
      field: 'password',
      message:
        'Password must be at least 8 characters and include uppercase, lowercase, and a number',
    });
  }

  if (confirmPassword !== password) {
    errors.push({ field: 'confirmPassword', message: 'Passwords do not match' });
  }

  // Note: restricted roles (staff, super_admin) are explicitly blocked with 403 in the controller/service.
  if (
    !PUBLIC_REGISTRATION_ROLES.includes(requestedRole) &&
    !ALL_USER_ROLES.includes(requestedRole)
  ) {
    errors.push({
      field: 'role',
      message: 'Role must be either customer or organization_admin',
    });
  }

  if (requestedRole === USER_ROLES.ORGANIZATION_ADMIN) {
    if (!isNonEmptyString(organizationName) || organizationName.length < 2 || organizationName.length > 150) {
      errors.push({
        field: 'organizationName',
        message: 'Organization name must be between 2 and 150 characters',
      });
    }
  }

  return {
    errors,
    value: {
      name,
      email,
      phone,
      password,
      confirmPassword,
      role: requestedRole,
      organizationName,
    },
  };
};

export const validateLoginBody = (body = {}) => {
  const errors = [];
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Please provide a valid email address' });
  }

  if (!isNonEmptyString(password)) {
    errors.push({ field: 'password', message: 'Password is required' });
  }

  return {
    errors,
    value: { email, password },
  };
};

export const validateUpdateProfileBody = (body = {}) => {
  const errors = [];
  const value = {};

  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isNonEmptyString(name) || name.length < 2 || name.length > 100) {
      errors.push({ field: 'name', message: 'Full name must be between 2 and 100 characters' });
    } else {
      value.name = name;
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!isValidPhone(phone)) {
      errors.push({ field: 'phone', message: 'Please provide a valid phone number (7–20 digits)' });
    } else {
      value.phone = phone;
    }
  }

  if (Object.keys(value).length === 0 && errors.length === 0) {
    errors.push({
      field: 'body',
      message: 'Provide at least one updatable field (name or phone)',
    });
  }

  return { errors, value };
};

export const validateChangePasswordBody = (body = {}) => {
  const errors = [];
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmNewPassword =
    typeof body.confirmNewPassword === 'string' ? body.confirmNewPassword : '';

  if (!isNonEmptyString(currentPassword)) {
    errors.push({ field: 'currentPassword', message: 'Current password is required' });
  }

  if (!isStrongPassword(newPassword)) {
    errors.push({
      field: 'newPassword',
      message:
        'New password must be at least 8 characters and include uppercase, lowercase, and a number',
    });
  }

  if (newPassword && currentPassword && newPassword === currentPassword) {
    errors.push({
      field: 'newPassword',
      message: 'New password must be different from your current password',
    });
  }

  if (confirmNewPassword !== newPassword) {
    errors.push({ field: 'confirmNewPassword', message: 'New passwords do not match' });
  }

  return {
    errors,
    value: { currentPassword, newPassword, confirmNewPassword },
  };
};

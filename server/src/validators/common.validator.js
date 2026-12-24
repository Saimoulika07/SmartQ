import mongoose from 'mongoose';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

export const isEmail = (value) => typeof value === 'string' && EMAIL_PATTERN.test(value.trim());

export const isMongoObjectId = (value) =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

export const validatePaginationQuery = (query = {}) => {
  const errors = [];
  const pageRaw = query.page ?? '1';
  const limitRaw = query.limit ?? '20';

  const page = Number.parseInt(pageRaw, 10);
  const limit = Number.parseInt(limitRaw, 10);

  if (Number.isNaN(page) || page < 1) {
    errors.push({ field: 'page', message: 'page must be a positive integer' });
  }

  if (Number.isNaN(limit) || limit < 1 || limit > 100) {
    errors.push({ field: 'limit', message: 'limit must be an integer between 1 and 100' });
  }

  return {
    errors,
    value: {
      ...query,
      page: Number.isNaN(page) ? 1 : page,
      limit: Number.isNaN(limit) ? 20 : limit,
    },
  };
};

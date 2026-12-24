import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

const normalizeError = (error) => {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return ApiError.badRequest('Malformed JSON request body', null, 'INVALID_JSON');
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((err) => ({
      field: err.path,
      message: err.message,
    }));
    return ApiError.badRequest('Database validation failed', details, 'MONGOOSE_VALIDATION_ERROR');
  }

  if (error instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(
      `Invalid value for field '${error.path}'`,
      [{ field: error.path, message: `Invalid ${error.kind}` }],
      'INVALID_IDENTIFIER'
    );
  }

  if (error?.name === 'TokenExpiredError') {
    return ApiError.unauthorized('Token has expired', 'TOKEN_EXPIRED');
  }

  if (error?.name === 'JsonWebTokenError') {
    return ApiError.unauthorized('Invalid token', 'INVALID_TOKEN');
  }

  if (error?.code === 11000) {
    const fields = Object.keys(error.keyPattern || {});
    return ApiError.conflict(
      fields.length ? `Duplicate value for: ${fields.join(', ')}` : 'Duplicate resource',
      'DUPLICATE_KEY'
    );
  }

  return ApiError.internal(
    env.isProduction ? 'An unexpected error occurred' : error.message || 'Internal server error'
  );
};

export const errorHandler = (err, req, res, _next) => {
  const apiError = normalizeError(err);

  if (apiError.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${apiError.statusCode} ${apiError.message}`, {
      code: apiError.code,
      ...(env.isProduction ? {} : { stack: err.stack }),
    });
  }

  const payload = {
    success: false,
    message: apiError.message,
    error: {
      code: apiError.code,
      ...(apiError.details ? { details: apiError.details } : {}),
      ...(!env.isProduction && err.stack ? { stack: err.stack } : {}),
    },
    timestamp: new Date().toISOString(),
  };

  res.status(apiError.statusCode).json(payload);
};

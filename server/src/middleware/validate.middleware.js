import { ApiError } from '../utils/ApiError.js';

/**
 * Reusable request validation middleware.
 *
 * Accepts validator functions keyed by request segment (`body`, `query`, `params`).
 * Each validator receives `(value, req)` and should return either:
 *   - `{ errors: Array<{ field: string, message: string }>, value?: any }`
 *   - or an array of error objects `Array<{ field: string, message: string }>`
 */
export const validateRequest = (validators = {}) => (req, _res, next) => {
  const errors = [];

  for (const segment of ['body', 'query', 'params']) {
    const validator = validators[segment];
    if (typeof validator !== 'function') continue;

    const result = validator(req[segment], req);
    if (!result) continue;

    if (Array.isArray(result)) {
      for (const item of result) {
        errors.push({ location: segment, ...item });
      }
      continue;
    }

    if (Array.isArray(result.errors) && result.errors.length > 0) {
      for (const item of result.errors) {
        errors.push({ location: segment, ...item });
      }
    }

    if (Object.prototype.hasOwnProperty.call(result, 'value')) {
      if (segment === 'query') {
        // Express 5 defines req.query as a read-only getter on the prototype.
        Object.defineProperty(req, 'query', {
          value: result.value,
          writable: true,
          configurable: true,
          enumerable: true,
        });
      } else {
        req[segment] = result.value;
      }
    }
  }

  if (errors.length > 0) {
    return next(ApiError.badRequest('Request validation failed', errors, 'VALIDATION_ERROR'));
  }

  return next();
};

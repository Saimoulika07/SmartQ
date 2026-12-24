import { ApiError } from '../utils/ApiError.js';

const MAX_TRACKED_KEYS = 10000;

/**
 * Lightweight sliding-window in-memory rate limiter for auth endpoints.
 * Suitable for single-instance deployments; swap store for Redis in multi-instance production.
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  maxRequests = 15,
  message = 'Too many requests. Please try again later.',
  keyPrefix = 'global',
} = {}) => {
  const hits = new Map();

  const pruneExpired = (now) => {
    if (hits.size < MAX_TRACKED_KEYS) return;
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  };

  return (req, res, next) => {
    const now = Date.now();
    pruneExpired(now);

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;
    const existing = hits.get(key);

    if (!existing || existing.resetAt <= now) {
      const entry = { count: 1, resetAt: now + windowMs };
      hits.set(key, entry);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - 1)));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));
      return next();
    }

    existing.count += 1;
    const remaining = Math.max(0, maxRequests - existing.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));

    if (existing.count > maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return next(new ApiError(429, message, 'RATE_LIMIT_EXCEEDED', { retryAfterSeconds }));
    }

    return next();
  };
};

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const DURATION_UNITS_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export const parseDurationToMs = (value, fallbackMs) => {
  if (typeof value !== 'string') return fallbackMs;
  const match = value.trim().match(/^(\d+)\s*([smhd])$/i);
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  return amount * (DURATION_UNITS_MS[unit] || 1000);
};

const assertJwtConfig = () => {
  if (!env.jwtAccessSecret || !env.jwtRefreshSecret) {
    throw ApiError.internal(
      'JWT secrets are not configured. Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET in server/.env.',
      'AUTH_CONFIG_ERROR'
    );
  }
  if (env.jwtAccessSecret === env.jwtRefreshSecret) {
    throw ApiError.internal(
      'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct values.',
      'AUTH_CONFIG_ERROR'
    );
  }
};

export const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

export const generateTokenFamily = () => crypto.randomUUID();

export const signAccessToken = (user) => {
  assertJwtConfig();
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: 'access',
    },
    env.jwtAccessSecret,
    {
      expiresIn: env.jwtAccessExpiresIn,
      issuer: 'smartq-api',
      audience: 'smartq-client',
    }
  );
};

export const signRefreshToken = (user, family) => {
  assertJwtConfig();
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      sub: user._id.toString(),
      jti,
      family,
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    {
      expiresIn: env.jwtRefreshExpiresIn,
      issuer: 'smartq-api',
      audience: 'smartq-client',
    }
  );

  const expiresInMs = parseDurationToMs(env.jwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000);
  const expiresAt = new Date(Date.now() + expiresInMs);

  return { token, jti, family, expiresAt };
};

export const verifyAccessToken = (token) => {
  assertJwtConfig();
  const decoded = jwt.verify(token, env.jwtAccessSecret, {
    issuer: 'smartq-api',
    audience: 'smartq-client',
  });
  if (decoded?.type !== 'access' || !decoded?.sub) {
    throw ApiError.unauthorized('Invalid access token', 'INVALID_TOKEN');
  }
  return decoded;
};

export const verifyRefreshToken = (token) => {
  assertJwtConfig();
  const decoded = jwt.verify(token, env.jwtRefreshSecret, {
    issuer: 'smartq-api',
    audience: 'smartq-client',
  });
  if (decoded?.type !== 'refresh' || !decoded?.sub || !decoded?.family) {
    throw ApiError.unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }
  return decoded;
};

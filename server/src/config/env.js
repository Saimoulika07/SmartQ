import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve server/.env reliably regardless of the caller's working directory.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseAllowedOrigins = (rawOrigins) => {
  if (!rawOrigins || typeof rawOrigins !== 'string') {
    return ['http://localhost:5173'];
  }

  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const parseBoolean = (value, fallback = false) => {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  return ['true', '1', 'yes'].includes(value.trim().toLowerCase());
};

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const parsedPort = Number.parseInt(process.env.PORT || '5000', 10);

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isDevelopment: nodeEnv === 'development',
  port: Number.isNaN(parsedPort) ? 5000 : parsedPort,
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').trim(),
  allowedOrigins: parseAllowedOrigins(
    process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173'
  ),
  requestBodyLimit: process.env.REQUEST_BODY_LIMIT || '1mb',

  // JWT configuration (secrets must come from environment; no hardcoded fallbacks)
  jwtAccessSecret: (process.env.JWT_ACCESS_SECRET || '').trim(),
  jwtRefreshSecret: (process.env.JWT_REFRESH_SECRET || '').trim(),
  jwtAccessExpiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m').trim(),
  jwtRefreshExpiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || '7d').trim(),

  // Refresh-token cookie settings
  refreshCookieName: (process.env.REFRESH_COOKIE_NAME || 'smartq_refresh_token').trim(),
  cookieSameSite: (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase(),
  cookieSecure: isProduction ? true : parseBoolean(process.env.COOKIE_SECURE, false),
  cookieDomain: (process.env.COOKIE_DOMAIN || '').trim() || undefined,

  // Super Admin seed settings (used only by seed script)
  superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || '').trim(),
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || '',
  superAdminName: (process.env.SUPER_ADMIN_NAME || 'SmartQ Super Admin').trim(),

  // Email / SMTP configuration (optional in dev; missing credentials never crash startup)
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587,
  smtpSecure: parseBoolean(process.env.SMTP_SECURE, false),
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: (process.env.EMAIL_FROM || '').trim(),
  emailMaxRetries: Number.parseInt(process.env.EMAIL_MAX_RETRIES || '4', 10) || 4,
  emailRetryBaseMs: Number.parseInt(process.env.EMAIL_RETRY_BASE_MS || '15000', 10) || 15000,
  emailRetryMaxMs: Number.parseInt(process.env.EMAIL_RETRY_MAX_MS || '600000', 10) || 600000,
  emailWorkerIntervalMs: Number.parseInt(process.env.EMAIL_WORKER_INTERVAL_MS || '10000', 10) || 10000,
});

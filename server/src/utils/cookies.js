import { env } from '../config/env.js';
import { parseDurationToMs } from './tokens.js';

export const parseCookies = (cookieHeader) => {
  const cookies = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const separatorIndex = pair.indexOf('=');
    if (separatorIndex === -1) continue;
    const key = pair.slice(0, separatorIndex).trim();
    const rawValue = pair.slice(separatorIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }

  return cookies;
};

const buildBaseCookieOptions = () => {
  const sameSite = ['strict', 'lax', 'none'].includes(env.cookieSameSite)
    ? env.cookieSameSite
    : 'lax';

  const options = {
    httpOnly: true,
    secure: sameSite === 'none' ? true : env.cookieSecure,
    sameSite,
    path: `${env.apiPrefix}/auth`,
  };

  if (env.cookieDomain) {
    options.domain = env.cookieDomain;
  }

  return options;
};

export const setRefreshTokenCookie = (res, token) => {
  const maxAge = parseDurationToMs(env.jwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000);
  res.cookie(env.refreshCookieName, token, {
    ...buildBaseCookieOptions(),
    maxAge,
  });
};

export const clearRefreshTokenCookie = (res) => {
  res.clearCookie(env.refreshCookieName, buildBaseCookieOptions());
};

export const getRefreshTokenFromRequest = (req) => {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[env.refreshCookieName] || null;
};

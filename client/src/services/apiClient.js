import { API_BASE_URL } from '../utils/constants.js';

// Access token lives strictly in memory (never localStorage or sessionStorage).
let inMemoryAccessToken = null;
let refreshHandler = null;
let inFlightRefresh = null;

export const setAccessToken = (token) => {
  inMemoryAccessToken = token || null;
};

export const getAccessToken = () => inMemoryAccessToken;

export const clearAccessToken = () => {
  inMemoryAccessToken = null;
};

export const registerRefreshHandler = (handler) => {
  refreshHandler = typeof handler === 'function' ? handler : null;
};

export class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const buildUrl = (path, params) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);

  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
};

const parseResponseBody = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  const text = await response.text();
  return text ? { message: text } : null;
};

const runSharedRefresh = async () => {
  if (!refreshHandler) return null;
  if (!inFlightRefresh) {
    inFlightRefresh = Promise.resolve()
      .then(() => refreshHandler())
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
};

async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    params,
    headers = {},
    signal,
    credentials = 'include',
    skipAuthRetry = false,
  } = options;

  const isJsonBody = body !== undefined && body !== null && !(body instanceof FormData);

  const requestHeaders = {
    Accept: 'application/json',
    ...(isJsonBody ? { 'Content-Type': 'application/json' } : {}),
    ...(inMemoryAccessToken && !headers.Authorization
      ? { Authorization: `Bearer ${inMemoryAccessToken}` }
      : {}),
    ...headers,
  };

  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers: requestHeaders,
      body: isJsonBody ? JSON.stringify(body) : body,
      signal,
      credentials,
      cache: method === 'GET' ? 'no-store' : 'default',
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    throw new ApiClientError('Unable to reach the SmartQ server. Verify the backend is running.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  const payload = await parseResponseBody(response);

  // Attempt one transparent token refresh when an access token expires.
  const canRetryWithRefresh =
    !skipAuthRetry &&
    response.status === 401 &&
    payload?.error?.code === 'TOKEN_EXPIRED' &&
    refreshHandler &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/login');

  if (canRetryWithRefresh) {
    const newToken = await runSharedRefresh();
    if (newToken) {
      return request(path, {
        ...options,
        skipAuthRetry: true,
        headers: {
          ...headers,
          Authorization: `Bearer ${newToken}`,
        },
      });
    }
  }

  if (!response.ok) {
    throw new ApiClientError(payload?.message || `Request failed with status ${response.status}`, {
      status: response.status,
      code: payload?.error?.code || 'API_ERROR',
      details: payload?.error?.details || null,
    });
  }

  return payload;
}

export const apiClient = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
};

import { apiClient, clearAccessToken, setAccessToken } from './apiClient.js';

// Deduplicate simultaneous refresh calls (e.g., React StrictMode double effect mount).
let pendingRefreshPromise = null;

export const authService = {
  async register(payload) {
    const response = await apiClient.post('/auth/register', payload, { skipAuthRetry: true });
    if (response?.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    return response.data;
  },

  async login(credentials) {
    const response = await apiClient.post('/auth/login', credentials, { skipAuthRetry: true });
    if (response?.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    return response.data;
  },

  refresh() {
    if (!pendingRefreshPromise) {
      pendingRefreshPromise = apiClient
        .post('/auth/refresh', undefined, { skipAuthRetry: true })
        .then((response) => {
          const token = response?.data?.accessToken || null;
          setAccessToken(token);
          return response.data;
        })
        .catch((error) => {
          clearAccessToken();
          throw error;
        })
        .finally(() => {
          pendingRefreshPromise = null;
        });
    }
    return pendingRefreshPromise;
  },

  async logout() {
    try {
      await apiClient.post('/auth/logout', undefined, { skipAuthRetry: true });
    } finally {
      clearAccessToken();
    }
  },

  async getMe() {
    const response = await apiClient.get('/auth/me');
    return response.data.user;
  },

  async updateProfile(payload) {
    const response = await apiClient.patch('/auth/profile', payload);
    return response.data.user;
  },

  async verifyEmail(token) {
    const response = await apiClient.post(
      '/auth/verify-email',
      { token },
      { skipAuthRetry: true }
    );
    return response.data;
  },

  async resendVerification(email) {
    const response = await apiClient.post(
      '/auth/resend-verification',
      { email },
      { skipAuthRetry: true }
    );
    return response;
  },

  async changePassword(payload) {
    const response = await apiClient.patch('/auth/change-password', payload);
    if (response?.data?.accessToken) {
      setAccessToken(response.data.accessToken);
    }
    return response.data;
  },
};

import { apiClient } from './apiClient.js';

export const superAdminService = {
  async getDashboard() {
    const res = await apiClient.get('/super-admin/dashboard');
    return res.data;
  },

  async listOrganizations(params = {}) {
    const res = await apiClient.get('/super-admin/organizations', { params });
    return res.data;
  },

  async getOrganization(id) {
    const res = await apiClient.get(`/super-admin/organizations/${id}`);
    return res.data;
  },

  async approveOrganization(id, reason = '') {
    const res = await apiClient.patch(`/super-admin/organizations/${id}/approve`, { reason });
    return res.data;
  },

  async rejectOrganization(id, reason) {
    const res = await apiClient.patch(`/super-admin/organizations/${id}/reject`, { reason });
    return res.data;
  },

  async suspendOrganization(id, reason = '') {
    const res = await apiClient.patch(`/super-admin/organizations/${id}/suspend`, { reason });
    return res.data;
  },

  async reactivateOrganization(id, reason = '') {
    const res = await apiClient.patch(`/super-admin/organizations/${id}/reactivate`, { reason });
    return res.data;
  },
};

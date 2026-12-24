import { apiClient } from './apiClient.js';

export const organizationService = {
  async getOwnOrganization() {
    const res = await apiClient.get('/organization/me');
    return res.data.organization;
  },

  async getDashboard() {
    const res = await apiClient.get('/organization/dashboard');
    return res.data;
  },

  /* Branches */
  async listBranches(params = {}) {
    const res = await apiClient.get('/organization/branches', { params });
    return res.data;
  },
  async getBranch(branchId) {
    const res = await apiClient.get(`/organization/branches/${branchId}`);
    return res.data;
  },
  async createBranch(payload) {
    const res = await apiClient.post('/organization/branches', payload);
    return res.data.branch;
  },
  async updateBranch(branchId, payload) {
    const res = await apiClient.patch(`/organization/branches/${branchId}`, payload);
    return res.data.branch;
  },
  async setBranchStatus(branchId, isActive) {
    const res = await apiClient.patch(`/organization/branches/${branchId}/status`, { isActive });
    return res.data.branch;
  },

  /* Departments */
  async listDepartments(params = {}) {
    const res = await apiClient.get('/organization/departments', { params });
    return res.data;
  },
  async createDepartment(payload) {
    const res = await apiClient.post('/organization/departments', payload);
    return res.data.department;
  },
  async updateDepartment(departmentId, payload) {
    const res = await apiClient.patch(`/organization/departments/${departmentId}`, payload);
    return res.data.department;
  },
  async setDepartmentStatus(departmentId, isActive) {
    const res = await apiClient.patch(`/organization/departments/${departmentId}/status`, {
      isActive,
    });
    return res.data.department;
  },

  /* Services */
  async listServices(params = {}) {
    const res = await apiClient.get('/organization/services', { params });
    return res.data;
  },
  async createService(payload) {
    const res = await apiClient.post('/organization/services', payload);
    return res.data.service;
  },
  async updateService(serviceId, payload) {
    const res = await apiClient.patch(`/organization/services/${serviceId}`, payload);
    return res.data.service;
  },
  async setServiceStatus(serviceId, isActive) {
    const res = await apiClient.patch(`/organization/services/${serviceId}/status`, { isActive });
    return res.data.service;
  },

  /* Staff */
  async listStaff(params = {}) {
    const res = await apiClient.get('/organization/staff', { params });
    return res.data;
  },
  async getStaff(staffId) {
    const res = await apiClient.get(`/organization/staff/${staffId}`);
    return res.data.staff;
  },
  async createStaff(payload) {
    const res = await apiClient.post('/organization/staff', payload);
    return res.data;
  },
  async updateStaff(staffId, payload) {
    const res = await apiClient.patch(`/organization/staff/${staffId}`, payload);
    return res.data.staff;
  },
  async setStaffStatus(staffId, isActive) {
    const res = await apiClient.patch(`/organization/staff/${staffId}/status`, { isActive });
    return res.data.staff;
  },
};

import { apiClient } from './apiClient.js';

export const appointmentService = {
  /* Public / Customer */
  async getServiceAvailability(serviceId, date) {
    const res = await apiClient.get(`/appointments/availability/${serviceId}`, {
      params: date ? { date } : undefined,
    });
    return res.data;
  },

  async bookAppointment(payload) {
    const res = await apiClient.post('/appointments', payload);
    return res.data.appointment;
  },

  async getMyAppointments(scope = 'all') {
    const res = await apiClient.get('/appointments/my', {
      params: { scope },
    });
    return res.data.items;
  },

  async getMyAppointmentDetails(appointmentId) {
    const res = await apiClient.get(`/appointments/${appointmentId}`);
    return res.data.appointment;
  },

  async customerCheckIn(appointmentId) {
    const res = await apiClient.patch(`/appointments/${appointmentId}/check-in`);
    return res.data.appointment;
  },

  async customerCancel(appointmentId, reason = '') {
    const res = await apiClient.patch(`/appointments/${appointmentId}/cancel`, { reason });
    return res.data.appointment;
  },

  /* Staff / Organization Admin */
  async listManagedAppointments(params = {}) {
    const res = await apiClient.get('/appointments/manage', { params });
    return res.data.items;
  },

  async staffCheckIn(appointmentId) {
    const res = await apiClient.patch(`/appointments/manage/${appointmentId}/check-in`);
    return res.data.appointment;
  },

  async staffStartServing(appointmentId, counterLabel = '') {
    const res = await apiClient.patch(`/appointments/manage/${appointmentId}/start-serving`, {
      counterLabel: counterLabel || undefined,
    });
    return res.data.appointment;
  },

  async staffComplete(appointmentId) {
    const res = await apiClient.patch(`/appointments/manage/${appointmentId}/complete`);
    return res.data.appointment;
  },

  async staffMarkNoShow(appointmentId) {
    const res = await apiClient.patch(`/appointments/manage/${appointmentId}/no-show`);
    return res.data.appointment;
  },

  async staffCancel(appointmentId, reason = '') {
    const res = await apiClient.patch(`/appointments/manage/${appointmentId}/cancel`, { reason });
    return res.data.appointment;
  },

  async getServiceSchedule(serviceId) {
    const res = await apiClient.get(`/appointments/manage/schedules/${serviceId}`);
    return res.data;
  },

  async updateServiceSchedule(serviceId, payload) {
    const res = await apiClient.put(`/appointments/manage/schedules/${serviceId}`, payload);
    return res.data.schedule;
  },

  async blockServiceSlot(serviceId, payload) {
    const res = await apiClient.post(`/appointments/manage/schedules/${serviceId}/block-slot`, payload);
    return res.data.schedule;
  },

  async unblockServiceSlot(serviceId, payload) {
    const res = await apiClient.delete(`/appointments/manage/schedules/${serviceId}/block-slot`, {
      body: payload,
    });
    return res.data.schedule;
  },

  /* Organization Admin Policy & Reports */
  async getOrgPolicy() {
    const res = await apiClient.get('/appointments/admin/policy');
    return res.data;
  },

  async updateOrgPolicy(payload) {
    const res = await apiClient.patch('/appointments/admin/policy', payload);
    return res.data;
  },

  async getOrgReports(date) {
    const res = await apiClient.get('/appointments/admin/reports', {
      params: date ? { date } : undefined,
    });
    return res.data;
  },
};

import { apiClient } from './apiClient.js';

export const queueService = {
  /* Public / Customer */
  async listPublicServices(params = {}) {
    const res = await apiClient.get('/queues/services', { params });
    return res.data;
  },

  async joinQueue(serviceId) {
    const res = await apiClient.post('/queues/join', { serviceId });
    return res.data.ticket;
  },

  async getMyTickets(includeHistory = false) {
    const res = await apiClient.get('/queues/my-tickets', {
      params: includeHistory ? { includeHistory: 'true' } : undefined,
    });
    return res.data.items;
  },

  async getTicketPosition(ticketId) {
    const res = await apiClient.get(`/queues/tickets/${ticketId}/position`);
    return res.data;
  },

  async cancelTicket(ticketId) {
    const res = await apiClient.patch(`/queues/tickets/${ticketId}/cancel`);
    return res.data.ticket;
  },

  /* Staff / Organization Admin */
  async listManagedServices() {
    const res = await apiClient.get('/queues/manage/services');
    return res.data;
  },

  async listManagedSessions(params = {}) {
    const res = await apiClient.get('/queues/manage/sessions', { params });
    return res.data;
  },

  async openSession(payload) {
    const res = await apiClient.post('/queues/manage/sessions', payload);
    return res.data.session;
  },

  async getSessionDetails(sessionId) {
    const res = await apiClient.get(`/queues/manage/sessions/${sessionId}`);
    return res.data;
  },

  async pauseSession(sessionId) {
    const res = await apiClient.patch(`/queues/manage/sessions/${sessionId}/pause`);
    return res.data;
  },

  async resumeSession(sessionId) {
    const res = await apiClient.patch(`/queues/manage/sessions/${sessionId}/resume`);
    return res.data;
  },

  async closeSession(sessionId) {
    const res = await apiClient.patch(`/queues/manage/sessions/${sessionId}/close`);
    return res.data;
  },

  async reopenSession(sessionId) {
    const res = await apiClient.patch(`/queues/manage/sessions/${sessionId}/reopen`);
    return res.data;
  },

  async callNext(sessionId, counterLabel = '') {
    const res = await apiClient.post(`/queues/manage/sessions/${sessionId}/call-next`, {
      counterLabel: counterLabel || undefined,
    });
    return res.data;
  },

  async selectPatient(sessionId, payload) {
    const res = await apiClient.post(`/queues/manage/sessions/${sessionId}/select-patient`, payload);
    return res.data;
  },

  async recallTicket(ticketId) {
    const res = await apiClient.post(`/queues/manage/tickets/${ticketId}/recall`);
    return res.data;
  },

  async startServing(ticketId) {
    const res = await apiClient.patch(`/queues/manage/tickets/${ticketId}/start-serving`);
    return res.data;
  },

  async completeTicket(ticketId) {
    const res = await apiClient.patch(`/queues/manage/tickets/${ticketId}/complete`);
    return res.data;
  },

  async markNoShow(ticketId) {
    const res = await apiClient.patch(`/queues/manage/tickets/${ticketId}/no-show`);
    return res.data;
  },

  async requeueTicket(ticketId) {
    const res = await apiClient.post(`/queues/manage/tickets/${ticketId}/requeue`);
    return res.data;
  },
};

import { apiClient } from './apiClient.js';

export const checkApiHealth = (options = {}) => apiClient.get('/health', options);

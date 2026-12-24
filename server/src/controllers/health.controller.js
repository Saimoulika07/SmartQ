import { getHealthStatus } from '../services/health.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHealth = asyncHandler(async (_req, res) => {
  const health = getHealthStatus();
  return ApiResponse.ok(res, 'SmartQ API is running', health);
});

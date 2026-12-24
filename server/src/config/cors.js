import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser clients (e.g., curl, Postman, health checks) without Origin header.
    if (!origin) {
      return callback(null, true);
    }

    if (env.allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(
      ApiError.forbidden(`Origin '${origin}' is not allowed by CORS policy`, 'CORS_ORIGIN_DENIED')
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  optionsSuccessStatus: 204,
};

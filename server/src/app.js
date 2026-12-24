import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { corsOptions } from './config/cors.js';
import { requestLogger, notFoundHandler, errorHandler } from './middleware/index.js';
import apiRoutes from './routes/index.js';
import { ApiResponse } from './utils/ApiResponse.js';

export const createApp = () => {
  const app = express();

  app.disable('x-powered-by');

  // Basic security headers without introducing unnecessary dependencies.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(requestLogger);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: env.requestBodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: env.requestBodyLimit }));

  app.get('/', (_req, res) =>
    ApiResponse.ok(res, 'SmartQ API foundation is active', {
      healthEndpoint: `${env.apiPrefix}/health`,
    })
  );

  app.use(env.apiPrefix, apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

import http from 'node:http';
import { createApp } from './app.js';
import { env, connectDatabase, disconnectDatabase } from './config/index.js';
import { closeSocketServer, initSocketServer } from './realtime/socket.js';
import { startEmailWorker, stopEmailWorker } from './services/emailNotification.service.js';
import { logger } from './utils/logger.js';

const startServer = async () => {
  const app = createApp();

  await connectDatabase();

  const server = http.createServer(app);
  initSocketServer(server);
  startEmailWorker();

  server.listen(env.port, () => {
    logger.info(`SmartQ server listening on http://localhost:${env.port} (${env.nodeEnv})`);
    logger.info(`Health check available at http://localhost:${env.port}${env.apiPrefix}/health`);
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      try {
        stopEmailWorker();
        await closeSocketServer();
        await disconnectDatabase();
        logger.info('Server shutdown complete');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown', { message: error.message });
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', {
      message: reason instanceof Error ? reason.message : String(reason),
    });
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { message: error.message, stack: error.stack });
    process.exit(1);
  });
};

startServer();

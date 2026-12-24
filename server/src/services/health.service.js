import { getDatabaseStatus } from '../config/db.js';

export const getHealthStatus = () => {
  const database = getDatabaseStatus();

  return {
    service: 'SmartQ API',
    status: 'ok',
    database: {
      status: database.status,
    },
  };
};

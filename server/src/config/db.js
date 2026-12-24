import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('error', (error) => {
    logger.error('MongoDB connection error', { message: error.message });
  });
};

export const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;

  if (!env.mongoUri && readyState === 0) {
    return {
      status: 'not_configured',
      readyState,
      configured: false,
    };
  }

  return {
    status: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
    configured: Boolean(env.mongoUri),
    ...(readyState === 1
      ? {
          host: mongoose.connection.host,
          name: mongoose.connection.name,
        }
      : {}),
  };
};

export const connectDatabase = async () => {
  registerConnectionListeners();

  if (!env.mongoUri) {
    logger.warn(
      'MONGODB_URI is not configured. Starting server without a database connection. Set MONGODB_URI in server/.env to enable MongoDB.'
    );
    return { connected: false, reason: 'not_configured' };
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return { connected: true };
  } catch (error) {
    logger.error('Failed to connect to MongoDB', { message: error.message });
    return { connected: false, reason: error.message };
  }
};

export const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

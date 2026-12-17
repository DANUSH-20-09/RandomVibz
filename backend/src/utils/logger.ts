// Random Vibz Backend - Logger
import pino from 'pino';
import { config } from '../config.js';

const transport = config.NODE_ENV !== 'production'
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    }
  : undefined;

export const logger = pino({
  level: config.LOG_LEVEL,
  transport,
  base: {
    service: 'randomvibz-backend',
  },
});

export const createChildLogger = (bindings: Record<string, unknown>) => logger.child(bindings);
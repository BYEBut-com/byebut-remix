/**
 * ByeBut Backend - Request Logging Middleware
 *
 * Logs all HTTP requests with correlation IDs for tracing.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';
import crypto from 'crypto';

// Constants
const CORRELATION_ID_HEADER = 'x-correlation-id';
const USER_AGENT_HEADER = 'user-agent';
const SERVER_ERROR_THRESHOLD = 500;
const CLIENT_ERROR_THRESHOLD = 400;

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const correlationId = (req.headers[CORRELATION_ID_HEADER] as string) || crypto.randomUUID();

  req.headers[CORRELATION_ID_HEADER] = correlationId;

  logger.info('Request started', {
    correlationId,
    method: req.method,
    path: req.path,
    query: req.query,
    ip: req.ip,
    userAgent: req.headers[USER_AGENT_HEADER],
  });

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logLevel =
      res.statusCode >= SERVER_ERROR_THRESHOLD
        ? 'error'
        : res.statusCode >= CLIENT_ERROR_THRESHOLD
          ? 'warn'
          : 'info';

    logger[logLevel]('Request completed', {
      correlationId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration,
      userId: (req as any).user?.id,
      deviceId: (req as any).device?.device_id,
    });
  });

  next();
}

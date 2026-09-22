/**
 * ByeBut Backend - Error Tracking Middleware
 *
 * Logs unhandled errors with context metadata for debugging.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

// Constants
const CORRELATION_ID_HEADER = 'x-correlation-id';
const USER_AGENT_HEADER = 'user-agent';
const UNKNOWN_CORRELATION_ID = 'unknown';
const GET_METHOD = 'GET';

export function errorTracker(err: Error, req: Request, res: Response, next: NextFunction) {
  const correlationId = (req.headers[CORRELATION_ID_HEADER] as string) || UNKNOWN_CORRELATION_ID;

  logger.error('Unhandled error', {
    correlationId,
    error: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    query: req.query,
    body: req.method !== GET_METHOD ? req.body : undefined,
    userId: (req as any).user?.id,
    deviceId: (req as any).device?.device_id,
    ip: req.ip,
    userAgent: req.headers[USER_AGENT_HEADER],
  });

  next(err);
}

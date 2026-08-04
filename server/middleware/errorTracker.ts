/**
 * ByeBut Backend - Error Tracking Middleware
 *
 * Logs unhandled errors with context metadata for debugging.
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

export function errorTracker(err: Error, req: Request, res: Response, next: NextFunction) {
  const correlationId = (req.headers['x-correlation-id'] as string) || 'unknown';
  
  logger.error('Unhandled error', {
    correlationId,
    error: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    query: req.query,
    body: req.method !== 'GET' ? req.body : undefined,
    userId: (req as any).user?.id,
    deviceId: (req as any).device?.device_id,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  
  next(err);
}

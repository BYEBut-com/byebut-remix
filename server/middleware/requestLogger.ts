/**
 * ByeBut Backend - Request Logging Middleware
 *
 * Logs all HTTP requests with correlation IDs for tracing.
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';
import crypto from 'crypto';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const startTime = Date.now();
  const correlationId = (req.headers['x-correlation-id'] as string) || crypto.randomUUID();
  
  // Attach correlation ID to request headers for downstream use
  req.headers['x-correlation-id'] = correlationId;
  
  // Log request start
  logger.info('Request started', {
    correlationId,
    method: req.method,
    path: req.path,
    query: req.query,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  
  // Log request completion
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logLevel = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    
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

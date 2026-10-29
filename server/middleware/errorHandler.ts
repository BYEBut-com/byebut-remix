/**
 * ByeBut Backend - Centralized Error Handler
 *
 * Provides consistent error handling across all routes with proper
 * HTTP status codes and error responses.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import logger from '../services/logger.js';

// Constants
const DEFAULT_STATUS_CODE = 500;
const DEFAULT_ERROR_CODE = 'INTERNAL_ERROR';
const BAD_REQUEST_STATUS = 400;
const UNAUTHORIZED_STATUS = 401;
const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;
const CONFLICT_STATUS = 409;
const VALIDATION_ERROR_STATUS = 422;
const SERVICE_UNAVAILABLE_STATUS = 503;

/**
 * Custom error classes with HTTP status codes
 */
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = DEFAULT_STATUS_CODE,
    public code: string = DEFAULT_ERROR_CODE,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string = 'Bad Request', code: string = 'BAD_REQUEST', details?: unknown) {
    super(message, BAD_REQUEST_STATUS, code, details);
    this.name = 'BadRequestError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized', code: string = 'UNAUTHORIZED', details?: unknown) {
    super(message, UNAUTHORIZED_STATUS, code, details);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden', code: string = 'FORBIDDEN', details?: unknown) {
    super(message, FORBIDDEN_STATUS, code, details);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends AppError {
  constructor(
    message: string = 'Resource not found',
    code: string = 'NOT_FOUND',
    details?: unknown
  ) {
    super(message, NOT_FOUND_STATUS, code, details);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource conflict', code: string = 'CONFLICT', details?: any) {
    super(message, 409, code, details);
    this.name = 'ConflictError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed', details?: any) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class RateLimitError extends AppError {
  constructor(
    message: string = 'Rate limit exceeded',
    code: string = 'RATE_LIMIT_EXCEEDED',
    details?: any
  ) {
    super(message, 429, code, details);
    this.name = 'RateLimitError';
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message: string = 'Service unavailable',
    code: string = 'SERVICE_UNAVAILABLE',
    details?: any
  ) {
    super(message, 503, code, details);
    this.name = 'ServiceUnavailableError';
  }
}

/**
 * Error response structure
 */
interface ErrorResponse {
  error: string;
  message: string;
  code: string;
  statusCode: number;
  details?: any;
  timestamp: string;
  path?: string;
}

/**
 * Format error for response
 */
function formatError(error: Error, req?: Request): ErrorResponse {
  const isAppError = error instanceof AppError;
  const payload: ErrorResponse = {
    error: isAppError ? error.code : 'INTERNAL_ERROR',
    message: error.message,
    code: isAppError ? error.code : 'INTERNAL_ERROR',
    statusCode: isAppError ? error.statusCode : 500,
    details: isAppError ? error.details : undefined,
    timestamp: new Date().toISOString(),
  };

  if (req?.path) {
    payload.path = req.path;
  }

  return payload;
}

/**
 * Main error handler middleware
 */
export function errorHandler(error: Error, req: Request, res: Response, next: NextFunction): void {
  // Log error
  const isAppError = error instanceof AppError;
  const statusCode = isAppError ? error.statusCode : 500;

  // Log with appropriate level
  if (statusCode >= 500) {
    logger.error('Server error', error, {
      path: req.path,
      method: req.method,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  } else if (statusCode >= 400) {
    logger.warn('Client error', {
      message: error.message,
      code: isAppError ? error.code : 'UNKNOWN',
      path: req.path,
      method: req.method,
      ip: req.ip,
    });
  }

  // Format response
  const errorResponse = formatError(error, req);

  // Don't expose internal errors in production
  if (process.env.NODE_ENV === 'production' && statusCode >= 500) {
    errorResponse.message = 'An internal server error occurred';
    errorResponse.details = undefined;
  }

  res.status(statusCode).json(errorResponse);
}

/**
 * Async route wrapper to catch errors in async handlers
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.path} not found`,
    code: 'NOT_FOUND',
    statusCode: 404,
    timestamp: new Date().toISOString(),
    path: req.path,
  });
}

/**
 * Error type checker for specific error handling
 */
export function isAppError(error: Error): error is AppError {
  return error instanceof AppError;
}

export function isValidationError(error: Error): error is ValidationError {
  return error instanceof ValidationError;
}

export function isNotFoundError(error: Error): error is NotFoundError {
  return error instanceof NotFoundError;
}

export function isConflictError(error: Error): error is ConflictError {
  return error instanceof ConflictError;
}

export function isUnauthorizedError(error: Error): error is UnauthorizedError {
  return error instanceof UnauthorizedError;
}

export function isForbiddenError(error: Error): error is NotFoundError {
  return error instanceof ForbiddenError;
}

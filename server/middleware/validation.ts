/**
 * ByeBut Backend - Request/Response Validation Middleware
 *
 * Zod-based validation for all API endpoints to ensure type safety
 * and prevent invalid data from reaching business logic.
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

/**
 * Validates request body against a Zod schema
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Request body validation failed',
          details: error.issues.map(err => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      next(error);
    }
  };
}

/**
 * Validates request query parameters against a Zod schema
 */
export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = schema.parse(req.query) as unknown as typeof req.query;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Query parameter validation failed',
          details: error.issues.map(err => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      next(error);
    }
  };
}

/**
 * Validates request path parameters against a Zod schema
 */
export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = schema.parse(req.params) as unknown as typeof req.params;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Path parameter validation failed',
          details: error.issues.map(err => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      next(error);
    }
  };
}

/**
 * Sanitizes response data by removing sensitive fields
 */
export function sanitizeResponse<T>(data: T, schema: ZodSchema<T>): T {
  try {
    return schema.parse(data);
  } catch (error) {
    // Log but don't fail - return original data if sanitization fails
    console.error('[Validation] Response sanitization failed:', error);
    return data;
  }
}

/**
 * Common validation schemas
 */
import { z } from 'zod';

export const schemas = {
  // Authentication
  register: z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    displayName: z.string().min(2, 'Display name must be at least 2 characters').max(50),
  }),

  login: z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(1, 'Password is required'),
  }),

  // Organizations
  createOrganization: z.object({
    name: z.string().min(2, 'Organization name must be at least 2 characters').max(100),
    segment: z.enum(['enterprise', 'hospital', 'government', 'office', 'family']),
    taxId: z.string().optional(),
    address: z.object({
      street: z.string(),
      city: z.string(),
      country: z.string(),
      postalCode: z.string(),
    }).optional(),
  }),

  // Devices
  registerDevice: z.object({
    deviceName: z.string().min(1).max(100),
    platform: z.enum(['windows', 'macos', 'linux', 'ios', 'android']),
    deviceType: z.enum(['child', 'parent', 'shared']),
  }),

  // Payments
  createSubscription: z.object({
    payerEmail: z.string().email(),
    seats: z.number().int().min(1).max(10000),
    amountPerSeat: z.number().positive(),
    totalAmount: z.number().positive(),
    currency: z.enum(['ARS', 'BRL', 'USD', 'MXN', 'COP', 'CLP', 'PEN', 'UYU']),
    billingCycle: z.enum(['monthly', 'annual']),
    clientName: z.string().min(1).max(100),
    segment: z.enum(['enterprise', 'hospital', 'government', 'office', 'family']),
  }),

  // Webhooks
  mercadoPagoWebhook: z.object({
    id: z.string(),
    topic: z.enum(['payment', 'preapproval', 'preapproval_plan', 'merchant_order']),
    resource: z.string().url(),
  }),

  // Common
  pagination: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  }),

  deviceId: z.object({
    deviceId: z.string().uuid('Invalid device ID format'),
  }),

  organizationId: z.object({
    organizationId: z.string().uuid('Invalid organization ID format'),
  }),

  // Relay
  relaySessionParams: z.object({
    id: z.string().uuid('Invalid session ID format'),
  }),

  createRelaySession: z.object({
    device_ids: z.array(z.string().uuid()).min(2).max(2),
    expires_at: z.string().optional(),
  }),
};

export default {
  validateBody,
  validateQuery,
  validateParams,
  sanitizeResponse,
  schemas,
};
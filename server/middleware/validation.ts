/**
 * ByeBut Backend - Request/Response Validation Middleware
 *
 * Zod-based validation for all API endpoints to ensure type safety
 * and prevent invalid data from reaching business logic.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError, z } from 'zod';

// Constants
const DEFAULT_MIN_LENGTH = 1;
const DEFAULT_MAX_LENGTH = 1000;
const DEFAULT_MIN_NUMBER = 0;
const DEFAULT_MAX_NUMBER = Number.MAX_SAFE_INTEGER;

/**
 * Helper to build Zod schemas from a rules array
 * Maintains backward compatibility with the old rules API
 */
class RulesBuilder {
  private fields: Record<string, ZodSchema> = {};

  string(fieldName: string, isRequired: boolean = true, minLength?: number, maxLength?: number) {
    let base = z.string();
    if (minLength !== undefined) base = base.min(minLength);
    if (maxLength !== undefined) base = base.max(maxLength);
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  number(fieldName: string, isRequired: boolean = true, min?: number, max?: number) {
    let base = z.number();
    if (min !== undefined) base = base.min(min);
    if (max !== undefined) base = base.max(max);
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  positiveNumber(fieldName: string, isRequired: boolean = true) {
    const base = z.number().positive();
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  enum(fieldName: string, enumValues: ReadonlyArray<string>, isRequired: boolean = true) {
    const base = z.enum(enumValues as [string, ...string[]]);
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  uuid(fieldName: string, isRequired: boolean = true) {
    const base = z.string().uuid();
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  boolean(fieldName: string, isRequired: boolean = true) {
    const base = z.boolean();
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  object(fieldName: string, isRequired: boolean = true) {
    const base = z.object({}).passthrough();
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  array(fieldName: string, isRequired: boolean = true) {
    const base = z.array(z.any());
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  email(fieldName: string, isRequired: boolean = true) {
    const base = z.string().email();
    this.fields[fieldName] = isRequired ? base : base.optional();
    return this;
  }

  build() {
    return z.object(this.fields);
  }
}

export const rules = {
  string: (name: string, req?: boolean, min?: number, max?: number) =>
    new RulesBuilder().string(name, req, min, max).build(),
  number: (name: string, req?: boolean, min?: number, max?: number) =>
    new RulesBuilder().number(name, req, min, max).build(),
  positiveNumber: (name: string, req?: boolean) =>
    new RulesBuilder().positiveNumber(name, req).build(),
  enum: (name: string, values: ReadonlyArray<string>, req?: boolean) =>
    new RulesBuilder().enum(name, values, req).build(),
  uuid: (name: string, req?: boolean) => new RulesBuilder().uuid(name, req).build(),
  boolean: (name: string, req?: boolean) => new RulesBuilder().boolean(name, req).build(),
  object: (name: string, req?: boolean) => new RulesBuilder().object(name, req).build(),
  array: (name: string, req?: boolean) => new RulesBuilder().array(name, req).build(),
  email: (name: string, req?: boolean) => new RulesBuilder().email(name, req).build(),
};

/**
 * Converts an array of rules (old API) to a single Zod schema
 */
function rulesToZodSchema(rulesArray: ZodSchema[]): ZodSchema {
  const fields: Record<string, ZodSchema> = {};

  for (const rule of rulesArray) {
    if (rule instanceof z.ZodObject) {
      Object.assign(fields, rule.shape);
    }
  }

  return z.object(fields);
}

/**
 * Validates request body against a Zod schema or rules array
 */
export function validateBody<T>(schema: ZodSchema<T> | ZodSchema[]) {
  const zodSchema = Array.isArray(schema) ? rulesToZodSchema(schema) : schema;

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = zodSchema.parse(req.body);
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Request body validation failed',
          details: error.issues.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      return next(error);
    }
  };
}

/**
 * Validates request query parameters against a Zod schema or rules array
 */
export function validateQuery<T>(schema: ZodSchema<T> | ZodSchema[]) {
  const zodSchema = Array.isArray(schema) ? rulesToZodSchema(schema) : schema;

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = zodSchema.parse(req.query) as unknown as typeof req.query;
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Query parameter validation failed',
          details: error.issues.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      return next(error);
    }
  };
}

/**
 * Validates request path parameters against a Zod schema or rules array
 */
export function validateParams<T>(schema: ZodSchema<T> | ZodSchema[]) {
  const zodSchema = Array.isArray(schema) ? rulesToZodSchema(schema) : schema;

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.params = zodSchema.parse(req.params) as unknown as typeof req.params;
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Path parameter validation failed',
          details: error.issues.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }
      return next(error);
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

export const schemas = {
  // Authentication
  register: z.object({
    email: z.string().email('Invalid email format'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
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
    address: z
      .object({
        street: z.string(),
        city: z.string(),
        country: z.string(),
        postalCode: z.string(),
      })
      .optional(),
  }),

  bulkImport: z.object({
    csvContent: z
      .string()
      .min(1, 'CSV content is required')
      .max(5 * 1024 * 1024, 'CSV content too large (max 5MB)'),
    defaultRole: z.enum(['owner', 'admin', 'member', 'viewer']).optional(),
    sendInvitations: z.boolean().optional(),
    skipExisting: z.boolean().optional(),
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

/**
 * Dashboard API Validation Schemas
 * 
 * Zod schemas for request payload validation.
 * 
 * Task: 1.14 Implement input validation with Zod
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §12.2 Security Implementation
 */

import { z } from 'zod';

// ============================================
// ACCOUNT SCHEMAS
// ============================================

export const CreateAccountSchema = z.object({
  account_type: z.enum(['individual', 'family', 'enterprise', 'school', 'government']),
  account_name: z.string().min(1).max(255),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const UpdateAccountSchema = z.object({
  account_name: z.string().min(1).max(255).optional(),
  subscription_tier: z.enum(['free', 'basic', 'premium', 'enterprise']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type CreateAccountRequest = z.infer<typeof CreateAccountSchema>;
export type UpdateAccountRequest = z.infer<typeof UpdateAccountSchema>;

// ============================================
// MEMBER SCHEMAS
// ============================================

export const InviteMemberSchema = z.object({
  account_id: z.string().uuid(),
  email: z.string().email(),
  member_role: z.enum([
    'owner',
    'admin',
    'parent',
    'child',
    'employee',
    'manager',
    'teacher',
    'student',
    'staff',
    'public_user',
  ]),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const UpdateMemberSchema = z.object({
  member_role: z.enum([
    'owner',
    'admin',
    'parent',
    'child',
    'employee',
    'manager',
    'teacher',
    'student',
    'staff',
    'public_user',
  ]).optional(),
  status: z.enum(['active', 'suspended', 'pending']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type InviteMemberRequest = z.infer<typeof InviteMemberSchema>;
export type UpdateMemberRequest = z.infer<typeof UpdateMemberSchema>;

// ============================================
// ONBOARDING SCHEMAS
// ============================================

export const GenerateQRSchema = z.object({
  account_id: z.string().uuid(),
});

export const GeneratePINSchema = z.object({
  account_id: z.string().uuid(),
});

export const VerifyOnboardingSchema = z.object({
  account_id: z.string().uuid(),
  session_token: z.string().optional(),
  pin_code: z.string().regex(/^\d{6}$/).optional(),
}).refine(
  (data) => !!data.session_token || !!data.pin_code,
  { message: 'Either session_token or pin_code is required' }
);

export const RegisterDeviceSchema = z.object({
  session_token: z.string(),
  device_uuid: z.string().min(1),
  device_type: z.enum(['phone', 'tablet', 'computer', 'smart_tv', 'console']),
  device_platform: z.enum(['windows', 'macos', 'linux', 'ios', 'android', 'smart_tv']).optional(),
  device_name: z.string().max(255).optional(),
});

export type GenerateQRRequest = z.infer<typeof GenerateQRSchema>;
export type GeneratePINRequest = z.infer<typeof GeneratePINSchema>;
export type VerifyOnboardingRequest = z.infer<typeof VerifyOnboardingSchema>;
export type RegisterDeviceRequest = z.infer<typeof RegisterDeviceSchema>;

// ============================================
// DEVICE SCHEMAS
// ============================================

export const DeviceHeartbeatSchema = z.object({
  screen_time_minutes: z.number().int().min(0),
  battery_percent: z.number().int().min(0).max(100),
  active_apps: z.array(z.string()).optional(),
  activity: z.string().optional(),
  carbon_activity: z.object({
    type: z.string(),
    duration_minutes: z.number().int().min(0),
  }).optional(),
});

export const UpdateDeviceSchema = z.object({
  device_name: z.string().max(255).optional(),
  assigned_member_id: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type DeviceHeartbeatRequest = z.infer<typeof DeviceHeartbeatSchema>;
export type UpdateDeviceRequest = z.infer<typeof UpdateDeviceSchema>;

// ============================================
// WIDGET SCHEMAS
// ============================================

export const WidgetSchema = z.object({
  id: z.string(),
  type: z.string(),
  position: z.object({
    x: z.number().int().min(0),
    y: z.number().int().min(0),
  }),
  size: z.object({
    w: z.number().int().min(1),
    h: z.number().int().min(1),
  }),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.any()).optional(),
});

export const SaveWidgetLayoutSchema = z.object({
  account_id: z.string().uuid(),
  layout: z.array(WidgetSchema),
  layout_name: z.string().max(255).optional(),
  is_default: z.boolean().default(false),
});

export type SaveWidgetLayoutRequest = z.infer<typeof SaveWidgetLayoutSchema>;

// ============================================
// VALIDATION MIDDLEWARE
// ============================================

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger';

/**
 * Create validation middleware for a Zod schema
 * 
 * @param schema - Zod schema to validate against
 * @param source - Request source: 'body', 'query', 'params' (default: 'body')
 * 
 * @returns Express middleware
 * 
 * @example
 * app.post('/api/accounts', validate(CreateAccountSchema), (req, res) => { ... });
 */
export function validate(
  schema: z.ZodSchema,
  source: 'body' | 'query' | 'params' = 'body'
) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req[source];
      const validated = schema.parse(data);

      // Replace the source with validated data
      req[source] = validated;

      logger.debug(`✓ Validation passed for ${source}`);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        logger.warn(`✗ Validation failed for ${source}:`, error.issues);

        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid request payload',
          details: error.issues.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }

      logger.error('Unexpected validation error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Validation failed unexpectedly',
      });
    }
  };
}

// ============================================
// EXPORT
// ============================================

export const dashboardSchemas = {
  account: {
    create: CreateAccountSchema,
    update: UpdateAccountSchema,
  },
  member: {
    invite: InviteMemberSchema,
    update: UpdateMemberSchema,
  },
  onboarding: {
    generateQR: GenerateQRSchema,
    generatePIN: GeneratePINSchema,
    verify: VerifyOnboardingSchema,
    registerDevice: RegisterDeviceSchema,
  },
  device: {
    heartbeat: DeviceHeartbeatSchema,
    update: UpdateDeviceSchema,
  },
  widget: {
    saveLayout: SaveWidgetLayoutSchema,
  },
};

export default dashboardSchemas;

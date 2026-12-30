/**
 * Auth & session contracts shared across server and landing-next.
 */
import { z } from 'zod';

export const AuthRoleSchema = z.enum([
  'owner',
  'admin',
  'member',
  'viewer',
  'parent',
  'child',
  'service',
]);
export type AuthRole = z.infer<typeof AuthRoleSchema>;

export const AuthSessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email().nullable().optional(),
  role: AuthRoleSchema.optional(),
  app_metadata: z.record(z.string(), z.unknown()).optional(),
  user_metadata: z.record(z.string(), z.unknown()).optional(),
});
export type AuthSessionUser = z.infer<typeof AuthSessionUserSchema>;

export const AuthSessionSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_at: z.number().int().positive().optional(),
  user: AuthSessionUserSchema,
});
export type AuthSession = z.infer<typeof AuthSessionSchema>;

/**
 * Organization & membership contracts shared across server and landing-next.
 */
import { z } from 'zod';

export const OrgMemberRoleSchema = z.enum(['owner', 'admin', 'member', 'viewer']);
export type OrgMemberRole = z.infer<typeof OrgMemberRoleSchema>;

export const OrgOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullable(),
});
export type OrgOption = z.infer<typeof OrgOptionSchema>;

export const SessionOrgSchema = z.object({
  id: z.string().min(1),
  name: z.string().nullable(),
  role: OrgMemberRoleSchema,
});
export type SessionOrg = z.infer<typeof SessionOrgSchema>;

export const OrgMembershipSchema = z.object({
  org_id: z.string().min(1),
  user_id: z.string().min(1),
  role: OrgMemberRoleSchema,
  accepted_at: z.string().nullable().optional(),
});
export type OrgMembership = z.infer<typeof OrgMembershipSchema>;

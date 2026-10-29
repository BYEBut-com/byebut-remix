import { NotFoundError } from '../middleware/errorHandler.js';
import { supabaseAdmin } from './supabaseClient.js';

export type OrganizationMembershipRole = 'owner' | 'admin' | 'member';

export interface OrganizationMembership {
  role: OrganizationMembershipRole;
}

export interface ChildDeviceAccess {
  id: string;
  device_id: string;
  device_name: string | null;
  parent_user_id: string;
  enforcement_status: string | null;
  last_heartbeat_at: string | null;
  is_active: boolean;
}

export async function requireOrganizationMembership(
  userId: string,
  orgId: string,
  allowedRoles: OrganizationMembershipRole[] = ['owner', 'admin', 'member']
): Promise<OrganizationMembership | null> {
  const { data, error } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .single();

  if (error || !data) {
    return null;
  }

  if (!allowedRoles.includes(data.role as OrganizationMembershipRole)) {
    return null;
  }

  return { role: data.role as OrganizationMembershipRole };
}

export async function requireChildDeviceOwnership(
  userId: string,
  deviceId: string
): Promise<ChildDeviceAccess> {
  const { data, error } = await supabaseAdmin
    .from('child_devices')
    .select(
      'id, device_id, device_name, parent_user_id, enforcement_status, last_heartbeat_at, is_active'
    )
    .eq('device_id', deviceId)
    .eq('parent_user_id', userId)
    .single();

  if (error || !data) {
    throw new NotFoundError('Child device not found');
  }

  return data as ChildDeviceAccess;
}

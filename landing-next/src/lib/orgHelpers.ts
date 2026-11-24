import type { Org } from './OrgContext';

// ============================================
// FILTERS
// ============================================

/**
 * buildOrgFilter - Constructs org_id query parameter for API requests
 * @param orgId Organization ID or null
 * @returns Query parameter string (empty if null, or 'org_id=<orgId>')
 */
export function buildOrgFilter(orgId: string | null): string {
  if (!orgId) return '';
  return `org_id=${encodeURIComponent(orgId)}`;
}

// ============================================
// ROLE CHECKS
// ============================================

/**
 * isOrgAdmin - Check if user has admin or owner role
 */
export function isOrgAdmin(org: Org): boolean {
  return org.role === 'owner' || org.role === 'admin';
}

/**
 * isOrgOwner - Check if user is organization owner
 */
export function isOrgOwner(org: Org): boolean {
  return org.role === 'owner';
}

// ============================================
// PLAN LIMITS
// ============================================

export interface OrgPlanLimits {
  maxDevices: number;
  maxMembers: number;
  maxStorageGB: number;
  maxApiCalls: number; // per month
}

/**
 * getOrgPlanLimits - Returns feature limits based on org tier
 */
export function getOrgPlanLimits(plan: Org['tier']): OrgPlanLimits {
  const limits: Record<Org['tier'], OrgPlanLimits> = {
    free: {
      maxDevices: 5,
      maxMembers: 3,
      maxStorageGB: 1,
      maxApiCalls: 10000,
    },
    pro: {
      maxDevices: 50,
      maxMembers: 25,
      maxStorageGB: 100,
      maxApiCalls: 1000000,
    },
    enterprise: {
      maxDevices: -1, // unlimited
      maxMembers: -1, // unlimited
      maxStorageGB: -1, // unlimited
      maxApiCalls: -1, // unlimited
    },
  };
  return limits[plan];
}

// ============================================
// TIER DISPLAY
// ============================================

export function getTierLabel(tier: Org['tier']): string {
  const labels: Record<Org['tier'], string> = {
    free: 'Gratis',
    pro: 'Pro',
    enterprise: 'Enterprise',
  };
  return labels[tier];
}

export function getTierColor(tier: Org['tier']): string {
  const colors: Record<Org['tier'], string> = {
    free: 'text-gray-600',
    pro: 'text-blue-600',
    enterprise: 'text-purple-600',
  };
  return colors[tier];
}

export function getTierBgColor(tier: Org['tier']): string {
  const colors: Record<Org['tier'], string> = {
    free: 'bg-gray-100',
    pro: 'bg-blue-100',
    enterprise: 'bg-purple-100',
  };
  return colors[tier];
}

// ============================================
// ROLE DISPLAY
// ============================================

export function getRoleLabel(role: Org['role']): string {
  const labels: Record<Org['role'], string> = {
    owner: 'Propietario',
    admin: 'Admin',
    member: 'Miembro',
    viewer: 'Lector',
  };
  return labels[role];
}

export function getRoleColor(role: Org['role']): string {
  const colors: Record<Org['role'], string> = {
    owner: 'text-purple-600',
    admin: 'text-blue-600',
    member: 'text-gray-600',
    viewer: 'text-gray-400',
  };
  return colors[role];
}

export function getRoleBgColor(role: Org['role']): string {
  const colors: Record<Org['role'], string> = {
    owner: 'bg-purple-100',
    admin: 'bg-blue-100',
    member: 'bg-gray-100',
    viewer: 'bg-gray-50',
  };
  return colors[role];
}

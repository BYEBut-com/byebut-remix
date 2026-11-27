/**
 * Tenancy resolution — capa de unificación del "tenancy dual".
 *
 * Contexto: coexisten dos modelos de tenant en namespaces de UUID disjuntos
 * (ver docs/TENANCY_MODEL.md):
 *   - 'account'      → accounts + account_members (dashboard, schools,
 *                      verticales consumer: individual/family/school/...)
 *   - 'organization' → organizations + organization_members (B2B, carbon org,
 *                      ESG, enterprise, GraphQL, API keys)
 *
 * Este módulo es la ÚNICA puerta de entrada recomendada para código nuevo que
 * necesite "el tenant del usuario" sin saber qué modelo usa el dominio.
 * NO reescribe routers existentes (deuda aceptada y documentada); los routers
 * legacy siguen consultando su tabla directamente.
 *
 * Las vistas SQL `tenants_unified` / `tenant_memberships_unified`
 * (supabase/migrations/20261128000001_tenants_unified_views.sql) exponen la
 * misma unificación a nivel base de datos para BI/reportes.
 */

import { supabaseAdmin } from '../lib/supabase-server.js';
import { logger } from './logger.js';

export type TenantKind = 'account' | 'organization';

export interface TenantContext {
  /** UUID del tenant — pertenece al namespace del modelo indicado por `kind`. */
  tenantId: string;
  kind: TenantKind;
  /** Rol normalizado del usuario en el tenant. */
  role: string;
  name?: string | null;
  tier?: string | null;
}

interface MembershipRow {
  tenant_id: string;
  role: string;
  status?: string | null;
  joined_at?: string | null;
  accepted_at?: string | null;
}

const OWNER_ROLES = new Set(['owner']);
const ADMIN_ROLES = new Set(['owner', 'admin', 'manager']);

function isActiveMembership(m: MembershipRow): boolean {
  // account_members.status: 'pending'|'active'|'suspended'|'removed'
  // organization_members: accepted_at null = invitación pendiente
  if (m.status !== undefined && m.status !== null) {
    return m.status === 'active';
  }
  return m.accepted_at != null || m.joined_at != null;
}

function membershipRank(m: MembershipRow): number {
  if (OWNER_ROLES.has(m.role)) return 0;
  if (ADMIN_ROLES.has(m.role)) return 1;
  return 2;
}

/**
 * Lista todos los tenants (ambos modelos) donde el usuario tiene membresía
 * activa o es owner implícito (accounts.owner_id / organizations.owner_id|owner_user_id).
 *
 * Orden determinista: owner primero, luego admin/manager, luego member;
 * dentro del mismo rango, 'organization' antes que 'account' (modelo con más
 * superficie de dominio).
 */
export async function listUserTenants(userId: string): Promise<TenantContext[]> {
  const [accountsRes, orgsRes, accountMembersRes, orgMembersRes] = await Promise.all([
    // Cuentas donde el usuario es owner directo
    supabaseAdmin
      .from('accounts')
      .select('id, account_name, account_type, subscription_tier, owner_id')
      .eq('owner_id', userId),
    // Organizaciones donde es owner (owner_id u owner_user_id — drift prod)
    supabaseAdmin
      .from('organizations')
      .select('id, name, plan_tier, owner_id, owner_user_id')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    // Membresías de cuenta activas
    supabaseAdmin
      .from('account_members')
      .select('account_id, member_role, status, joined_at')
      .eq('user_id', userId),
    // Membresías de organización aceptadas
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, accepted_at, invited_at')
      .eq('user_id', userId),
  ]);

  for (const res of [accountsRes, orgsRes, accountMembersRes, orgMembersRes]) {
    if (res.error) {
      logger.warn('[tenancy] listUserTenants partial failure', {
        user_id: userId,
        error: res.error.message,
      });
    }
  }

  const tenants = new Map<string, TenantContext>();
  const key = (kind: TenantKind, id: string) => `${kind}:${id}`;

  // Owners implícitos
  for (const a of accountsRes.data ?? []) {
    if (!a?.id) continue;
    tenants.set(key('account', a.id), {
      tenantId: a.id,
      kind: 'account',
      role: 'owner',
      name: a.account_name,
      tier: a.subscription_tier,
    });
  }
  for (const o of orgsRes.data ?? []) {
    if (!o?.id) continue;
    tenants.set(key('organization', o.id), {
      tenantId: o.id,
      kind: 'organization',
      role: 'owner',
      name: o.name,
      tier: o.plan_tier,
    });
  }

  // Membresías explícitas (no pisan owner implícito)
  for (const m of (accountMembersRes.data ?? []) as any[]) {
    if (!m?.account_id || !isActiveMembership(m)) continue;
    const k = key('account', m.account_id);
    if (!tenants.has(k)) {
      tenants.set(k, {
        tenantId: m.account_id,
        kind: 'account',
        role: m.member_role ?? 'member',
      });
    }
  }
  for (const m of (orgMembersRes.data ?? []) as any[]) {
    if (!m?.org_id || !isActiveMembership({ ...m, status: m.accepted_at ? 'active' : 'pending' }))
      continue;
    const k = key('organization', m.org_id);
    if (!tenants.has(k)) {
      tenants.set(k, {
        tenantId: m.org_id,
        kind: 'organization',
        role: (m.role ?? 'member').toString(),
      });
    }
  }

  return [...tenants.values()].sort((a, b) => {
    const rank = (t: TenantContext) =>
      membershipRank({ tenant_id: t.tenantId, role: t.role, status: 'active' });
    const byRole = rank(a) - rank(b);
    if (byRole !== 0) return byRole;
    // 'organization' antes que 'account' en el mismo rango de rol
    if (a.kind !== b.kind) return a.kind === 'organization' ? -1 : 1;
    return a.tenantId.localeCompare(b.tenantId);
  });
}

/**
 * Resuelve UN tenant para el usuario.
 *
 * Precedencia:
 *   1. `hint.tenantId` explícito — se valida contra membresía real; si el
 *      usuario no pertenece, devuelve null (fail-closed).
 *   2. `hint.kind` — restringe la búsqueda a ese modelo.
 *   3. Sin hint → primer tenant por orden determinista de listUserTenants
 *      (owner > admin > member; organization > account).
 */
export async function resolveTenant(
  userId: string,
  hint?: { tenantId?: string; kind?: TenantKind }
): Promise<TenantContext | null> {
  const tenants = await listUserTenants(userId);

  if (hint?.tenantId) {
    const match = tenants.find((t) => t.tenantId === hint.tenantId);
    if (!match) {
      logger.warn('[tenancy] resolveTenant: user not member of hinted tenant', {
        user_id: userId,
        tenant_id: hint.tenantId,
        kind: hint.kind,
      });
      return null;
    }
    if (hint.kind && match.kind !== hint.kind) return null;
    return match;
  }

  const filtered = hint?.kind ? tenants.filter((t) => t.kind === hint.kind) : tenants;
  return filtered[0] ?? null;
}

/**
 * Determina a qué modelo pertenece un tenantId (sin chequear membresía).
 * Devuelve null si el UUID no existe en ninguna de las dos tablas.
 * OJO: en teoría un UUID podría existir en ambas tablas (namespaces
 * disjuntos no garantizan unicidad cruzada); en ese caso gana
 * 'organization' — modelo con más superficie de dominio.
 */
export async function getTenantKind(tenantId: string): Promise<TenantKind | null> {
  const [orgRes, accRes] = await Promise.all([
    supabaseAdmin.from('organizations').select('id').eq('id', tenantId).maybeSingle(),
    supabaseAdmin.from('accounts').select('id').eq('id', tenantId).maybeSingle(),
  ]);
  if (orgRes.data?.id) return 'organization';
  if (accRes.data?.id) return 'account';
  return null;
}

/**
 * Verifica que el usuario tenga acceso a un tenant concreto (cualquier rol).
 * Fail-closed: cualquier error de DB devuelve false.
 */
export async function assertTenantAccess(userId: string, tenantId: string): Promise<boolean> {
  const kind = await getTenantKind(tenantId);
  if (!kind) return false;

  if (kind === 'account') {
    const [ownerRes, memberRes] = await Promise.all([
      supabaseAdmin.from('accounts').select('id').eq('id', tenantId).eq('owner_id', userId),
      supabaseAdmin
        .from('account_members')
        .select('account_id')
        .eq('account_id', tenantId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .limit(1),
    ]);
    return (ownerRes.data?.length ?? 0) > 0 || (memberRes.data?.length ?? 0) > 0;
  }

  const [ownerRes, memberRes] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('id', tenantId)
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id')
      .eq('org_id', tenantId)
      .eq('user_id', userId)
      .not('accepted_at', 'is', null)
      .limit(1),
  ]);
  return (ownerRes.data?.length ?? 0) > 0 || (memberRes.data?.length ?? 0) > 0;
}

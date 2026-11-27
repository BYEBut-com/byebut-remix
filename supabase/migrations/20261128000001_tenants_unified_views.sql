-- tenants_unified: capa de unificación NO destructiva del "tenancy dual".
--
-- Contexto (docs/TENANCY_MODEL.md, auditoría squad 2026-11-27):
--   coexisten DOS modelos de tenant en namespaces de UUID disjuntos:
--     * accounts + account_members        (modelo "unified platform dashboard",
--       account_type: individual|family|enterprise|school|government)
--     * organizations + organization_members (modelo org/B2B, org_role enum,
--       referenciado por FKs de decenas de tablas de dominio)
--   No son la misma fila con distinto nombre: son dos contenedores de tenant
--   paralelos. Esta migración NO fusiona datos — expone VISTAS de solo lectura
--   que unifican la lectura para consumidores nuevos (BI, reportes, helpers).
--
-- Drift documentado: `organizations` en prod tiene más columnas que el DDL
-- ghost (20261124000000): owner_id, owner_user_id, organization_type,
-- plan_type, total_members, email, phone, website, billing_email,
-- subscription_status, trial_ends_at. Los ALTER de abajo son ADD COLUMN
-- IF NOT EXISTS — aditivos, idempotentes, alinean fresh-installs con prod.
--
-- NO APLICADA aún: requiere `supabase db push` (igual que el resto del repo).

-- ── 1) Reconciliación aditiva de columnas de organizations ──────────────────
alter table public.organizations
  add column if not exists owner_id uuid,
  add column if not exists owner_user_id uuid,
  add column if not exists organization_type text,
  add column if not exists plan_type text,
  add column if not exists total_members integer,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists website text,
  add column if not exists billing_email text,
  add column if not exists subscription_status text,
  add column if not exists trial_ends_at timestamptz;

-- ── 2) tenants_unified: vista normalizada de ambos modelos ──────────────────
-- Columnas comunes normalizadas; `tenant_kind` discrimina el modelo origen.
-- `raw` conserva el row completo por si el consumidor necesita campos
-- específicos del modelo (account_type vs plan_tier, etc.).
create or replace view public.tenants_unified
with (security_invoker = true) as
select
  a.id                        as tenant_id,
  'account'::text             as tenant_kind,
  a.account_name              as name,
  null::text                  as slug,
  a.account_type              as tenant_subtype,
  coalesce(a.subscription_tier, 'free') as tier,
  a.owner_id                  as owner_id,
  a.subscription_status       as subscription_status,
  a.tenant_data               as settings,
  a.created_at,
  a.updated_at,
  a.last_active_at,
  'accounts'::text            as source_table,
  to_jsonb(a.*)               as raw
from public.accounts a
union all
select
  o.id,
  'organization',
  o.name,
  o.slug,
  o.organization_type,
  coalesce(o.plan_tier, 'free'),
  coalesce(o.owner_id, o.owner_user_id),
  o.subscription_status,
  o.settings,
  o.created_at,
  o.updated_at,
  null::timestamptz,
  'organizations',
  to_jsonb(o.*)
from public.organizations o;

comment on view public.tenants_unified is
  'Vista unificada (solo lectura) de accounts + organizations. tenant_kind discrimina el modelo. Ver docs/TENANCY_MODEL.md.';

-- ── 3) tenant_memberships_unified: membresías normalizadas ──────────────────
-- account_members tiene status explícito; organization_members usa accepted_at
-- (null = invitación pendiente). role se normaliza a text en ambos casos.
create or replace view public.tenant_memberships_unified
with (security_invoker = true) as
select
  am.account_id               as tenant_id,
  'account'::text             as tenant_kind,
  am.user_id,
  am.member_role              as role,
  am.status,
  am.joined_at,
  am.invited_at,
  'account_members'::text     as source_table
from public.account_members am
union all
select
  om.org_id,
  'organization',
  om.user_id,
  om.role::text,
  case when om.accepted_at is not null then 'active' else 'pending' end,
  om.accepted_at,
  om.invited_at,
  'organization_members'
from public.organization_members om;

comment on view public.tenant_memberships_unified is
  'Vista unificada (solo lectura) de account_members + organization_members con status normalizado (active|pending|suspended|removed).';

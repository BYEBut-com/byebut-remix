# TENANCY_MODEL.md — Modelo canónico de tenants (accounts vs organizations)

> Estado: **capa de unificación implementada (no destructiva)** — 2026-11-28.
> Origen: auditoría squad (`docs/AUDIT_SQUAD_2026-11-27.md`, hallazgo "tenancy dual")
>
> - iteración de resolución estructural. Complementa `docs/STATE.md` §Tenancy dual.

---

## 1. Veredicto

`accounts` y `organizations` **no son el mismo concepto con dos nombres**: son
dos modelos de tenant paralelos, en **namespaces de UUID disjuntos**, con
schemas, tablas de membresía y consumidores distintos. Ninguna fila se
"duplica" entre ambas — la confusión es de nomenclatura y de frontera de
dominio, no de datos (no hay evidencia de overlap de UUIDs; no se pudo
verificar contra prod desde el repo).

### Los dos modelos (verificado contra migraciones + código)

|           | `accounts` + `account_members`                                                                                                                                                     | `organizations` + `organization_members`                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Origen    | Spec "unified platform dashboard" §3 Multi-Tenant Data Model (migración fuente `20260901000003_accounts_and_members.sql`, restaurada en `20261124000000_ghost_tables_restore.sql`) | Modelo org/B2B original (`20260728000001/2/3`, restaurado en ghost restore)                             |
| Identidad | `account_name`, `account_type` ∈ `individual/family/enterprise/school/government`                                                                                                  | `name` + `slug` UNIQUE, `organization_type` (drift prod), `plan_tier`                                   |
| Owner     | `accounts.owner_id` NOT NULL                                                                                                                                                       | `organizations.owner_id` / `owner_user_id` (columnas **solo en prod**, drift no reflejado en ghost DDL) |
| Membresía | `account_members` (`member_role`: owner/admin/parent/child/employee/manager/teacher/student/staff/public_user; `status`: pending/active/suspended/removed)                         | `organization_members` (`role` enum `org_role`: owner/admin/member; activación por `accepted_at`)       |
| Tier      | `subscription_tier` free/basic/premium/enterprise                                                                                                                                  | `plan_tier` free/starter/enterprise (+ `plan_type` en prod)                                             |

### Regla de frontera (decisión canónica)

- **`organizations` es el tenant canónico para dominios B2B/org-scoped**:
  carbon org (`carbon_credentials`, EACs, emission_activities), ESG reports,
  enterprise metrics, API keys, verifiable credentials, data contracts,
  GraphQL entero, subscriptions org, `organizationPeople`, `officeMetrics`,
  `verticalSpecifics`, `sponsoredChallenges`, `mobileBridge` (org-scoped),
  `publicApi` (resuelve owner vía `organizations`/`organization_members`).
  Razones: mayor superficie de dominio (~60 archivos con `organization_id`/`org_id`),
  FKs entrantes desde decenas de tablas de dominio, schema prod más rico.
- **`accounts` es el tenant canónico para verticales consumer/institucionales**:
  family, school institutions, dashboard accounts/widgets CRUD, auth helpers
  (`isAccountOwner`, `hasAccountRole`), `subscriptionTier` middleware.
  Razón: `account_type` modela explícitamente individual/family/school/
  government y `account_members` tiene roles de menores (parent/child/student)
  que `org_role` no contempla.

**Regla práctica para features nuevas**: declarar qué modelo usa. Si el
feature es org-scoped (B2B, reporting, API keys) → `organizations`.
Si es vertical consumer/institucional → `accounts`. Si es transversal →
usar la capa de unificación (`server/services/tenancy.ts` o vistas SQL).

---

## 2. Mapa de consumidores (grep verificado 2026-11-28)

### `accounts` / `account_members` (~25 call-sites)

- `server/routes/dashboard/accounts.ts` — CRUD completo de accounts
- `server/routes/dashboard/{members,dashboard-config,carbon-stats,onboarding,devices,challenges,carbon-offset,marketplace}.ts` — widgets/dashboard
- `server/routes/schools.ts` — instituciones (`account_type='school'`) **+ bridge a organizations** (ver §3)
- `server/middleware/auth.ts` — `isAccountOwner`, `hasAccountRole`, `requireAccountAccess`
- `server/middleware/subscriptionTier.ts`, `server/lib/supabase-server.ts` (`accountExists`, `getUserAccounts`, `getUserRole`, `hasRole`)
- `server/routes/carbon-log.ts` (parcial — `carbon_logs.account_id`)

### `organizations` / `organization_members` (~63 archivos con `from('organizations')` + ~439 matches `organization_id|org_id`)

- `server/routes/organizations.ts`, `organizationPeople.ts` — CRUD org + people
- `server/routes/carbon.ts`, `carbonOrg.ts`, `carbon-log.ts` (org-scoped), `esg.ts`, `sponsoredChallenges.ts`, `officeMetrics.ts`, `enterpriseMetrics.ts`, `complianceMetrics.ts`, `verticalSpecifics.ts`, `reports.ts`
- `server/graphql/resolvers.ts` — GraphQL entero (`assertOrgAccess` valida `organization_members.accepted_at`)
- `server/routes/{publicApi,nftMarketplace,enterpriseNFT,mobileBridge,subscriptions,tampering,verifiable_credentials,screenTime,sustainability,childDevices,biological_healing}.ts`
- `server/services/`: `accessControl`, `carbonCredits`, `carbonOrgReport`, `carbonProductFootprint`, `carbonProviderCredentials`, `dashboardAnalytics`, `dataAnalyticsService`, `deviceRegistration`, `enterpriseSSO`, `esgCertificationService`, `nftMarketplaceService`, `performanceBillingService`, `ssoProvider`, `subscriptionService`, `vcBridge`, `websocketServer`, `whiteLabel`, `wellnessInsuranceService`, `apiKeys.js`, `media{Studio,Render,Generate,Tts}`
- RLS prod: `api_keys`, `verifiable_credentials`, `devices` (vista), `carbon_credits`, `activity_logs`, etc. validan contra `organization_members`

### Tablas de dominio con FK al modelo

- `account_id`: `account_members`, `carbon_logs`, `widget_layouts`, `eco_points_transactions`, varias de `20261122000001_missing_tables_runtime_audit` (~421 matches `account_id` en server/)
- `organization_id`/`org_id`: `devices.organization_id`, `smart_tv_devices`, `esg_reports`, `data_contracts`, `organization_metrics`, `carbon_credentials`, `emission_activities`, `eacs`, `api_keys`, `media_*`, `tampering_events`, etc. (~439 matches)

---

## 3. Precedente de unificación ya existente

`server/routes/schools.ts::ensureOrgForInstitution` (líneas 96-160) ya
implementa un **bridge account→org**: al crear una institución
(`accounts.account_type='school'`) crea/recupera de forma idempotente una org
espejo en `organizations` con `organization_type='school'` y el vínculo en
`settings->>institution_account_id`. Devuelve `carbon_org_id` para que el
reporting de carbono (que solo habla `organizations`) funcione.

Esto confirma la dirección del modelo: **account = registro institucional/
consumer; organization = tenant de reporting/dominio B2B**. La org espejo
NO reemplaza al account — coexisten por diseño del bridge.

---

## 4. Qué se implementó (no destructivo)

### 4.1 Migración `supabase/migrations/20261128000001_tenants_unified_views.sql` (APLICADA a remoto 2026-11-28)

- `ALTER TABLE organizations ADD COLUMN IF NOT EXISTS` de las 11 columnas de
  drift prod (`owner_id`, `owner_user_id`, `organization_type`, `plan_type`,
  `total_members`, `email`, `phone`, `website`, `billing_email`,
  `subscription_status`, `trial_ends_at`) — aditivo, alinea fresh-installs
  con prod.
- Vista `public.tenants_unified` (`security_invoker`): UNION ALL de ambas
  tablas con `tenant_id`, `tenant_kind` ('account'|'organization'), `name`,
  `slug`, `tenant_subtype` (account_type/organization_type), `tier`,
  `owner_id`, `subscription_status`, `settings`, timestamps y `raw` jsonb.
- Vista `public.tenant_memberships_unified`: membresías normalizadas con
  `status` ('active'|'pending'|...) derivado de `accepted_at` para orgs.

### 4.2 Helper `server/services/tenancy.ts` (NUEVO)

- `listUserTenants(userId)` → `TenantContext[]` unificado (owners implícitos
  - membresías activas de ambos modelos), orden determinista
    (owner > admin > member; organization > account).
- `resolveTenant(userId, {tenantId?, kind?})` → un `TenantContext` o null.
  Hint explícito se valida contra membresía real (fail-closed).
- `getTenantKind(tenantId)` → 'account' | 'organization' | null.
- `assertTenantAccess(userId, tenantId)` → boolean fail-closed.

**No se recableó ningún router existente** — el helper está disponible para
código nuevo y para la migración gradual planificada abajo.

---

## 5. Plan que requiere aprobación humana (NO ejecutado)

1. ~~**`supabase db push`** de `20261128000001_tenants_unified_views.sql`~~ —
   APLICADA 2026-11-28 (verificado: tenants_unified + tenant_memberships_unified existen en prod).
   columnas ALTER no colisionan con tipos distintos).
2. **Reconciliación de columnas prod vs migraciones**: `organizations` en prod
   tiene ~11 columnas que el ghost DDL no declara (mismo problema puede
   aplicar a `accounts`). Generar diff real con `supabase db dump`/pgdelta
   antes de cualquier convergencia.
3. **Convergencia real (fusión de modelos)**: si se decide un solo tenant
   canónico, el camino no destructivo es:
   a. Backfill: para cada `accounts` row, crear/actualizar su org espejo
   (generalizar `ensureOrgForInstitution` a todos los `account_type`,
   con `settings.account_id` como vínculo — espejo del patrón schools).
   b. Dual-write temporal o trigger de sincronía.
   c. Repoint de FKs `account_id` → `organization_id` en tablas consumer.
   d. Deprecación de `accounts`/`account_members` solo después de verificar
   paridad de datos en prod. **Nada de esto sin aprobación** — implica
   UPDATEs masivos y posible pérdida de roles member (parent/child/student
   no existen en `org_role`).
4. **Decisión de naming**: si los modelos quedan separados por diseño,
   evaluar renombrar en docs/UI "account" → "workspace/space" para
   consumer y dejar "organization" para B2B, o aceptar la dualidad
   documentada (estado actual).

---

## 6. Caveats honestos

- No hay acceso a la DB de prod desde el repo: el "overlap de UUIDs" y la
  existencia real de filas espejo no están verificados — solo el código.
- `extractTenantId` middleware (`ENABLE_MULTI_TENANT`) usa `org_id` y tiene
  la verificación de membresía **comentada** (TODO línea 69-104) — la
  membresía multi-tenant hoy NO se valida en ese middleware.
- `getTenantKind` documenta que un UUID podría existir en ambas tablas
  (namespaces disjuntos no garantizan unicidad cruzada); en ese caso gana
  'organization'.
- Las vistas son `security_invoker`: respetan RLS del usuario que consulta;
  el server usa `service_role` (bypass) — comportamiento correcto en ambos
  casos, pero el consumidor debe saber qué rol está usando.

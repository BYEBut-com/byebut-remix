# Implementation Plan: Monetización e Ingresos de ByeBut

## Overview

Plan incremental organizado por fases GTM: cada fase entrega valor independiente y no rompe el contrato de la fase anterior. El lenguaje de implementación es **TypeScript** (Express + Supabase `pg` + Zod) para todos los servicios de `server/`, con migraciones SQL en `supabase/migrations/`.

Las propiedades de correctness del design (P1–P27) se cubren mediante property tests (`vitest` + `fast-check`) colocados junto al código que implementan.

---

## Tasks

### FASE 1 — Suscripciones Familiares (GTM Familias, demo activa)

- [ ] 1. Crear migraciones SQL para tablas de suscripciones e ingresos
  - [x] 1.1 Migración `subscription_events` con RLS por `user_id`
    - Crear `supabase/migrations/<timestamp>_subscription_events.sql`
    - DDL de `subscription_events` según design §3.1: id UUID PK, subscription_id TEXT, user_id UUID FK auth.users, event_type CHECK enum, plan_from, plan_to, reason, metadata JSONB, created_at TIMESTAMPTZ
    - Índices en `user_id` y `created_at`
    - `ENABLE ROW LEVEL SECURITY` + policy `auth.uid() = user_id` para ALL operations
    - _Requirements: 1.6, 11.1_
    - **COMPLETED** 2026-09-01 — File: `supabase/migrations/20260901000007_subscription_events.sql`

  - [x] 1.2 Migración `revenue_events` con índices y sin RLS de usuario (solo admin)
    - Crear `supabase/migrations/<timestamp>_revenue_events.sql` ✅ COMPLETADO 2026-09-02 12:00:00 UTC
    - DDL según design §3.1: source TEXT, amount_usd NUMERIC(12,2) >= 0, amount_bye NUMERIC(18,6), currency DEFAULT 'USD', event_type, reference_id, created_at ✅
    - Índices en `source` y `created_at` ✅
    - RLS habilitado; policy: solo `service_role` puede insertar; lectura restringida a admins mediante función `is_admin()` ✅
    - _Requirements: 11.1, 11.2_

- [x] 2. Implementar `server/services/subscriptionService.ts`
  - [x] 2.1 Implementar funciones puras de prorrateo y verificación de límite de dispositivos
    - Exportar `calculateProrating(daysRemaining, currentPrice, newPrice, totalDays)` → `{ credit, charge, net }`, todos `>= 0`, `net <= newPrice`
    - Exportar `checkDeviceLimit(userId, planType)` usando `supabaseAdmin.from('devices_unified')`
    - Usar `FAMILY_PRICING` de `server/config/pricing.ts` para `maxDevices` por plan
    - _Requirements: 1.2, 1.5_

  - [ ]* 2.2 Property test P1: prorrateo no negativo ni doble cobro
    - **Property 1: `calculateProrating` — credit >= 0, charge >= 0, net >= 0, net <= newCyclePrice**
    - **Validates: Requirements 1.5**
    - Usar `fast-check` con `fc.nat()` y `fc.float()` para cubrir inputs no negativos arbitrarios

  - [ ]* 2.3 Property test P2: límite de dispositivos para todos los usuarios free
    - **Property 2: `checkDeviceLimit` retorna `allowed=false` cuando `currentCount >= maxDevices`**
    - **Validates: Requirements 1.2**

  - [x] 2.4 Implementar `recordSubscriptionEvent` y lógica de upsell trigger
    - `recordSubscriptionEvent(event)` inserta en `subscription_events`; lanza error explícito si falla
    - Llamar `upsellService.detectUpsellOpportunities` con trigger `device_limit_reached` cuando `checkDeviceLimit` retorna `allowed=false`
    - Disparar `dunningService.initializeDunningState` en cobros fallidos (event_type = `'cancelled'` con `reason = 'payment_failed'`)
    - _Requirements: 1.2, 1.4, 1.6_

  - [ ]* 2.5 Property test P3: notificación trial días ≤ 3
    - **Property 3: función de evaluación retorna `shouldNotify=true` para cualquier `days_remaining` en `[0, 3]` y `false` para `days_remaining > 3`**
    - **Validates: Requirements 1.3**

- [x] 3. Crear `server/routes/subscriptions.ts` y montar en `server/index.ts`
  - [x] 3.1 Implementar router Express para endpoints de suscripción
    - `GET /api/v1/subscriptions/status` → plan actual, device count, trial status
    - `POST /api/v1/subscriptions/change-cycle` → cambio mensual ↔ anual con prorrateo via `calculateProrating`
    - `POST /api/v1/subscriptions/cancel` → registra evento de cancelación, mantiene acceso hasta fin de período
    - Todos con `requireAuth` middleware (JWT usuario Supabase)
    - Validación de body con Zod; responder 400 con campos inválidos si `ZodError`
    - Usar `MonetizationErrors` de design §6 para todos los códigos de error
    - **COMPLETED** 2026-09-04 — File: `server/routes/subscriptions.ts` ✅
    - _Requirements: 1.1, 1.5, 1.6_

  - [~] 3.2 Implementar `POST /api/v1/subscriptions/change-seats` para planes enterprise/school
    - Recalcular tier via `getCorporateTier(seatCount)` al cambiar cantidad de asientos
    - Calcular prorrateo del período restante y reflejar en ciclo siguiente
    - _Requirements: 2.1, 2.2_

  - [ ]* 3.3 Property test P4: tier corporativo cubre todos los rangos de seats
    - **Property 4: `getCorporateTier(n)` retorna el tier correcto para cualquier `n > 0`, sin undefined ni tier incorrecto**
    - **Validates: Requirements 2.1, 2.2**

- [ ] 4. Implementar `server/services/revenueService.ts`
  - [x] 4.1 Implementar funciones puras de MRR y alerta de caída
    - Exportar `calculateMRR(activeSubscriptions)` → suma exacta de `monthly_amount_usd`
    - Exportar `checkMRRDeclineAlert(mrrPrev, mrrCurr)` → `true` si y solo si `mrrCurr < mrrPrev * 0.9`
    - Exportar `recordRevenueEvent(event)` con validación Zod y upsert en `revenue_events`
    - **COMPLETED** 2026-09-04 — Files: `server/services/revenueService.ts` + `server/services/revenueService.test.ts`
    - _Requirements: 11.1, 11.2, 11.3_
    - _Requirements: 11.1, 11.2, 11.3_

  - [x] 4.2 Property test P25: MRR es suma exacta de suscripciones activas
    - **Property 25: `calculateMRR([...subs])` == suma aritmética exacta de todos los `monthly_amount_usd`; `ARR = MRR * 12`**
    - **Validates: Requirements 11.2**
    - **COMPLETED** 2026-09-04 — Property test implemented in `server/services/revenueService.test.ts` (100 runs with fast-check) ✅ PASSED

  - [x] 4.3 Property test P26: alerta MRR se dispara solo cuando caída > 10%
    - **Property 26: `checkMRRDeclineAlert(prev, curr)` retorna `true` si y solo si `curr < prev * 0.9`; `false` cuando `prev <= 0`**
    - **Validates: Requirements 11.3**
    - **COMPLETED** 2026-09-04 — Property test implemented in `server/services/revenueService.test.ts` (100 runs with fast-check) ✅ PASSED

  - [ ]* 4.4 Property test P27: todo ingreso genera exactamente un registro en revenue_events
    - **Property 27: para cualquier evento de ingreso válido, `recordRevenueEvent` inserta exactamente 1 registro con todos los campos requeridos**
    - **Validates: Requirements 11.1**

  - [x] 4.5 Implementar endpoint `GET /api/v1/admin/revenue/metrics`
    - Retornar `mrr_usd`, `arr_usd`, `churn_rate`, `arpu_by_segment`, `period` validados con `RevenueMetricsResponseSchema`
    - **COMPLETED** 2026-09-04 — File: `server/routes/admin/revenue.ts` ✅
    - Solo accesible con JWT admin (middleware `requireAdminRole`)
    - Trigger de alerta vía `logger.error` cuando `checkMRRDeclineAlert` retorna true, usando `ADMIN_ALERT_EMAIL`
    - _Requirements: 11.2, 11.3_

- [~] 5. Checkpoint Fase 1 — Suscripciones e ingresos base
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `POST /api/v1/subscriptions/cancel` retorna 200 (con JWT válido) y 401 (sin JWT)
  - Verificar que `GET /api/v1/admin/revenue/metrics` retorna 401 con JWT de usuario no-admin
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 2 — Planes Empresariales y White-Label (GTM Empresas)

- [ ] 6. Extender subscriptions para enterprise y school
  - [~] 6.1 Implementar lógica de SSO y validación de plan para enterprise/school
    - En `subscriptionService.ts`, agregar función `enableSSOForTenant(tenantId)` que setea `features.enterpriseSso = true` en `white_label_configs` si `plan_tier` es `enterprise` o `school`
    - Rechazar cancelaciones con HTTP 402 hasta que admin confirme y se genere reporte de exportación (stub que lanza `NOT_IMPLEMENTED` hasta Fase 3)
    - _Requirements: 2.4, 2.5_

  - [ ]* 6.2 Property test P5: SSO habilitado para todos los tenants enterprise o school
    - **Property 5: `enableSSOForTenant` garantiza `features.enterpriseSso === true` para cualquier tenant con `plan_tier` en `['enterprise', 'school']`**
    - **Validates: Requirements 2.4**

- [x] 7. Implementar `server/middleware/publicApiAuth.ts`
  - [x] 7.1 Middleware `requireApiKey` que valida header `X-API-Key`
    - Llamar `validateApiKey(key)` de `apiKeys.js` existente
    - Retornar HTTP 401 si key ausente o inválida; HTTP 403 si `plan_tier` no es `enterprise | reseller | gov`
    - Adjuntar `req.apiOrganization` para uso downstream
    - **COMPLETED** 2026-09-04 — File: `server/middleware/publicApiAuth.ts` ✅
    - _Requirements: 9.1_

  - [ ]* 7.2 Property test P19: acceso a Public API denegado para planes no elegibles
    - **Property 19: `requireApiKey` retorna 403 para `plan_tier` fuera de `['enterprise','reseller','gov']`; 401 para keys inválidas o ausentes**
    - **Validates: Requirements 9.1**

  - [ ]* 7.3 Property test P22: API key revocada rechazada en siguiente validación sin reinicio
    - **Property 22: `validateApiKey` retorna `{ valid: false }` para cualquier key con `is_active = false`**
    - **Validates: Requirements 9.5**

- [x] 8. Implementar `server/middleware/rateLimiter.ts`
  - [x] 8.1 Implementar `createApiKeyRateLimiter(redisClient?)` con ventana de 3600s y límite de 1000 req
    - Si `redisClient` es undefined o Redis no disponible: `logger.warn` y `next()` (degradación graceful)
    - Si se supera el límite: HTTP 429 + header `Retry-After` con TTL restante
    - Setear `X-RateLimit-Remaining` en cada respuesta dentro del límite
    - **COMPLETED** 2026-09-04 — Function added to `server/middleware/rateLimiter.ts` ✅
    - _Requirements: 9.3_

  - [ ]* 8.2 Property test P21: rate limiting retorna 429 con Retry-After cuando supera el límite
    - **Property 21: para cualquier secuencia de >1000 requests en 3600s, la request 1001 recibe HTTP 429 con header `Retry-After > 0`**
    - **Validates: Requirements 9.3**

- [x] 9. Crear rutas Public API y montar en `server/index.ts`
  - [x] 9.1 Implementar router `server/routes/publicApi.ts` con aislamiento por organización
    - `GET /api/v1/public/docs` → schema OpenAPI 3.0 (generado desde rutas Express; no requiere auth)
    - `GET /api/v1/public/devices` → dispositivos de la organización autenticada (nunca de otras orgs)
    - `GET /api/v1/public/carbon/summary` → métricas de carbono de la organización (read-only)
    - Todos con `requireApiKey` + `createApiKeyRateLimiter` aplicados
    - **COMPLETED** 2026-09-04 — File: `server/routes/publicApi.ts` ✅
    - _Requirements: 9.1, 9.2, 9.4_

  - [ ]* 9.2 Property test P20: aislamiento de datos entre organizaciones en Public API
    - **Property 20: para cualquier org `A`, los endpoints nunca retornan dispositivos ni telemetría de org `B`**
    - **Validates: Requirements 9.2**

- [~] 10. Checkpoint Fase 2 — API pública y white-label enterprise
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `GET /api/v1/public/devices` retorna 401 sin key y 403 con key de plan family
  - Verificar que rate limiter responde 429 después de 1001 requests en ventana (test manual o automatizado)
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 3 — Token $BYE y Staking (GTM Token/Blockchain)

- [x] 11. Crear migraciones SQL para tablas de token y staking
  - [x] 11.1 Migración `bye_token_transactions` con RLS por `user_id`
    - DDL según design §3.1: user_id UUID FK, amount_bye NUMERIC(18,6), reason CHECK enum, tx_hash TEXT (nullable), reference_id, created_at
    - Índice en `user_id`
    - Policy: `auth.uid() = user_id` para SELECT; solo `service_role` para INSERT
    - _Requirements: 3.2, 3.6_
    - ✅ COMPLETADO 2026-09-01 — Migration file: `supabase/migrations/20260901000007_bye_token_transactions.sql`

  - [x] 11.2 Migración `staking_positions` con constraint de período mínimo
    - DDL según design §3.1: staked_amount > 0, apy_decimal, started_at, last_reward_at, is_active
    - Constraint `last_reward_at >= started_at + INTERVAL '30 days'` cuando no nulo
    - RLS: `auth.uid() = user_id`
    - _Requirements: 3.4_

- [ ] 12. Implementar `server/services/byeTokenService.ts`
  - [x] 12.1 Implementar funciones puras de reward y staking
    - `calculateRewardAmount(reason, rewardRates)` → número positivo; lanzar error explícito si tasa no configurada
    - `calculateStakingReward(stakedAmount, apyDecimal, daysElapsed)` → 0 si `daysElapsed < 30`, proporcional si `>= 30`
    - `getUserBYEBalance(userId)` → suma de `amount_bye` en `bye_token_transactions`
    - `checkTreasuryBalance(minBalance, currentBalance)` → logger.error level critical + throw si `currentBalance < minBalance`
    - _Requirements: 3.2, 3.4, 3.5, 3.6_

  - [ ]* 12.2 Property test P6: reward $BYE positivo para toda acción elegible
    - **Property 6: `calculateRewardAmount(reason, rates)` > 0 para cualquier reason con `rates[reason] > 0`; lanza error cuando la tasa no está configurada**
    - **Validates: Requirements 3.2**

  - [ ]* 12.3 Property test P7: staking reward proporcional al monto y al tiempo
    - **Property 7: `calculateStakingReward(amount, apy, days)` == `amount × (apy/365) × days` para `days >= 30`; == 0 para `days < 30`**
    - **Validates: Requirements 3.4**

  - [~] 12.4 Implementar `recordBYETransaction` con validación Zod
    - Validar con `BYETransactionSchema` antes de insertar
    - Retornar el `id` del registro creado; lanzar error descriptivo si falla
    - `tx_hash` queda null cuando `NEXT_PUBLIC_BLOCKCHAIN_ENABLED !== 'true'`
    - _Requirements: 3.2_

- [x] 13. Crear `server/routes/tokens.ts` y montar en `server/index.ts`
  - [x] 13.1 Implementar endpoints de balance y staking
    - `GET /api/v1/tokens/balance` → `TokenBalanceResponseSchema` (balance_bye, staked_bye, available_bye, last_transaction_at)
    - `POST /api/v1/tokens/stake` → crear `staking_positions`, validar monto > 0
    - Todos con `requireAuth` (JWT usuario)
    - Verificar alerta de treasury en cada emisión de reward; suspender emisión si `TREASURY_BALANCE_CRITICAL`
    - **COMPLETED** 2026-09-04 — File: `server/routes/tokens.ts` ✅
    - _Requirements: 3.3, 3.4, 3.5, 3.6_

- [~] 14. Checkpoint Fase 3 — Token $BYE y staking
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `GET /api/v1/tokens/balance` retorna `balance_bye >= 0` con JWT válido y 401 sin JWT
  - Verificar que `POST /api/v1/tokens/stake` retorna 400 si `amount <= 0`
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 4 — Data Economy Opt-in y B2B Marketplace

- [ ] 15. Crear migraciones SQL para tablas de data economy
  - [x] 15.1 Migración `data_consent_records` con UNIQUE en user_id y RLS
    - DDL según design §3.1: user_id UNIQUE FK, consented_at, consent_version, ip_address, revoked_at (nullable)
    - RLS: usuario solo ve su propio registro; `service_role` puede leer todos para aggregations
    - _Requirements: 4.2_
    - ✅ COMPLETADO 2026-09-03 — Migration file created: `supabase/migrations/20260903000001_data_consent_records.sql`

  - [x] 15.2 Migraciones `data_contracts` y `data_access_audit` con RLS por org ✅ COMPLETADA 2026-09-06 13:00:00 UTC
    - [x] Tabla `data_contracts` con org_id FK, partner_type/status CHECKs, dpa_signed_at, contract_start/end
    - [x] Tabla `data_access_audit` con contract_id FK, requester_org_id, data_package_id, accessed_at, rows_returned>=0
    - [x] RLS implementado: `org_id IN (SELECT org_id FROM organization_members WHERE user_id=auth.uid() AND role IN ('owner','admin'))`
    - [x] Índices: contract_id, accessed_at, requester_org_id, data_package_id, composite (contract_id, accessed_at DESC)
    - [x] Servicio `b2bDataMarketplaceService` con validateB2BAccess, recordDataAccess, calculatePackagePrice
    - [x] Tests de validación: constraints, RLS policies, indices
    - _Requirements: 7.2, 7.3_ ✅
    - **File**: `supabase/migrations/20260903000003_data_contracts_and_audit.sql` + `server/services/b2bDataMarketplaceService.ts`

- [x] 16. Implementar `server/services/dataEconomyService.ts`
  - [x] 16.1 Implementar `recordDataConsent`, `revokeDataConsent`, e `isDeviceEligibleForDataOptIn` ✅ COMPLETADO 2026-09-03 13:04:43 UTC
    - `recordDataConsent` usa `upsert` con `onConflict: 'user_id'`; valida con `DataConsentSchema`
    - `revokeDataConsent` setea `revoked_at` solo si `IS NULL`; lanza error descriptivo si falla
    - `isDeviceEligibleForDataOptIn(deviceId)` → false si `storage_mode = 'local'`; false si device no existe
    - _Requirements: 4.1, 4.2, 4.3, 4.6_

  - [ ]* 16.2 Property test P8: consentimiento siempre tiene campos completos y revoked_at nulo
    - **Property 8: todo registro insertado por `recordDataConsent` contiene `user_id`, `consented_at`, `consent_version`, `ip_address`, y `revoked_at == null`**
    - **Validates: Requirements 4.2**

  - [ ]* 16.3 Property test P9: storage_mode=local inelegible para opt-in
    - **Property 9: `isDeviceEligibleForDataOptIn` retorna `false` para cualquier device con `storage_mode = 'local'`**
    - **Validates: Requirements 4.6**

  - [x] 16.4 Implementar `calculateDataRewardDistribution` y `assertAnonymized`
    - `calculateDataRewardDistribution(b2bRevenue, contributors)` → `{ totalDistributed = revenue * 0.6, perUserBYE, platformRetained }`, suma exacta == b2bRevenue
    - `assertAnonymized(packageData)` → lanzar `DATA_ANONYMIZATION_VIOLATION` si cualquier campo de `FORBIDDEN_FIELDS` está presente
    - _Requirements: 4.4, 4.5, 7.1_

  - [ ]* 16.5 Property test P10: distribución de rewards no supera 60% del ingreso B2B
    - **Property 10: `calculateDataRewardDistribution(rev, n)` → `totalDistributed == rev * 0.6`, `platformRetained == rev * 0.4`, suma == rev**
    - **Validates: Requirements 4.5, 7.5**

  - [ ]* 16.6 Property test P11: todo Data Package libre de identificadores individuales
    - **Property 11: `assertAnonymized(pkg)` lanza `DATA_ANONYMIZATION_VIOLATION` para cualquier objeto que contenga al menos uno de `user_id`, `device_id`, `email`, `name`, `ip_address`, `exact_location`**
    - **Validates: Requirements 4.4, 7.1, 10.1**

- [x] 17. Implementar `server/services/b2bDataMarketplaceService.ts`
  - [x] 17.1 Implementar `validateB2BAccess`, `recordDataAccess`, y `calculatePackagePrice`
    - `validateB2BAccess(orgId)` → false si `status != 'active'` o `dpa_signed_at IS NULL`
    - `recordDataAccess({ contractId, requesterOrgId, dataPackageId, rowsReturned })` → insert en `data_access_audit`; lanzar error si falla
    - `calculatePackagePrice(cohortSize, granularity, dataType, basePrice)` → lanzar `COHORT_TOO_SMALL` si `cohortSize < MIN_COHORT_SIZE`; retornar precio > 0 para parámetros válidos
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [ ]* 17.2 Property test P12: cohorte mínima de 100 usuarios para todo Data Package
    - **Property 12: `calculatePackagePrice` lanza `COHORT_TOO_SMALL` para cualquier `cohortSize < 100`**
    - **Validates: Requirements 7.1**

  - [ ]* 17.3 Property test P13: acceso B2B solo con contrato DPA activo
    - **Property 13: `validateB2BAccess` retorna `false` para cualquier org con `status != 'active'` o `dpa_signed_at IS NULL`**
    - **Validates: Requirements 7.2, 10.1**

  - [ ]* 17.4 Property test P14: auditoría completa en data_access_audit para todo acceso
    - **Property 14: `recordDataAccess` inserta exactamente 1 registro con todos los campos requeridos (`contract_id`, `requester_org_id`, `data_package_id`, `accessed_at`, `rows_returned >= 0`) para cualquier acceso exitoso**
    - **Validates: Requirements 7.3**

  - [ ]* 17.5 Property test P15: precio de Data Package positivo para parámetros válidos
    - **Property 15: `calculatePackagePrice(n >= 100, g > 0, d > 0, b > 0)` es siempre > 0**
    - **Validates: Requirements 7.4**

- [ ] 18. Crear `server/routes/dataConsent.ts` y `server/routes/b2bMarketplace.ts`, montar en `server/index.ts`
  - [~] 18.1 Implementar endpoints de opt-in/opt-out de datos
    - `POST /api/v1/data-consent/opt-in` → `requireAuth`, validar device elegibilidad, registrar consent, emitir reward inicial $BYE via `byeTokenService`
    - `DELETE /api/v1/data-consent/opt-out` → `requireAuth`, revocar consent, completar rewards pendientes devengados
    - Usar `MonetizationErrors.DEVICE_LOCAL_MODE_INELIGIBLE` cuando corresponda
    - _Requirements: 4.1, 4.2, 4.3_

  - [~] 18.2 Implementar endpoint B2B de acceso a Data Package
    - `GET /api/v1/public/data-packages/:packageId` → `requireApiKey`, `validateB2BAccess`, `assertAnonymized`, `recordDataAccess`
    - Retornar HTTP 403 con `DPA_NOT_ACTIVE` si contrato no válido
    - Retornar HTTP 400 con `COHORT_TOO_SMALL` si cohorte < 100
    - _Requirements: 7.1, 7.2, 7.3_

- [~] 19. Checkpoint Fase 4 — Data economy y marketplace B2B
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `POST /api/v1/data-consent/opt-in` retorna 400 con `DEVICE_LOCAL_MODE_INELIGIBLE` para device en modo local
  - Verificar que `GET /api/v1/public/data-packages/:id` retorna 403 sin contrato DPA activo
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 5 — NFT de Logros y Carbon Service

- [ ] 20. Crear migraciones SQL para NFT y carbon
  - [x] 20.1 Migración `nft_achievements` con RLS por `user_id`
    - DDL según design §3.1: token_id UNIQUE TEXT, user_id FK, achievement_type CHECK enum, verified_data_hash, minted_at, on_chain_tx (nullable), is_listed, listing_price_bye, is_retired
    - RLS: `auth.uid() = user_id` para SELECT y UPDATE; solo `service_role` para INSERT
    - _Requirements: 5.2_
    - **COMPLETED** 2026-09-05 — File: `supabase/migrations/20260905000002_nft_achievements.sql` ✅

  - [x] 20.2 Migración `carbon_savings_log` y `carbon_emission_factors`
    - `carbon_savings_log`: device_id TEXT, co2_grams_saved >= 0, kWh_saved >= 0, period_start, period_end, verification_hash UNIQUE, used_for_nft BOOLEAN; constraint `period_end > period_start`
    - `carbon_emission_factors`: region_code UNIQUE, kg_per_kWh > 0, source, updated_at; INSERT default row `('DEFAULT', 0.233, 'IEA World Average 2023')`
    - Sin RLS de usuario en `carbon_savings_log` (el device agent escribe via service_role)
    - _Requirements: 6.1, 6.2_
    - **COMPLETADO** 2026-09-05 — Migration file: `supabase/migrations/20260904000001_carbon_tables.sql`

- [ ] 21. Implementar `server/services/carbonService.ts` extendiendo carbonCalculator.ts
  - [x] 21.1 Implementar `generateVerificationHash`, `recordVerifiedCarbonSavings`, y `getCarbonNFTEligibility`
    - `generateVerificationHash(deviceId, co2Grams, periodStart, periodEnd)` → SHA-256 determinista, función pura
    - `recordVerifiedCarbonSavings(...)` → solo registra si `co2GramsSaved >= CO2_LOG_THRESHOLD_GRAMS (100)`, inserta en `carbon_savings_log`
    - `getCarbonNFTEligibility(userId, deviceId)` → suma savings del device, retorna `{ eligible, totalGrams, missingGrams }`
    - Importar `calculateCarbonSaved` y `calculateEquivalents` de `carbonCalculator.ts` existente; no duplicar lógica
    - _Requirements: 6.1, 6.2, 6.4_

  - [ ]* 21.2 Property test P8 (carbon): savings bajo threshold no generan registro
    - **Property 8 (carbon): `recordVerifiedCarbonSavings` no inserta cuando `co2GramsSaved < 100`; inserta exactamente 1 registro cuando `>= 100`**
    - **Validates: Requirements 6.2**

  - [~] 21.3 Implementar endpoint de reporte de carbono y retiro de Carbon NFT
    - `GET /api/v1/carbon/report?month=YYYY-MM` → `requireAuth`, plan >= premium; retornar `CarbonReportResponseSchema` con equivalentes (tree_days, km_not_driven)
    - `POST /api/v1/nft/:tokenId/retire` → `requireAuth`; verificar elegibilidad, validar `co2Grams` contra `carbon_savings_log`, marcar `is_retired = true` en `nft_achievements`, setear `used_for_nft = true` en savings
    - Retornar 403 si plan es `free` y intenta retiro (requiere premium)
    - _Requirements: 6.3, 6.4, 6.5_

  - [ ]* 21.4 Property test P9 (carbon NFT): inelegibilidad cuando total < 1000g
    - **Property 9: `getCarbonNFTEligibility` retorna `eligible=false` para cualquier `totalGrams < 1000` (CO2_NFT_THRESHOLD_GRAMS)**
    - **Validates: Requirements 6.4**

- [ ] 22. Extender endpoints de NFT existentes para logros y modo off-chain
  - [~] 22.1 Extender `POST /api/v1/nft/mint` para validar límite free (3 NFTs) y modo off-chain
    - Verificar `nft_count < 3` para usuarios `free`; retornar 403 con `NFT_PLAN_LIMIT_REACHED` si supera
    - Si `NEXT_PUBLIC_BLOCKCHAIN_ENABLED !== 'true'`: insertar en `nft_achievements` con `on_chain_tx = null`; opcionalmente generar stub de certificado PDF
    - Si `NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true'`: delegar a Solana (mantener contrato existente de `nftMarketplaceService`)
    - Registrar `revenue_events` para la comisión de plataforma en ventas secundarias (2.5%)
    - _Requirements: 5.1, 5.2, 5.4, 5.6_

  - [~] 22.2 Implementar `GET /api/v1/nft/my-achievements`
    - `requireAuth`, retornar lista de NFTs del usuario con metadatos, estado on-chain/off-chain y listing_price_bye
    - _Requirements: 5.5_

- [~] 23. Checkpoint Fase 5 — NFT y carbon
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `POST /api/v1/nft/mint` retorna 403 con `NFT_PLAN_LIMIT_REACHED` para el 4to NFT en plan free
  - Verificar que `GET /api/v1/carbon/report` retorna 403 para usuarios free
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 6 — Seguros de Bienestar y Liquidación de Ingresos

- [x] 24. Crear migración `wellness_score_weights` ✅ COMPLETADO 2026-09-05
  - [x] 24.1 Migración con constraint `SUM(weights) ≈ 1.0` ✅ COMPLETADO 2026-09-05
    - DDL según design §3.1: screen_time DEFAULT 0.35, curfew 0.30, app_diversity 0.20, co2_reduction 0.15 ✅
    - Constraint `ABS((screen_time + curfew + app_diversity + co2_reduction) - 1.0) < 0.001` ✅
    - Sin RLS de usuario (tabla de configuración global; solo `service_role` puede modificar) ✅
    - _Requirements: 10.2_ ✅
    - **COMPLETADO** 2026-09-05 — Migration file: `supabase/migrations/20260905000001_wellness_score_weights.sql`

- [x] 25. Implementar `server/services/wellnessInsuranceService.ts` ✅ COMPLETADO 2026-09-05
  - [x] 25.1 Implementar `calculateWellnessScore` y `validateInsuranceAccess` ✅ COMPLETADO 2026-09-05
    - `calculateWellnessScore(metrics, weights)` → suma ponderada normalizada en `[0, 1]`; función pura sin efectos de red ✅
    - `validateInsuranceAccess(orgId)` → false si `partner_type != 'insurance'` o contrato no activo o DPA no firmado ✅
    - Validar inputs con `WellnessMetricsSchema` y `z.object({ screenTime, curfew, appDiversity, co2 })` para pesos ✅
    - Función helper `getWellnessWeights()` para cargar pesos desde DB ✅
    - Función helper `validateNoIndividualData()` para validación de privacidad ✅
    - _Requirements: 10.1, 10.2_

  - [x] 25.2 Property test P23 & P24: wellness score y validación de datos ✅ COMPLETADO 2026-09-05
    - **Property 23: `calculateWellnessScore(metrics, weights)` está en `[0, 1]` e igual a la suma ponderada normalizada para cualquier `(metrics, weights)` válidos con pesos que sumen 1.0** ✅ PASSED (11 tests)
    - **Property 24: Solicitud de datos individuales retorna 403** ✅ PASSED (10 tests)
    - **Validates: Requirements 10.2, 10.3** ✅
    - Tests ejecutados: 23/23 passing (Property-based testing with fast-check)
    - File: `server/services/wellnessInsuranceService.test.ts`

  - [~] 25.3 Implementar endpoint `POST /api/v1/insurance/wellness-score`
    - Validar `partner_type = 'insurance'` via `validateInsuranceAccess`; retornar 403 con `PARTNER_TYPE_MISMATCH` si no
    - Retornar `WellnessScoreResponseSchema` con `cohort_id`, `cohort_size >= 100`, `wellness_score`, `calculated_at`
    - Rechazar con HTTP 403 + registrar en `data_access_audit` si la request incluye `user_id` o `device_id` individual
    - Leer pesos desde `wellness_score_weights` en Supabase (no hardcodear)
    - _Requirements: 10.1, 10.2, 10.3_

  - [ ]* 25.4 Property test P24: solicitud de datos individuales retorna 403
    - **Property 24: cualquier request que incluya `user_id` o `device_id` en el body o query params del endpoint de wellness-score recibe HTTP 403 y genera registro en `data_access_audit`**
    - **Validates: Requirements 10.3**

- [ ] 26. Implementar liquidación mensual de $BYE para usuarios opt-in
  - [~] 26.1 Implementar función `runMonthlyBYELiquidation` en `revenueService.ts`
    - Agregar `runMonthlyBYELiquidation(month: string)` que consulta `data_consent_records` activos del período, calcula distribución via `calculateDataRewardDistribution`, acredita $BYE a cada usuario via `recordBYETransaction`, y registra el evento en `revenue_events`
    - Generar reporte exportable CSV/JSON con `totalDistributed`, `platformRetained`, y detalle por usuario (sin PII)
    - _Requirements: 11.4_

  - [~] 26.2 Implementar `GET /api/v1/admin/revenue/liquidation-report?month=YYYY-MM`
    - Solo accesible con JWT admin
    - Retornar CSV y JSON según `Accept` header
    - _Requirements: 11.4_

- [~] 27. Checkpoint Fase 6 — Seguros y liquidación
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Verificar que `POST /api/v1/insurance/wellness-score` retorna 403 para org con `partner_type != 'insurance'`
  - Verificar que `GET /api/v1/admin/revenue/liquidation-report` retorna 401 con JWT de usuario no-admin
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

### FASE 7 — Variables de entorno y wiring final

- [x] 28. Actualizar `.env.example` con todas las variables nuevas de monetización
  - [x] 28.1 Agregar variables de blockchain, revenue y insurance a `.env.example`
    - Agregar: `SOLANA_TREASURY_ADDRESS`, `SOLANA_RPC_URL`, `SOLANA_TREASURY_MIN_BALANCE`, `NEXT_PUBLIC_BLOCKCHAIN_ENABLED`, `ADMIN_ALERT_EMAIL`
    - No agregar valores reales; solo nombres y comentarios descriptivos de su propósito
    - Verificar que ninguno de los nombres ya existe en `.env.example` para evitar duplicados
    - _Requirements: 3.5, 11.3_

- [ ] 29. Wiring de todos los routers en `server/index.ts`
  - [~] 29.1 Montar todos los nuevos routers bajo `/api/v1/`
    - `subscriptionsRouter` → `/api/v1/subscriptions`
    - `tokensRouter` → `/api/v1/tokens`
    - `dataConsentRouter` → `/api/v1/data-consent`
    - `b2bMarketplaceRouter` → `/api/v1/public`
    - `carbonRouter` → `/api/v1/carbon`
    - `insuranceRouter` → `/api/v1/insurance`
    - `adminRevenueRouter` → `/api/v1/admin/revenue`
    - Verificar que no hay conflictos de rutas con routers existentes (`/devices`, `/auth`, `/payments`)
    - _Requirements: todos los endpoints de §4.1 del design_

- [~] 30. Checkpoint final — integración y typecheck
  - Ejecutar `npm run type-check` en `server/` sin errores
  - Ejecutar `npm run lint` si existe; resolver todos los warnings
  - Ejecutar `npm test` (subset de tests de monetización) o el comando de smoke configurado
  - Verificar que `GET /api/v1/public/docs` retorna un JSON schema OpenAPI válido sin auth
  - Verificar que no hay rutas que retornen 500 sin manejo de error explícito
  - Asegurarse de que todos los tests pasan, preguntar al usuario si surgen dudas.

---

## Notes

- Tasks marcadas con `*` son opcionales y pueden omitirse para un MVP más rápido; los property tests son el coverage que garantiza las 27 propiedades del design
- Cada task referencia los requisitos específicos del documento de requirements para trazabilidad
- El orden de las fases respeta GTM: Familias (Fase 1) → Empresas (Fase 2) → Token (Fase 3) → Data Economy (Fase 4) → NFT/Carbon (Fase 5) → Seguros (Fase 6)
- El feature flag `NEXT_PUBLIC_BLOCKCHAIN_ENABLED` controla toda la lógica on-chain; cuando es `false`, el sistema opera 100% off-chain sobre Supabase
- `MIN_COHORT_SIZE = 100` y `CO2_NFT_THRESHOLD_GRAMS = 1000` son invariantes de privacidad/compliance; no bajarlos sin decisión explícita documentada en `.kiro/trace/decisions/`
- Las migraciones SQL deben crearse con timestamp real en el nombre (ej: `20260901120000_subscription_events.sql`) para que Supabase CLI las ordene correctamente
- Property tests usan `fast-check` (`fc`); si no está instalado en `server/`, agregar `npm install --save-dev fast-check` antes de la tarea 2.2

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "11.1", "11.2", "15.1", "15.2", "20.1", "20.2", "24.1"] },
    { "id": 1, "tasks": ["2.1", "4.1", "12.1", "16.1", "16.4", "21.1", "25.1", "28.1"] },
    {
      "id": 2,
      "tasks": [
        "2.2",
        "2.3",
        "2.4",
        "4.2",
        "4.3",
        "4.4",
        "12.2",
        "12.3",
        "16.2",
        "16.3",
        "16.5",
        "16.6",
        "17.1",
        "21.2",
        "21.4",
        "25.2"
      ]
    },
    {
      "id": 3,
      "tasks": [
        "2.5",
        "4.5",
        "6.1",
        "7.1",
        "8.1",
        "12.4",
        "17.2",
        "17.3",
        "17.4",
        "17.5",
        "21.3",
        "22.1",
        "25.3"
      ]
    },
    {
      "id": 4,
      "tasks": [
        "3.1",
        "3.2",
        "6.2",
        "7.2",
        "7.3",
        "8.2",
        "13.1",
        "18.1",
        "18.2",
        "22.2",
        "25.4",
        "26.1"
      ]
    },
    { "id": 5, "tasks": ["3.3", "9.1", "9.2", "21.4", "26.2"] },
    { "id": 6, "tasks": ["29.1"] }
  ]
}
```

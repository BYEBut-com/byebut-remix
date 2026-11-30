<!-- markdownlint-disable MD029 -->

# Auditoría E2E del Squad — 2026-11-27

> **ESTADO 2026-11-27 (post-fix P0+P1+P2)**: las tres iteraciones de fixers fueron procesadas y verificadas (typecheck limpio en server y landing-next tras cada una, `byebut-api` reiniciado healthy). Detalle completo en `docs/STATE.md`.
>
> **P0 resuelto**: `/graphql` cerrado con auth+membresía en todos los resolvers; `domain_metrics` persiste desde battery al boot (verificado en vivo); `dashboard_state` persistencia real; engines sondea health; monitoring contract completo (6 componentes); host-metrics endpoint nuevo; JSONL gigantes fuera de git; migraciones `20261115000000_missing_pool_tables.sql` (29 tablas) + `20261127000002_missing_rpcs.sql` (14 RPCs); pix/solana-pay ahora 501 honestos; DELETE biological policies, demo sso, energy discover, compliance POST, tab NFT default→polygon.
>
> **P1 resuelto**: `/api/ide/*` ya existía completo — se agregó auth faltante en `multiverse`+`tech-radar`; `DisruptiveAppGenerator` fake → simulación client-side honesta; imperial-intelligence: 4 proxies nuevos en `agent.ts` → :8080 (verificado end-to-end); blog/rss+recommendations+md-rewrite+orbita+media-health ya existían; 501s con UI honesta (subagent-executor muestra estado real del swarm); observer freshness en Compass + `/system/events`; ~200 archivos muertos borrados — `lib/{metrics,api-auth,agentRouter,solana,proxyBackend}` resultaron VIVOS (falsos positivos restaurados).
>
> **CORRECCIÓN (auditoría dead-code corrida 7, 2026-11-30)**: el "0 imports" era falso positivo del grep — `lib/{metrics.ts,metrics.test.ts,api-auth.ts,agentRouter.ts,proxyBackend.ts}` tienen consumidores reales en route handlers `src/app/api/**` (checkout, leads, metrics, energy/*, esg/certificates, generator, media/adaptive, nft/mint) y siguen vivos. Sí se borraron: `PredictionsPanelV2`, `PredictionCard`, cards `ecosystem/` (+stories), `RustSidecarErrorBoundary`, `navigation/CrossSectorNav`, `mobile/{BottomNav,CollapsibleSearch}`, `brand/brand/Logo.examples`. Nota: `lib/solana/*` SÍ tiene consumers (`/dashboard/nft` lo usa — verificado en corrida 3, 2026-11-29); la sospecha de dead code era otro falso positivo.
>
> **P2 resuelto**: duplicados frontend (supabase unificado; StatusIndicator/StructuredData quedan, APIs divergentes documentadas) y server (mercadoPago fork legacy borrado, apiV2Router eliminado, 3 middleware + 9 servicios muertos borrados, apiKeys.js era falso positivo); mult-mounts documentados, rewrites muertos fuera, video-studio fake success eliminado, 44 scripts archivados, tenancy dual mapeada; NFT mint/image_url/buyListing/isCarbonListing/demo-data corregidos.
>
> **Obsoletos del audit original** (ya existían en Next route handlers): `/api/auth/session`, `/api/auth/reset-password`, `/api/admin/access`, `/api/checkout`, `/api/referrals`, DELETE org employees/departments.
>
> **ESTADO 2026-11-28 (post-fix P3/iteración grande)**: los 4 frentes estructurales procesados. **Tenancy dual**: NO es fusión — son dos tenants de dominio distinto (`organizations` B2B vs `accounts` consumer/institucional); resuelto con `docs/TENANCY_MODEL.md` + `server/services/tenancy.ts` (`resolveTenant`/`assertTenantAccess`) + vistas `tenants_unified`/`tenant_memberships_unified` en `20261128000001` — APLICADA a remoto 2026-11-28. Convergencia real = plan que requiere aprobación humana. **Pricing ×3**: consolidado en `packages/pricing` (`@byebut/pricing` SSOT); fork `pricingMultiModel.ts` eliminado; divergencia real encontrada — marketing mostraba $19/$35/$75 pero el cobro real es $6.99/$9.99 → todo el front ahora muestra lo cobrable. **carbon_orders**: entrega on-chain honesta vía attestation L1 (`carbonOrderDelivery.ts`) + endpoint delivery status; mint de créditos on-chain bloqueado (sin contrato/keys — documentado en CARBON_DOMAIN §4c). **mfaService**: cableado al path Express (`/api/v1/auth/mfa` + challenge con mfa_token) — prod-web usa Supabase directo, MFA web requiere decisión (nativo Supabase o portar challenge). **DB residuals**: `type_alignment` corregida (NOT NULL parity + unique index), views `devices`/`smart_tv_devices` versionadas en `20261128000002`, `docs/GDPR_RPC_REVIEW.md` creado (hallazgos serios: RPCs SECURITY DEFINER sin auth check, `process_pending_deletions` marca completed sin purgar). **Extra**: `layer2Wallet /bridge/settle-l1` fabricaba `l1_tx_hash` → ahora 501 honesto.
>
> **Estado migraciones**: TODAS aplicadas a remoto 2026-11-28 (db push --include-all tras reconciliar contra dump de prod — reports/prod-schema-2026-11-28.json). **Pendiente humano**: (`type_alignment` corregida + `missing_views` requieren verificación contra `pg_get_viewdef`); revisar `GDPR_RPC_REVIEW.md` antes de confiar en los RPCs en prod; decisión MFA en prod-web; convergencia tenancy real; tiers aspiracionales $19/$35/$75 (hoy sin pasarela).
>
> Iteración delegada: 4 subagentes auditaron en paralelo (código muerto, contratos API, telemetría, datos/migraciones) + verificación en vivo del orquestador.
> **Estado**: P0+P1+P2+P3 resueltos (ver status arriba). Backlog restante: solo ítems que requieren decisión/aprobación humana o acceso a prod — cada ítem tiene evidencia (archivo:línea); verificar contra disco antes de actuar (precedencia: disco > docs).

---

## 🔴 P0 — Crítico (seguridad / producción rota)

### Seguridad

1. **`/graphql` público sin auth** — `server/index.ts:459` monta `graphqlHandler` solo con rate limiter. JWT opcional en `server/graphql/handler.ts:73-91`; sin él, `user=null` y los resolvers corren con `supabaseAdmin` (service role, bypass RLS). `organizations`, `organization(id)`, `devices`, `device`, `Subscription` devuelven datos de CUALQUIER org sin verificar membresía. → Exigir auth en mount o por resolver.
2. **`POST /api/auth/session` 404** — `contexts/AuthContext.tsx:24` lo llama en cada login/refresh; `server/routes/auth.ts` no tiene `/session`. La cookie de sesión nunca se sincroniza server-side.
3. **`POST /api/auth/reset-password` 404** — `auth-store.ts:249` + `authentication-form.tsx:188`, `auth-modal.tsx:167`, `signup/page.tsx:144`. Flujo "olvidé mi contraseña" muerto.
4. **`POST /api/checkout` 404** — `BillingContent.tsx:66`, `GlobalUniversalCheckoutModal.tsx:189`. No hay mount ni route handler (el test `checkout-proxy.test.ts` importa un archivo inexistente).
5. **`POST /api/payments/{solana-pay,pix}` 404** — `GlobalUniversalCheckoutModal.tsx:137,162`. Dos tabs de pago muertos.
6. **`GET /api/admin/access` 404** — `app/admin/page.tsx:95`. Gate de `/admin` depende de esto (verificar fallback en `lib/admin-access.ts`).
7. **`DELETE /api/v1/biological/policies/:id` 404** — `PoliciesPanel.tsx:808`; `biological_healing.ts` no tiene DELETE.
8. **`GET /api/v1/compliance/download-report` 405** — `SecurityCompliancePanel.tsx:82` usa GET; backend solo POST (`complianceMetrics.ts:275`). `DownloadSecurityReport.tsx` usa POST bien → dos contratos divergentes.
9. **`GET /api/v1/energy/discover` 405** — `energy-discovery/page.tsx:64`; backend es POST `/discover`.
10. **`DELETE /api/v1/organizations/:id/{employees,departments}/:xid` 404** — `organizationPeople.ts` solo GET/POST; botones eliminar de enterprise dashboards rotos.
11. **`POST /api/v1/organizations/demo/sso/config` 405** — `EnterpriseOnboardingWizard.tsx:169`; backend solo GET.
12. **`PUT /api/v1/organizations/demo`** — cae en `PUT /:id` con id='demo' → handler equivocado.
13. **`/api/v1/solana/{wallet-miners,mint-cnft}` 404** — `dashboard/nft/page.tsx` con `'solana'` como default del selector → tab principal NFT roto por defecto.
14. **`/api/referrals` 404** — `dashboard/referrals/page.tsx:154`, `authentication-form.tsx:168`. Página en nav sin backend.

### Datos / schema

15. **~27 tablas productivas SIN CREATE TABLE versionado** — el backend usa `pg` pool (`DATABASE_URL`→`localhost:5432/byebut_db`) para `generated_apps`, `app_secrets`, `prediction_markets`, `market_bets`, `audit_events`, `merkle_roots`, `error_patterns`, `learning_*`, ~10 de sustainability/ESG, `recovery_policies`, `user_segments`, etc. Migración `20261120000001_studio_gallery.sql` hace ALTER sobre `generated_apps` que ninguna migración crea → **falla en Supabase fresco**.
16. **14 RPCs de producción sin definición en migraciones** — incluidos los de borrado GDPR/COPPA (`minorDataDeletionService`, `deletionService`), verificación de códigos, `check_database_health`, advisory locks. Rotos fuera del prod actual.
17. **JSONL gigantes trackeados en git** — `.agents/training/canonical/self_generated/battery_inbox.jsonl` **109MB** + `prediction_feedback.jsonl` **69MB**, force-included por `.gitignore`. Además `battery.rs` hace ~3 lecturas completas del archivo por cada append (dedup O(n) + count_lines) y `agent_instinct.rs:195-227` re-parsea los 98MB cuando cambia mtime → I/O brutal. → `git rm --cached`, rotación, índice de dedup persistente.
18. **Triple store de consentimientos sin sincronizar** — `user_consents` / `data_consent_records` / `consents`; revocar en una no revoca en las otras → riesgo GDPR/COPPA. Igual `audit_log` vs `audit_logs`.
19. **`devices`/`child_devices`/`smart_tv_devices` son VISTAS en prod** sobre `devices_unified`, pero `publicApi.ts:321-331` inserta columnas `platform`/`metadata` que pueden no existir en la vista → POST `/api/public/v1/devices` probablemente falla. Ghost restore crearía tablas con esquema distinto en deploy fresco.
20. **Tipos incompatibles en batch2** — `carbon_metrics.user_id` quedó TEXT mientras tablas hermanas usan uuid (`20261123000008` vs `20261123000009`).

### Telemetría fake (miente al operador)

21. **`save/load/sync_dashboard_state` del :8087 = teatro total** — `rust-prediction-sidecar/src/api/predictions.rs:2589-2619`: save no persiste nada, load devuelve valores hardcodeados (`most_used_engine:"diana"`, peak hours inventadas). Consumidor: `useDashboardState.ts` → `InnovationHubPanel` en `/admin/internal/innovation`.
22. **`GET /api/v1/predictions/engines` catálogo estático** — `predictions-rust.ts:455-463` devuelve 6 engines `status:'available'` sin sondear health.
23. **UnifiedMonitoringDashboard**: backend `/monitoring/health` (`monitoring.ts:48-56`) devuelve `{redis,r2,nonceCache}` pero el front espera también `database`,`rustSidecar`,`nextjs` → 3 tarjetas "Unknown" eternas; `security.auth.*` nunca se devuelve → "N/D" permanente; sección system metrics nunca renderiza (`systemMetrics` siempre null).

---

## 🟠 P1 — Alto (features rotas / observabilidad)

24. **`domain_metrics` del prediction sidecar volátil** — `HashMap` en memoria (`predictions.rs:40,54`); accuracy por dominio se pierde en cada restart. La battery tiene los datos (`prediction_feedback.jsonl`) pero nadie reconstruye al boot → las métricas de `/admin/internal/predictions` mienten tras cada deploy.
25. **`/api/ide/*` ~10 llamadas 404** — `IDEDashboard.tsx`, `MultiversePanel`, `TechRadarPanel`: no existe mount `/ide` en Express ni rewrite. Explorador/multiverso/tech-radar del IDE muertos.
26. **`POST /api/v1/generator` 404** — `DisruptiveAppGenerator.tsx:129` (`/ide/app-generator`).
27. **`/api/blog/rss`, `/api/blog/recommendations`, rewrite `/api/md/blog/:slug*` 404** — `src/app/api/` NO existe (solo `llms-full.txt/route.ts`); feature AEO rota.
28. **`/api/orbita/{weather,geocode}` 404** — `OrbitaExperience.tsx:186,231`.
29. **`/api/agent/imperial-intelligence/*` 404 ×4** — `useImperialIntelligence.ts` usado por página pública `/predictions`.
30. **`GET /api/v1/organizations/demo/sso/config`** ya listado; seeds peligrosos: `seed-demo-parent.ts`, `seedSchoolDemo.ts` (consulta `school_institutions` que nunca se creó), `seedDatabase.ts` — sin guard de entorno, pueden correr contra prod.
31. **Simulador escribe en tablas canónicas** — `simulatorService.ts` + `routes/state.ts` escriben `family_state`, `xp_transactions`, etc. sin flag `is_simulated` → contamina métricas reales.
32. **Endpoints 501 sin UI honesta** — `subagents.ts` (`/metrics`, `/executor/metrics`, `/:taskId/cancel`, `/state`) y `autonomous-rust.ts` (`executor/run-all-roadmaps` → usado por `/admin/internal/subagent-executor/page.tsx:95` que siempre falla). Engine en `_attic/`.
33. **Prediction-based routing del orquestador es scaffolding** — `rust-autonomous-sidecar/src/subagents/mod.rs:360-369`: loguea "habilitado" y cae a rule-based (TODO integrar PredictionBridge).
34. **Sin métricas de host** — CPU/RAM/disco/red no se miden en ningún lado; la UI de `UnifiedMonitoringDashboard` existe pero `systemMetrics` siempre null. No hay `/api/v1/system/host-metrics`.
35. **Observer sin alerta de frescura** — tab Eventos depende de `agent-observer` escribiendo `events-<hoy>.jsonl`; último archivo visto `events-2026-11-26.jsonl`. Si el observer muere, la consola muestra "sin eventos" sin distinguir de "observer caído".
36. **Learning loops del IDE aislados** — los 5 hooks (`useFeedbackLoop`, `useMetaLearningEngine`, etc.) persisten solo en localStorage del browser: no cruzan dispositivos, no alimentan la battery.
37. **Sin tracing de latencia Express→sidecar** — solo circuit breaker binario; Compass mide probes pero no latencia de rutas de negocio.

---

## 🟡 P2 — Deuda estructural

### Código muerto/huérfano (verificado por grep de imports — NO re-auditar)

- **~20 hooks muertos** en `landing-next/src/hooks/`: useAbTest, useAutonomousAgents, useChildDevices, useConnectivityMonitoring, useContentGeneration, useDashboardMode, useDeviceManagement (+arrastra useRealTimeUpdates), useGamification, useLongPress, useParallax, usePinchZoom, useSwipe, useMultiProductPricing, useOrchestrationChain, useOrchestrator, usePaywall, useRustSidecar, useSwarmAIReal, useSwarmDecisions, useToastNotifications (dup de use-toast), useUserContext, useWebSocket.example.
- **6 contexts muertos**: AppUIContext, ui-store, I18nContext, ThemeContext, context-theme, ab-testing-context (+ `src/i18n/hooks.ts`).
- **~26 secciones story-only** en `components/sections/` (AcademySection, HeroPremium, SmartQuiz, Sustainability, etc.) + barrels sin uso.
- **Directorios completos muertos**: `components/security/`, `components/ui-states/`, `components/onboarding/`, `components/organisms/`.
- **Componentes sueltos**: ABTesting.tsx (colisión de nombre con context), LanguageSwitcher, AccessibleButton, SegmentSelector, ThemeToggle, NeuroHeatmapOverlay, PredictionsPanelV2+PredictionCard, SubscriptionManager, VoiceAgentInterface, WebAuthnAuth, ByeButIcons, PaywallContextual, ErrorAlert, dashboard/ErrorBoundary (≠ error-boundary.tsx vivo), widgets/DashboardErrorBoundary, RarityBreakdown, FeedbackLoopMonitor, `interactive/*` (8 story-only), `ui/*` story-only (~15).
- **`lib/` muertos**: agentRouter, localDatabase, marketing-client, plan-pricing (3er sistema de precios), proxyBackend, secureStorage, syncEngine, metrics, api-auth, formValidator, solana/, web3/hooks/ (4), segment-themes, gamification/types, carbonCalculator, heatmap-wasm.
- **server**: `apiV2Router` vacío montado en `/api/v2` (loader.ts:524-526); mount `/api`→apiV1Router duplica superficie (deuda aceptada); ~50 servicios "verificar" (lista en transcript); middleware posiblemente sin uso (apoptosisRateLimiter, checksumValidation, cookies, dpaValidation, ed25519Verification, egressFilter, extractTenantId, featureFlags, internalToken, redis-init, subscriptionTier, usageLimits, webhookSecurity, adminAuth).
- **Posible import roto**: `publicApi.ts:25` importa `../services/apiKeys.js` pero solo existe `apiKeys.d.ts` → **verificar**.
- **Scripts one-off**: ~100+ en `scripts/` (migraciones ya aplicadas) → archivar.

### Duplicados divergentes

- Pricing ×3 (`pricing.ts` vivo, `pricing-view.ts` vivo, `plan-pricing.ts` muerto).
- `useABTesting` ×2 (components/ABTesting.tsx vs contexts/ab-testing-context.tsx — trampa de imports).
- StructuredData ×3, ScrollToTop ×2, ScrollReveal ×2, StatusIndicator ×2 (molecules vs widgets), ErrorBoundary ×2.
- supabase client ×2 (`supabase.ts` vs `supabase-client.ts` — ambos con consumidores).
- `notificationService.ts` vs `notifications.ts`; `secretManager.ts` vs `secretsManager.ts`; `mercadoPago.ts` vs `mercadoPago/` — decidir canónico.
- Dos "NFT marketplaces" (`/dashboard/nft` on-chain vs `/dashboard/marketplace/nft` eco-points) — confuso, unificar.
- `nft_collection.image_url` no existe en DB (cards usan placeholder).
- Tenancy dual: `accounts`+`account_members` vs `organizations`+`organization_members` — GraphQL usa orgs, otras rutas usan accounts.
- Multi-mounts frágiles: `/api/v1/predictions` ×3, `/api/v1/carbon` ×3, `/api/v1/webhooks` ×2, `/api/v1/dashboard` ×2, `/api/v1/challenges` vs `/api/v1/simulator/challenges`. Rewrites muertos: `/api/v1/{apps,auth}/*` → :8080 sin scope.
- `video-studio/page.tsx:380-387` devuelve "✅ Video encolado (simulado)" ante 404/405/401 → éxito falso; imports muertos ImageGallery/VideoComposer.
- Migraciones duplicadas de CREATE TABLE (carbon_metrics, usage_logs, etc.) — IF NOT EXISTS hace ganar a la primera, orden frágil.
- `codeCloneArmyLicenseService.ts:86-119` crea tablas en runtime (duplicación con migración).

### Endpoints latentes rotos (sin consumidores hoy — limpiar o implementar)

- `GET /api/v1/nft/yield-summary` (useYield.ts), `GET /api/gamification/device/:id` (api.ts:916), `/api/user/preferences` (useDashboardMode — hook muerto), `/api/media-health`.

---

## 🟢 Verificado REAL (no tocar / referencia de qué funciona)

- **Pulso**: verdict, power/status, capacity (event bus con p50/p95/p99 + calibración), repair-approvals — todo real (:8084).
- **Compass**: `compass/state` fan-out real a 11 probes + Redis + Ollama + Supabase + disco; scoring determinista; persiste en `.agents/data/compass/`.
- **Escuadra**: `square/state-latest.json` real vía `/square/sweep`.
- **Agentes**: registry HashMap real + tasks async 202 + SSE (:8084). Event bus, power governor, duo traces, evolution ledger, guardian briefing — todos con persistencia real.
- **Eventos/Logs/Batería/Código**: tail real de jsonl/logs, `batteryStats` camina `.agents/training/**/*.jsonl`, lectura FS con allowlist.
- **Cobertura API**: ~85-92% de ~680 llamadas frontend resuelven a handler real.
- **Auth principal** `/api/auth/*` (register/login/me/refresh/otp/oauth) ✓; WebAuthn ✓; Smart TV 12 endpoints ✓; game-dev proxy :8090 ✓; zkp/co2/blind-relay → :8091 ✓; analyze/presentation/udlp → :8080 ✓; llm/chat → :8092 ✓.
- **Live check 2026-11-27**: :8091 estaba CAÍDO (pm2 "stopped", AddrInUse en err.log) → reiniciado, /health 200. Sin auto-recovery: investigar por qué pm2 lo dejó stopped.

---

## Orden sugerido de iteraciones del squad

1. **Seguridad primero**: cerrar `/graphql` (auth + membership), `/api/auth/session`, `reset-password`, `/api/admin/access`.
2. **Datos que mienten**: domain_metrics persistentes, engines health real, monitoring contract fix, dashboard_state honesto.
3. **Pagos/checkout**: `/api/checkout`, solana-pay, pix, referrals.
4. **JSONL/git**: sacar battery del repo, rotación, dedup index.
5. **Schema**: versionar ~27 tablas + 14 RPCs, arreglar studio_gallery, unificar consentimientos.
6. **Limpieza masiva**: código muerto listado arriba (borrables con confianza media — verificar stories/tests primero).
7. **Observabilidad**: host metrics, observer freshness, latencia sidecar, learning loops → battery.

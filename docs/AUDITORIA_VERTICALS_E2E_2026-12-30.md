# Auditoría E2E de Verticales — loop completo por vertical

> **Fecha**: 2026-12-30 (hora Uruguay) · **Tipo**: auditoría estática + probes en vivo · **Alcance**: las 47 rutas `/dashboard/*` + `/games/casino` + `/studio`
> **Método**: scan transitivo de imports en `landing-next/src` (page → components → hooks → lib), índice de `server/routes` (auth/tablas/sidecars/pagos por archivo), probes HTTP reales contra Express `:3102` y sidecars.
> **Leyenda de estado**: ✅ verificado (código + mount + datos) · 🟡 parcial (montado pero con gaps) · 🔴 roto/ausente · ⚪ interno/redirect (no es vertical de usuario final)

---

## 0. Arquitectura global del loop (aplica a todos los verticales)

```
Navegador
  └─ /dashboard/<v>  (Next.js, landing-next :3100)
       ├─ layout.tsx: guard Supabase (sesión) + gateo por account_type
       │    (family/enterprise/school/government/healthcare) + ORG_VERTICAL_SEGMENTS
       ├─ page.tsx → componente de vertical (src/components/<area>/)
       └─ authenticatedFetch('/api/v1/...')  ← cookie byebut_session / JWT
            │
            ├─ Next route handlers propios (81 rutas en src/app/api/*)
            │    ganan siempre sobre el rewrite (filesystem primero)
            │
            └─ rewrite /api/:path* → Express :3102 (BACKEND_URL)
                 └─ server/routes/loader.ts → apiV1Router
                      ├─ auth: extractJWT/authenticateUser (estricto → 401)
                      │        requireAuthDevBypass (dev-bypass → auto-user)
                      ├─ supabaseAdmin → Postgres (tablas por vertical)
                      ├─ proxies a sidecars Rust (:8080-:8096) con x-sidecar-key
                      └─ Mercado Pago (payments.ts, primaryProvider: mercadopago)
```

**Hechos estructurales verificados**:

1. **Doble superficie de API**: 81 route handlers en `landing-next/src/app/api/*` (Next) conviven con ~253 archivos de rutas Express. Next gana en paths duplicados (ej. `/api/v1/nft/mint`, `/api/v1/esg/certificates`, `/api/v1/solana/*`, `/api/payments/*`, `/api/checkout`).
2. **Auth de dashboard**: `dashboard/layout.tsx` exige sesión Supabase (o cookie `byebut_session` de Express login), gatea por `user_metadata.user_type` y redirige verticales internos. **En este entorno corre con dev-bypass activo**: `requireAuthDevBypass` autentica un usuario sintético sin org → los endpoints org-scoped devuelven `404 NO_ORGANIZATION` (no es "ruta rota", es "falta org").
3. **Persistencia**: casi todo va a Supabase (`supabaseAdmin`, service role → RLS bypaseada, scoping hecho a mano por `org_id`/`user_id` en el route). Excepciones: `userPreferences` en **Map en memoria** (no persiste), `tasacion` dashboard lee archivos de disco.
4. **Sidecars**: 11 UP al momento del check (`:8080` core, `:8083` media, `:8084` autonomous, `:8087` prediction, `:8090` game-dev, `:8091` core, `:8092` llm, `:8094` tech-lead, `:8096` superarita, `:4040` dev-gateway, `:8085` ws).

---

## 1. Hallazgos globales (afectan a varios verticales)

| # | Hallazgo | Severidad | Evidencia |
|---|----------|-----------|-----------|
| G1 | ~~`GET /api/v1/leaderboard` → 500~~ **RESUELTO 2026-12-30**: typo `entry.users.email` → `entry.profiles.email` (+ rank por índice, `count:'exact'`, fallback sin email). Verificado live: 200 con datos reales | ✅ | `server/routes/leaderboard.ts` |
| G2 | `userPreferences.ts` guarda prefs en `Map` en memoria → se pierden al reiniciar byebut-api (276 reinicios históricos). OJO: ya existe tabla `user_preferences` sin usar | 🟡 | `server/routes/userPreferences.ts:22` |
| G3 | ~~IDOR eco-points~~ **RESUELTO 2026-12-30**: `ecoPoints.ts` ahora exige membresía activa u ownership en TODAS las rutas, y ver/gastar puntos ajenos exige rol gestor. Transfer migrado a RPC `eco_points_transfer_atomic` (advisory lock + débito/crédito atómico, migración `20261230120000` aplicada al remoto). Verificado: FORBIDDEN/NOT_FOUND/INSUFFICIENT_BALANCE correctos | ✅ | `server/routes/ecoPoints.ts` + RPC |
| G4 | `VerticalSpecificsPanel.tsx` existe pero **nadie lo importa** → `/api/v1/{retail,government,healthcare}/specifics` (tablas retail_stores, gov_programs, health_*) es backend huérfano: sin UI y **sin endpoints de escritura** (solo GET) | 🟡 | grep imports = 0; `verticalSpecifics.ts` solo define GET /specifics |
| G5 | Shadowing de auth: para verticales con `verticalSpecificsRoutes`/`officeMetrics` montados antes del factory, el `requireAuth` estricto corre primero → dev-bypass no aplica (401 en vez del 404 NO_ORGANIZATION del factory). Funciona con JWT real, pero el comportamiento difiere por vertical | 🟡 | probes: retail/government/healthcare → 401; legal/sales/service → 404 NO_ORGANIZATION |
| G6 | `requireAuthDevBypass` está ACTIVO en byebut-api (pm2, tsx sobre source vivo) — cualquier ruta "dev" es usable sin JWT en este entorno | 🟡 config | probes devuelven NO_ORGANIZATION (auto-user sin org) |
| G7 | Solana web3: `/api/v1/solana/*` (Next) = **stubs honestos 503** (`SOLANA_NOT_IMPLEMENTED`) salvo los que proxyan; NFT mint sí funciona (Next route + Supabase + carbon_logs) | 🟡 | `src/app/api/v1/solana/mint-cnft/route.ts` |
| G8 | Landing :3100 respondió 200 ahora pero session-check lo marcó DOWN/500 (67 reinicios, host saturado) — estado intermitente | 🟡 | session:check + curl |
| G9 | Redis: `NOAUTH Authentication required` en session-check (rate limiter degradado, mitigado con `RATE_LIMIT_DISABLE_REDIS`) | 🟡 | session:check |
| G10 | Claims ledger: **20 FAIL / 1 warn / 10 pass**; legal-gate: **3 verticales pending** (wallet, nft, fintech); wiring-gate FAIL (deuda de conexiones) | 🔴 claims | `.harness/claims-ledger.json`, `.harness/legal-gate.json` |

---

## 2. Verticales Tier-B genéricos (16) — loop compartido

**Verticales**: `ads, api, content, data, government, healthcare, hospitality, legal, marketing, nonprofit, office, pricing-intelligence, retail, revenue, sales, service`

**Loop E2E** (idéntico para los 16, verificado en `TierBHubDashboard.tsx` + `verticalHub.ts`):

```
page.tsx → <TierBHubDashboard config={verticalKey, categories, ...}>
  ├─ GET /api/v1/organizations            → selector de org (OrgOption[])
  ├─ GET /api/v1/{v}/dashboard?org_id=    → stats {total, active, pending, totalValue}
  ├─ GET /api/v1/{v}/items?org_id=        → lista VerticalItem[]
  ├─ POST/PUT/DELETE /api/v1/{v}/items[/:id] → CRUD
  └─ ForecastPanel (opcional, si config.forecastDomain) → /api/v1/tasacion/session/predict → :8087
```

**Backend**: `createVerticalHubRouter(vertical)` (`server/routes/verticalHub.ts`) montado en `/{v}` para cada uno → tabla **`vertical_hub_items`** (migración `20261209130000`, RLS por `organization_members`, scoping extra por `org_id`+`vertical` en cada query). Auth: `requireAuthDevBypass` + `resolveSessionOrg` (valida membresía real, nunca confía en `org_id` del cliente → 403 si no es miembro).

**Extras por vertical**:
- `api`: suma `DuoAuditBadge` → `POST /api/v1/autonomous-rust/duo` (debate Dúo, :8084).
- `office`, `retail`, `government`, `healthcare`: montan además `officeMetricsRoutes` (métricas) y/o `verticalSpecificsRoutes` (ver G4/G5).
- Todos los `page.tsx` incluyen `ComplianceDisclaimer` donde aplica.

**Estado**: ✅ loop completo funcional (CRUD real, persistencia, org-scoping, export CSV client-side). **Limitación honesta**: es un "hub de registros" genérico — no hay lógica de dominio por vertical (un "retail" es solo items con categoría; las ventas reales están en `retail_sales` pero sin UI, ver G4). Monetización: solo texto + link a `/pricing`.

---

## 3. Verticales Hub-contract (5) — CRUD genérico + router dedicado

**Verticales**: `energy, fintech, logistics, manufacturing, real-estate`

Mismo loop Tier-B (factory → `vertical_hub_items`) **más** endpoints dedicados montados después en `/{v}`:

| Vertical | Router dedicado | Endpoints extra (frontend) | Backend real |
|---|---|---|---|
| `energy` | `energy.ts` (mismo contrato items) + `energy_discovery.ts` | `/energy/discoveries`, `/energy/analyze-molecular`, `/energy/dashboard`, `/smart-tv/billing/quote`, `/smart-tv/org/:id/fleet`, `/carbon/org/:id/eacs|report` | `energy_discovery` → laboratorio de descubrimiento energético (auth JWT); smart-tv → `smart_tv_commands/sessions`; EACs → `energy_attribute_certificates` |
| `fintech` | `fintech.ts` (items) | `/fintech/dashboard`, `/market-data/{observe,series,tasacion}`, `/predictions/crypto/health-score`, `/tasacion-keys[/checkout]`, `/tokens/balance`, `/dlocal/config` | `market-data.ts` = proxy autenticado con whitelist → **:8087 prediction sidecar**; tasacion-keys → `api_keys`+checkout MP; tokens → `bye_token_transactions` |
| `logistics` | `logistics.ts` (items) | `/custody/shipments*` (CRUD+events+verify), `/custody/shipments/:id/custody-transfer`, `/external/trade`, `/devices/list`, `/carbon/org/:id/activities` | `custody.ts` → `shipments, custody_events, custody_flags, carriers` (cadena de custodia con verify); `/track/:tracking_number` público |
| `manufacturing` | `manufacturing.ts` (items) | `/carbon/org/:id/{esrs/e1, api-keys, products, products/:id/items, footprint}` | `carbonOrg.ts` → `emission_activities, activity_emission_factors, api_keys, energy_attribute_certificates` (Scope 3/product carbon footprint) |
| `real-estate` | `real-estate.ts` (items) | `/market-data/*`, `/tasacion-keys*`, `/external/indicators/UY`, `/carbon/org/:id/report` | tasación → :8087 + `api_keys`; indicadores UY → `externalData.ts` |

**Estado**: ✅ CRUD genérico + endpoints dedicados reales (custody chain, carbon org, market-data proxy, tasacion-keys con checkout MP). 🟡 Las "dashboard" de fintech/energy/logistics/manufacturing/real-estate devuelven solo los stats genéricos de items — el dominio específico vive en sub-endpoints que la UI usa parcialmente.

---

## 4. Verticales canónicos (5 account types)

### 4.1 `family` — ✅ el más completo

**UI**: `dashboard/family/page.tsx` (tabs: Hoy / Dispositivos y Modos / Acuerdos y Hábitos / Calendario y Chat) + subpáginas `children`, `challenges`, `community`.

**Loop**:
```
page → useDashboardData (Express :3102, fallback sidecar :8080 para /drp/status)
  ├─ GET /api/v1/dashboard/accounts     → accounts/account_members (resolver account_id)
  ├─ GET /api/v1/dashboard/stats        → dashboard.ts: carbon_logs, screen_time_logs, family_members, eco_points_transactions
  ├─ GET /api/v1/dashboard/devices?account_id → dashboard/devices.ts → devices_unified
  ├─ GET /api/v1/dashboard/challenges   → dashboard/challenges.ts → family_challenges, account_members
  ├─ GET /api/v1/drp/status             → drp.ts → :8080 (DRP core status, smoke tests)
  ├─ /api/v1/child-profiles             → child_profiles
  ├─ /api/v1/family-agreements          → family_agreements
  ├─ /api/v1/family-calendar            → family_calendar
  ├─ /api/v1/family-chat/*              → family_chat_conversations/messages
  ├─ /api/v1/permission-requests        → permission_requests
  ├─ /api/v1/special-modes              → special_modes
  ├─ /api/v1/simulator/habits           → simulator (state.ts)
  └─ /api/v1/gamification/xp-history    → gamificationEvents
```
Todo `requireAuth` (JWT real). Componentes: WellnessHeroPanel, GamificationPanel, HabitsProgressVisual, FamilyAgreementsSystem, PermissionRequestSystem, SpecialModesManager, ChildProfileManager, FamilyCalendarManager, FamilyChatSystem, InactiveRewardsPanel (`/api/v1/dashboard/inactive-rewards`).

**Extensión E2E real**: devices → `devices-unified.ts` (`devices_unified`, `device_commands`) + device-agent Python en el dispositivo (`/api/child-devices` legacy + `/api/v1/device-agent`) + enrollment (`/devices/enrollment`) + curfew/device-rules/schedules → el loop parental completo UI→API→DB→agente en dispositivo existe.

**Estado**: ✅ E2E real más maduro del repo. Legal-gate: `partial` (falta análisis GDPR-kids marco uruguayo).

### 4.2 `school` — ✅

**UI**: `dashboard/school` (3 archivos) → `/api/v1/schools/institutions/mine`, `/institutions/:id/dashboard`.

**Backend**: `schools.ts` — institutions, teachers, classrooms (`school_classrooms`), devices (`classroom_devices`, `devices_unified`), class sessions (`class_sessions`), enforcement por device, reports semanales, **verifiable_credentials** (VCs para docentes), checkout (billing). Tablas reales en migraciones.

**Estado**: ✅ backend rico y persistente. 🟡 UI fina (3 archivos) — probablemente subset del contrato. Legal: `partial` (datos de menores en contexto educativo).

### 4.3 `enterprise` — ✅

**UI**: `dashboard/enterprise` (3 archivos) → organizations CRUD/members/billing, dashboard-analytics, enterprise-metrics (wellbeing/burnout/esg/compliance), reports, white-label config.

**Backend**: `organizations.ts` (orgs, members, metrics, esg-report, billing, demo bulk-import, SSO config), `dashboardAnalytics.ts`, `enterpriseMetrics.ts` (→ `organization_metrics, esg_reports, carbon_credits`), `reports.ts` (analytics_reports + financial reports), `whiteLabel.ts`, `enterpriseSSO.ts`, `enterpriseNFT.ts`.

**Estado**: ✅ loop org completo (crear org → miembros → métricas → reportes → billing). 🟡 white-label/SSO/enterpriseNFT existen pero con superficie acotada.

### 4.4 `government` / 4.5 `healthcare` — 🟡

Son **cuenta tipo** (gate en layout) + hub Tier-B genérico. `healthcare` tiene `/specifics` con `health_patients`/`health_appointments` (backend sin UI — G4). `government` → `gov_programs` igual. Disclaimer no-médico/no-gubernamental ya en UI. Legal: `partial` ambos.

---

## 5. Verticales de producto / monetización

### 5.1 `billing` — ✅

**UI**: `BillingContent.tsx` → `/api/checkout` (Next → Express `/api/payments/family-subscription`), `/api/payments/{invoices,cancel-subscription,change-family-plan,invoices/generate}` (Next routes → Express `/api/v1/payments/*`), `/api/v1/layer2/subscription/{quote,pay}`, `/api/v1/subscriptions/status`, `/api/v1/tokens/balance`, MFA (`/api/auth/mfa/*` Next).

**Backend**: `payments.ts` (**Mercado Pago**, `primaryProvider:'mercadopago'` — checkout, webhook, refunds, invoices, metrics), `subscriptions.ts` (status, change-cycle, cancel, performance-contract, esg-certification, data-subscription, consulting-project), `layer2Wallet.ts` (subscription pay via $BYE), admin dunning/retention/upsell/ab-testing.

**Estado**: ✅ loop de cobro completo MP + suscripciones + dunning. Legal `partial` (validación profesional UY pendiente).

### 5.2 `wallet` — 🟡 (legal pending)

**UI** → `/api/v1/layer2/{wallet,wallet/create,transfer,transfers,stake}`, `/api/v1/tokens/{balance,topup,topup/packs,transactions}`.

**Backend**: `layer2Wallet.ts` → `bye_wallets, wallet_transfers, staking_positions, layer2_bridge_receipts, subscriptions` (spend/topup/refund atómicos, treasury fail-closed según legal-gate). `tokens.ts` → `bye_token_transactions, bye_topup_orders`.

**Estado**: 🟡 funcional pero **legal-gate `pending`**: decisión P2P $BYE (riesgo IEDE/BCU) abierta, validación legal profesional pendiente. El endpoint P2P `/layer2/transfer` ya existe.

### 5.3 `carbon` — ✅

**UI**: `CarbonHubDashboard` (paywall por suscripción activa) → carbon-credits purchase, carbon-marketplace (list/buy/balance/stats/orders/delivery), carbon/org report+products+provider-credentials, eco-points balance, dashboard/accounts.

**Backend**: `carbon.ts` (credentials, logs, metrics, nfts, purchases, transactions, verifications, esrs/e1), `carbonOrg.ts` (org reporting, EACs, attestations, api-keys, products footprint), `carbonCredits.ts` (buy credits → sidecar :8087?), `marketplace_carbon.ts` (→ `carbon_listings, carbon_orders` + :8087), `co2.ts` → **:8091 sidecar** (CO2 tracker superpoder), `carbonDemo`, `carbon/offset`.

**Estado**: ✅ el vertical ESG más profundo (MRV, org reporting, marketplace, offset). Legal `partial` (metodología pública pendiente).

### 5.4 `esg` + `esg-certificates` — ✅/🟡

- `esg`: `ESGDashboard` etc. → `/api/v1/esg/{certificates, report/demo}` + subscription status. `esg.ts` → `esg_certificates, esg_reports, carbon_*` + payments.
- `esg-certificates`: → `/api/v1/esg/certificates`, `/certificate-claim`, `/certificates/:id/audit`, `autonomous-rust/duo`. Ojo: **existe también Next route** `/api/v1/esg/certificates` (filesystem gana) + `esg_unified.ts` → **:8091** (ingest/report por framework) + `esgOnchain.ts` → :8080 + `esgCertification.ts` (issue/renew/validate).

**Estado**: ✅ multi-capa (unified sidecar + onchain + certificates). Legal `partial` (MRV público antes de comercializar como certificación).

### 5.5 `eco-timing` — ✅ (casino energy)

**UI** → `/api/casino/floor/status` (**200 live**, → `casino_floor.ts` → RustSidecarBridge **:8090**) + `/api/v1/dashboard/casino/:id` (`dashboard.ts` GET /casino) + organizations. Muestra métricas de eficiencia energética de floor de casino (kwh_saved, eco_dimming, RTP, forecasts) — el sidecar declara qué secciones tienen datos reales vs placeholders.

**Estado**: ✅ cableado a game-dev sidecar. Legal `partial` (BEDS-2026 beta, norma verificable pendiente).

### 5.6 `casino` — ✅ (B2B play-money)

`/dashboard/casino` → **redirect `/games/casino`** → `CasinoPanel` (juegos 3D/2D) → `/api/v1/game-dev/casino/*` → `game_dev.ts` proxy autenticado → **rust-game-dev-sidecar :8090** (juegos provably-fair commit-reveal, export B2B) + gate de juego responsable (`casinoLimits.ts` → `casino_responsible_limits`, bloquea play si excede) + `/api/casino/floor/status` (público, 200 live) + `/api/v1/casino-limits` (GET/PUT).

**Estado**: ✅ loop E2E real con sidecar. Legal `partial` — pendiente aclarar en UI/ToS que es proveedor B2B, no operador.

### 5.7 `nft` — 🟡

**UI** → `/api/v1/dashboard/stats`, `/api/v1/nft/{marketplace,my-miners,mint,claim-yield,stats,listings/:id/buy}` (**Next routes**, no Express), `/api/v1/solana/{mint-cnft,wallet-miners}` (Next).

**Backend dual**: Next `src/app/api/v1/nft/*` (mint real: Supabase service-role + telemetría `carbon_logs` + IEA factor; `sign-mint`) + Express `nftMarketplace.ts` → `nft_orders, carbon_nft_listings, nft_collection` + :8080. **Solana = stubs 503 honestos** (G7).

**Estado**: 🟡 mint/marketplace funcionales on-platform; la pata on-chain Solana no existe. Legal **`pending`** (ToS de mints sin abogado).

### 5.8 `marketplace` — 🟡 (nombre vs función)

**UI** → `/api/v1/dashboard/accounts*`, `/api/v1/eco-points/{balance,transactions,transfer}` + Supabase directo.

**Backend**: `ecoPoints.ts` → `eco_points_transactions` (montado 2×: `/eco-points` y `/dashboard/eco-points`), `dashboard/marketplace.ts`.

**Estado**: 🟡 es un **transfer de eco-points entre miembros de cuenta**, no un marketplace de productos — naming confuso. 🔴 **IDOR potencial G3**: sin chequeo de membresía.

### 5.9 `referrals` — ✅

→ `/api/referrals` (Next) + `/api/v1/referrals` (`referrals.ts` → `user_referrals, bye_token_transactions, subscriptions`; `optionalAuth`). Stats, tiers, link, tokens/bonus days/eco sprouts.

### 5.10 `factcheck` — ✅

→ `/api/v1/factcheck-keys*` (→ `factcheck_key_owners` + **:8087 prediction sidecar** para verify), `/api/v1/factcheck/billing/{checkout,credits/*}` → `factcheckBilling.ts` (payments). API keys `bb_*` con credits.

### 5.11 `identity` — ✅

→ `identity.ts` (30+ endpoints: setup, DID, personas, presentations, attest web, escrow Shamir, reclaim timelock) → proxy a **rust-sidecar :8080 `/api/identity/*`** + `/api/v1/vc/verify` (`verifiable_credentials.ts`). Dashboard usa `lib/identity/client.ts`.

**Estado**: ✅ backend profundo (criptografía real vía sidecar). 🟡 superficie UI en una sola página densa.

### 5.12 `zkp` — ✅ (exempt legal)

→ `/api/v1/zkp/verify` (POST) → `zkp.ts` → **:8091 sidecar**. Genera prueba Schnorr client-side (`lib/zkp/schnorr`), verifica server-side. Scope declarado: `proof_of_knowledge_only_no_policy_or_authorization` — no mueve dinero. Legal `exempt` justificado.

### 5.13 `settings` — 🔴 parcial

→ `/api/v1/user/preferences` → **Map en memoria** (G2): storageMode/ecoAlerts/weeklyDigest **no persisten** entre restarts ni entre instancias. Loop "funciona" pero es volátil.

### 5.14 `social-guard` — ✅

→ `/api/v1/social-guard/scan` (+/batch) → `socialGuard.ts` → **:8084 autonomous sidecar** (ArgosAgent detect/scan_batch como antifraude). `SIDECAR_API_KEY`/`x-agent-vc` server-side. Devuelve risk_score/severity/tactics/recommendations.

### 5.15 `sports` — ✅

→ `sports.ts` → `sports_items` (CRUD dashboard/items) + `/api/v1/sponsored-challenges`, `/api/v1/leaderboard` (⚠️ 500 bug G1), `/smart-tv/*`. Org-scoped.

### 5.16 `tv-fleet` — ✅

→ `/api/v1/smart-tv/{init,pair,session,:id/command,:id/stats,:id/poll-commands,my-tvs,scan-lan,commercial-roi,billing/quote,beds/badge,org/:id/fleet}` → `smartTv.ts` → `smart_tv_commands, smart_tv_sessions` + sidecar URL (`_URL` — BEDS engine). Legal `partial` (beta).

### 5.17 `agro` — ✅ el más conectado a datos reales UY

→ `agro.ts` (24 endpoints): items/fields/readings/trace/market/weather/overview + **`/uy/*` open data**: suelo-agua, estaciones INIA, INUMET WIS2, mercado granos (`granos.uy`), ganado DICOSE, precios tierra → `server/services/agroUruguay.ts` (CKAN `catalogodatos.gub.uy`, WIS2 `w2b.inumet.gub.uy`, cache TTL) + `agroScouting.ts`, `agroHistory.ts`, `agroAlerts.ts`, `agroAttestation.ts`. Tablas: `agro_items, agro_fields, agro_sensor_readings, agro_trace_events`.

**Estado**: ✅ E2E real con datos abiertos uruguayos en vivo. ComplianceDisclaimer presente.

### 5.18 `tasacion` — ✅ (dashboard interno de datos)

Server component que lee **disco**: `reports/VALUATION_LATEST.json`, `.agents/data/tasacion/chain.jsonl`, `calibration-state.json` (revalidate 300s). Muestra TasacionOverview/Timeline/Alerts/CompassIntegration. Backend asociado: `tasacion.ts` → **:8087** (forecast/predict/domains/accuracy/business-valuation/broker-suite, api_keys, usage) + `tasacion/appraisal` + `tasacion-keys` (checkout MP). Es simultánemente dashboard de estado y producto de API keys.

### 5.19 `devices` — ✅

→ `/api/v1/devices` (`devices-unified.ts` → `devices_unified, device_commands`: register, heartbeat, telemetry, commands, storage-mode local|cloud|hybrid) + enrollment wizard + `/api/child-devices` (legacy Python agent) + device-rules/schedules/curfew/special-modes. Legal `partial` (marco UY monitoreo menores).

---

## 6. Internos / redirects (no son verticales de usuario)

| Ruta | Destino | Estado |
|---|---|---|
| `/dashboard/ide` | `/ide` (solo admins, else 404) | ⚪ interno |
| `/dashboard/video-studio` | `/admin/internal/video-studio` | ⚪ interno (studio real: `/api/v1/studio*`, `/studio-3d`, media :8083) |
| `/dashboard/swarm-trainer` | `/admin/internal/swarm-trainer` | ⚪ interno |
| `/dashboard/casino` | `/games/casino` | ✅ público B2B/demo |
| `/dashboard/api` | existe (Tier-B) — no confundir con API reference | ✅ |

---

## 7. Matriz resumen

| Vertical | UI | API | DB | Sidecar/Ext | Pago | Legal | Estado |
|---|---|---|---|---|---|---|---|
| family | ✅ | ✅ | ✅ | :8080 DRP | — | partial | ✅ más maduro |
| school | ✅ | ✅ | ✅ | — | ✅ checkout | partial | ✅ |
| enterprise | ✅ | ✅ | ✅ | — | ✅ billing | — | ✅ |
| government | ✅ | ✅ | ✅ (+gov_programs sin UI) | — | — | partial | 🟡 |
| healthcare | ✅ | ✅ | ✅ (+health_* sin UI) | — | — | partial | 🟡 |
| ads/api/content/data/hospitality/legal/marketing/nonprofit/office/pricing-intelligence/retail/revenue/sales/service (16 Tier-B) | ✅ | ✅ | ✅ vertical_hub_items | — | — | exempt/partial | ✅ genérico |
| energy | ✅ | ✅ | ✅ | :8087?, smart-tv | quote | partial | ✅ |
| fintech | ✅ | ✅ | ✅ | :8087 market-data | ✅ tasacion-keys/dlocal | **pending** | 🟡 |
| logistics | ✅ | ✅ | ✅ custody chain | — | — | exempt | ✅ |
| manufacturing | ✅ | ✅ | ✅ carbon org | — | — | exempt | ✅ |
| real-estate | ✅ | ✅ | ✅ | :8087 tasacion | ✅ tasacion-keys | exempt | ✅ |
| agro | ✅ | ✅ | ✅ | gub.uy/INUMET/granos.uy | — | — | ✅ |
| sports | ✅ | ✅ | ✅ | leaderboard (500⚠️) | — | exempt | ✅ |
| billing | ✅ | ✅ | ✅ | — | ✅ MP | partial | ✅ |
| wallet | ✅ | ✅ | ✅ | layer2 | ✅ | **pending** | 🟡 |
| carbon | ✅ | ✅ | ✅ | :8091 co2, :8087 | ✅ | partial | ✅ |
| esg | ✅ | ✅ | ✅ | :8091 unified, :8080 onchain | ✅ | partial | ✅ |
| esg-certificates | ✅ | ✅ | ✅ | :8084 duo | — | partial | ✅ |
| eco-timing | ✅ | ✅ | ✅ | :8090 floor | — | partial | ✅ |
| casino→games | ✅ | ✅ | ✅ limits | :8090 games | — | partial | ✅ B2B |
| nft | ✅ | ✅(Next) | ✅ | :8080; solana=503 | ✅ | **pending** | 🟡 |
| marketplace | ✅ | ✅ | ✅ eco_points | — | — | exempt | 🟡 (IDOR G3) |
| referrals | ✅ | ✅ | ✅ | — | tokens | exempt | ✅ |
| factcheck | ✅ | ✅ | ✅ | :8087 | ✅ | partial | ✅ |
| identity | ✅ | ✅ | — | :8080 identity | — | partial | ✅ |
| zkp | ✅ | ✅ | — | :8091 | — | exempt | ✅ |
| settings | ✅ | ✅ | ❌ memoria | — | — | exempt | 🔴 volátil |
| social-guard | ✅ | ✅ | — | :8084 Argos | — | exempt | ✅ |
| tv-fleet | ✅ | ✅ | ✅ | BEDS sidecar | quote | partial | ✅ |
| tasacion | ✅ | ✅ | disco+DB | :8087 | ✅ keys | — | ✅ |
| devices | ✅ | ✅ | ✅ | device-agent | — | partial | ✅ |

---

## 8. Pendientes priorizados (evidencia → acción)

1. ~~**G3 IDOR eco-points**~~ ✅ resuelto (authz + RPC atómica, migración aplicada).
2. ~~**G1 leaderboard 500**~~ ✅ resuelto y verificado live (200).
3. **G2 settings volátil** — migrar `userPreferences` a la tabla `user_preferences` ya existente (hoy escribe en `Map` en memoria).
4. **G4 specifics huérfano** — o se conecta `VerticalSpecificsPanel` en los hubs retail/government/healthcare + endpoints de escritura, o se declara backend-only.
5. **Legal pending**: wallet (P2P $BYE / BCU-IEDE), nft (ToS mints), fintech (regulación BCU/DGIS) — bloquean publicación.
6. **Claims**: 20 FAIL en claims-ledger — re-correr `npm run claims:verify` con landing estable (probable residuo de timeouts por presión de host).
7. **Wiring-gate**: correr `build-contract.mjs` y revisar deuda de conexiones (crítico del session:check).
8. **Verificación E2E autenticada pendiente**: esta auditoría es estática+probes; falta login real + recorrer cada vertical con sesión (especialmente family/school/enterprise que son los account types con más superficie).

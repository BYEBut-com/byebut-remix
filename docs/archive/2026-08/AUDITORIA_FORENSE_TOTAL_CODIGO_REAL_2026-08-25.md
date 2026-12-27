# AUDITORIA FORENSE TOTAL -  REAL
## ByeBut Remix | 25 Agosto 2026

---

# 1. RESUMEN EJECUTIVO

ByeBut es un producto de **bienestar digital familiar/empresarial** con un componente **Web3/Carbono** ambicioso. El  real revela una imagen muy diferente a la que documentan los archivos de "produccion" del repositorio.

**Lo que es ByeBut en realidad:** Una plataforma multi-segmento (Familias, Escuelas, Empresas) que combina control parental con gamificacion, tracking de huella de carbono por desconexion, y un sistema de NFTs de carbono con yield en $BYE. El core funcional real se concentra en: (1) autenticacion/auth, (2) gestion de dispositivos con enforcement, (3) gamificacion basica, (4) pagos via MercadoPago, y (5) un dashboard extenso pero parcialmente funcional.

**Lo que NO es, a pesar de lo que sugiere el /documentacion:**
- NO tiene un sistema "quantum security" real — es naming convencional con prefijo "cuantico"
- NO tiene un "metaverse" funcional — los handlers son stubs que retornan exito hardcodeado
- NO tiene "Digital DNA" — solo existe en markdown de docs/
- El Go backend opera en "mock mode" con datos falsos cuando falla la DB
- El Rust sidecar tiene ~40% de sus modulos como stubs con valores hardcodeados
- El Python device-agent es la pieza mas completa pero tiene bugs (logger usado antes de definirse)

**Deuda tecnica critica:** 4 esquemas de tabla de dispositivos superpuestos, 100+ console.log en produccion, 42+ TODOs con funcionalidad faltante, 13.4% de cobertura de tests, CI/CD parcialmente roto, y features fantasma (metaverse, quantum, digital DNA) que inflan artificialmente el tamano del codebase.

**Score VC: 3/10** — Ver seccion 6 para justificacion completa.

---

# 2. ARQUITECTURA REAL Y MAPA DEL SISTEMA

## 2.1 Stack Tecnologico

| Componente | Tecnologia | Puerto | Estado |
|---|---|---|---|
| Frontend Principal | Next.js 15 (App Router) + React 19 + Tailwind v4 | 3000 (dev) | Funcional, Vercel deploy |
| Backend API | Node.js + Express + TypeScript | 3002 | Funcional, Railway deploy |
| Rust Sidecar | Rust (100+ archivos .rs) | 8080 | Parcial (~60% stubs) |
| Go Backend | Go 1.21 | 8081 | Experimental, mock mode |
| WebSocket Server | ws (Node) | 8082 | Basico |
| GraphQL | Custom lightweight | /graphql | Minimal |
| Device Agent (Python) | Python 3.x + PyInstaller | N/A (desktop) | Mas completo |
| Device Agent (Rust) | Rust | N/A (desktop) | En desarrollo |
| Base de Datos | Supabase (PostgreSQL 15) | Supabase Cloud | Funcional |
| Cache | Redis 7 | 6379 | Configurado |
| Blockchain | Polygon L2 + Solana | N/A | Contratos deployados (testnet) |

**NOTA CRITICA:** A pesar del nombre del repositorio "ByeBut Remix", **NO hay ningun framework Remix en el proyecto**. Es 100% Next.js.

## 2.2 Arquitectura de Directorios

```
ByeBut Remix/
├── landing-next/          ← App principal (Next.js 15, React 19)
│   └── src/
│       ├── app/           ← 41 rutas (App Router)
│       ├── components/    ← 80+ componentes
│       ├── contexts/      ← Zustand stores + React contexts
│       ├── hooks/         ← 21+ hooks custom
│       └── lib/           ← Web3, crypto, local-first, analytics
├── server/                ← Backend Express (79 archivos de rutas)
│   ├── routes/            ← 79 archivos de rutas (~350 endpoints)
│   ├── middleware/         ← 20 middlewares
│   ├── services/          ← 74 archivos de servicios
│   ├── cron/              ← 4 cron jobs
│   └── graphql/           ← GraphQL minimal
├── rust-sidecar/          ← Microservicio Rust (100+ archivos .rs)
│   └── src/
│       ├── api/           ← 19 modulos de rutas
│       ├── autonomous/    ← 16 modulos (mayormente stubs)
│       ├── code_evolution/← 12 modulos (mayormente stubs)
│       ├── extraordinary/ ← 13 modulos (pseudo-cientificos)
│       ├── swarm/         ← Sistema multi-agente
│       └── modules/       ← 11 modulos core
├── go-backend/            ← Servicio Go experimental (9 archivos)
├── device-agent/          ← Agente de escritorio Python (1280 lineas)
├── rust-device-agent/     ← Agente de escritorio Rust (en desarrollo)
├── blockchain/            ← Contratos Hardhat + tests
├── contracts/solidity/    ← Contratos Solidity (ByeButToken, CarbonNFT)
├── sdk/                   ← SDK JavaScript para integraciones
├── supabase/migrations/   ← 54 migraciones SQL
├── e2e/                   ← Tests E2E (Playwright)
├── k6/                    ← Load tests
├── scripts/               ← 31 scripts de utilidad
├── docs/                  ← 208 archivos de documentacion
└── 60+ archivos .md       ← Auditorias, roadmaps, status reports previos
```

## 2.3 Flujo de Datos

```
Usuario → Next.js (Vercel) → Express Backend (Railway) → Supabase (DB)
                                    ↓
                              Rust Sidecar (agentes, gamificacion)
                                    ↓
                              Go Backend (carbono/esg - mock mode)
                                    ↓
                              WebSocket (chat familiar)

Dispositivo → Device Agent (Python/Rust) → Express API → Supabase
                                         ↓
                                    Ed25519 signatures
                                    Anti-tampering watchdog

Web3 → Polygon (CarbonNFT, CarbonMarketplace, ByeButToken)
     → Solana (SPL Token-2022, cNFTs)
```

---

# 3. INVENTARIO COMPLETO DE ENDPOINTS Y FEATURES

## 3.1 Backend Express - 79 Archivos de Rutas (~350 endpoints)

### Auth & Usuarios (9 archivos, ~40 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `auth.ts` | register, login, logout, refresh, me, OTP, SSO | **Funcional** |
| `me.ts` | GDPR export, deletion, profile, password, phone | **Funcional** |
| `signup.ts` | Combined signup + subscription orchestration | **Funcional** |
| `userProfile.ts` | Profile updates, onboarding data | **Funcional** |
| `settings.ts` | User settings, preferences | **Funcional** |
| `consent.ts` | GDPR consent + email verification + SendGrid | **Funcional** |
| `verification.ts` | Parental consent verification codes | **Funcional** |
| `oauth.ts` | MercadoPago OAuth management | **Funcional** |
| `sso.ts` | SSO providers (Google, GitHub, Azure, Okta, Keycloak) | **Parcial** |

### Dispositivos & Enforcement (8 archivos, ~60 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `devices.ts` | CRUD, pause/resume, pairing, heartbeat, commands | **Funcional** (table devices) |
| `childDevices.ts` | Register, link, screen time (1450+ lineas) | **Funcional** (table child_devices) |
| `childProfiles.ts` | Child profile CRUD | **Funcional** |
| `deviceEnrollment.ts` | QR/manual device enrollment | **Funcional** |
| `deviceRules.ts` | Device rules CRUD + activate/deactivate | **Funcional** |
| `deviceUpdates.ts` | Binary distribution + Ed25519 + SHA-256 | **Funcional** |
| `curfew.ts` | Curfew rules, overrides, device status | **Funcional** |
| `schedules.ts` | Enforcement schedules | **Funcional** |

**CRITICO:** `devices.ts` y `childDevices.ts` implementan funcionalidad superpuesta. El device agent solo usa `childDevices.ts`.

### Pagos (5 archivos, ~30 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `payments.ts` | MercadoPago subscription, family, checkout, webhook, refund | **Funcional** |
| `stripe.ts` | Stripe config, checkout, portal, subscription, webhook | **Funcional** |
| `oauth.ts` | MercadoPago OAuth/client credentials | **Funcional** |
| `upsell.ts` | Contextual upsell detection | **Funcional** |
| `reports.ts` | Analytics + MercadoPago financial reports (1001 lineas) | **Funcional** |

### Carbono & NFT (6 archivos, ~40 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `carbon.ts` | Credentials, credits, transactions, reports, verification | **Funcional** |
| `carbonCredits.ts` | Search, purchase, savings, ESG report | **Funcional** |
| `co2.ts` | CO2 calculation (proxy a Rust sidecar) | **Funcional** |
| `nftMarketplace.ts` | Carbon Miner NFTs, marketplace, minting, yield, retiring | **Funcional** |
| `enterpriseNFT.ts` | Enterprise bulk-mint, team stats | **Funcional** |
| `mobileBridge.ts` | Mobile telemetry + Carbon Hashrate + Proof of Disconnection | **Funcional** |

### Gamificacion (8 archivos, ~35 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `habits.ts` | Kid habits tracking | **Funcional** |
| `rewards.ts` | Reward requests (kids spending coins) | **Funcional** |
| `challenges.ts` | Family challenges/pacts | **Funcional** |
| `leaderboard.ts` | Public leaderboards by XP/coins | **Funcional** |
| `medals.ts` | Achievement medals and milestones | **Funcional** |
| `quests.ts` | Weekend family adventures | **Funcional** |
| `gamificationEvents.ts` | Device agent gamification events (XP/coins) | **Funcional** |
| `sponsoredChallenges.ts` | Corporate-sponsored disconnection challenges | **Funcional** |

### Smart TV (1 archivo, ~8 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `smartTv.ts` | TV pairing, telemetry, LAN discovery, remote lockdown | **Funcional** |

### Enterprise (5 archivos, ~20 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `organizations.ts` | Multi-tenant CRUD, members, ESG, bulk import | **Funcional** |
| `enterpriseMetrics.ts` | Wellbeing, burnout, ESG, compliance metrics | **Funcional** |
| `enterpriseSSO.ts` | Enterprise SSO (SAML/OIDC) | **Parcial** (LDAP no impl.) |
| `schools.ts` | Educational institutions, classrooms, sessions | **Funcional** |
| `whiteLabel.ts` | ISP/Telco/Reseller white-label config | **Funcional** |

### Comunicacion & Comunidad (3 archivos, ~15 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `messages.ts` | Family encouragement messages | **Funcional** |
| `community.ts` | Community groups, chat, members | **Funcional** |
| `notifications.ts` | Multi-channel (email, Slack, SMS, in-app) | **Funcional** |

### Swarm AI (1 archivo, ~8 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `swarm.ts` | Multi-tenant Swarm AI decisions, autonomy, dispatch | **Parcial** |

### Monitoring & Admin (8 archivos, ~25 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `health.ts` | Railway health check | **Funcional** |
| `monitoring.ts` | Redis/R2/nonce cache health + Ed25519 stats | **Funcional** |
| `advancedMonitoring.ts` | OpenTelemetry + AI anomaly detection | **Parcial** |
| `analytics.ts` | PostHog proxy + conversion funnel | **Funcional** |
| `abTesting.ts` | A/B testing experiment assignments | **Funcional** |
| `dashboardAnalytics.ts` | Productivity, burnout, ESG, real-time | **Funcional** |
| `performance.ts` | Frontend performance report ingestion | **Funcional** |
| `admin/*.ts` | AB testing, retention, subscriptions admin | **Funcional** |

### Otros (13 archivos, ~30 endpoints)
| Archivo | Endpoints | Estado |
|---|---|---|
| `metaverse.ts` | 3D parenting interface | **STUB** — todo hardcodeado |
| `relay.ts` | Blind relay session (E2EE) | **Funcional** |
| `storage.ts` | LocalFirst storage mode management | **Funcional** |
| `validation.ts` | Multi-country document validation + encryption | **Funcional** |
| `content.ts` | Blog posts, PDF guides, categories, tags | **Funcional** |
| `downloads.ts` | Rust agent binary distribution | **Funcional** |
| `dpaManagement.ts` | Admin DPA provider management | **Funcional** |
| `dataOperations.ts` | GDPR Art.17/20 export + deletion | **Funcional** |
| `ageVerification.ts` | COPPA/GDPR age verification + parental consent | **Funcional** |
| `minorDataProtection.ts` | Minor data deletion + retention policies | **Funcional** |
| `tampering.ts` | Device agent tampering event reports | **Funcional** (alert no envia) |
| `publicApi.js` | B2B public API (API key auth) | **Funcional** |
| `geoRouting.ts` | Multi-region deployment, CDN, DB replication | **Parcial** |

## 3.2 Next.js API Routes (landing-next) - ~45 endpoints

| Grupo | Endpoints | Estado |
|---|---|---|
| Auth | login, logout, register, reset-password, signup | **Funcional** |
| Carbon | aggregate, certifications, credits (generate/organization/summary), organization | **Funcional** |
| Devices | child-devices, devices | **Funcional** |
| ESG | score/[organizationId] | **Funcional** (proxy a Go) |
| Marketplace | credits | **Funcional** |
| MercadoPago | webhook | **Funcional** |
| Payments | config, family-subscription, family-subscription-with-card, pix, solana-pay, stripe-checkout, subscription/status | **Funcional** |
| Screen Time | screen-time | **Funcional** |
| NFT | claim-yield, marketplace, mint, my-miners, sign-mint, stats | **Funcional** |
| Settings | password, profile, settings | **Funcional** |
| Smart TV | [id], commercial-roi, init, my-tvs, pair, scan-lan, session | **Funcional** |
| Solana | claim-micro-yield, mint-cnft, stake, stream-telemetry, token-info, wallet-miners | **Parcial** |
| Upload | upload | **Funcional** |

## 3.3 Rust Sidecar API - 19 modulos

| Modulo | Endpoints | Estado |
|---|---|---|
| agent | Agent commands | **Parcial** (hardcoded auth) |
| agent_learning | Learning endpoints | **Stub** |
| auth | Authentication | **Funcional** |
| co2 | CO2 tracking | **Funcional** |
| collaboration | Multi-user | **Parcial** |
| context | Context detection | **Funcional** |
| curfew | Curfew rules | **Stub** (hardcoded config) |
| data_products | Data product queries | **Funcional** |
| dialogue | Dialogue management | **Stub** |
| evolution | Auto-evolution | **Stub** |
| habits | Habit tracking | **Stub** (hardcoded user) |
| health | Health check | **Funcional** |
| heartbeat | Heartbeat | **Funcional** |
| policy | Policy validation | **Stub** (hardcoded policies) |
| public_agent | Public agent | **Stub** |
| swarm | Swarm intelligence | **Parcial** |
| visualization | Knowledge graph | **Parcial** |
| xp | XP endpoints | **Funcional** |

## 3.4 Cron Jobs

| Job | Frecuencia | Estado |
|---|---|---|
| `oauthTokenRefresh.ts` | Cada 5 horas | **Funcional** |
| `nftYieldDistributionCron.ts` | Diario 00:00 UTC | **Funcional** |
| `emailCron.ts` | Diario | **Funcional** |
| `supabase-production-tasks.ts` | Diario 02:00 UTC | **Funcional** |

## 3.5 GraphQL

- Schema: ProductivityMetrics, BurnoutMetrics, ESGMetrics, RealTimeMetrics, Organization, User, Device
- **Estado:** Implementado pero WebSocket subscriptions NO implementadas (TODO en resolvers.ts:282)

## 3.6 Feature Flags

| Sistema | Estado |
|---|---|
| `featureFlags.ts` (custom) | **MUERTO** — nunca importado |
| PostHog | **Configurado pero sin API key** — sin uso |
| Env vars (`NEXT_PUBLIC_*`) | **Activo** — toggle via variables de entorno |

---

# 4. LOGICA DE DOMINIO

## 4.1 Producto Real

ByeBut es una plataforma de **bienestar digital** con 3 segmentos:

### Familias
- **Core:** Control parental con enforcement en dispositivos (curfew, screen time limits, app blocking)
- **Gamificacion:** XP, niveles, monedas, retos familiares, medallas, quests de fin de semana
- **Carbono:** Tracking de CO2 ahorrado por desconexion → Carbon Miner NFTs → yield en $BYE
- **Dispositivos:** Device agent (Python/Rust) con enforcement real (firewall rules)
- **Pagos:** MercadoPago (LATAM) + Stripe (global) + Pix + Solana Pay

### Escuelas
- **Core:** Gestion de instituciones educativas, aulas, sesiones de enforcement
- **Funciones:** Classroom management, session enforcement

### Empresas
- **Core:** Multi-tenant con organizaciones, métricas de bienestar, ESG scores
- **Funciones:** Enterprise SSO, bulk NFT minting, ESG reports, compliance dashboards

## 4.2 Sistema de Mineros / $BYE / Tokenomics

### Token: $BYE
- **Cadena:** Solana (SPL Token-2022 nativo) + Polygon (ERC-20 puenteado)
- **Supply Maximo:** 1,000,000,000 tokens
- **Quemadura:** 0.5% en cada transferencia (deflacionario)
- **Cap diario de mint:** 150,000 $BYE/dia

### Proof of Disconnect (PoD)
```
Usuario reduce screen time → CO2 calculado → Se mintea $BYE proporcional
```
- `mintFromPoD(to, amount, podProofHash, sessionId, co2Grams)`
- Requiere `POD_MINTER_ROLE`
- Hash unico por sesion (anti-doble-mint)
- Cap diario y max supply

### Staking APY
```
Base: 3.2%
Bonos por lockup:
  >= 30 dias:  +0.5%
  >= 90 dias:  +1.5%
  >= 180 dias: +2.5%
  >= 365 dias: +4.0%
Bonos por volumen:
  >= 10K BYE:  +1.0%
  >= 50K BYE:  +1.5%
  >= 100K BYE: +2.0%
CAP: 18% APY maximo
```

### Carbon Miner NFTs (ERC-721 en Polygon)
**Rarity por CO2 evitado:**
| Tier | CO2 Threshold | Rarity Boost |
|---|---|---|
| Starter | < 10 kg | 1.0x |
| Standard | 10-49 kg | 1.1x |
| Premium | 50-99 kg | 1.25x |
| Genesis | >= 100 kg | 1.5x |

**Yield diario on-chain (basis points por gramo CO2):**
| Rarity | Yield Rate |
|---|---|
| Starter | 1 bps/dia/gramo |
| Standard | 3 bps/dia/gramo |
| Premium | 7 bps/dia/gramo |
| Genesis | 15 bps/dia/gramo |

**Yield off-chain (backend):**
```
baseDailyKg = co2Kg * 0.001
dailyKg = baseDailyKg * rarityBoost * certBoost
dailyUSD = dailyKg * $0.05
```

**Precio NFT:**
```
purchasePriceUSD = co2Kg * $0.05 * 10  (10x valor carbono)
currentValueUSD = co2Kg * $0.05 * 12   (12x, apreciacion)
ROI estimado = min((annualUSD / initialValue) * 100, 120%)
```

### Marketplace
- Fee marketplace: 5%
- Royalty creator: 2.5%
- Seller recibe: 92.5%

### Certificaciones Carbono
| Nivel | Horas Desconectado | CO2 kg |
|---|---|---|
| Basic | < 30h | < 10 kg |
| Silver | >= 30h | >= 10 kg |
| Gold | >= 80h | >= 25 kg |
| Platinum | >= 150h | >= 50 kg |

### XP System
```
total_xp = base_xp + streak_bonus + multiplier_bonus + difficulty_bonus + time_bonus
Nivel = floor(sqrt(total_xp / 100))
```
- Anti-cheat: >1000 XP/min = sospechoso, >20 completions en 10 min = bloqueado
- Reward catalog: 500-1000 XP por item

## 4.3 Device Agent (Python)

El agent mas completo del proyecto (1280 lineas main.py):
- **Enforcement real:** Windows Firewall (netsh), macOS (pfctl), Linux (iptables)
- **Seguridad:** Ed25519 key generation, DPAPI encryption (Windows), anti-tampering watchdog
- **Features:** Screen time tracking, tray icon, auto-updater, QR pairing
- **Plataformas:** Windows (mas completo), macOS, Linux

**Bugs conocidos:**
- `logger` usado en lineas 36-76 antes de definirse en linea 83
- Auto-updater usa test public key (linea 24 auto_updater.py)
- 24 archivos duplicados en installer/build_*/

## 4.4 Rust Sidecar

Microservicio con 100+ archivos .rs:
- **Real:** curfew_engine, heatmap, swarm agents (security, co2, sentiment), xp_calculator, co2_tracker, circuit_breaker
- **Stub:** policy_validator (100% stub), sentiment_analyzer (keyword matching), quantum_architecture (marketing), code_generation (genera TODOs), autonomous/* (mayormente boilerplate)

## 4.5 Modelo de Datos Real

**50+ tablas en Supabase.** Principales:

### Core
- `profiles` (extiende auth.users), `children`, `organizations`, `organization_members`

### Dispositivos (CRITICO: 4 tablas superpuestas)
- `devices` — dispositivo generico, owner_id
- `child_devices` — dispositivo con enforcement, parent_user_id
- `smart_tv_devices` — smart TV con pairing
- `devices_unified` — tabla unificada (migracion reciente)

### Gamificacion
- `xp_transactions` (ledger inmutable), `family_challenges`, `family_members`, `family_messages`, `family_state`, `kid_habits`, `medals_of_honor`, `reward_requests`, `weekend_quests`

### Pagos
- `subscriptions`, `payment_events`

### Carbono
- `carbon_metrics`, `carbon_credits`, `carbon_credit_transactions`, `carbon_transactions`, `carbon_aggregated_metrics`, `carbon_certifications`, `carbon_credentials`

### NFT
- `carbon_nfts`, `carbon_nft_listings`, `carbon_nft_yield_logs`, `carbon_nft_certificates`, `enterprise_nft_assignments`

### ESG
- `esg_reports`, `esg_scores`, `organization_metrics`

### Compliance
- `consents`, `deletion_requests`, `data_retention_jobs`, `audit_log`, `compliance_levels`, `encryption_keys`

### Smart TV
- `smart_tv_devices`, `smart_tv_sessions`, `smart_tv_commands`

### Otros
- `relay_sessions`, `curfew_configs`, `rules`, `device_commands`, `device_unlock_tokens`, `aggregated_metrics`, `industry_benchmarks`, `data_products`, `data_product_sales`

**RLS habilitado en todas las tablas.** Patron consistente: usuario ve solo sus datos, service_role bypass total.

---

# 5. INCONSISTENCIAS Y DEUDA TECNICA CRITICA

## 5.1 Inconsistencias Criticas

### 5.1.1 Cuatro Schemas de Dispositivos Superpuestos
**Severidad: CRITICA**

| Tabla | PK | Campo Owner | Auth | Enforcement |
|---|---|---|---|---|
| `devices` | id (UUID) | owner_id | User JWT | Sin enforcement |
| `child_devices` | id + device_id | parent_user_id | Device JWT + Ed25519 | enforcement_status |
| `smart_tv_devices` | id | user_id | User JWT | Propio |
| `devices_unified` | id | owner_user_id/org_id/child_id | Unknown | enforcement_config |

- `devices.ts` escribe a `devices`; `childDevices.ts` escribe a `child_devices`
- El device agent SOLO usa `childDevices.ts` → `devices.ts` es effectively dead code para el workflow principal
- Migracion `devices_unified` existe pero no esta integrada

### 5.1.2 Nombre del Repositorio vs Realidad
El repositorio se llama "ByeBut Remix" pero **NO usa Remix**. Es 100% Next.js.

### 5.1.3 Cuatro Dockerfiles para el Rust Sidecar
| Dockerfile | Rust Version | Base OS |
|---|---|---|
| `Dockerfile.rust` | 1.75 | Alpine |
| `Dockerfile.rust-sidecar` | 1.88 | Alpine |
| `rust-sidecar/Dockerfile` | 1.88 | Debian |
| `Dockerfile.backend` | N/A (Node) | Alpine |

### 5.1.4 Multiples Sistemas de ESG Score
| Implementacion | Valor por defecto |
|---|---|
| Go backend (mock) | Siempre 78.5 |
| Node.js dashboardAnalytics | Fallback 70 |
| Frontend proxy → Go | 78.5 |

Sin garantia de consistencia entre las tres.

### 5.1.5 Dos Configuraciones PostHog
- `posthog.ts`: `app.posthog.com`
- `analytics.ts`: `eu.posthog.com`
- API key no configurada en ningun .env

### 5.1.6 Tres Contratos Solidity Diferentes
- `contracts/solidity/ByeButToken.sol` — ERC-20 con OpenZeppelin
- `contracts/solidity/ByeButCarbonNFT.sol` — ERC-721 con OpenZeppelin
- `blockchain/contracts/CarbonNFT.sol` — Standalone (sin OpenZeppelin), formula de yield diferente

## 5.2 Features Fantasma ( que No Hace lo que Promete)

| Feature | Ubicacion | Realidad |
|---|---|---|
| **Metaverse** | `server/routes/metaverse.ts` (418 lineas) | Todos los handlers son stubs hardcodeados. Device positions = Math.random() |
| **Quantum Security** | `rust-sidecar/src/extraordinary/quantum_architecture.rs` (726 lineas) | Nombres "cuanticos" sobre logica convencional de load balancing |
| **Digital DNA** | Solo en markdown de `docs/innovation/` | Cero implementacion |
| **Post-quantum keys** | Solo en `docs/` | Ninguna implementacion criptografica |
| **Swarm AI** | `rust-sidecar/src/swarm/` + dashboard panel | Implementacion parcial, muchos decisones mock |

## 5.3  Muerto

|  | Ubicacion | Razon |
|---|---|---|
| `featureFlags.ts` | `landing-next/src/lib/lib/featureFlags.ts` | Nunca importado en ningun archivo |
| `devices.ts` routes (parcial) | `server/routes/devices.ts` | Superpuesto por childDevices.ts |
| 14 workflows CI/CD | `.github/workflows/*.disabled` | Todos deshabilitados |
| 24 archivos agent duplicados | `device-agent/installer/build_*/` | Copias por plataforma |
| 79 migraciones deprecated | `migrations/.DEPRECATED/` | Histórico sin limpiar |
| Go backend mock mode | `go-backend/main.go` | Fallback a datos hardcodeados |

## 5.4 Deuda Tecnica Cuantificada

| Metrica | Valor | Severidad |
|---|---|---|
| console.log en server/ | 100+ instancias | Media |
| TODOs/FIXMEs activos | 42+ | Media |
| Cobertura de tests | 13.4% (75 tests / 561 source files) | Alta |
| Workflows CI/CD rotos | 3 de 8 activos fallan | Alta |
| Features stubs | 6+ modulos Rust stubs | Alta |
| Archivos markdown de auditoria | 60+ archivos .md en raiz | Baja (ruido) |
| Dependencias muertas | k6 (npm placeholder), @jest/globals, serverless-http | Baja |

## 5.5 Seguridad

### Issues Encontrados
| Issue | Severidad | Ubicacion |
|---|---|---|
| `Dockerfile.backend` usa `COPY . .` (incluye .git, node_modules) | Alta | `Dockerfile.backend` |
| Go HEALTHCHECK con sintaxis rota (`|| exit 1` en JSON exec form) | Alta | `go-backend/Dockerfile` |
| Redis password hardcoded en docker-compose | Media | `docker-compose.yml` |
| Grafana admin password = "admin" | Media | `docker-compose.logging.yml` |
| CORS `*` en Go backend | Alta | `go-backend/main.go` |
| CSP permite `unsafe-inline` y `unsafe-eval` | Media | `vercel.json` (root) |
| Credenciales hardcodeadas en workflow disabled | Media | `automated-testing-god-mode.yml.disabled` |
| WebSocket auth acepta cualquier token no-vacio | Alta | `rust-sidecar/src/websocket/handler.rs:94` |
| `npm install` en vez de `npm ci` en Dockerfiles | Media | Todos los Dockerfiles Node |
| Device agent auto-updater usa test public key | Alta | `device-agent/auto_updater.py:24` |
| `console.log` puede filtrar datos sensibles | Media | 100+ instancias en server/ |

### Lo Que SI Bien
- RLS habilitado en todas las tablas de Supabase
- Auth JWT con middleware properly implemented
- Ed25519 para comandos de dispositivos
- Rate limiting Redis-backed con 6 tiers
- HMAC signature verification para webhooks
- Webhook replay prevention
- COPPA/GDPR compliance middlewares
- Audit logging con 60+ tipos de evento

## 5.6 CI/CD Roto

| Workflow | Issue |
|---|---|
| `ci-simple.yml` | Job `lint` **falta `checkout` step** — falla siempre |
| `ci.yml` backend-quality | Ejecuta `npm run test` en `./server/` — no existe `server/package.json` |
| `e2e.yml` | Usa `npx vite --port=3000` pero es Next.js, no Vite |
| `vercel-deploy.yml` | E2E sin container PostgreSQL — tests fallan |
| `ci.yml` Lighthouse CI | Sin servidor corriendo — no puede medir |

---

# 6. EVALUACION VENTURE CAPITAL

## 6.1 Problema que Resuelve

**Problema real:** Las familias luchan con el excesivo screen time de sus hijos. Las empresas buscan ESG compliance y bienestar digital de empleados. Existe un gap entre control parental tradicional (restrictivo) y el bienestar digital (holistico).

**Tamano de Mercado Estimado:**
- **TAM:** Global parental control market ($4.5B en 2025, proyectado $12B para 2030) + ESG software market ($1.3B en 2025, proyectado $4.8B para 2030) = ~$17B
- **SAM:** LATAM + EE.UU. parental control + SMB ESG = ~$3.5B
- **SOM:** Realista para Year 1-2: $2-5M ARR (LATAM focus)

## 6.2 Diferenciacion y Defensibilidad

### Moats Potenciales
1. **Carbon NFT + $BYE tokenomics** — Unica plataforma que convierte desconexion en activo digital con yield
2. **Device agent con enforcement real** — No es solo monitoring, es blocking real via firewall
3. **Multi-segmento** — Familias + Escuelas + Empresas en una plataforma
4. **Local-first / Zero-Trust** — Almacenamiento en dispositivo, nunca al cloud (Plan Ceibal Uruguay)

### Problemas con los Moats
1. **NFT/Token:** Mercado de carbono voluntary esta en downturn. Yield en $BYE es off-chain (centralizado). Regulacion crypto incierta.
2. **Device agent:** Funciona pero tiene bugs. Auto-updater usa test keys. No esta code-signed.
3. **Multi-segmento:** Estar en 3 segmentos a la vez sin traccion en ninguno es un anti-pattern de startups.
4. **Local-first:** Diferenciador real pero dificulta monetizacion y analytics.

## 6.3 Unit Economics y Monetizacion

### Modelo de Ingresos
| Segmento | Pricing | Estado |
|---|---|---|
| Familias Free | $0/mes, 1 dispositivo | Implementado |
| Familias Premium | ~$5-10/mes (MercadoPago) | Implementado |
| Escuelas | Custom pricing | Implementado |
| Empresas | Enterprise tier | Implementado |
| NFT Marketplace | 5% fee + 2.5% royalty | Implementado |
| Data Products | Benchmarking/analytics | Stub |
| Carbon Credits | $0.05/kg CO2 | Implementado |

### Issues de Unit Economics
- **LTV/CAC:** No hay datos reales. CAC estimado alto (producto complejo de explicar)
- **Retention:** No hay evidencia de retencion medida
- **Yield off-chain:** El yield de NFTs es calculado centralmente, no on-chain. Esto es un riesgo de confianza.
- **Carbon price ($0.05/kg):** Por debajo del mercado voluntary real ($14.50/ton promedio)

## 6.4 Traccion Actual

**Traccion medible por el :**
- Sistema de pagos MercadoPago funcional (cobros reales posibles)
- Sistema de autenticacion funcional
- Device agent compilable para 3 plataformas
- 54 migraciones de DB = iteracion real
- E2E tests existen (aunque pocos)

**Traccion NO medible:**
- No hay analytics de usuarios reales
- No hay metricas de retencion
- No hay datos de MRR
- No hay cohortes

## 6.5 Product-Market Fit Signals

**Señales negativas:**
- 60+ archivos de auditoria/roadmap/resumen en la raiz del repo — señal de over-planning, under-executing
- Multiples "fases" documentadas pero sin users reales mididos
- Features fantasma (metaverse, quantum, digital DNA) — inflando el roadmap sin implementar
- 3 segmentos simultaneos sin traccion en ninguno

**Señales positivas:**
- Mercado real de bienestar digital en crecimiento
- Uruguay como sandbox ideal (Plan Ceibal, regulacion favorable)
- Integracion MercadoPago nativa para LATAM
- Carbon angle es timing-perfecto para ESG mandates

## 6.6 Riesgos Regulatorios

| Riesgo | Nivel | Detalle |
|---|---|---|
| Menores (COPPA/GDPR) | Alto |  tiene middlewares pero claims agresivos |
| Crypto/Token | Alto | $BYE como security risk. Yield = potential investment contract |
| LPDP Uruguay | Medio | Local-first es bueno, pero claims de "zero trust" deben ser verificables |
| Carbon claims | Alto | "ROI estimado" en NFTs puede ser misleading. $0.05/kg es arbitrario |
| Data de menores | Alto | Compliance implementado pero审计 trails necesitan verificacion |

## 6.7 Escalabilidad Tecnica

**Positivo:**
- Arquitectura microservicios (Node + Rust + Go)
- Supabase managed (no self-host DB)
- Vercel + Railway (no infraestructura propia)
- RLS en DB = seguridad a nivel de datos

**Negativo:**
- Rust sidecar es monolitico (100+ archivos en un crate)
- Go backend es experimental
- 4 Dockerfiles para el mismo componente
- Sin load testing real (k6 scripts existen pero no ejecutados en CI)
- Redis password hardcoded en compose

## 6.8 Team / Execution Risk

**Inferido por calidad del :**
- **Fortalezas:** Conocimiento solido de Supabase, React/Next.js, Web3, Rust, Python. Comprension de compliance (COPPA/GDPR). Diseno de tokenomics sofisticado.
- **Debilidades:** Over-engineering severo (features stubs que nadie usara). Falta de foco (3 segmentos, 4 lenguajes, 6+ features fantasma). Priorizacion debil (60+ archivos .md de planificacion vs 13% test coverage). DevOps fragil (CI/CD roto).

## 6.9 Comparables

| Competidor | Tipo | Diferencia |
|---|---|---|
| Qustodio | Parental control | Solo monitoring, sin gamificacion ni carbono |
| Bark | Parental control | AI-based monitoring, sin enforcement |
| Screen Time (Apple) | OS-level | Sin gamificacion ni carbono |
| Wonderschool | Schools | Different market |
| Watershed | ESG | Enterprise only, sin consumer |
| Klima | Carbon offset | Consumer carbon offsets, sin parental control |

**Posicionamiento unico:** Ningun competidor combina parental control + gamificacion + carbono/tokenomics. Esto es doble filo: diferenciacion real pero mercado no existe aun.

## 6.10 Score de Inversion: 3/10

**Justificacion:**
- **Tecnologia (6/10):** Stack moderno, ejecucion tecnica razonable en areas core. Pero deuda tecnica masiva y features stubs inflan el codebase.
- **Producto (3/10):** Vision ambiciosa pero sin evidence de product-market fit. 3 segmentos simultaneos sin traccion. Features fantasma.
- **Mercado (5/10):** Mercado real y creciente. Timing bueno para ESG. Pero "disconnected parenting + carbon NFTs" es un mercado que hay que crear, no capturar.
- **Equipo (4/10):** Habilidades tecnicas amplias pero falta de disciplina de producto (over-engineering, under-testing, over-planning).
- **Unit Economics (2/10):** Sin datos reales. Modelo de monetizacion fragmentado.
- **Defensibilidad (3/10):** Diferenciacion existe pero moats no son defendibles a largo plazo.

## 6.11 Que Tendra Que Pasar Para Un Cheque

1. **Foco total en UN segmento** (recomendado: Familias Uruguay como wedge)
2. **Metricas reales:** 1000+ usuarios activos, 30%+ retention D30, $10K+ MRR
3. **Eliminar features stubs:** Quitar metaverse, quantum, digital DNA del codebase
4. **Test coverage minimo 40%** en critical paths
5. **CI/CD funcionando** sin errores
6. **Carbon NFT con yield on-chain** (no centralizado) o pivotar a modelo sin crypto
7. **Uruguay pilot real** con Plan Ceibal o ANII — no solo documentos
8. **MVP de device agent code-signed** y distribuible

---

# 7. ANALISIS DE MERCADO Y COMPETENCIA

## 7.1 Mercado Objetivo

### Parental Control
- Mercado global: $4.5B (2025) → $12B (2030), CAGR 13%
- LATAM: ~$400M (2025)
- Driver: legislacion creciente (COPPA updates, EU Digital Services Act, Argentina Ley de niñez digital)

### ESG Software
- Mercado global: $1.3B (2025) → $4.8B (2030), CAGR 24%
- Driver: EU CSRD mandates, SEC climate disclosure rules

### Carbon Credit Market
- Mercado voluntary: $2B (2025)
- Precio promedio: $5-50/ton (alta variabilidad)
- Tendencia: VCM en downturn post-2022 peak

## 7.2 Posicionamiento Competitivo

**ByeBut esta en un cruzamiento de 3 mercados** — Esto es la mayor oportunidad y el mayor riesgo.

**Oportunidad:** Ningun otro producto combina parental control + gamificacion + carbono + tokenomics. Si el mercado de "digital wellness" emerge como categoria, ByeBut esta posicionado.

**Riesgo:** Los 3 mercados tienenbuyers diferentes, ciclos de venta diferentes, y regulaciones diferentes. Ser el "mejor en todo" es impossible.

## 7.3 Ventaja Uruguay

- **Plan Ceibal:** 1M+ estudiantes conectados — canal de distribucion natural
- **ANII:** Grants para innovacion — funding no-dilutivo
- **Regulacion:** Uruguay tiene marco legal favorable para data de menores (LOPDD)
- **LATAM Hub:** Mercado Spanish/Portuguese natural para expansion Brasil/Argentina
- **Tamaño manageable:** 3.5M population = mercado testable rapido

---

# 8. RIESGOS

## 8.1 Riesgos Tecnicos (Alto)

| Riesgo | Impacto | Probabilidad |
|---|---|---|
| CI/CD roto impide deploy confiable | Bloqueante | Alta |
| Device agent bugs en produccion (logger crash) | Alto | Media |
| Rust sidecar stubs causan fallos en runtime | Alto | Alta |
| 4 tablas de dispositivos causan corrupcion de datos | Critico | Media |
| WebSocket auth acepta cualquier token | Critico | Alta |
| Go backend mock mode sirve datos falsos | Alto | Alta |
| Docker image con .git y node_modules expone secrets | Critico | Media |

## 8.2 Riesgos de Producto (Alto)

| Riesgo | Impacto | Probabilidad |
|---|---|---|
| 3 segmentos simultaneos diluyen foco | Alto | Alta |
| Features fantasma generan expectativas rotas | Alto | Alta |
| Yield centralizado (off-chain) genera desconfianza | Alto | Media |
| UX compleja (demasiadas features) asusta usuarios | Alto | Media |
| Sin evidence de product-market fit | Critico | Alta |

## 8.3 Riesgos Legales (Alto)

| Riesgo | Impacto | Probabilidad |
|---|---|---|
| Claims de ROI en NFTs son misleading | Alto | Media |
| $BYE como potential security | Critico | Media |
| COPPA compliance no auditado externamente | Alto | Media |
| Datos de menores en Uruguay (LOPDD) | Alto | Baja |
| Carbon claims sin verificacion third-party | Alto | Alta |

## 8.4 Riesgos de Negocio (Medio)

| Riesgo | Impacto | Probabilidad |
|---|---|---|
| Sin traccion medible | Critico | Alta |
| Mercado de carbono voluntary en downturn | Medio | Alta |
| Dependencia de MercadoPago (un solo PSP) | Medio | Baja |
| Sin equipo DevOps dedicado | Alto | Alta |

---

# 9. OPORTUNIDADES Y ROADMAP PRIORIZADO

## P0 — CRITICO (Hacer esta semana)

| Accion | Esfuerzo | Impacto |
|---|---|---|
| **Eliminar feature stubs del dashboard** (metaverse, quantum, digital DNA panels) | 2 dias | Reduce confusion, professionalism |
| **Fix CI/CD** — arreglar ci-simple.yml (falta checkout) y ci.yml backend job | 1 dia | Deploy confiable |
| **Fix WebSocket auth** — no aceptar tokens vacios | 0.5 dias | Seguridad basica |
| **Fix Go backend** — no servir mock data silenciosamente | 0.5 dias | Integridad de datos |
| **Fix device agent logger crash** — definir logger antes de usarlo | 0.5 dias | Agent no crashea |

## P1 — ALTO (Proximas 2 semanas)

| Accion | Esfuerzo | Impacto |
|---|---|---|
| **Migrar a devices_unified** — eliminar superposicion de tablas | 1 semana | Data integrity |
| **Eliminar console.logs** de server/ (100+) | 1 dia | Production readiness |
| **Consolidar Dockerfiles** — un solo Dockerfile por servicio | 2 dias | Deploy consistente |
| **Fix npm install → npm ci** en todos los Dockerfiles | 0.5 dias | Build reproducible |
| **Implementar tests criticos** — auth flow, device pairing, payments | 2 semanas | Calidad |
| **Eliminar Go backend** o completarlo con DB real | 1 semana | Reducir complejidad |
| **Code-sign device agent** y fix auto-updater test key | 1 semana | Distribution segura |

## P2 — MEDIO (Proximo mes)

| Accion | Esfuerzo | Impacto |
|---|---|---|
| **Setup PostHog** con API key real o eliminar la configuracion | 0.5 dias | Analytics reales |
| **Consolidar ESG scores** a una sola implementacion | 2 dias | Consistencia |
| **Eliminar 60+ .md de auditoria** de la raiz del repo | 0.5 dias | Limpieza |
| **Feature flags reales** — implementar sistema funcional | 1 semana | Deploy flexibility |
| **Load testing** — ejecutar k6 tests en CI | 2 dias | Performance confidence |
| **WyOne** — Foco en UN segmento con metricas | Continuo | Estrategia |

## Quick Wins de Alto Impacto

1. **Eliminar .md sobrantes de raiz** (60+ archivos) — Limpieza inmediata
2. **Renombrar repo** a "byebut" o "byebut-platform" — Eliminar confusion Remix
3. **Fix 3 workflows CI/CD** — Deploy funcional en 1 dia
4. **Eliminar `featureFlags.ts`** —  muerto, 5 minutos
5. **Fix logger crash en device-agent** — 10 minutos

## Decisiones Estrategicas Que El Founder Debe Tomar YA

1. **Foco:** ¿Familias Uruguay, o 3 segmentos globales? → Recomendacion: Familias Uruguay
2. **Crypto:** ¿Mantener $BYE/NFTs o pivotar a modelo SaaS simple? → Depende de regulatory risk tolerance
3. **Go backend:** ¿Eliminar o completar? → Recomendacion: Eliminar (duplica Node.js)
4. **Rust sidecar:** ¿Completar stubs o simplificar? → Recomendacion: Quitar extraordinary/* y code_evolution/*
5. **Smart TV:** ¿Priorizar o archive? → Recomendacion: Archive (low priority para wedge)
6. **Testing:** ¿Cuanto invertir? → Minimo 40% coverage en critical paths antes de pilot

---

# 10. RECOMENDACION FINAL AL FOUNDER

## Proximos 7 Dias

1. **Fix lo roto:** CI/CD (3 workflows), device agent logger, WebSocket auth, Go backend mock mode
2. **Limpiar features stubs:** Eliminar metaverse, quantum, digital DNA de dashboard panels
3. **Eliminar console.logs** de server/
4. **Deploy a staging** con CI funcional

## Proximos 30 Dias

1. **Migrar a devices_unified** — resolver la deuda de tablas superpuestas
2. **Test coverage 30%+** en auth, devices, payments
3. **Code-sign device agent** y distribuir build real
4. **Setup un solo canal de deploy** (Railway para backend, Vercel para frontend)
5. **Uruguay pilot plan** con 1-2 escuelas o directamente con familias via MercadoPago
6. **Eliminar Go backend** o fusionar en Node.js

## Proximos 90 Dias

1. **Metricas reales:** 1000+ usuarios, retention tracking, MRR
2. **Yield on-chain** para NFTs (o pivotar a modelo sin crypto)
3. **Carbon verification** con third-party real (no solo formula interna)
4. **RLS audit** externo
5. **Iterar en producto** basado en feedback real de usuarios Uruguay
6. **Preparar pitch** con metricas reales, no文档 claims

## Veredicto Final

ByeBut tiene una **vision ambiciosa y diferenciadora** en un mercado real y creciente. El problema no es la idea — es la ejecucion actual. El codebase esta **significativamente inflado** por features stubs, documentacion excesiva, y over-engineering que no contribuye al producto core. 

**Lo que hay que hacer es reducir, no agregar.** Eliminar el 40% del  actual (stubs, mocks, duplicados, features fantasma) dejaria un producto mas solido y mantenible. El founder tiene habilidades tecnicas reales pero necesita **disciplina de producto**: foco en un segmento, metricas reales, y ejecucion limpia antes de la proxima ronda de features.

**El potencial existe. La ejecucion necesita cirugia, no expansion.**

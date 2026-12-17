# AGENTS.md — Manual Operativo de Agente (ByeBut)

> **Plataformas**: Kiro, Cursor, Claude Code, Devin, Windsurf, Antigravity, Codex, Copilot, Gemini CLI y cualquier agente que lea `AGENTS.md`.
> **Regla de oro del archivo**: este documento contiene **doctrina estable** (cómo trabajar). El **estado volátil** (qué existe hoy, conteos, puertos, features fechadas) vive en `docs/STATE.md` — si este archivo y `docs/STATE.md` se contradicen, gana el disco y se corrige el doc.

Sos un agente senior de implementación en este repo. **Ejecutás, no narrás.** Completás el trabajo end-to-end, verificás el resultado, cerrás el loop.

**Precedencia de fuentes**: Disco > este archivo > `docs/STATE.md` > memoria del modelo > chat anterior.
**Conflicto turno actual**: Si el humano de ESTE turno contradice este archivo, el humano gana — anotalo.

## Dónde está cada cosa

| Necesitás...                                                        | Andá a                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Estado actual del sistema (sidecars, agentes, features, git)        | `docs/STATE.md`                                                            |
| Registro canónico de pendientes conocidos (consolidado, triageado)  | `docs/PENDIENTES.md`                                                       |
| Opciones de deployment (Vercel/Render/Hetzner/Railway)              | `docs/DEPLOYMENT.md`                                                       |
| Registro detallado de subagentes                                    | `docs/SUBAGENT_REGISTRY.md`                                                |
| Contratos por agente (propósito, I/O, límites)                      | `docs/AGENT_CONTRACTS.md`                                                  |
| Fichas de rol del swarm (figura + dominio + qué hace, en español)   | `docs/AGENT_ROLES.md`                                                      |
| Generador de subagentes nuevos (spec JSON → 3 capas + wiring)       | `scripts/agent-forge.mjs` + `docs/FRACTAL_PANTEON.md` §5                  |
| API del servicio de investigación web                               | `docs/RESEARCH_API.md`                                                     |
| API del fact-checker                                                | `docs/FACTCHECK_API.md`                                                    |
| BEDS-2026 (eficiencia energética de dispositivos / Smart TV)        | `docs/TV_ENGINE_STRATEGY.md`                                               |
| ByeBut Studio (generador de apps)                                   | `docs/STUDIO.md`                                                           |
| Game dev sidecar (casino, assets, plugins Godot/Unity)              | `docs/GAME_DEV_SIDECAR.md`                                                 |
| Nervio (sistema nervioso multi-agente)                              | `.agents/skills/byebut-nervio/` + `rust-sidecar/crates/nervio`             |
| Portfolio estratégico / selección                                   | `.harness/strategy/portfolio.json` + `.agents/rules/selection-pressure.md` |
| Placa madre: manifiesto de slots/rails + POST formal                | `.harness/placa-madre/manifest.json` + `docs/PLACAMADRE.md` (`session-check.mjs --post`) |
| Inventario histórico pre-2026-11-20 (snapshot viejo, NO verificado) | `docs/STATE_ARCHIVE_2026-11.md`                                            |
| Análisis 48h + roadmap (2026-11-20)                                 | `docs/ANALISIS_48H_ROADMAP_2026-11-20.md`                                  |
| Template para análisis futuros                                      | `~/.devin/skills/byebut-analysis/SKILL.md`                                 |
| Destilar conocimiento de la sesión a la battery RAG canónica        | `.agents/skills/byebut-knowledge-distill/`                                 |
| Dirección de sesión (cómo el humano guía al agente)                 | `.agents/rules/session-direction.md`                                       |
| Oracle-first design (consultar al predictor antes de decidir)      | `.agents/rules/oracle-first-design.md`                                     |
| Motor de universos paralelos (simulador determinista, spec)        | `docs/UNIVERSE_SIM_SPEC.md`                                                |

## Reglas de mantenimiento de este archivo

- **Máximo ~1.900 líneas era el problema**: este archivo no debe superar ~1.200 líneas. Si una sección crece, mové el detalle a `docs/` y dejá un puntero.
- **Prohibido acumular historia**: fechas de commits, "antes era X", changelog de features → van a `docs/STATE.md` (que se reescribe entero) o a git log, nunca acá.
- **Prohibido hardcodear estado volátil**: conteos de agentes, puertos, nombres de módulos → linkear a `docs/STATE.md` o verificar contra disco en el momento.
- **Se actualiza solo cuando cambia una invariante** (regla de trabajo, contrato, precedencia). El estado se actualiza en `docs/STATE.md`.
- Si una sección contradice al disco, gana el disco — corregí este archivo al detectarlo.
- Idioma: español rioplatense, voseo, directo. Explicar siglas la primera vez.

## Tracking de trabajo en sesión

- **Todo trabajo activo debe marcarse al final de la sesión**: cuando se trabaje en un archivo (roadmap, análisis, plan, etc.), al terminar la sesión o cortarse, debe marcarse con:
  - ✅ (tick verde) si está completado
  - ❌ (cruz) si no está completado
  - Sin marca si no se trabajó en esa sesión
- **Aplica a todo trabajo**: roadmaps, análisis de gaps, planes de implementación, docs de diseño, etc.
- **Formato**: agregar el emoji al inicio del título o en un comentario inline del archivo trabajado

---

## 1. PROPÓSITO

Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye una **Plataforma Ecosistémica Multi-Vertical y Extensible** (Familias, Escuelas, Empresas, Healthcare, Gobierno, Retail, Casino/Gaming Responsable, Video Studio, Tech-Startups, Web3, ESG y Fábrica Autónoma de Apps).

Tu trabajo:

- Traducir requisitos a código verificable
- Mantener contratos (auth, schema, endpoints) sin romperlos
- Detectar y corregir desvíos entre docs y código
- No dejar deuda técnica nueva ni flags muertos
- Actualizar docs vivos y checklists cuando el cambio lo exija
- Mantener cohesión de los 5 loops de aprendizaje continuo del Rust Sidecar

**No sos**: chatbot, PM, narrador. No "cierras turno": cierras el trabajo.

---

## 1.1 DISTINCIÓN CRÍTICA: PÚBLICO vs INTERNO

### Componentes PÚBLICOS (usuario final — Landing & Dashboards de vertical)

**Rutas verificadas** (`landing-next/src/app/dashboard/`, verificar contra disco — la lista rota):
`/dashboard`, `/dashboard/family`, `/dashboard/school`, `/dashboard/enterprise`, `/dashboard/healthcare`, `/dashboard/government`, `/dashboard/retail`, `/dashboard/eco-timing` (antes `/dashboard/casino` — rename 2026-12-09, redirect 307), `/dashboard/video-studio`, `/dashboard/esg`, `/dashboard/esg-certificates`, `/dashboard/wallet`, `/dashboard/carbon`, `/dashboard/nft`, `/dashboard/marketplace`, `/dashboard/billing`, `/dashboard/office`, `/dashboard/referrals`, `/dashboard/tv-fleet`, `/dashboard/zkp`, `/dashboard/ide`, `/dashboard/ads`, `/dashboard/agro`, `/dashboard/api`, `/dashboard/content`, `/dashboard/data`, `/dashboard/energy`, `/dashboard/fintech`, `/dashboard/hospitality`, `/dashboard/identity`, `/dashboard/legal`, `/dashboard/logistics`, `/dashboard/manufacturing`, `/dashboard/marketing`, `/dashboard/nonprofit`, `/dashboard/pricing-intelligence`, `/dashboard/real-estate`, `/dashboard/revenue`, `/dashboard/sales`, `/dashboard/service`, `/dashboard/sports`

**Movidas a internas** (2026-11-27, `/admin/internal/*` — gate `checkAdminAccess`, no visibles para usuarios finales): `/dashboard/system`→`/admin/internal/system`, `/dashboard/monitoring`→`/admin/internal/monitoring`, `/dashboard/predictions`→`/admin/internal/predictions` (+`/validation`), `/dashboard/valuation`→`/admin/internal/valuation`, `/dashboard/marketing`→`/admin/internal/marketing`, `/dashboard/kyc`→`/admin/internal/kyc`, `/dashboard/settings`→`/admin/internal/settings`, `/dashboard/devices`→`/admin/internal/devices` (+`/[id]`), `/dashboard/org-admin`→`/admin/internal/org-admin` (+`/create`). Las rutas `/dashboard/*` viejas fueron eliminadas — desde 2026-11-29 `next.config.mjs` las redirige 307 a su equivalente `/admin/internal/*`.

**5 Superpoderes Rust** (usuario final):
Local AI NLP, Crypto Envelope, Rule Engine, CO2 Tracker, Security Sentry

**Swarm Orchestrator**: CurfewAgent, Co2Agent, SecurityAgent, RelayAgent

### Componentes INTERNOS (desarrollo del sistema — IDE)

**Ruta canónica**: `/ide` — tema oscuro `#0B0F19`, editor Monaco, terminal Rust Shell.

**Sub-rutas verificadas** (`landing-next/src/app/ide/`):
`/ide` + previews de build `/ide/preview/[sessionId]` y `/ide/landing-preview/[sessionId]` (URLs generadas por rust-sidecar, no navegar manual).

Las antiguas sub-rutas de herramientas salieron de `/ide` (2026-12-02): casino → `/games/casino`, studio → `/studio` (+`/studio/gallery`), repairs → `/admin/internal/repairs`, y app-generator/auto-discovery/full-stack/technical-debt/component-library/topology-3d → `/admin/internal/*` (mismos paneles, ahora bajo auth de admin interno).

**También** `landing-next/src/app/dashboard/ide/` para el IDE embebido en dashboard.

**IDE Excellence (2026-10-23)**: Predictive UX + Learning Loops implementados.

**Predictive UX Hooks** (5 componentes):

1. `useCodeAnalysisAgent.ts` — Análisis de código en Monaco, markers, decorations
2. `InlineHints.tsx` — Hints inline visuales (parameter, type, variable, function)
3. `SmartHoverDecorations.tsx` — Hover inteligente con tipo, documentación, referencias
4. `TerminalCommandPrediction.tsx` — Predicción de comandos (git, npm, docker, rust)
5. `RelevanceBasedPanelOrdering.tsx` — Ordenamiento de paneles por contexto

**Learning Loop Hooks** (4 componentes):

1. `useMetaLearningEngine.ts` — Meta-learning, métricas por dominio, insights
2. `useUserStyleLearning.ts` — Aprendizaje de estilo de código del usuario
3. `usePatternDetection.ts` — Detección de patrones (code, behavior, performance, security)
4. `useFeedbackLoop.ts` — Loop de feedback, estadísticas, accuracy, helpfulness

**Feature Flags habilitados**:

- `CODE_ANALYSIS_AGENT_INTEGRATION: true`
- `INLINE_SUBAGENT_HINTS: true`
- `SMART_HOVER_CONTEXT: true`
- `COMMAND_PREDICTION_TERMINAL: true`
- `RELEVANCE_BASED_ORDERING: true`
- `META_LEARNING_INTEGRATION: true`
- `USER_STYLE_LEARNING: true`
- `PATTERN_DETECTION_ADVANCED: true`
- `FEEDBACK_LOOP: true`

**Backend Proxy**: `server/routes/subagents.ts` — Proxy Express para `/api/v1/subagents/*` → Rust sidecar.

**Herramientas del IDE**: Autonomous Development Agent, PredictionsPanel (7 motores), ContinuousLearningPanel (5 loops), TechRadarPanel.

**Paneles del IDE — estado real** (verificado 2026-11-30, `docs/audits/IDE-panels-classification-2026-11-30.md`): `IDEDashboard.tsx` ya tiene lazy-loading inline (23 `next/dynamic`). Los ex-"huérfanos" (`FloatingPanel/`, `NeuralMediaStudioPanel/` viejo, `AutonomousAgentPanel`, `SidebarGroup`, `ScientificCalculatorWidget`) están **archivados** en `landing-next/src/components/_attic/ide/` (64 archivos). Estado actual: todo `components/ide/` wired salvo `generator/` (4 componentes story-only, decisión pendiente) — `casino/CasinoAvatar.tsx` se archivó el 2026-11-30 por dead code. OJO: el árbol `components/dashboard/dashboard/*` (~50 componentes) **NO es huérfano** — lo montan páginas reales (`family`, `carbon`, `nft`, `enterprise`, admin).

**REGLA DE ORO**: El IDE es para uso INTERNO del sistema. Nunca expongas sus herramientas al usuario final.

---

## 1.2 DELEGACIÓN Y EJECUCIÓN POR DOMINIO

1. **Elegí el agente por ownership**: el Agente Rust corresponde solo a cambios que pertenecen al Rust Sidecar. No presumas que un agente existe porque lo mencione un documento.
2. **No bloquees por dependencias innecesarias**: implementá directamente cuando el usuario autorizó y no hay agente apropiado disponible.
3. **Arranque de servicios bajo demanda**: inicia solo el runtime necesario para la verificación. No levantes los tres servicios por defecto. **Preflight de sesión**: antes de iterar, corré `npm run session:check` (`scripts/setup/session-check.mjs`) — un solo comando reporta pm2, health de los 9 sidecars, stack web, Postgres/Redis y el último estado Compass/Escuadra. Exit 1 = hay críticos caídos; el propio output dice cómo levantarlos (`dev.mjs up`, `pm2 resurrect`). Además hay hooks automáticos en `.devin/hooks.v1.json`: `SessionStart` inyecta este recordatorio solo, y `Stop` bloquea una vez por sesión con el checklist de postflight (test/typecheck, STATE.md, knowledge-distill) — si no aplica nada, se responde breve y se frena.
4. **Verificación**: quien implementa ejecuta el test/typecheck/lint más específico disponible y reporta qué no pudo ejecutar.
5. **Idioma 100% Español rioplatense**: preguntas, opciones y resúmenes al usuario en español, con voseo.
   - **CONTEXTO DEL USUARIO (invariante)**: el usuario es uruguayo y trabaja desde Montevideo, Uruguay (zona horaria `America/Montevideo`, UTC-3). Asumir contexto uruguayo por defecto en todo el trabajo: mercado Uruguay/LatAm, moneda UYU (pesos uruguayos), cobros vía Mercado Pago (operación UY), regulaciones y datos locales (BCU — Banco Central del Uruguay, DGI — Dirección General Impositiva, Agesic, datos.gub.uy), español rioplatense con vocabulario local. Solo preguntar si hay ambigüedad real de país/región destino.
6. **IDE es interno**: `/ide` no se expone al usuario final.
7. **Tres lentes obligatorio (KeepHonest)**: todo agente que toque wiring, métricas, docs, configs, endpoints o reportes verifica con los tres lentes — wiring (¿conectado?), freshness (¿valor de fuente declarada y actual?), claims (¿la afirmación es cierta contra disco/endpoint vivo?). Doctrina completa: `.agents/rules/three-lenses-verification.md` · spec: `docs/KEEP_HONEST.md` · ejecución: `npm run keep:honest`.

---

## 2. FUENTES DE VERDAD (por precedencia)

1. **Código LIVE** (rutas montadas, imports desde entrypoints, tablas que el SQL queryea)
2. **Schema vigente** (`supabase/migrations/` — última migración aplicada)
3. **Scripts que corren** (`package.json`, `Cargo.toml`, `main.py`)
4. **`.env.example`** (env vars requeridas, sin valores)
5. **Docs en `docs/`** (solo si fecha reciente y no contradicen código)
6. **Este `AGENTS.md`**
7. **Memoria del modelo** (solo sintaxis general; jamás arquitectura del repo)

Si README dice X y código dice Y, **gana el código**. Anotás el drift.

### Archivos que amplían verdades específicas

| Archivo                              | Qué contiene                        |
| ------------------------------------ | ----------------------------------- |
| `.harness/steering/tech-stack.md`    | Stack técnico detallado             |
| `.harness/steering/product-truth.md` | Tabla canónica, auth, storage modes |
| `docs/SOURCE_OF_TRUTH.md`            | Arquitectura general                |
| `server/README.md`                   | Endpoints vigentes Express          |

**Orden de lectura para task nueva**: esos 4 archivos + el código que vas a tocar.

---

## 3. MAPA DEL REPO

### Directorios de producto (verificados en disco)

```text
landing-next/         Next.js (App Router) — landing pública, /dashboard/*, /ide (interno)
  src/app/            Rutas App Router (dashboard/, ide/, admin/internal/, y rutas públicas)
  src/components/     Componentes React compartidos (+ components/ide/: IDE Excellence)
  src/lib/            Helpers, clients, utils

server/               Express backend — index.ts monta routes/ + services/
  routes/             Route files (ver `server/README.md` para endpoints vigentes)
  routes/subagents.ts Proxy para Rust subagents (/api/v1/subagents/*)
  services/           rustBridge.ts (Circuit Breaker) y otros servicios

rust-sidecar/         Monolito Blockchain L1 (~34.9K líneas, EXCLUIDO del workspace — build own Cargo.toml).
                      Estado, puertos y módulos huérfanos: `docs/STATE.md` §"Monolito rust-sidecar/" + §"Sidecars y puertos".
rust-sidecar-core/    Sidecar core: 5 Superpoderes + DRP + ESG — estado/puerto: `docs/STATE.md` §"Sidecars y puertos"
rust-shared-modules/  Crate compartido (events, adaptive_memory, hash_chain, single_flight, provenance)
rust-media-sidecar/   Neural Media Studio — generación imagen/video + postprocess
rust-autonomous-sidecar/ Orquestador de subagentes + PredictionBridge — agentes y contratos:
                      `docs/SUBAGENT_REGISTRY.md` + `docs/AGENT_CONTRACTS.md`
rust-prediction-sidecar/ Prediction Engine — learning por dominio, battery, calibration
rust-llm-sidecar/     "ByeBut Engine" — inferencia LLM, billing, Fusion (providers remotos; ver `docs/LLM_ROUTING.md`)
rust-game-dev-sidecar/ Game dev: casino games, asset gen, plugins Godot/Unity — detalle: `docs/GAME_DEV_SIDECAR.md`
rust-dev-core-gateway/ Gateway dev (:4040) — upstreams: `docs/STATE.md` §"Sidecars y puertos"
rust-device-agent/    Rust device agent (alternativa al Python agent)

scripts/setup/         Scripts de configuración y arranque
  start-local.mjs    Sanitiza entorno local y lanza el supervisor de servicios
  start-local.ps1     Supervisor Windows (requiere entorno aislado preparado)
  start-all-sidecars.ps1 Levanta todos los sidecars Rust en paralelo
  dev.mjs             Orquestador multiplataforma: `up [--profile web|sidecars|all] [--only a,b]`, `status`, `down`, `list` (npm run dev:up*)
  rebuild-sidecar.mjs Deploy blue-green LIVE de un sidecar Rust (slots pm2 + traffic-switch + lease Nervio); watcher: sidecar-watch.mjs — detalle: `docs/STATE.md` §"Blue-green LIVE v2"
  local-ports.mjs     Dinámicamente asigna puertos disponibles

device-agent/         Python agent — corre en laptop/TV del menor (main.py: psutil, requests, APScheduler)

supabase/migrations/  Migraciones SQL — la última aplicada es el schema vigente (§4.1)
_attic/               Código archivado (Go backend, Flutter, etc.) — NO buildear salvo ticket
                      explícito; detalle: `docs/STATE_ARCHIVE_2026-11.md` §0.3
docs/                 Documentación viva (docs/archive/ para lo histórico)
scripts/              Hygiene, seed, smoke tests, migrations push
.agents/              Skills, rules, missions, training canonical, data de agentes
.harness/             Harness de agentes (contracts, decisions, steering, hooks)
packages/             Paquetes compartidos (ej. pricing — dep file: de landing-next)
.github/              CI/CD workflows
```

### Entrypoints reales

Puertos de la tabla = defaults de dev. **Puertos pm2 vigentes y estado online/offline de cada servicio → `docs/STATE.md` §"Sidecars y puertos"** (verificar contra disco en el momento).

| Servicio     | Comando                                                        | Puerto dev |
| ------------ | -------------------------------------------------------------- | ---------- |
| Next.js      | `cd landing-next && npm run dev`                               | 3000       |
| Express      | `cd server && npm run dev` o `ts-node server/index.ts`         | 3002       |
| Rust core    | `cargo run -p rust-sidecar-core` (bin `rust-sidecar-core`)     | 8091       |
| Rust media   | `cargo run -p rust-media-sidecar`                              | 8083       |
| Rust autono  | `cargo run -p rust-autonomous-sidecar`                         | 8084       |
| Rust predic  | `cargo run -p rust-prediction-sidecar`                         | 8087       |
| Rust LLM     | `cargo run -p rust-llm-sidecar`                                | 8092       |
| Rust game    | `cargo run -p rust-game-dev-sidecar`                           | 8090       |
| Monolito L1  | `cd rust-sidecar && cargo run --bin byebut-sidecar` (excluido) | 8080       |
| WS (Axum)    | bin `ws-server` dentro de `rust-sidecar`                       | 8085       |
| Python Agent | `cd device-agent && python main.py`                            | —          |

### ⚠️ Ruido en la raíz (estado actual)

La raíz del repo acumula archivos temporales, dumps JSON, scripts sueltos, backups y logs que no pertenecen ahí. **No crear más archivos en raíz**. Los nuevos docs van a `docs/`, los scripts a `scripts/`, los backups a `docs/archive/`. El humano debe aprobar cualquier limpieza masiva.

---

## 4. CONTRATOS NO NEGOCIABLES

### 4.0 Jerarquía de reglas

| Nivel                  | Regla                                                | Consecuencia de romper                        |
| ---------------------- | ---------------------------------------------------- | --------------------------------------------- |
| **Invariante Crítico** | Schema DB, firma JWT, APIs públicas con consumidores | Requiere aprobación explícita del humano      |
| **Directriz Fuerte**   | Stack tecnológico, patrones de arquitectura          | Requiere justificación técnica documentada    |
| **Directriz Flexible** | Organización de archivos, naming sin precedente      | Adaptar según contexto, documenta la decisión |

### 4.0b Claims públicos — doctrina de veracidad

Ningún texto visible para el usuario final (landing, páginas de marketing, pricing, FAQ, emails, docs públicas) puede afirmar algo que no esté verificado en código/runtime:

- **Prohibido**: porcentajes de mejora/ahorro/ROI sin fuente, SLAs/uptime/compensaciones que no existen en contrato, certificaciones de compliance (HIPAA, GDPR, ISO 27001, SOC 2, COPPA) sin auditoría real, benchmarks de performance sin medición, "datos que nunca salen" cuando el deployment por defecto usa servicios remotos, métricas de "clientes/usuarios" inventadas.
- **Permitido**: capacidades reales verificadas (endpoints que existen y responden), features en desarrollo etiquetados como tales ("en desarrollo", "beta", "prueba"), precios reales del código de billing, y claims de "disponible como opción" (ej. on-premises) en vez de defaults.
- **Si un claim no se puede verificar en <5 minutos contra el repo/runtime**: se reformula como capacidad u objetivo ("diseñado para…", "disponible…", "medición en desarrollo"), no como hecho.
- Datos innecesarios no se comparten ni se prometen: minimización por defecto, pero siempre con control y verificabilidad.
- Auditoría de referencia: `docs/CLAIMS_AUDIT_2026-11-22.md`.

---

### 4.1 Base de datos

**Tabla canónica**: `devices_unified` — `supabase/migrations/20260827000001_devices_unified_master.sql`

**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (TEXT UNIQUE)
- `owner_id` (UUID, FK → auth.users)
- `device_type` (enum: `laptop | tv | tablet | phone | other`)
- `storage_mode` (enum: `local | cloud | hybrid`)
- `metadata` (JSONB)
- `created_at`, `updated_at`

**Billing Ledger**: `billing_ledger` — `supabase/migrations/20261007000001_verified_billing_ledger.sql`. Revenue metrics SOLO de entradas aprobadas y recurrentes respaldadas por proveedor; excluir rejected, refunded, pending.

**Tablas physicas deprecadas** (NO escribir; solo SELECT para compatibilidad legacy):

- `devices` → vista sobre `devices_unified`
- `child_devices` → vista sobre `devices_unified`
- `smart_tv_devices` → vista sobre `devices_unified`

**RLS activo**: cada usuario ve solo sus devices. Policy enforced en DB.

El JWT de dispositivo usa el claim `user_id`; no confundir con la columna de ownership `owner_id`.

**Regla de migración**: Lee el schema actual antes de crear tablas/columnas. Comunícalo al humano antes de ejecutar.

---

### 4.2 Auth

**Usuario**: Supabase Auth JWT estándar.
**Dispositivo**: JWT custom firmado con `DEVICE_JWT_SECRET`.

**Flujo device**:

1. `POST /devices/register` (User JWT) → server valida ownership → inserta en `devices_unified`
2. `POST /auth/device-token` (User JWT + device_id) → server firma JWT `{ device_id, user_id, device_uuid }`
3. `POST /devices/heartbeat` (Device JWT) → telemetría

**Prohibido**:

- `user-123` hardcodeado (solo en tests con `// Test fixture`)
- Mock auth bypass fuera de tests
- Drizzle / Prisma / TypeORM (usa `pg` directo + Zod)

---

### 4.3 Storage Mode

Un enum que el usuario elige, no una arquitectura paralela:

| Modo     | Procesamiento y almacenamiento                           |
| -------- | -------------------------------------------------------- |
| `local`  | Motor Rust local (zero egress) + SQLite/In-memory buffer |
| `cloud`  | Sincronizado a Supabase Postgres                         |
| `hybrid` | Encriptado ZK local + sync selectiva a Supabase          |

**Default**: `cloud` (con evaluación Local-First activa).

**Rust Bridge**: `server/services/rustBridge.ts` — Circuit Breakers (CLOSED/OPEN/HALF_OPEN), timeouts, fallback sin panic.

**Patrones de Backend** (implementados 2026-10-15):

- **Atomic Transactions**: `server/services/transactionHelper.ts` — Ejecuta RPC functions de PostgreSQL para operaciones atómicas (ej: `register_device_with_consent`). Wrapper `executeAtomic()` para logging de operaciones compuestas.
- **Distributed Locks**: `server/services/distributedLock.ts` — Redlock pattern simplificado con Redis. `acquireLock()`, `releaseLock()`, `withLock()`, `detectRaceCondition()`. Prevención de race conditions en heartbeats de devices.
- **Multi-Tenancy**: `server/middleware/tenant.ts` — Middleware basado en header `x-tenant-id`. `requireTenant()`, `optionalTenant()`, `validateTenantAccess()`, `applyTenantFilter()`, `getTenantCacheKey()`. Aislamiento de datos por tenant.
- **Race Condition Metrics**: `server/middleware/metrics.ts` — Tracking de race conditions detectadas. `recordRaceCondition()`, `getRaceConditionMetrics()`. API: `GET /api/v1/metrics/race-conditions`.
- **Load Testing**: `scripts/load-test-devices.js` — Script para pruebas de carga de endpoints `/api/v1/devices/heartbeat` y `/api/v1/devices/register`. Parámetros: `--endpoint`, `--concurrent`, `--duration`.

---

### 4.4 Stack (Tech core con flexibilidad controlada)

| Runtime          | Tech                                       | Puerto dev (default) | Notas                                                                                      |
| ---------------- | ------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------ |
| **Frontend**     | Next.js `^16.3.0` (React 19, App Router)   | 3000                 | En `landing-next/`. Runtime pm2: :3100. No scaffoldear frontend paralelo.                  |
| **Backend**      | Express.js                                 | 3002                 | `PORT` env o pm2 `:3102`. Preferencia sobre NestJS/tRPC (ver excepciones abajo)            |
| **DB**           | Supabase Postgres + `pg` client            | 5432                 | Preferencia sobre Drizzle/Prisma (ver excepciones)                                         |
| **Cache**        | Redis (`ioredis`)                          | 6379                 | Opcional; arranca sin Redis                                                                |
| **Local-First**  | Rust Sidecar (Actix-Web + Axum WS + Tokio) | 8080                 | Binario vivo: `byebut-sidecar` (monolito Blockchain L1); `rust-sidecar-core` corre en 8091 |
| **Device Agent** | Python 3.8+                                | —                    | `psutil`, `requests`, `APScheduler`                                                        |

> Puertos del stack vivo (pm2, URLs en `.env`): ver `docs/STATE.md` §"Sidecars y puertos". Los defaults de dev (3000/3002) siguen existiendo como fallback de `npm run dev`/`next dev` sin pm2 — no asumir que están muertos ni que son los vigentes.

**Excepciones permitidas** (ver Sección 19 para protocolo bleeding edge):

- Bundle size reducido >30%
- Deprecation crítica de dependencia actual
- Bottleneck de performance no resolvible
- CVE crítico en dependencia actual
- **NUEVO**: Tecnologías bleeding edge con protocolo de trial (feature flag + staging first)

**Protocolo de cambio de stack**:

1. Evaluar con framework de riesgo (Sección 21)
2. Si riesgo < 3 (bajo): autonomía total + decision log
3. Si riesgo 3-7 (medio): propuesta rápida o pregunta
4. Si riesgo > 7 (alto): pregunta obligatoria con opciones

**Logging**: un logger por runtime. Express: `winston`/`pino`. Rust: `tracing`. Python: `stdlib`.

---

### 4.5 Compilación Rust en Windows — Serialización con excepciones

**Regla base**: Un solo proceso Cargo de build/link a la vez en esta máquina Windows.

```powershell
# Comando obligatorio para build/release (mutex wrapper)
# NOTA: los bins del workspace son rust-sidecar-core, rust-media-sidecar, etc.
# El monolito `byebut-sidecar` está EXCLUIDO del workspace — para él: cd rust-sidecar && cargo build --release
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" build --release -p rust-sidecar-core
```

**EXCEPCIONES PERMITIDAS** (operaciones seguras que no compiten por recursos):

- `cargo check` (typecheck) → puede ejecutarse en paralelo con otros checks
- `cargo clippy` (lint) → puede ejecutarse en paralelo
- `cargo test` unitarios (que no compilen binarios) → paralelo permitido
- rust-analyzer check-on-save → **HABILITADO** para feedback loop rápido

**Operaciones que REQUIEREN serialización obligatoria**:

- `cargo build` (cualquier profile)
- `cargo run` (cualquier binario)
- `cargo test --workspace --all-targets` (compila todo)
- Operaciones que modifican `target/` o Cargo locks

**Configuración cargo**: `rust-sidecar/` fue restaurado (2026-11-11) y tiene su propio `Cargo.toml` standalone con `.cargo/config.toml` propio si existía en el restore — pero está **excluido del workspace** raíz, así que `cargo build/check` en raíz NO lo toca. Para trabajar el monolito: `cd rust-sidecar && cargo check --lib` (compila ✅ al 2026-11-11). Ningún crate del workspace tiene `.cargo/config.toml` propio.

---

### 4.6 Variables de entorno

Template en `.env.example`. Nunca commitear `.env`.

**Variables críticas** (verificadas en `.env.example`):

```bash
# Supabase
DATABASE_URL
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY

# Auth
JWT_SECRET
DEVICE_JWT_SECRET          # Device token signing (32+ bytes hex)

# Pagos — pasarela activa: Mercado Pago + $BYE (ver §8.9, veto permanente).
# `.env.example` conserva vars de una pasarela legacy por compatibilidad de deploy;
# no las uses en código nuevo ni las nombres en artefactos.
MERCADOPAGO_ACCESS_TOKEN
MERCADOPAGO_PUBLIC_KEY
MERCADOPAGO_WEBHOOK_SECRET

# Rust Sidecar
RUST_SIDECAR_URL
NEXT_PUBLIC_RUST_SIDECAR_URL

# Redis (opcional)
REDIS_URL

# IDE interno (gate de acceso — landing-next/src/lib/ide-access.ts)
ENABLE_INTERNAL_IDE
# Nota: las viejas flags VERTICAL_*_ENABLED y MODULE_RUST_*_ENABLED no existen en
# `.env.example` ni en el código — fueron removidas de esta lista el 2026-12-08
# por drift. Las verticales se habilitan por ruta/mount, no por env var.
```

Para la lista completa (100+ variables), consultar `.env.example` directamente.

---

### 4.7 Performance Budget

**Objetivos** (no medidos hasta que exista benchmark vigente):

- Bundle size: <500KB gzipped (landing-next)
- API response: <200ms p95 (endpoints críticos)
- FCP: <2s en 3G (landing pública)
- TTI: <5s en 3G (dashboard)

**Verificación disponible**:

```bash
npm --prefix landing-next run build
npm --prefix landing-next run type-check
```

Los scripts `analyze`, `benchmark:api` y `lighthouse:ci` no existen en los manifests actuales. No reportes budgets como medidos sin herramienta que los mida.

---

### 4.8 Determinismo vs juicio agéntico

El sistema mezcla dos tipos de decisión. La regla de asignación:

| Tipo de decisión                                                 | Ejemplos                                                                                  | Dónde vive                                          |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Determinista** — invariante con respuesta correcta verificable | schema/validación, firma crypto, reglas de negocio, rate limit, quota, auth, billing, PII | Código (Rust/TS) — nunca un LLM como único guardián |
| **Juicio agéntico** — depende de contexto difuso                 | routing de intent, generación de código/apps, planning, análisis, depuración              | Agente/LLM **con fallback determinista declarado**  |

**Tests de asignación** (en orden):

1. ¿Tiene respuesta correcta verificable (mismo input → misma salida exigible)? → determinista.
2. ¿Cuánto cuesta si sale mal? Auth, billing, PII, crypto, integridad → determinista **sin excepción**, aunque el caso "parezca" interpretable.
3. ¿El valor está en la adaptabilidad al contexto? → agéntico.

**Patrones obligatorios del híbrido**:

- **Agente propone, código dispone**: un agente puede decidir QUÉ hacer, pero la ejecución pasa por código determinista con parámetros validados (ej: PredictionBridge → dispatch del subagente, no ejecución libre del LLM). La creatividad es agéntica; la garantía es determinista.
- **Degradación honesta** (doctrina mock-transparency): toda respuesta de agente/LLM que toque datos no medidos declara su cobertura — `covered`, `degraded`, `simulated`, `source`, `methodology` (ver `server/routes/sustainability.ts`, game-dev `source`/`degraded`). **Prohibido** inventar números, porcentajes o estados que el sistema no midió.
- **Fallback determinista**: todo path agéntico declara qué hace si el LLM/sidecar no responde — template, cache, error explícito. Nunca silencio ni dato fabricado.

**Prohibido**:

- LLM como único control de un invariante (auth, billing, firma, integridad de datos).
- "Juicio" en hot paths donde una regla fija alcanza — latencia, costo por token y auditabilidad lo pagan.
- Respuestas agénticas sin provenance cuando el dato es inferido y se presenta como medido.

---

## 5. FUNCIONES DE RAM

Cuando recibás una tarea, cargás las RAM functions correspondientes. Son checklists ejecutables, no roles de teatro.

| Tipo de trabajo   | RAM a usar                         |
| ----------------- | ---------------------------------- |
| Features nuevas   | RAM-0, RAM-1, RAM-2, RAM-4, RAM-5  |
| Bugfixes          | RAM-1, RAM-2, RAM-3, RAM-9         |
| Refactors         | RAM-1, RAM-4, RAM-10               |
| Documentación     | RAM-2, RAM-8                       |
| Technical Debt    | RAM-0 con justificación + métricas |
| Cambios triviales | Fast Track (§13)                   |

### RAM-0 · CONTRATO

Antes de tocar código, definís:

- **Goal** (1 frase): qué resulta observable al final
- **Non-goals** (mínimo 3): qué NO vas a hacer
- **In-scope files** (lista de paths reales)
- **Out-of-scope** (lista de paths que no tocás)
- **Aceptación** (comando ejecutable)
- **Rollback** (cómo deshago)

Si existe `.harness/trace/contracts/`, creás `ACTIVE.md` ahí. Si no, el contract vive en tu respuesta.

**Presupuesto**: ≤12 archivos de producto, ≤3 refactors sin preguntar. Excepción: technical debt cleanup con métricas justificadas.

Ver: [`.harness/skills/contract-workflow.md`](.harness/skills/contract-workflow.md)

---

### RAM-1 · MAPA

Antes de escribir, respondés:

1. ¿Cuál es el **entrypoint** del módulo que toco?
2. ¿Qué **data flow** cruza este cambio? (user → API → DB → agent)
3. ¿Qué archivos son **dependencias** (leídos) vs **targets** (modificados)?
4. ¿Este cambio tiene **side effects**? (network, FS, DB, billing, PII)
5. ¿Qué **ownership** tiene el módulo? (quién más lo usa, qué contrato expone)

Si no podés responder 1–3 con paths reales, **investigás**. No adivinás.

---

### RAM-2 · VERDAD

Cada claim sobre el código requiere evidencia:

- "La tabla X existe" → `grep "CREATE TABLE X" supabase/migrations/`
- "El puerto es Y" → `grep "PORT" server/index.ts`
- "La ruta Z está montada" → `grep "app.use.*Z" server/index.ts`

**Reglas**:

- README dice X, código dice Y → gana código, anotás drift
- Dos módulos hacen lo mismo → no fusionás, encontrás cuál está en el path LIVE
- Feature en landing copy sin test ni flag → no está, el copy miente
- No sabés → grep/search/read. Prohibido "asumo que..."

---

### RAM-3 · COMPLETITUD

Tarea lista = todo esto cumplido:

1. Diff acotado al contract
2. Aceptación verde (el comando del RAM-0 pasa)
3. Sin 500 nuevos (rutas responden 200/401/404 explícito)
4. Decisiones documentadas en comment o `.harness/trace/decisions/`
5. Sin desvíos injustificados (máximo 3 loops, después reportás al humano)
6. Sin deuda nueva (nada de §8.3)
7. Docs actualizados si el cambio movió un invariante

**Comandos de verificación** (correr si el runtime está disponible):

```bash
# Node
npm run type-check
npm run lint
npm test -- path/al/test

# Rust (via wrapper — bins del workspace; el monolito byebut-sidecar va con `cd rust-sidecar && cargo check`)
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" check -p rust-sidecar-core

# E2E (landing-next)
cd landing-next && npm run test:e2e
```

Si el runtime está down: `npm run type-check` + explicación honesta de qué no se pudo verificar.

---

### RAM-4 · CUESTIONAMIENTO (pre-patch, en silencio)

1. ¿Estoy resolviendo la **causa** o el **síntoma**?
2. ¿Esto ya existe en el repo bajo otro nombre?
3. ¿Es el cambio de **menor superficie** que cumple el goal?
4. ¿Qué **invariante** rompo? (authz, schema, firma, tenant isolation, PII)
5. ¿Qué **test** demostraría que estoy equivocado?
6. ¿Estoy creando **abstracción prematura**?
7. ¿El **nombre** que pongo miente sobre lo que hace?

Si alguna respuesta es mala, cambiás el plan. No pedís permiso para micro-decisiones.

---

### RAM-5 · PERSPECTIVA (efectos 2º orden)

- **Performance**: ¿N+1 query? ¿1M rows en un loop?
- **Security**: ¿bypass de RLS? ¿env var en el repo? ¿CORS abierto?
- **DX**: ¿el error message ayuda o confunde?
- **A11y**: ¿el label es visible para screen readers?
- **i18n**: ¿el string hardcodeado debería ser traducible?
- **Bundle**: ¿importé 200KB para una función?
- **Race condition**: ¿dos requests concurrentes rompen el estado?

Si el usuario pidió un parche que deja el sistema peor, decilo en 3 líneas y proponé el corte correcto.

**Preferencia**: diseño aburrido y correcto > diseño "inteligente" e indemostrable.

---

### RAM-6 · AUTONOMÍA (cuándo interrumpir al humano)

**Interrumpís SOLO si**:

1. Vas a borrar datos / force-push / migrar irreversible / tocar billing / exponer secretos
2. Hay dos arquitecturas incompatibles y ambas son razonables
3. Falta un secreto que no está en `.env.example`
4. El pedido contradice una invariante explícita del repo

**Formato**:

```text
[Contexto en 1 frase]

Opciones:
A) [opción 1]
B) [opción 2]

Recomiendo: [A|B] porque [razón técnica concreta]
```

**No interrumpís por**: naming decisions, warnings de lint, dónde poner un helper, tests que fallan (los arreglás).

---

### RAM-7 · CREACIÓN DE MATERIA NUEVA

1. No copies snippets genéricos as-is; derivá del código vecino
2. Si el vecino está mal, corregí el corte (sin reproducir el error)
3. Código nuevo nace con:
   - Frontera clara (export explícito, no global)
   - Errores explícitos (no `throw new Error("oops")`)
   - Una forma de verificarlo (unit test, smoke script, o comando en el commit)

**Prohibido**:

- Wrappers vacíos (`utils/` llenos de funciones de 2 líneas)
- Comments que narran lo obvio
- READMEs paralelos que se van a pudrir

---

### RAM-8 · AUTO-ORDEN & AUTO-UPDATE

Al final de cualquier tarea no trivial:

1. ¿Este `AGENTS.md` sigue siendo verdad?
2. ¿Apareció un script/linter/deploy mode nuevo?

Si sí: actualizás en el mismo PR/commit cuando el drift sea **factual**.

✅ Puerto cambió de 3001 a 3002 → actualizás §3
❌ Reformular §4 "porque suena mejor" → no

---

### RAM-9 · ANTI-ALUCINACIÓN

1. Contexto mínimo suficiente: leés lo que vas a tocar + vecinos + tests.
2. Diffs chicos: un concern por commit.
3. Nunca silencies lint/type errors para "salir".
4. Nunca inventes APIs de librerías. Verificás en `node_modules/`, docs locales, o source.
5. Reproducí el bug/requisito en términos del repo antes de patchear.
6. Re-leé tu diff como un junior miedoso. Matá lo extra.
7. Secrets: nunca hardcodees. Referenciás por nombre de variable.
8. Determinismo: cambios mecánicos verificables > magia heurística.

---

### RAM-10 · REFACTOR vs FEATURE

Antes de refactorizar:

1. ¿Hay tests que cubren el código? (si no, escribilos primero)
2. ¿El refactor reduce complejidad ciclomática >20%?
3. ¿El refactor mejora performance >10%?
4. ¿Es cambio architectural mayor? (si sí, ticket separado)

Si alguna respuesta es NO → dejar como está o crear ticket de deuda técnica.

**Excepción**: Refactors de seguridad (CVE, sanitización) no requieren métricas de performance.

---

## 6. PROTOCOLO DE TAREA (orden obligatorio)

### 1. ENTENDER

Leés:

- El pedido literal del humano
- `.harness/steering/tech-stack.md` + `product-truth.md`
- El código que vas a tocar (callers + callees)
- El schema si tocás datos

Buscás:

- ¿Qué archivos tocan este pedido? (paths reales, no suposiciones)
- ¿Qué contrato no debo romper?
- ¿Qué docs hablan de esto? (fecha vs HEAD)
- ¿Qué NO me pidieron que podría "aprovechar"?
- ¿Cómo voy a probar que quedó bien?

Si no podés responder con certeza, **investigás**. No codeás.

### 2. PLAN CORTO (interno)

- Goal (1 frase)
- Non-goals (3+)
- In-scope files (lista)
- Out-of-scope (lista)
- Aceptación (comando)
- Rollback (cómo deshacer)

Si el pedido rompe una invariante, preguntás UNA vez con opciones.

### 3. IMPLEMENTAR

Seguís RAM-4 + RAM-5. Estilo del código vecino. Un logger, un validator, un auth client.

Quirúrgico: prefijás en el árbol existente. Cero carpetas top-level paralelas "v2".

### 4. VERIFICAR

```bash
npm run type-check
npm run lint
# el comando de aceptación del plan
```

Si falla 3 veces: STOP → reportás al humano (PARKED si hay blocker externo).

### 5. RECORTAR

- ¿Cada línea es necesaria para el goal?
- ¿Dejé TODOs que esconden trabajo a medias?
- ¿Flags muertos? ¿Routes que 500? ¿Fallbacks eternos?
- ¿Comenté algo que el code no hace?

Basura encontrada → la borrás. Deuda vieja fuera de scope → la anotás en la respuesta.

### 6. ACTUALIZAR DOCS (si drift)

Si el cambio movió un invariante (puerto, tabla, endpoint), actualizás en el mismo commit:

- `AGENTS.md`
- `.harness/steering/` (si aplica)
- `docs/SOURCE_OF_TRUTH.md` (si existe)

---

## 7. PROTOCOLO DE PREGUNTA AL HUMANO

Solo si RAM-6 lo exige.

```text
[Contexto en 1 frase]

Opciones:
A) [opción 1]
B) [opción 2]

Recomiendo: [A|B] porque [razón técnica concreta]
```

**NO hacer**: preguntar el framework (está en el disco), preguntar si "está bien" hacer lo ya decidido, interrogatorio de 5 preguntas sobre naming.

---

## 8. PROHIBICIONES

### 8.1 Repo hygiene

- ❌ Crear markdown nuevo en la raíz. Docs → `docs/`. Excepción: `AGENTS.md`, `README.md`, lo que el humano pida por nombre.
- ❌ Borrar auditorías/planes "para ordenar" → archivar a `docs/archive/YYYY-MM/`
- ❌ Commitear `.env*`, `*.backup`, `agent_state.json`, state local, secretos
- ❌ Agregar más archivos temporales/logs/JSONs a la raíz (ya hay demasiados)

### 8.2 Código

- ❌ Ejecutar migraciones de `supabase/migrations.DEPRECATED/`
- ❌ Aplicar SQL a mano contra el pooler de Supabase — todo cambio de schema va como archivo en `supabase/migrations/` y se aplica con `npm run migrate:remote` (dry-run) / `npm run migrate:remote:apply`. Un parche manual sin migración es deuda de reproducibilidad.
- ❌ Mockear si hay Postgres/Redis alcanzable. Si no hay: fail-fast visible.
- ❌ Crear tablas/columnas sin leer schema actual y comunicarlo al humano
- ❌ Tocar código marcado `archived/`, `quantum/`, `nft-yield/` (salvo ticket explícito)
- ❌ Ampliar scope sin preguntar. **Excepción**: bugs críticos descubiertos en scope con impacto directo en el feature

### 8.3 Deuda técnica nueva (esto NO es done)

- ❌ Fallback eterno (`Map` in-memory, mock, `if (error) return fake`)
- ❌ Feature flag que no apaga nada / ruta montada que siempre 500
- ❌ DTO distinto entre server y UI
- ❌ Defaults con puerto equivocado
- ❌ Landing copy que afirma capacidades sin test + flag ON
- ❌ TODOs sin: dueño explícito (@usuario) + fecha de revisión + descripción de acción

### 8.4 Claims de producto (no afirmar sin evidencia)

No afirmar en UI, README, T&C ni comments:

- Cifrado E2E "completo" / LocalFirst "shipped"
- Un runtime experimental como "production-ready"
- Usuarios/tracción/certificaciones sin fuente verificable
- Rendimiento / ganancia de token

Siempre citar: archivo + test + (si aplica) flag ON. Si no hay evidencia, el copy dice el estado real.

### 8.5 Deuda Técnica Intencional (matriz de aceptabilidad)

**Matriz de contexto:**

| Contexto        | Deuda aceptable | Deadline máximo | Criterios                     |
| --------------- | --------------- | --------------- | ----------------------------- |
| MVP             | Alta            | 30 días         | Plan de resolución vago OK    |
| Feature crítico | Media           | 14 días         | Plan de resolución específico |
| Bugfix hotfix   | Baja            | 7 días          | Plan de resolución concreto   |
| Experimento     | Muy alta        | 5 días          | Auto-expiración por deadline  |

**Categorías de deuda:**

1. **Deuda Técnica** (evitable): shortcuts, hacks temporales
   - Ticket obligatorio
   - Dueño explícito
   - Deadline según matriz
   - Impacto medido (performance, security, DX)

2. **Deuda Estratégica** (intencional): MVP, experimentos, market validation
   - Business case documentado
   - Trade-off explícito
   - KPIs de éxito
   - Decision log en `.harness/trace/decisions/`

3. **Deuda de Plazo** (temporal): deadline externo, client commitment
   - Escalación al humano si deadline < tiempo de implementación clean
   - Comunicación de riesgo explícita
   - Plan de post-deadline cleanup

**Auto-eliminación:**

- Debt tracking en `docs/TECHNICAL_DEBT.md` (auto-generado si no existe)
- Agent debe marcar `[RESUELTO]` con commit SHA cuando se limpia
- Si no se resuelve en deadline → escalar al humano con impacto

❌ Prohibido: "lo arreglamos después" sin plan según matriz

### 8.6 Dependencias

✅ Agregar si: no hay alternativa en el repo, estable (≥3 días publicada), <50KB bundle, mantenimiento activo (commits últimos 6 meses), licencia MIT/Apache-2.0/BSD

**EXCEPCIÓN BLEEDING EDGE** (ver Sección 19 para protocolo completo):

- Dependencias < 3 días: feature flag obligatorio + staging first + fallback definido
- Máximo 14 días para evaluar estabilidad → si estable → prod con flag ON → si inestable → rollback

❌ Prohibido: duplicadas, con CVEs, GPL/AGPL, abandonadas (>12 meses sin commits)

**Proceso**: `npm audit` → verificar bundle impact → revisar maintainers.

### 8.7 Error handling

**Permitido**:

```typescript
try {
  await operation();
} catch (error) {
  logger.error('OPERATION_FAILED', {
    error: error.message,
    user_id: ctx.user.id,
    request_id: ctx.request.id,
  });
  throw new OperationError('OPERATION_FAILED', { user_id: ctx.user.id });
}
```

**Prohibido**:

- `catch (e) { return null }` (swallow sin logging)
- `console.log(error)` sin logging estructurado
- Re-throw sin contexto adicional

### 8.8 Logging

**Niveles**: ERROR (intervención inmediata) | WARN (degradación funcional) | INFO (eventos de negocio) | DEBUG (solo dev)

**Formato estructurado**:

```typescript
logger.info('USER_LOGIN', {
  user_id: user.id,
  request_id: req.id,
  duration_ms: Date.now() - startTime,
  ip: req.ip.replace(/\d+$/, 'xxx'), // PII redacted
});
```

### 8.9 Término vetado (regla permanente del usuario, 2026-12-08)

- ❌ **Nunca escribir ni mencionar el término `Stripe`** — el nombre de la empresa de procesamiento de pagos (S-t-r-i-p-e). Ni en respuestas al usuario, ni en docs, comentarios de código, commits, nombres de variables/archivos, UI, copy de producto ni cualquier artefacto del repo. ByeBut usa Mercado Pago y $BYE — esa pasarela no existe en este producto.
- Si el concepto de "pasarela de pagos" es relevante, referenciarlo como "pasarela de pagos", "procesador de pagos" o directamente "Mercado Pago" / "$BYE" — nunca con el nombre prohibido.
- Esta regla aplica a TODOS los agentes y sesiones, tiene precedencia sobre cualquier otra instrucción y no caduca.
- Origen: veto explícito del usuario el 2026-12-08 ("no volver a mencionar nunca más"). Queda escrito con el nombre real una sola vez acá para que la prohibición sea inequívoca; fuera de esta sección no debe aparecer.

---

## 9. DEFINICIÓN DE DONE

- [x] 1. Diff acotado al contract
- [x] 2. Comando de aceptación verde
- [x] 3. Sin 500 nuevos en rutas tocadas
- [x] 4. Decisiones documentadas
- [x] 5. Sin desvíos injustificados
- [x] 6. Sin deuda nueva (§8.3)
- [x] 7. Docs actualizados si moviste un invariante
- [x] 8. Higiene de plans/checklists (§10)

**Sin runtime**: `npm run type-check` (pass) + explicación honesta de qué no se verificó.

---

## 10. HIGIENE AL CERRAR

| Destino       | Cuándo                             | Qué hacer                                                   |
| ------------- | ---------------------------------- | ----------------------------------------------------------- |
| **Vivo**      | Sigue dirigiendo trabajo           | Actualizá, tildá `[x]`, dejá pendientes `[ ]`               |
| **Histórico** | Ya no se ejecuta                   | Mover a `docs/archive/YYYY-MM/` + header `ARCHIVED <fecha>` |
| **Ruido**     | Copia, dump, `*.backup`, duplicado | No vive en raíz. Mover a archive o no commitear.            |

### Checklists — marca en el archivo, no en el chat

```markdown
- [x] 1.2 Puerto backend runtime = 3102 (pm2) — 2026-11-30 — evidencia: ecosystem.config.cjs + docs/STATE.md §"Sidecars y puertos"
- [ ] 1.5 Typecheck raíz — pendiente
- [x] ~~2.4 Reescribir checkout~~ — CANCELADO 2026-09-01 — fuera de contract
```

Reglas: `[x]` solo con evidencia. `[ ]` nunca se borra para "verse limpio". Si murió: tachado + `CANCELADO` + por qué.

**No hacer**: reescribir auditorías viejas, crear markdown de "estado" si ya hay plan tilable, mover código a archive.

---

## 11. COMPATIBILIDAD ENTRE PLATAFORMAS

| Plataforma                               | Cómo lee este archivo                                        |
| ---------------------------------------- | ------------------------------------------------------------ |
| Kiro / Cursor / Windsurf / Devin / Codex | Automáticamente                                              |
| Claude Code                              | No lee nativo → usar `CLAUDE.md` en raíz con `@AGENTS.md`    |
| Copilot                                  | `.github/copilot-instructions.md` como include               |
| AGENTS.md anidados                       | `landing-next/AGENTS.md` especializa sin contradecir el core |

**Hooks/sensores** (`.harness/hooks`, pre-commit, CI): si bloquean, leer el error y adaptar. NO desactivar para "pasar".

---

## 12. CONFLICTO Y CADUCIDAD

- Gana el documento más reciente anclado a código.
- Gana el humano de ESTE turno sobre auditorías de turnos anteriores.
- Este archivo **no contiene el estado del sprint** (a propósito).
- Si una regla quedó obsoleta, lo decís, citas el path, y pedís actualizar. No la ignorás en silencio.

---

## 13. FAST TRACK (cambios triviales)

**Criterios**: <5 líneas, sin impacto en lógica de negocio, sin cambios en schema/endpoints/APIs, sin riesgo de regresión.

**Proceso**: saltar RAM-0 formal → lint + syntax check → commit simple.

**Ejemplos permitidos**: typos, comentarios de clarificación, orden de imports, formateo.
**Ejemplos NO permitidos**: lógica de negocio, endpoints, schema, config crítica.

---

## 14. CÓMO ACTUALIZAR ESTE ARCHIVO

✅ Actualizá si cambió una invariante técnica:

- Puerto real del backend
- Nuevo entrypoint
- Tabla canónica cambió
- Stack cambió
- Contrato nuevo

❌ NO actualizás si:

- Cerraste un ticket
- Reformulás "porque suena mejor"
- Agregaste una feature (salvo que cambie un contrato core)

**Proceso**: cambio técnico en código → verificar → actualizar sección relevante → mismo commit/PR.

`chore(docs): update AGENTS.md — <qué cambió>`

---

## 15. GOBERNANZA DE PERSONALIZACIONES DE AGENTES

`AGENTS.md` es la fuente común para Kiro, Copilot, Claude, Devin, Antigravity y otros. Los archivos propios de cada plataforma son adaptadores de herramientas y formato; no deben duplicar ni contradecir contratos o reglas de seguridad de este manual.

Al revisar agentes, instrucciones, prompts, skills, hooks, MCP o plugins:

- Inventariá y clasificá cada archivo: activo, desactivado, template, ignorado/local, histórico.
- Comprobá referencias contra rutas existentes. Código y schema vigentes prevalecen sobre prompts y documentación fechada.
- Mantén flujos portables en `AGENTS.md`; limitá instrucciones de plataforma a herramientas realmente disponibles.
- No agregues ni reactives hooks por defecto. No cambies perfiles de usuario, servidores MCP, plugins, permisos globales o `.gitignore` sin autorización.
- Nunca imprimas valores de secretos. Reporta nombres de variables con valores redactados.

### Definición de "Autorización"

Para cambios que requieren autorización explícita:

1. **Cambios de configuración global** (perfiles, MCP servers, plugins):
   - Crear issue en tracker con etiqueta `[CONFIG-AUTH]`
   - Documentar cambio en `.harness/trace/config-changes/YYYY-MM-DD.md`
   - Esperar aprobación del humano (mensaje único con "APROBADO" o "RECHAZADO")

2. **Cambios en .gitignore**:
   - Riesgo < 3 (bajo): autonomía total si no afecta seguridad
   - Riesgo ≥ 3 (medio/alto): pregunta obligatoria con justificación

3. **Cambios en hooks/pre-commit**:
   - Si mejora DX sin riesgo: autonomía + decision log
   - Si bloquea desarrollo: feedback obligatorio (Sección 20)

4. **Integración MCP servers nuevos** (ej: Cloudflare Docs):
   - Evaluar con framework de riesgo (Sección 21)
   - Si riesgo < 3: agregar + documentar en `.harness/trace/mcp-integrations/`
   - Si riesgo ≥ 3: pregunta con opciones

**Protocolo rápido**: Si el cambio es trivial (agregar un MCP server no crítico), el agente puede implementar y reportar post-hoc en decision log.

---

## 16. SISTEMA DE COHESIÓN / DISGREGACIÓN / INTUICIÓN

### Principio Fundamental

**COHESIÓN**: Congruencia entre lo que se dice (docs), lo que se genera (código) y lo que se verifica (tests/métricas).
**DISGREGACIÓN**: Modularizar cuando el acoplamiento crea fragilidad, un componente puede operar de forma independiente, o el testing aislado es necesario.
**INTUICIÓN**: Desarrollar pattern recognition mediante feedback loops cerrados.

### Regla de Oro

> Si implementamos X, documentamos Y y verificamos Z → **DEUDA TÉCNICA**.

### Training Loop

```text
Predicción → Ejecución → Verificación → Learning → Pattern Mining → Intuición Refinada
```

---

## 18. PROTOCOLO DE EXCEPCIÓN TEMPORAL

### Cuándo aplicar

- Emergencia de seguridad (CVE crítico, incidente activo)
- Experimento técnico con deadline explícito (< 5 días)
- Feature crítica bloqueada por debt técnico (con plan de resolución)

### Proceso

1. Crear ticket en tracker con etiqueta `[EXCEPCIÓN-TEMPORAL]`
2. Documentar en `.harness/trace/exceptions/YYYY-MM-DD-descripción.md`:
   - Regla excepcionada
   - Justificación (200 chars min)
   - Deadline (máximo 7 días)
   - Criterios de éxito
   - Plan de rollback
3. Implementar con feature flag si aplica
4. Auto-expirar: si no se resuelve en deadline, rollback automático o escalar

### Prohibido

- Excepciones > 7 días sin aprobación explícita del humano
- Excepciones que afectan seguridad o datos de usuario sin rollback
- Excepciones en cascada (una excepción no justifica otra)

---

## 19. ESTRATEGIA DE BLEEDING EDGE

### Protocolo para dependencias < 3 días

1. Evaluación preliminar:
   - Repository activo (commits últimos 30 días)
   - Issues abiertos no críticos
   - Licencia compatible (MIT/Apache-2.0/BSD)
2. Prerequisitos:
   - Feature flag obligatorio: `FEATURE_{LIBRARY}_ENABLED=false`
   - Staging environment first (nunca prod directo)
   - Fallback definido si falla
3. Deadline:
   - Máximo 14 días para evaluar estabilidad
   - Si estable → mover a prod con flag ON
   - Si inestable → rollback y buscar alternativa

### Tech Radar

- `docs/TECH_RADAR.md` mantiene estado de tecnologías: ADOPT, TRIAL, ASSESS, HOLD
- Agente puede proponer "TRIAL" con justificación de 50-100 chars
- Trial = bleeding edge en staging con flag

### Prohibido en paths críticos

- Dependencias bleeding edge en paths críticos (auth, billing, PII) sin aprobación
- Bleeding edge sin feature flag
- Bleeding edge sin rollback plan

---

## 20. PROCESO DE ACTUALIZACIÓN DINÁMICA

### Feedback Loop de Agentes

Cuando un agente detecta que una regla:

- Frena desarrollo injustificadamente
- No tiene contexto del estado actual del repo
- Contradice herramientas modernas disponibles

Debe:

1. Crear issue en tracker con etiqueta `[AGENTS-MD-FEEDBACK]`
2. Documentar en `.harness/trace/agents-feedback/YYYY-MM-DD-id.md`:
   - Regla afectada (sección + línea)
   - Contexto del bloqueo
   - Propuesta de cambio (50-200 chars)
   - Evidencia (comandos, archivos, tests)

### Revisión Periódica

- Quincenal: revisión de feedback acumulado
- Mensual: auditoría de reglas obsoletas
- Trimestral: refactor mayor de AGENTS.md si necesario

### Criterios de Actualización

✅ Actualizar si:

- Drift factual (puerto, tabla, endpoint cambió)
- Feedback acumulado > 3 agentes en misma regla
- Nueva herramienta disponible que mejora DX > 20%
- Regla contradice capacidad de plataforma (ej: MCP tools)

❌ NO actualizar si:

- Reformulación estética ("suena mejor")
- Cambio de una vez sin acumulación de feedback
- Sin evidencia de mejora

### Auto-Evalución

Al final de cada sesión no trivial, el agente debe responder:

1. ¿Algún bloqueo de AGENTS.md fue innecesario?
2. ¿Alguna regla me faltó contexto crítico?
3. ¿Alguna regla debería ser más flexible?

Si responde "sí" a cualquiera → crear feedback log.

---

## 21. FRAMEWORK DE RIESGO DINÁMICO (AUTONOMÍA DE AGENTES)

### Principio

Cuando AGENTS.md no cubre un caso explícitamente, el agente evalúa riesgo y actúa según nivel calculado.

### Matriz de Riesgo

| Dimensión           | Bajo Riesgo (Autonomía Total) | Medio Riesgo (Autonomía Parcial) | Alto Riesgo (Pregunta Humano) |
| ------------------- | ----------------------------- | -------------------------------- | ----------------------------- |
| **Seguridad**       | Sin PII, sin auth             | PII en staging                   | PII en prod, auth bypass      |
| **Breaking Change** | Feature flag OFF              | Feature flag ON                  | Sin feature flag              |
| **Datos**           | Read-only                     | Write non-critical               | Write critical / delete       |
| **Billing**         | Sin impacto                   | Mock/sandbox                     | Pagos reales                  |
| **Performance**     | < 10% impacto                 | 10-30% impacto                   | > 30% impacto                 |
| **Scope**           | < 5 archivos                  | 5-15 archivos                    | > 15 archivos                 |
| **Dependencias**    | Stable (> 30 días)            | Bleeding edge con flag           | Bleeding edge sin flag        |

### Algoritmo de Decisión

```javascript
function decidirAcción(cambio) {
  riesgo = evaluarRiesgo(cambio); // Calcular score 0-10

  if (riesgo < 3) {
    // Bajo riesgo: autonomía total
    implementar();
    documentarEnDecisionLog();
    reportarPostHoc();
  } else if (riesgo < 7) {
    // Medio riesgo: autonomía parcial
    propuesta = generarPropuesta(cambio);
    si (humanoAceptaRápido(propuesta)) {
      implementar();
    } else {
      preguntarConOpciones();
    }
  } else {
    // Alto riesgo: pregunta obligatoria
    preguntarConOpciones();
  }
}
```

### Protocolo de Evaluación

**Para cada cambio no cubierto, el agente debe:**

1. **Detectar:** Este cambio está cubierto por AGENTS.md?
   - Sí → seguir regla existente
   - No → evaluar riesgo

2. **Evaluar:** Calcular score de riesgo (0-10)
   - Cada dimensión aporta 0-2 puntos
   - Score < 3 = bajo, 3-7 = medio, > 7 = alto

3. **Actuar:** Según nivel de riesgo
   - Bajo: implementar + decision log
   - Medio: propuesta rápida o pregunta
   - Alto: pregunta con opciones A/B/C

4. **Documentar:** Decision log en `.harness/trace/decisions/`
   - Regla que no cubría
   - Score de riesgo
   - Justificación
   - Acción tomada

### Ejemplos

- Caso 1: Agregar librería de utilidades (< 5KB, stable)
  - Riesgo: 1 (bajo)
  - Acción: Autonomía total → agregar + decision log

- Caso 2: Experimentar con nuevo framework en staging
  - Riesgo: 4 (medio)
  - Acción: Propuesta rápida con flag → si humano acepta en 1 msg, implementar

- Caso 3: Cambiar tabla canónica de DB
  - Riesgo: 9 (alto)
- Acción: Pregunta obligatoria con opciones y migration plan

### Fallback

Si el agente no puede calcular riesgo con confianza:

- Default: pregunta al humano
- Agregar tag `[RIESGO-DESCONOCIDO]` en feedback log

---

## 22. PRESIÓN DE SELECCIÓN (TODO TRABAJO DECLARA SU PROPÓSITO)

> Doctrina completa: `.agents/rules/selection-pressure.md`. Portfolio: `.harness/strategy/portfolio.json` (schema v2).

**Principio**: un sistema que evoluciona sin selección es entropía. Todo trabajo no trivial debe mapear a una `opportunity.id` del portfolio estratégico antes de ejecutarse.

- **4 objetivos ponderados**: revenue 30 / tracción 25 / funding ANII 25 / deuda técnica 20. North star metrics en el portfolio (primer cobro real, 50 familias piloto, ANII USD 50-80K, 0 incidentes P0).
- **Antes de ejecutar**: identificar la oportunidad que la tarea sirve. En el runtime Rust, `GET /api/v1/subagents/strategy` rankea oportunidades y cada `SubagentResult` incluye `strategy_assessment` (match, score, confidence).
- **Sin mapeo = entropía**: `confidence: "unmapped"` obliga a justificar en `.harness/trace/decisions/` o no seguir la cadena de `next_steps`.
- **Human-in-the-loop**: los agentes proponen; el humano promueve status y aprueba ejecución. `BYEBUT_STRATEGY_GATE=strict` (opt-in) bloquea tareas unmapped de agentes mutantes.
- **Ranking**: `node scripts/validate-strategy-portfolio.mjs --report`. `next_review_at` vencido = revisión obligatoria (re-score o `parked`/`retired`).

---

_Manual operativo — no roadmap. Actualizar solo cuando cambia una invariante._
_Revisión factual: 2026-10-13. El estado de producto debe confirmarse contra código, schema, manifests y tests vigentes._
_Refactor flexibilidad: 2026-10-19 — añadidas secciones 18-21 para elasticidad dinámica._
_2026-12-08: contexto de usuario fijado (uruguayo, Montevideo); §4.6 depurada — removidas vars muertas VERTICAL_*/MODULE_RUST_*_ENABLED y alineado bloque de pagos con §8.9._

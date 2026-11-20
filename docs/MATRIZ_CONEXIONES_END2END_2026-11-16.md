# Matriz de Conexiones End-to-End — ByeBut Remix

> **Auditoría**: 2026-11-16 22:00 UYT  
> **Método**: Lectura de disco (código fuente, configs, .env, Cargo.toml, docker-compose.yml)  
> **Precedencia**: disco > AGENTS.md > memoria

## Resumen ejecutivo

| Categoría | ✅ Verificada | ⚠️ Sin verificar | ❌ Rota/Pendiente |
|-----------|:---:|:---:|:---:|
| A) Frontend ↔ Backend | 6 | 2 | 2 |
| B) Express ↔ Sidecars | 7 | 2 | 3 |
| C) Sidecars ↔ Datos/Infra | 5 | 2 | 1 |
| D) Sidecars ↔ Sidecars | 3 | 2 | 3 |
| E) Observabilidad | 3 | 1 | 2 |
| F) Servicios Externos | 4 | 5 | 2 |
| G) Pendiente conocido | 0 | 0 | 7 |
| **TOTAL** | **28** | **14** | **20** |

---

## A) FRONTEND ↔ BACKEND

| # | Conexión | Env Var | Puerto/URL Default | Estado | Evidencia |
|---|----------|---------|-------------------|--------|-----------|
| A1 | landing-next → Express (catch-all `/api/v1/*`) | `BACKEND_URL`, `NEXT_PUBLIC_API_URL` | `http://localhost:3002` | ✅ | `next.config.mjs:241` — catch-all rewrite `source: '/api/v1/:path*' → backendUrl + '/api/v1/:path*'` |
| A2 | landing-next → Rust monolito (rutas específicas: co2, blind-relay, zkp, auth, analyze, apps) | `RUST_SIDECAR_URL`, `NEXT_PUBLIC_RUST_SIDECAR_URL` | `http://127.0.0.1:8080` | ✅ | `next.config.mjs:213-239` — 6 rewrites explícitas a `rustSidecarUrl` |
| A3 | landing-next → Express carbon/esg/agent/drp/subagents | `BACKEND_URL` | `:3002` | ✅ | `next.config.mjs:184-212` — rewrites específicas a `backendUrl` |
| A4 | landing-next WS → :8082 (FamilyChatWebSocket) | `WS_PORT`, `NEXT_PUBLIC_RUST_SIDECAR_WS_URL`, `NEXT_PUBLIC_WS_URL` | `:8082` | ❌ **FRAGMENTADO** | `server/services/websocketServer.ts:46` crea WS server en :8082; `server/index.ts:787` inicializa. **Clientes fragmentados**: `useChildDevices.ts:149` → `:8082` ✅; `useWebSocket.example.tsx:23` → `:8082` ✅; `page.tsx:94` → `:8080/ws` ❌; `useSwarmAIReal.ts:53` → `:8080` ❌; `useRealTimeUpdates.ts:48` → `:3002` ❌; `video-streaming-client.ts` → `:8080` ❌. **4 de 6 clientes apuntan al puerto equivocado.** |
| A5 | Studio: landing-next `/ide/studio/` → Express `/api/v1/studio/*` | N/A (interno) | Express :3002 | ✅ | `server/routes/loader.ts:317` monta `studioRouter` en `/api/v1/studio`. `StudioPanel.tsx` usa `authenticatedFetch`. |
| A6 | Studio Express → GeneratorEngine → Ollama | `STUDIO_LLM_MODEL`, `STUDIO_REPAIR_MODEL` | Ollama :11434 | ⚠️ | `server/routes/studio.ts:8-10` referencia Ollama local vía `GeneratorEngine`+`PromptInterpreter`. Sin health check E2E verificado. |
| A7 | Studio Express → battery :8087 | `BATTERY_URL` | `http://localhost:8087` | ⚠️ | `server/routes/studio.ts:29` define `BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087'`. Best-effort POST. |
| A8 | Code Clone Army: landing → Express `/api/v1/code-clone-army/*` | N/A | Express :3002 | ✅ | `server/routes/loader.ts:413` monta `codeCloneArmyRoutes` |
| A9 | neural_media → RustSidecarBridge → :8083 | `RUST_MEDIA_SIDECAR_URL` | `http://localhost:8083` | ✅ | `server/routes/neural_media.ts:28-29` crea instancia PROPIA de `RustSidecarBridge(RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083')`. NO usa la global de :8080. Proxy correcto. |
| A10 | next.config.mjs split-brain `/api/v1/*` | — | — | ❌ **DESIGN** | Catch-all `/api/v1/:path*` va a Express (:3002). Rutas Rust (co2, auth, etc.) tienen rewrites específicas ANTES del catch-all, así que ganan por orden. Pero `/api/v1/media/*` cae en el catch-all → Express, donde neural_media.ts usa rustBridge(:8080) en vez de media-sidecar(:8083). Se necesita o un rewrite explícito a :8083 o corregir el bridge target en neural_media.ts. |

---

## B) EXPRESS (:3002) ↔ SIDECARS RUST

| # | Conexión | Env Var | Puerto/URL Default | Estado | Evidencia |
|---|----------|---------|-------------------|--------|-----------|
| B1 | Express → monolito :8080 (RustSidecarBridge) | `RUST_SIDECAR_URL` | `http://localhost:8080` | ✅ | `server/index.ts:109-111`, `server/services/rustBridge.ts:18` |
| B2 | Express → prediction :8087 (predictions-rust.ts) | `RUST_PREDICTION_SIDECAR_URL` | `http://127.0.0.1:8087` | ✅ | `server/routes/predictions-rust.ts:17-18` — proxy con axios + SIDECAR_API_KEY header |
| B3 | Express → autonomous :8084 (autonomous-rust.ts) | `RUST_AUTONOMOUS_SIDECAR_URL` | `http://localhost:8084` | ✅ | `server/routes/autonomous-rust.ts:13-14` — proxy con fetch + circuit breaker |
| B4 | Express → media :8083 (neural_media.ts) | `RUST_MEDIA_SIDECAR_URL` | `http://localhost:8083` | ✅ | `neural_media.ts:28` crea instancia propia de RustSidecarBridge → :8083. Proxy correcto. |
| B5 | Express → core :8091 | `RUST_SIDECAR_CORE_URL` | No definida en .env | ⚠️ | No hay ruta Express que proxyee a :8091 directamente. Los rewrites de `co2`, `blind-relay`, `zkp`, `auth` van directo desde Next.js a `RUST_SIDECAR_URL` (:8080). **El core :8091 NO es consumido por Express ni por Next.js rewrites** — esas rutas apuntan al monolito (:8080), no al core. |
| B6 | Express → game-dev :8090 (game_dev.ts) | `GAME_DEV_SIDECAR_URL` | `http://127.0.0.1:8090` | ✅ | `server/routes/game_dev.ts:20,24` — proxy autenticado vía RustSidecarBridge |
| B7 | Express → gateway :4040 | `DEV_GATEWAY_URL` | `http://127.0.0.1:4040` | ⚠️ | No encontré ruta Express que proxyee a :4040. Gateway parece consumirse directamente por frontend/SDKs. |
| B8 | Express blockchain → monolito :8080 | `RUST_SIDECAR_URL` | `:8080` | ✅ | `server/routes/blockchain.ts` + `blockchain_l1.ts` → proxy a :8080 |
| B9 | Env var RUST_BIOLOGICAL_SIDECAR_URL | — | `http://localhost:8082` | ❌ **HUÉRFANA** | Definida en .env:184 con valor `:8082`. **CONFLICTO**: WS server :8082. No existe sidecar biológico separado; funcionalidad vive en prediction-sidecar. Colisión con WS port. |
| B10 | Env var RUST_ENERGY_SIDECAR_URL | — | `http://localhost:8083` | ❌ **HUÉRFANA** | Definida en .env:187 — colisiona con `RUST_MEDIA_SIDECAR_URL` (:8083). No existe sidecar energía separado; funcionalidad vive en core. |
| B11 | Env var RUST_BLOCKCHAIN_SIDECAR_URL | — | `http://localhost:8086` | ⚠️ | Definida en .env:196. Blockchain L1 está en monolito :8080, no en un sidecar separado. Variable no consumida por ningún código Express. |
| B12 | Env var RUST_KNOWLEDGE_SIDECAR_URL | — | `http://localhost:8087` | ❌ **HUÉRFANA** | Definida en .env:201 — **colisiona con prediction sidecar** (:8087). Nota en .env:199 lo documenta. Knowledge vive en prediction-sidecar. |
| B13 | HEADLESS_EXPRESS_URL + TOKEN | — | — | — | **NO encontrados** en código Express ni Rust. No están en .env. Pueden ser refs legacy eliminadas. |

---

## C) SIDECARS ↔ DATOS / INFRA

| # | Conexión | Env Var | Puerto/URL Default | Estado | Evidencia |
|---|----------|---------|-------------------|--------|-----------|
| C1 | Express → PostgreSQL (Supabase) | `DATABASE_URL` | `postgresql://...@127.0.0.1:54322/postgres` | ✅ | `.env:111`, `server/index.ts:676` `initializePool()`. Pool via `dbPool.ts`. |
| C2 | Redis event bus | `REDIS_URL` | `redis://:...@127.0.0.1:6379` | ✅ | `.env:138`. Stream `byebut:agent_events`. `rust-shared-modules/src/events/mod.rs` (16KB). `spawn_redis_consumer` XREAD BLOCK. |
| C3 | Ollama :11434 (byebut-mistral, interpretation) | `BYEBUT_OLLAMA_URL` (en shared-modules) | `http://localhost:11434` | ✅ | `rust-shared-modules/src/llm/ollama.rs:35` default. Consumido por prediction-sidecar (interpretation, PanelRagAgent×5), autonomous-sidecar (search agents). |
| C4 | SQLite factcheck.db | `BYEBUT_FACTCHECK_DB` | `factcheck.db` | ✅ | Documentado en AGENTS.md. rusqlite bundled. |
| C5 | SQLite battery datasets | `SEARCH_CACHE_DB_PATH` | `data/search_cache.sqlite3` | ✅ | `.env:346`. Plus `.agents/training/canonical/` JSONL files. |
| C6 | Supabase remote (Auth/API) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `https://bcnlk....supabase.co` | ⚠️ | `.env:38-43`. Keys presentes. Mixed config: auth → remote, SQL → local. Funciona en dev, necesita verificación prod. |
| C7 | Rust sidecars → PostgreSQL | `DATABASE_URL` | Local Supabase | ⚠️ | Algunos crates usan `DATABASE_URL` via dotenv; otros no lo necesitan (solo SQLite local). Verificación pendiente per-crate. |
| C8 | docker-compose core → DB | `POSTGRES_PASSWORD` | `db:5432` | ❌ **BUG** | docker-compose.yml:83 `RUST_SIDECAR_CORE_PORT: 8080` — debería ser **8091**. El core en Docker se bindea a :8080, colisionando con el monolito. Bug conocido (documentado en AGENTS.md §0.3), **NO corregido en docker-compose**. |

---

## D) SIDECARS ↔ SIDECARS (interno Rust)

| # | Conexión | Env Var | Puerto/URL Default | Estado | Evidencia |
|---|----------|---------|-------------------|--------|-----------|
| D1 | autonomous :8084 → prediction :8087 (battery hook) | `RUST_PREDICTION_SIDECAR_URL` | `http://127.0.0.1:8087` | ✅ | `rust-autonomous-sidecar/src/subagents/battery_hook.rs` POST `/api/v1/battery/record`. Con `X-Sidecar-Key`. |
| D2 | autonomous :8084 → prediction :8087 (PredictionBridge) | `RUST_PREDICTION_SIDECAR_URL` | `:8087` | ✅ | `prediction_bridge.rs:240` con `X-Sidecar-Key` |
| D3 | core :8091 → media :8083 | `RUST_MEDIA_SIDECAR_URL` | `:8083` | ✅ | `start-all-sidecars.ps1:74` inyecta `RUST_MEDIA_SIDECAR_URL = 'http://127.0.0.1:8083'` al core. `service_bridge.rs` documenta pattern. |
| D4 | monolito :8080 → otros sidecars | — | — | ⚠️ | No encontré evidencia de que el monolito llame a :8084/:8087/:8091. Parece autónomo. |
| D5 | UDLP module en monolito | — | — | ❌ **SIN RUTAS API** | Restaurado en `rust-sidecar/src/modules/` pero sin wiring en `main.rs` ni superficie API. |
| D6 | core :8091 staging_validator → monolito :8080 | — | `http://localhost:8080/ready` | ⚠️ | `staging_validator.rs:135` hardcodea `localhost:8080` para health check. |
| D7 | rust-device-agent | — | — | ❌ **NO CABLEADO** | Cargo.toml existe, main.rs existe, [[bin]] declarado. **NO** en `start-all-sidecars.ps1`. No está en workspace members (Cargo.toml raíz). |
| D8 | rust-intelligent-cache | — | — | ❌ **EN WORKSPACE, NO CABLEADO** | En workspace members (Cargo.toml:4). main.rs existe. **NO** en `start-all-sidecars.ps1`. |

---

## E) OBSERVABILIDAD

| # | Conexión | Env Var | Puerto/URL Default | Estado | Evidencia |
|---|----------|---------|-------------------|--------|-----------|
| E1 | Prometheus :9090 → scrape targets | — | 7 targets en `prometheus.yml` | ✅ | `monitoring/prometheus.yml` — scrape de :8080, :8083, :8084, :8087, :8090, :8091 + (parcial: 8090 y 4040 se ven al leer el archivo). Auth via `?key=` con SIDECAR_API_KEY. |
| E2 | Alertmanager :9093 → ObservabilityAgent :8084 | `ALERTMANAGER_URL` | `alertmanager:9093` | ✅ | `prometheus.yml:17` y `rust-autonomous-sidecar/src/event_hub.rs` referencia ObservabilityAgent. `observability_agent.rs:15` documenta auto_dispatch. |
| E3 | Event bus Redis → EventHub :8084 → GET /api/v1/subagents/events | `REDIS_URL` | `:6379` | ✅ | `rust-shared-modules/src/events/mod.rs` (16KB): EventHub + spawn_redis_consumer. Expuesto en :8084. |
| E4 | Jaeger/OTLP tracing | `JAEGER_ENDPOINT`, `OTEL_EXPORTER_OTLP_ENDPOINT` | — | ⚠️ | No están en .env raíz. AGENTS.md dice "OpenTelemetry distributed tracing (Jaeger/OTLP)" pero sin config activa encontrada. |
| E5 | Grafana dashboard | — | — | ❌ | `grafana-bicc-dashboard.json` referenciado en AGENTS.md. Sin config de Grafana en docker-compose ni monitoring/. Dashboard presente pero sin infraestructura para servirlo. |
| E6 | Loki logs | `LOKI_URL` | — | ❌ | No encontrado en .env ni en docker-compose. Mencionado en AGENTS.md pero sin implementación encontrada. |

---

## F) SERVICIOS EXTERNOS (env-gating)

| # | Servicio | Env Var | Env-gated | Estado | Evidencia |
|---|----------|---------|-----------|--------|-----------|
| F1 | Mercado Pago (pagos) | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY` | ✅ Sí — `server/index.ts:72-96` Zod validation, dev=warn, prod=exit(1) | ✅ Honesto | Placeholder values en .env. Producción exige reales. |
| F2 | Mercado Pago (factcheck billing) | `BYEBUT_MP_ACCESS_TOKEN` | ✅ Sí — sin token → 503 | ✅ Honesto | Documentado en AGENTS.md. `api/factcheck_billing.rs`. |
| F3 | Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | ⚠️ | ⚠️ | Definido en .env:91-93 con placeholders. Verificar env-gating en código. |
| F4 | dLocal | `DLOCAL_HOST`, `DLOCAL_X_LOGIN`, etc. | ⚠️ | ⚠️ | `.env:81-86`. Sandbox URL configurada. |
| F5 | SendGrid/SES email | `SENDGRID_API_KEY`, `AWS_SES_*` | ⚠️ | ⚠️ | `.env:238-241`. Placeholders. |
| F6 | Brave Search | `BRAVE_SEARCH_API_KEY` | ✅ — `BRAVE_SEARCH_ALLOW_EGRESS=false` | ✅ Honesto | `.env:345-348`. Egress deshabilitado por defecto. Cache-first. |
| F7 | Groq LLM | `GROQ_API_KEY` | ✅ — real key presente en .env | ✅ | `.env:453`. Key real. `LLM_PROVIDER=auto` → Groq si disponible. |
| F8 | PostHog analytics | `NEXT_PUBLIC_POSTHOG_KEY` | Vacío en .env | ⚠️ | `.env:324`. Deshabilitado de facto (key vacía). |
| F9 | Slack webhook | `SLACK_WEBHOOK_URL` | Placeholder | ⚠️ | `.env:250`. URL placeholder. |
| F10 | IPFS/Pinata | — | — | ❌ | No encontrado en .env. AGENTS.md lo menciona. Sin implementación activa encontrada. |
| F11 | Solana treasury | — | — | ❌ | `PAYMENT_SOLANA_ENABLED=true` en .env:425 pero sin credenciales Solana. Bridge usa monolito :8080. |

---

## G) PENDIENTE DE CABLEADO CONOCIDO

| # | Ítem | Estado | Evidencia |
|---|------|--------|-----------|
| G1 | docker-compose `RUST_SIDECAR_CORE_PORT: 8080` → debe ser 8091 | ❌ | `docker-compose.yml:83` |
| G2 | WS :8082 — server existe, 4 de 6 clientes apuntan a puerto incorrecto | ❌ | `websocketServer.ts:46` vs `page.tsx:94`, `useSwarmAIReal.ts:53`, `useRealTimeUpdates.ts:48`, `video-streaming-client.ts` |
| G3 | WS :8082 — server existe, clientes apuntan a :8080, E2E roto | ❌ | `websocketServer.ts:46` vs `page.tsx:94` |
| G4 | UDLP module sin rutas API | ❌ | Compilado en lib, sin wiring |
| G5 | Env vars huérfanas con colisiones: BIOLOGICAL(:8082), ENERGY(:8083), KNOWLEDGE(:8087), BLOCKCHAIN(:8086) | ❌ | `.env:184-201` |
| G6 | rust-device-agent, rust-intelligent-cache: no en start-all-sidecars.ps1 | ❌ | Binarios compilables, sin deploy |
| G7 | rust-patent-forge: en workspace, no en start-all-sidecars.ps1 | ❌ | `Cargo.toml:14` member, sin deploy |
| G8 | Jaeger/Loki/Grafana: referenciados en docs, sin infraestructura configurada | ❌ | Sin configs en docker-compose ni .env |

---

## Notas de auditoría

### Hallazgos críticos (requieren fix inmediato)

1. **docker-compose.yml:83** — `RUST_SIDECAR_CORE_PORT: 8080` debe ser `8091`. El core se iniciaría en el puerto del monolito.
2. **WS clients fragmentados** — 4 de 6 clientes WS apuntan a puertos incorrectos (:8080 o :3002 en vez de :8082). Server está en :8082 pero mayoría de clientes no lo alcanza.
3. **Env vars huérfanas con colisiones de puerto** — 4 env vars apuntan a sidecars que no existen y colisionan con puertos reales.

### Notas de diseño

- **SIDECAR_API_KEY**: Compartida entre todos los sidecars vía .env raíz (`.env:452`). Consumida en guards de Actix (cada `main.rs` la lee de `OnceLock`). Express la envía como `X-Sidecar-Key` header. Factcheck endpoints exentos (auth propia Bearer/x-api-key).
- **JWT_SECRET**: En .env:144. Requerido por `rust-sidecar-core` (validado en `start-all-sidecars.ps1:188-200`).
- **rust-sidecar-core :8091 sin consumidores Express**: Las rutas co2, zkp, blind-relay, auth van directo desde Next.js a `RUST_SIDECAR_URL` (:8080 = monolito), no al core. El core sirve IntelligenceEngine/WellnessEngine/DRP pero NO tiene proxy Express dedicado.

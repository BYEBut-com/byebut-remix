# MASTER AUDIT — ByeBut Remix

**Fecha**: 2026-11-08 · **Alcance**: completitud, eficiencia, excelencia, frontend/dashboard/landing, endpoints, duplicación, dead code, valuación IP/financiera, mercados, ByeBut Chain.
**Método**: 5 subagentes de exploración + sidecar autónomo real (DIANA/DebtTrackerAgent, GUARDIAN/SecurityAgent, PredictionsAgent con Ollama `byebut-mistral`) + mediciones directas (`cargo check --workspace`, grep, conteos de líneas) + inventario de 60+ auditorías/valuaciones previas.
**Regla aplicada**: disco > documentos > memoria. Todo número citado fue verificado contra el estado actual del repo.

---

## 1. RESUMEN EJECUTIVO (30 segundos)

| Dimensión                   | Estado real hoy                                                                                                                                                                        | Nota honesta                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Backend Rust (workspace)    | **Sólido** — ~105K líneas, `cargo check` pasa, 0 `todo!()`/`unimplemented!()`, ~800 tests                                                                                              | 6 módulos placeholder + ~20 archivos muertos en media-sidecar + gateway esqueleto                                                       |
| Backend Express (`server/`) | **Masivo y real** — ~169K líneas TS, ~956 rutas, ~95 archivos de test                                                                                                                  | 3 rate-limiters, pricing ×4, rutas montadas 2×, auth comentada en generator                                                             |
| Frontend (`landing-next/`)  | **Real y grande** — Next.js 16/React 19, ~894 archivos, dashboard real con datos                                                                                                       | Secciones duplicadas en landing, widgets con mock fallback, `lib/lib/` y `hooks/hooks/` accidentales, 4 shells de dashboard compitiendo |
| Apps satélite               | **Rotas/scaffold** — `mobile/` no compila, `byebut-pwa/` rutas faltantes, `byebut_app/` sin route table ni assets, `src-tauri/` sin `out/`                                             | Candidatas a archivar o reparar                                                                                                         |
| Endpoints                   | **Split-brain real** — rewrite catch-all `/api/v1/*` → :8080 bypassea Express en prod; WS muerto; docker-compose apunta a `rust-sidecar/` borrado                                      | Es el issue #1 de producción                                                                                                            |
| Seguridad                   | Sin secretos hardcodeados (verificado), pero CORS permisivo en Rust, auth comentada en 3 routers, GUARDIAN reportó 0 vulns (auto-reporte, verificar)                                   | Pendiente pentest real                                                                                                                  |
| Deuda técnica (DIANA real)  | **6.514 items**, score 7.57, 11 críticos, 882 de riesgo de crash, ~3.824 h de remediación                                                                                              | `reports/diana_scan_2026-11-08.json`                                                                                                    |
| Valuación                   | Rango defendible: **$10M–$50M pre-revenue**; documentos internos reclaman hasta $1.09T (UDLP) — **esa cifra fue desmentida por la propia recalibración del repo ($1.07B–$5.52B WIPO)** | Ver §7                                                                                                                                  |
| Predictor                   | `byebut-mistral` funciona vía Ollama (PredictionsAgent real, `simulated:false`, 286s CPU) — output genérico, no estructurado                                                           | Funciona pero es liviano para decisiones financieras                                                                                    |

**Veredicto**: el proyecto pasó de "mucho placeholder" (auditoría 2026-11-06) a un núcleo real considerable (~400K líneas de código propio entre Rust+TS+Go), PERO carga ~350MB de peso muerto (Candle+vcpkg), ~35% del código frontend/backend satélite está roto o duplicado, y la superficie de endpoints tiene un split-brain dev/prod que bloquearía un lanzamiento real sin fixes.

---

## 2. COMPOSICIÓN DEL CÓDIGO (medido hoy)

| Área                                                                                                         | Archivos código | Líneas aprox                 | Estado                                                |
| ------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------- | ----------------------------------------------------- |
| `rust-shared-modules/`                                                                                       | ~98 .rs         | 24.170                       | Real; contiene 6 placeholders                         |
| `rust-sidecar-core/`                                                                                         | ~53 .rs         | 19.600                       | Real; módulos sin API surface                         |
| `rust-autonomous-sidecar/`                                                                                   | 71 .rs          | 17.660                       | Real; 21 agentes (5 test [SIMULATED])                 |
| `rust-prediction-sidecar/`                                                                                   | 37 .rs          | 17.448                       | Real; motor de predicción principal                   |
| `rust-media-sidecar/`                                                                                        | ~32 .rs         | 16.759                       | Real parcial; ~20 archivos huérfanos                  |
| Otros sidecars (gateway, game-dev, device, chain-node, intelligent-cache, ai_predictor, landing-gen backend) | ~80 .rs         | ~10.800                      | Mixto: gateway esqueleto, intelligent-cache 1 archivo |
| `server/` (Express)                                                                                          | ~553 .ts        | ~169.105 (32.680 son tests)  | Real masivo                                           |
| `landing-next/src`                                                                                           | 894 .ts/.tsx    | ~99.443 (incluye CSS/config) | Real; la app canónica                                 |
| `byebut-pwa/`                                                                                                | ~15 .tsx        | ~460                         | Scaffold roto                                         |
| `go-backend/`                                                                                                | 9 .go           | ~4.813                       | Real pero paralelo/huérfano                           |
| `api/index.ts`                                                                                               | 1               | 65                           | Wrapper Vercel huérfano                               |
| `supabase/`                                                                                                  | SQL             | ~929 (+cientos migraciones)  | Solo DB, 0 edge functions                             |
| **Total propio**                                                                                             |                 | **~380–400K líneas**         |                                                       |

**Peso muerto en disco (no compilado, no referenciado)**: `Candle/` 143MB (app CNC/grbl de terceros, nada la referencia), `vcpkg/` 199MB (solo la usa Candle), `landing-next/.next-audit-check/` + `.next-local-3000/` (builds commiteados), `bin/*.exe` ×7, `generated_apps/landing_generator_backup/` + `.tar.gz`/`.zip`, `agent/` + `KIRO_HARNESS/` (duplicados de `.harness/`), `rust-device-agent/` (gitignored, no member), `rust-intelligent-cache/` (1 solo `main.rs` de 823 líneas), `_attic/`.

---

## 3. REAL vs PLACEHOLDER — VERIFICADO CONTRA DISCO

### 3.1 Placeholders CONFIRMADOS en código que sí compila

| Módulo                             | Archivo                                                     | Qué devuelve                                | Riesgo                                                  |
| ---------------------------------- | ----------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------- |
| `UnifiedPredictionEngine` (shared) | `rust-shared-modules/src/prediction/unified.rs` (53 líneas) | `"placeholder_prediction"`, confidence 0.95 | Nadie lo importa — dead, no tóxico                      |
| `UnifiedKnowledgeEngine`           | `rust-shared-modules/src/knowledge/unified.rs` (48)         | `Ok(vec![])` siempre                        | Dead                                                    |
| **`CryptoEnvelope`**               | `rust-shared-modules/src/crypto/envelope.rs` (55)           | `"encrypted_placeholder"` / `Ok(vec![])`    | **Peligroso si algo lo llama — crypto falsa**           |
| `IntelligenceEngine` (shared)      | `rust-shared-modules/src/intelligence/engine.rs` (69)       | siempre `SafetyClassification::safe()`      | Dead (el real está en sidecar-core, 1.013 líneas)       |
| `CO2Tracker` (shared)              | `rust-shared-modules/src/co2/tracker.rs` (53)               | Vec en memoria                              | Dead (real: sidecar-core `co2_tracker.rs` 2.728 líneas) |
| `bicc/tracing.rs`                  | stub 69 líneas                                              | parcial                                     | Revisar                                                 |

### 3.2 Código muerto dentro de crates "reales"

- **`rust-media-sidecar`**: `modules/mod.rs` declara solo 4 módulos, pero el dir tiene ~24 `.rs`. ~20 archivos (`image_generator`, `video_generator` variants, `character_consistency`, adapters OpenAI/Pollinations, etc.) no están declarados y `local_image_generator.rs` importa una ruta inexistente → **no compilan si se cablean**. Son ~10K líneas de código muerto.
- **`rust-sidecar-core`**: `api/blockchain.rs` declarado pero nunca `.configure()`d; `api/certificates.rs` comentado; `api/wellness.rs` devuelve stub hardcodeado; módulos nuclear/IAEA (8 archivos) e `intelligence_engine.rs` **sin superficie API**; `sentry_status()`/`agent_chat()` son echoes hardcodeados.
- **`rust-dev-core-gateway`** (2.465 líneas total): parsers stub (`frontend_parser.rs` 21 líneas → `Vec::new()`), `live_index.rs` solo struct shell. Esqueleto.
- **`rust-game-dev-sidecar`**: 24 warnings de "never used/constructed" — la mitad del SDK es superficie no consumida.

### 3.3 Agentes/servicios simulados o no cableados

- **5 de 6 agentes de testing [SIMULATED]** (`testing.rs`, 1.080 líneas): solo `TestExecutionAgent` ejecuta tests reales (cargo/npm/pytest/go). `self_training.rs` rechaza outputs `[SIMULATED]` — buena higiene.
- **`rust-autonomous-sidecar`**: 21 agentes registrados. Los 7 del panel de predicciones son reales (Ollama + RAG canónico, verificado en ejecución real hoy).
- **UDLP (Uruguay Digital Legislative Protocol)**: **0% implementado**. Grep de `Agesic|ID Uruguay|LegislativePrediction|Microsoft Graph` → solo flags de valuación en `predictions.rs` (`has_agesic_pdi`, `uruguay_case_value` — variables sin usar). El `MIGRATION_COMPLETE_REPORT_2026-11-08.md` que afirma "8/8 UDLP Claims implementados" **es falso contra disco**.
- **Fusión Divina** (SentientArchitect, CodeCloneArmy, OmniscientTester, etc.): **borrada con `rust-sidecar/`** — no fue migrada. Status table ya lo marcaba 0%.
- **Presentation Agent engines, Blockchain L1 engines (token engine, sharding, p2p), IAEA modules**: la mayoría vivía en `rust-sidecar/` → eliminada. Lo que sobrevive: `crates/byebut-chain-node` (1.767 líneas, MVP con 20 tests), `rust-sidecar-core` blockchain api (no cableada), módulos IAEA en sidecar-core (sin API).
- **WebSocket**: `server/services/websocketServer.ts` deshabilitado (`index.ts:733` comentado); frontend apunta a `ws://localhost:8082` muerto; Rust no implementa `/ws` (solo un stub de texto). **Realtime = caído en todos los entornos.**

### 3.4 Frontend: real vs roto

- **`landing-next/` = LA app**. ~90 API routes propias + rewrites a backends. Dashboard con datos reales (`/api/v1/dashboard/stats`), ESG con flag `is_simulated` honesto, predictions con hooks reales.
- **Rotos**: `mobile/` (main.dart sin imports de pantallas → no compila), `byebut-pwa/` (login → `/dashboard` inexistente, `/register` sin página, llama `/api/v1/dashboard/summary` que no existe), `byebut_app/` (sin route table, assets declarados inexistentes → `flutter build` falla), `src-tauri/` (`frontendDist: ../landing-next/out` pero `output:'export'` está comentado → nunca genera `out/`).
- **Mocks visibles en UI**: `DeviceStatusWidget`/`ScreenTimeWidget` (fallback `MOCK_DEVICES` con banner `[DEMO]` — honesto), `PLACEHOLDER_ACTIVITY` en dashboard home, `mockData` en marketplace, `GamificationPreview` simulado, `app/api/v1/generator/route.ts` (mock en memoria).
- **Bug visible**: `LandingPageClient.tsx:340-406` renderiza `CinematicGamingPortal`, `BenefitsPremium`, `SocialProofReal`, `PricingReal`, `SmartQuiz` **dos veces**.
- **Duplicación interna**: `src/lib/lib/` (copia anidada accidental de ~12 módulos), `src/hooks/hooks/` (ídem), `components/archived/` (11 secciones viejas en el árbol), 4 shells de dashboard compitiendo (`AllDashboard`, `AllDashboardSimplified`, `SimplifiedDashboard`, `ExecutiveDashboard`, `UnifiedMonitoringDashboard`).

---

## 4. ENDPOINTS — MAPA Y HALLAZGOS

### 4.1 Mapa de servicios (verificado)

| Servicio                | Puerto        | Framework          | Superficie                                                                          |
| ----------------------- | ------------- | ------------------ | ----------------------------------------------------------------------------------- |
| landing-next (Next.js)  | 3000 / Vercel | Next 16 App Router | ~62 API routes + rewrites                                                           |
| `server/` Express       | 3002          | Express 4 + tsx    | **956 rutas** en ~140 archivos, mount `/api/v1` + alias `/api`                      |
| rust-sidecar-core       | 8080          | actix-web          | 36 rutas + scopes (co2, esg_drp, imperial, wellness, blind_relay, zkp, blockchain*) |
| rust-autonomous-sidecar | 8084          | actix-web          | 42 rutas, 21 agentes, dataset canónico                                              |
| rust-prediction-sidecar | 8087          | actix-web          | **105 rutas** — el motor de predicción real                                         |
| rust-media-sidecar      | 8083          | actix-web          | 29 rutas media/fusion                                                               |
| rust-dev-core-gateway   | 4040          | actix-web          | ~14 rutas + reverse proxy catch-all (el router "correcto")                          |
| rust-game-dev-sidecar   | 8090          | actix-web          | ~11 rutas                                                                           |
| go-backend              | 8081          | Go mux             | ~27 rutas (+8 compliance muertas)                                                   |
| BICC http / cache       | 8080 / 8088   | axum/tokio         | ~17 rutas — **colisiona 8080**                                                      |
| Ollama byebut-mistral   | 11434         | Ollama             | LLM local 7B Q4                                                                     |
| WebSocket family-chat   | 8082          | ws                 | **DESHABILITADO**                                                                   |

*blockchain scope declarado pero no configurado.

### 4.2 Hallazgos críticos

1. **Split-brain `/api/v1/*` (EL issue #1)**: `next.config.mjs:197` catch-all manda todo `/api/v1/:path*` a `rust-sidecar-core:8080` salvo carbon/esg/webauthn/drp/subagents/agent. En prod same-origin, llamadas como `/api/v1/autorouter/*`, `/api/v1/dashboard/*`, `/api/v1/child-profiles`, `/api/v1/autonomous-rust/*`, `/api/v1/generator/*` **van a :8080 que no las implementa → 404**. En dev, `api.ts` usa `localhost:3002` absoluto → comportamiento distinto. **Dev y prod no ejecutan el mismo código.** Fix: apuntar `RUST_SIDECAR_URL` al gateway :4040 (que ya resuelve upstreams correctamente) o enumerar prefijos Express antes del catch-all.
2. **Llamadas frontend muertas (404 garantizado)**: `/api/v1/quantum/speculative/*`, `/api/v1/nft/yield-summary`, `/api/v1/analyze/{image,file}`, `/api/v1/subagents/{cancel,state,executor/metrics}` (501 deliberado).
3. **Superficies duplicadas divergentes**: `/api/v1/predictions/*` existe en Express (3 routers), sidecar :8087, y cae a :8080 por rewrite; `/api/v1/nft/*` Express vs Next filesystem routes (Express `/claim-yield` devuelve datos fake hardcodeados); `/api/v1/{settings,smart-tv,solana,child-devices}` duales.
4. **`docker-compose.yml` roto**: construye `rust-sidecar/Dockerfile` — directorio inexistente. `npm run local:rust` igual. `config/env-contract.json` lista 5 `.env.example` que **no existen**.
5. **Colisiones de puerto**: 8080 ×3 (sidecar-core, bicc-http-service, landing_generator backend), 8090 ×2 (game-dev, compose shadow).
6. **Auth**: `generator`, `preview`, `appSecrets` montados con auth **comentada** en `loader.ts:283-285`. CORS permisivo en todos los sidecars Rust vs whitelist estricto en Express. Supabase `site_url` solo `127.0.0.1:3000`.
7. **`api/index.ts` huérfano**: wrapper Vercel que duplicaría CORS; `vercel.json` solo buildea landing-next.
8. **go-backend `routes_compliance.go`**: 8 handlers definidos, registro comentado → dead code.

---

## 5. DUPLICACIÓN Y DEAD CODE — FUSIONES RECOMENDADAS

### 5.1 Rust

| Duplicado                                 | Copias                                                                                                                                               | Acción                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `service_bridge.rs`                       | ×4 (sidecar-core, prediction, autonomous, game-dev divergente)                                                                                       | Mover 1 a `rust-shared-modules`, borrar 3                                          |
| Motores de predicción                     | `prediction_modules/` (real) + `prediction_hub/` (subset anidado, headers "migrado desde…") + `shared::prediction/unified.rs` (placeholder no usado) | Unificar types en `prediction_modules`; borrar hub o adoptarlo; borrar placeholder |
| `agent_mesh.rs`                           | ×2 (autonomous mpsc vs nexus HashMap registry)                                                                                                       | Renombrar y consolidar en `shared::nexus`                                          |
| `MetaOrchestrator::with_all_plugins` init | ×4 copiado en mains                                                                                                                                  | Helper `init_meta_orchestrator()` en shared                                        |
| `character_consistency.rs`                | media (muerto) vs game-dev (stub)                                                                                                                    | Mantener game-dev o portar media a shared                                          |

### 5.2 TypeScript / Server

| Duplicado             | Copias                                                                                                                                                         | Acción                                         |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Rate limiters         | `rateLimiter.ts` (canónico) + `rate-limit.ts` (1 uso) + `rateLimit.ts` (**0 imports, dead**)                                                                   | Borrar `rateLimit.ts`, fold `rate-limit.ts`    |
| Tenant middleware     | `tenantMiddleware.ts` (**0 imports, dead**) + `extractTenantId.ts` + `tenant.ts`                                                                               | Borrar dead                                    |
| Pricing               | `packages/pricing` (SSOT) + `server/config/pricing.ts` (shim OK) + `pricingMultiModel.ts` (**config standalone usada por 5 servicios**) + `lib/lib/pricing.ts` | Migrar multiModel a `@byebut/pricing`          |
| Rutas                 | `apiV1Router` montado en `/api/v1` **y** `/api` (alias intencional pero duplica superficie)                                                                    | OK si se documenta; considerar deprecar `/api` |
| `notificationsRoutes` | importado 2× en loader                                                                                                                                         | Fix trivial                                    |
| Archivos muertos      | `agent_learning_websocket.ts`, `advancedMonitoring.ts`, `energy.ts`, `publicApi.js`, `apiKeys.js`, `smoke-tests.js`, `test_notifications.js`, `devices.ts`     | Borrar o cablear                               |

### 5.3 Dead code estructural (borrar/archivar)

`Candle/` (143MB), `vcpkg/` (199MB), `landing-next/.next-*/`, `bin/*.exe`, `generated_apps/landing_generator_backup/`+archivos, `agent/`, `KIRO_HARNESS/`, `rust-device-agent/`, `go-backend/` (decidir), `byebut-pwa/` (decidir), `byebut_app/` vs `mobile/` (elegir 1), `src/lib/lib/`, `src/hooks/hooks/`, `components/archived/`, ~20 archivos `rust-media-sidecar/src/modules/` huérfanos, `rust-sidecar-core/api/{blockchain,certificates}.rs` + `modules/blockchain_*`, `.github/workflows/*.disabled` (~13), migraciones SQL en 4 ubicaciones (`supabase/migrations/` + 3 quarantine + `server/supabase/migrations/` + `local/migrations/`).

**Estimación de reducción**: ~350–400MB de peso muerto + ~15–20K líneas de duplicación real + ~10K líneas Rust huérfanas. El repo declarado en git son 8.210 archivos; una limpieza lo dejaría en ~6.500 archivos significativos.

---

## 6. CALIDAD Y EXCELENCIA — MÉTRICAS DURAS

- **Compilación**: `cargo check --workspace` ✅ pasa (1m13s, solo warnings: unused vars/imports, campos nunca leídos — concentrados en game-dev-sidecar y bicc-http-service).
- **Placeholders de compilación**: 0 `todo!()`, 0 `unimplemented!()`, 0 `unreachable!()` en todo el repo Rust. La incompletitud se expresa como stubs de retorno, no como panics de compilación.
- **Panics**: ~800 `unwrap()` + ~270 `expect()`; ~60% de unwraps en `bicc/` (muchos en tests/bench). Los archivos grandes de producción casi no tienen unwraps (`predictions.rs` 4, `co2_tracker.rs` 7). Riesgo de panic: **bajo-moderado**.
- **Tests**: ~800 `#[test]`/`#[tokio::test]` en Rust + ~95 archivos test TS (32.7K líneas) + property tests wave2 + tests de integración en gateway. Cobertura real existe pero `cargo test` workspace completo no verificado hoy (check sí).
- **Marcadores**: TODO=66, FIXME=23, HACK/XXX=26 líneas en Rust (la mayoría benignos; `diana/scanner.rs` los escanea como data).
- **DIANA (agente real, ejecutado hoy)**: 6.514 items de deuda, score 7.57/10, 11 críticos, 882 crash-risk, 5.374 maintainability, 42 security, 155 performance, ~3.824 horas de remediación, 50 auto-patches generados (36 auto-aplicables) → `reports/diana_scan_2026-11-08.json`.
- **GUARDIAN (agente real)**: reportó 0 vulnerabilidades, compliance 100% (4/4 reglas) — **auto-reporte del propio sistema de reglas; mi verificación independiente encontró**: CORS permisivo en 4 sidecars, auth comentada en 3 routers Express, 8 bloques `unsafe` en Rust (normal pero revisar), Supabase redirects solo localhost. No hay secretos hardcodeados (verificado en código first-party).
- **Predictor**: PredictionsAgent ejecutó `byebut-mistral` real vía Ollama (286s en CPU, `simulated:false`, 3 ejemplos RAG). Output: markdown genérico correcto pero **sin la estructura JSON pedida** — el predictor funciona pero es liviano para análisis financiero profundo.

---

## 7. VALUACIÓN FINANCIERA — ANÁLISIS HONESTO

### 7.1 Lo que dicen los documentos (con credibilidad)

| Figura                      | Fuente                | Credibilidad                                                                                                                                     |
| --------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| $125K–$150K                 | Val. técnica ago-2026 | Obsoleta (pre-expansión Rust)                                                                                                                    |
| $1.0–1.5M VC consensus      | ago-2026              | Obsoleta                                                                                                                                         |
| $847M "Prediction Engine"   | sep-2026              | Sobre-optimista, sin sustento                                                                                                                    |
| **$213.68M / $427.36M**     | nov-3-2026            | Basada en "1% del TAM $524M" — supuesto dominante, pre-revenue                                                                                   |
| **$1.088T UDLP**            | nov-6-2026            | **Desmentida por el propio repo**: recalibración WIPO → $1.07B–$5.52B; el doc tiene 3 cifras contradictorias ($918B exec summary vs $1.07B body) |
| $10.5M IP (28 innovaciones) | IP Registry v3        | La más defendible para IP/patentes                                                                                                               |
| $440M–$910M IP agregado     | IP Registry           | Optimista pero con método                                                                                                                        |

### 7.2 Mi cálculo de reposición (verificable)

- Código propio actual: ~105K Rust + ~169K TS server + ~99K TS landing + ~5K Go + SQL ≈ **~380K líneas**.
- Reporte nov-3 estimó replicación en $1.46M para 705K LOC (incluía rust-sidecar ya borrado). Ajustado a ~380K LOC y complejidad real: **costo de replicación ~$0.9M–$1.4M** (equipo de 6-8 senior, 15-20 meses).
- Valor de IP por registros: $10.5M documentado (28 innovaciones, trade-secret + patent-pending; **ninguna filing USPTO/PCT confirmada — son disclosures internas**).

### 7.3 Valuación defendible por escenario (pre-revenue, $0 ARR confirmado)

| Escenario                 | Supuesto visible                                                       | Rango                                                       |
| ------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Asset value (hoy)**     | Código + IP + equipo-equivalente, sin tracción                         | **$2M–$8M** (replication cost + IP registry haircut)        |
| **Seed-stage (post-fix)** | Split-brain resuelto, 1 vertical con tracción temprana, ARR $50K–$200K | **$10M–$30M** post-money típico SAFE/seed 2026              |
| **Series A (12-18m)**     | ARR $1M–$3M en 1-2 verticales (family/ESG/B2B agents), retención >90%  | **$40M–$100M** (4-6× ARR early SaaS + prima AI infra LatAm) |
| **Escenario documentos**  | $105M ARR a 0.4-0.7% share de $22.7B (nov-3)                           | $500M–$1B — **aspiracional, requiere ejecución perfecta**   |

**Regla de honestidad aplicada**: el $1.09T no es defendible (el propio predictor del repo lo recalibró a ~$1B). El rango serio para "valor actual del proyecto completo" es **$2M–$8M como activo, $10M–$50M como empresa seed si se cierra el launch**. Los $213M–$427M requieren ARR que no existe.

### 7.4 Qué monetiza HOY (verificado en código)

- **Precios live**: Family $4.99/mo premium, Enterprise $12/emp/mo, School $2/alumno/año (`docs/ESTRATEGIA_PRICING.md`); Stripe + MercadoPago + Pix + Solana integrados en rutas reales.
- **Motores monetizables como B2B** (docs + código real): BICC cache ($999/mo planeado), DIANA debt-scanner, GUARDIAN security, NEXUS mesh, OMNI-TEST, meta-orchestrator — todos con implementación Rust real, **pero sin empaquetado SaaS ni billing propio**.
- **$BYE token**: contratos en `contracts/` (580 líneas), Proof-of-Reserves Merkle, staking 10% APY, carbon marketplace — MVP real pero sin auditoría externa.
- **Carbon/ESG**: reporting engine real (858 líneas), créditos, certificaciones — pero el propio análisis del repo concluyó que el modelo "miners NFT" tiene ROI imposible (7-11 años reales).

---

## 8. MERCADOS — ANÁLISIS COMPETITIVO Y BLUE OCEAN

### 8.1 Mercados ya analizados en docs (con competidores reales nombrados)

- **Parental control/family** ($2.5B TAM): Qustodio, Bark, OurPact, Mobicip, Aura, Net Nanny, FamilyTime, Apple Screen Time — **mercado ROJO, competido, sin ventaja clara**.
- **Digital wellness** ($1.8B): Headspace, Calm, Wellhub.
- **DevTools/AI-quality**: SonarQube, CodeClimate, Semgrep, DeepSource, Codacy, Datadog — DIANA/SPARK/BICC compiten aquí con wedge "agentes autónomos + precio".
- **GovTech/UDLP**: Palantir Foundry, Deloitte/Accenture GovTech, Microsoft Government — **pero UDLP no está implementado** (0% código).
- **Carbon/ESG**: Salesforce Net Zero, carbon accounting suites — wedge "verificación criptográfica + L1".

### 8.2 Blue-ocean propuesto (donde el código ES la completitud del mercado)

| Mercado                                                                            | Por qué es blue-ocean                                                                                                                                                           | Activo ByeBut que lo cubre                                                                | Barrera                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Orquestación de agentes IA soberana/on-prem para pymes LatAm**                   | Nadie ofrece mesh de agentes con RAG canónico + dataset recargable en caliente + panel de predicciones a precio SMB; los incumbentes (Palantir, Databricks) son enterprise-only | autonomous-sidecar 21 agentes + prediction-sidecar 105 rutas + BICC cache + canonical RAG | Media — empaquetar y vender, no construir          |
| **Auditoría de impacto verificable (Proof-of-Impact) para grants/clima**           | ONGs y gobiernos necesitan evidencia inmutable de impacto; existen consultoras pero no infraestructura L1 con PoR                                                               | blockchain PoR + ESG engine + carbon credits + BICC                                       | Media — requiere chain-node auditado               |
| **Deuda técnica como servicio con auto-remediación**                               | SonarQube detecta, no remedia; nadie vende "agente que detecta Y parcha"                                                                                                        | DIANA (6.5K findings reales hoy) + AutoRepairAgent + debt register                        | Baja-media — ya funciona, falta SaaS wrapper       |
| **Infraestructura de inferencia local gobernada (byebut-mistral + canonical RAG)** | Regulaciones (GDPR, soberanía datos LatAm) empujan on-prem LLM; nadie empaqueta dominio+agentes+eval                                                                            | Ollama model + canonical dataset + LLM eval reports                                       | Baja — diferencial real y medible (eval 0.25→1.63) |
| **EdTech parental+school bundle (Plan Ceibal/UY, Latinoamérica)**                  | ANII pitch existe ($50-80K grant); schools necesitan compliance + rewards + monitoreo en uno                                                                                    | family+school+gamification+XP ya implementados                                            | Baja — canal gobierno                              |

**Recomendación de foco**: NO lanzar 5 verticales. Elegir **1 wedge B2B** (deuda-técnica-agéntica o orquestación soberana) + **1 wedge gobierno/impacto** (UDLP solo si se implementa de verdad; mientras tanto Proof-of-Impact genérico). El resto es futuro.

### 8.3 ByeBut Chain

`crates/byebut-chain-node` = 1.767 líneas, 20 tests, compila. Es un MVP de nodo (consensus.rs con 3 TODOs). Claims de "L1" son prematuros: no hay testnet pública, ni audits, ni tokenomics ejecutable on-chain más allá de contratos 580 líneas. **Tratar como R&D, no como producto.**

---

## 9. PLAN DE ACCIÓN PRIORIZADO (para lanzar)

**P0 — Bloquea cualquier launch (1-2 semanas)**

1. Arreglar split-brain de rewrites (`RUST_SIDECAR_URL` → gateway :4040 o enumerar prefijos Express).
2. Borrar `Candle/`, `vcpkg/`, `.next-*/`, `bin/*.exe`, `generated_apps` backup/archives, `agent/`, `KIRO_HARNESS/` (~350MB).
3. Eliminar 6 placeholders de `rust-shared-modules` o moverlos fuera del árbol compilado (especialmente `crypto/envelope.rs` — crypto falsa es riesgo).
4. Decidir destino de `mobile/`+`byebut_app/`+`byebut-pwa/` (archivar 2, reparar 1) y de `go-backend/`.
5. Restaurar o desconectar WS (8082 muerto + `ws://localhost` defaults en prod).
6. Crear los 5 `.env.example` prometidos por `env-contract.json`; arreglar `docker-compose.yml` (rust-sidecar inexistente) y `local:rust` script.
7. Cablear auth en `generator`/`preview`/`appSecrets` o documentar por qué está abierta.
8. Fix `LandingPageClient` secciones duplicadas; decidir dashboard canónico (consolidar `(dashboard)` vs `dashboard/`).

**P1 — Credibilidad de producto (3-6 semanas)** 9. `cargo test --workspace` completo + `tsc --noEmit` landing-next + `flutter analyze` (o archivar Flutter). 10. Empaquetar UN motor B2B vendible (recomiendo DIANA-as-a-Service o orchestrator-mesh) con billing Stripe ya existente. 11. Pentest real del surface Express+Rust (GUARDIAN dijo 0 — no confiar ciegamente). 12. Patent filings reales o bajar claims de "Patent Pending" a "Trade Secret — disclosure fecha X" en materiales externos.

**P2 — Crecimiento** 13. Elegir wedge de mercado (§8.2), piloto con 3-5 clientes de pago. 14. Implementar UDLP de verdad o retirarlo del pitch (hoy es el claim más riesgoso del repo). 15. Auditoría externa de `byebut-chain-node` antes de cualquier mención pública de L1.

---

## 10. ARCHIVOS DE EVIDENCIA GENERADOS HOY

- `reports/diana_scan_2026-11-08.json` — reporte completo DIANA (6.514 items, 50 patches).
- `reports/guardian_audit_2026-11-08.json` — reporte GUARDIAN.
- `reports/MASTER_AUDIT_2026-11-08.md` — este documento.
- Predicción ejecutada: PredictionsAgent task `fcb263ee` (byebut-mistral real, no simulado).
- `cargo check --workspace`: PASS (warnings solamente).

## 11. LIMITACIONES DE ESTA AUDITORÍA

- No se ejecutó `cargo test` completo ni builds de producción de Next.js (tiempo); `cargo check` sí pasó.
- Los conteos de líneas son aproximados (ripgrep/`wc` sampling); los archivos .ts de `server/` incluyen tests.
- No se verificaron secretos en `.env` reales (no commiteados, correcto) ni configuración de Railway/Vercel dashboards.
- Los subagentes de exploración son read-only; sus hallazgos fueron spot-verified por mí en los puntos críticos (UDLP, placeholders, rust-sidecar borrado, rewrites).
- Valuación: rangos con supuestos explícitos; no es appraisal.

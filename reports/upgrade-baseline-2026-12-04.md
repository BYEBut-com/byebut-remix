# Auditoría Baseline — Upgrade Integral Swarm ByeBut (2026-12-04)

> Medición en vivo ejecutada antes de cualquier modificación de código.
> Fuentes: endpoints vivos (`:8080`, `:8083`, `:8084`, `:8085`, `:8087`, `:8090`, `:8091`, `:8092`, `:4040`, `:3100`, `:3102`, `:8790`, `:11434`), `npm run session:check`, `npm run keep:honest`, `pm2 jlist`, `netstat`, `Win32_Process`, `llm_sidecar.db` (solo lectura) y `logs/pm2-*.log`.

---

## 1. Preflight Infra (`session:check`, `pm2`, `keep:honest`)

- **`npm run session:check`**: exit `0` — reporta `14 procesos (online:14)`, `sidecars 9/9 healthy`, `web landing-next http://127.0.0.1:3100`, `express-api http://127.0.0.1:3102`, `postgres:up`, `redis:up`, `scribe :8790 up`, `compass mode=observe campo_mas_debil=connect:46/degraded (hace 6min)`, `escuadra squareness=57 status=crooked findings=0crit/17warn/23info alerts24h=0 (hace 7min)`.
- **`npm run keep:honest`**: exit `0` — `8 ok · 0 drift · 0 error · 0 fixed · 0 blocking`.
- **Puertos reales verificados vs mapa de referencia** (`DISCO > AGENTS.md > STATE.md`):
  - `rust-media-sidecar` escucha en **`:8083`** (NO `:8093` — `ecosystem.config.cjs` y `dev.mjs` definen `RUST_MEDIA_SIDECAR_PORT=8083`).
  - `rust-ws-server` escucha en **`:8085`** (binario `ws-server.exe` de `rust-sidecar` — Nervio corre dentro de `:8080` y `rust-sidecar/crates/nervio`).
  - `:8086` no existe como servicio activo en `ecosystem.config.cjs`, `dev.mjs` ni `netstat`.
  - Express corre en **`:3102`** bajo PM2 (`PORT=3102`, dev fallback `:3002`); Next.js corre en **`:3100`** (`--port 3100`, dev fallback `:3000`).
  - `rust-autonomous-sidecar` (`:8084`) tiene **49 agentes registrados con contrato** (no 46 — `CONTRACTS` tiene 49 entradas y `ZERO_EXEC: []`).
  - `rust-sidecar` (`byebut-sidecar`) SÍ es workspace member en `Cargo.toml` raíz (línea 13; `AGENTS.md` §3 dice "EXCLUIDO" — drift documentado en `STATE.md`).

### PM2 (`pm2 jlist`) + Procesos reales en OS

| PM2 id | App | PID (PM2) | Status | Restarts | Mem (PM2) | CPU | Puerto real / PID OS | Hallazgo |
|---:|---|---|---|---:|---:|---:|---|---|
| 0 | `byebut-api` | `17028` | `online` | 2 | 152 MB | 0.2% | `0.0.0.0:3102` (17028) | OK |
| 1 | `byebut-landing` | `3240` | `online` | 0 | 12 MB | 0.0% | `127.0.0.1:3100` (hijo `9536`, ~1098 MB WS) | OK (`next dev`) |
| 2 | `byebut-ollama` | `4644` | `online` | 0 | 18 MB | 0.0% | `127.0.0.1:11434` (4644) | Daemon idle |
| 3 | `byebut-media-sidecar` | **`undefined`** | `online` | 0 | **0 MB** | 0.0% | `127.0.0.1:8083` (**`10664`**, `target\debug\rust-media-sidecar.exe`) | **ZOMBIE / GHOST**: PM2 perdió el PID; `target\release\rust-media-sidecar.exe` no existe; atiende un debug huérfano (PPID `5480`) |
| 4 | `byebut-sidecar-core` | `9824` | `online` | 0 | 15 MB | 0.2% | `127.0.0.1:8091` (9824) **Y** `0.0.0.0:8091` (**`5312`** `target\debug`) | **COLISIÓN DUAL**: debug huérfano (PPID `5480`) escucha `0.0.0.0:8091` en paralelo con release PM2 `127.0.0.1:8091` |
| 5 | `byebut-game-dev-sidecar` | `6224` | `online` | 0 | 14 MB | 0.0% | `127.0.0.1:8090` (6224) | OK (`release`) |
| 6 | `byebut-dev-gateway` | **`undefined`** | `online` | 0 | **0 MB** | 0.0% | `0.0.0.0:4040` (**`10364`**, `target\debug\rust-dev-core-gateway.exe`) | **ZOMBIE / GHOST**: PM2 perdió el PID; `target\release\rust-dev-core-gateway.exe` no existe; atiende un debug huérfano (PPID `5480`) |
| 7 | `byebut-sidecar-l1` | `8960` | `online` | 0 | 51 MB | 0.3% | `127.0.0.1:8080` (8960) | **LOG FLOOD 323 MB**: loop DRP busca Express en `:3002` (corre en `:3102`) y spawnea tests en `:3099` (`AddrInUse` 10048) |
| 8 | `byebut-ws-server` | `7044` | `online` | 0 | 6 MB | 0.0% | `127.0.0.1:8085` (7044) | OK (`release`) |
| 9 | `byebut-scribe` | `10384` | `online` | 0 | 39 MB | 0.0% | `127.0.0.1:8790` (10384) | OK (hubo errores Redis previos en `err.log`) |
| 10 | `byebut-improvement-loop` | `8152` | `online` | 0 | 44 MB | 0.0% | — | OK |
| 11 | `byebut-llm-sidecar` | `10620` | `online` | 1 | 19 MB | 0.0% | `127.0.0.1:8092` (10620) | OK (`release`) |
| 12 | `byebut-prediction-sidecar` | `12124` | `online` | 1 | 610 MB | **94.8%** | `127.0.0.1:8087` (12124) | **CPU SATURADA** (2239.48s CPU acumulados en `Get-Process`) |
| 13 | `byebut-autonomous-sidecar` | `9076` | `online` | **4** | **1226 MB** | 5.4% | `127.0.0.1:8084` (9076) | **RAM ALTA + CONTENCIÓN** (`capacity` dio timeout >15s tras carga; 70ms aislado; 4 restarts; panics históricos en `diana/scanner.rs:546` en `err.log`) |

> **Falso positivo crítico en `session-check.mjs`**: `session:check` reportó `pm2 online:14` y `9/9 healthy`, pero no detectó que `byebut-media-sidecar` y `byebut-dev-gateway` tienen `pid: undefined` y `0b` de RAM en PM2 (porque los atienden binarios `target\debug` huérfanos), ni la colisión doble en `:8091`, ni que `:8091/health` superó 5s en la primera corrida bajo carga.

---

## 2. Health y Latencia Real por Servicio

| Servicio | Health / Live | Latencia Health | Endpoint representativo medido | Status | Latencia rep. |
|---|---|---:|---|---:|---:|
| `:8080` `byebut-sidecar` (L1) | `GET /health` → 200 | 56.1 ms | `GET /api/v1/blockchain/status` | 200 | 10.8 ms |
| `:8083` `rust-media-sidecar` (debug huérfano) | `GET /health` → 200 | 2.6 ms | `GET /api/v1/media/templates` | 200 | 6.4 ms |
| `:8084` `rust-autonomous-sidecar` | `GET /health` → 200 | 18.2 ms | `GET /metrics` / `GET /capacity` | 200 / 0→200 | 2.1 ms / timeout(15s)→70 ms |
| `:8085` `ws-server` | `GET /health` → 200 | 1.8 ms | — | — | — |
| `:8087` `rust-prediction-sidecar` | `GET /health` → 200 | 1.4 ms | `GET /api/v1/predictions/selfplay/status` | 200 | 2.6 ms |
| `:8090` `rust-game-dev-sidecar` | `GET /health` → 200 | 2.4 ms | `GET /api/v1/game-dev/casino/games` | 200 | 15.6 ms |
| `:8091` `rust-sidecar-core` | `GET /health` → **timeout 5023ms** (1ª), **200 451ms** (2ª) · `GET /live` → 200 | 5023 ms / 451 ms (`live`: 4.6 ms) | `POST /api/v1/co2/calculate-savings` | 200 | 13.3 ms |
| `:8092` `rust-llm-sidecar` | `GET /health` → 200 | 1.9 ms | `GET /api/v1/models` · `POST /api/v1/route` | 200 | 11.0 ms · 40–503 ms |
| `:4040` `rust-dev-core-gateway` (debug huérfano) | `GET /health` → 200 | 18.6 ms | `GET /ready` | 200 | 4.7 ms |
| `:3102` `byebut-api` (Express) | `GET /api/health` → 200 | 16.2 ms | `GET /api/v1/status` · `GET /api/v1/compass/state` | 200 | **3642.4 ms** · 7.3 ms |
| `:3100` `byebut-landing` (Next.js) | `GET /` → 200 | 115.1 ms | — | — | — |
| `:8790` `byebut-scribe` | `GET /health` → 200 | 1.8 ms | — | — | — |
| `:11434` `byebut-ollama` | `GET /api/tags` → 200 | 174.1 ms | — | — | — |

---

## 3. Estado del Swarm `:8084` (`contracts`, `capacity`, `events`, `smoke`)

### Event Bus (`GET :8084/api/v1/subagents/events`)
- **Total eventos persistidos**: `28,812` (snapshot `.local-runtime/event-stats.json`, `autorestore: true`, `autosave_secs: 300`).
- **Por tipo**: `agent.completed`: 16,172 · `uptime.check`: 9,746 · `smoke.completed`: 1,083 · `session.prompt`: 550 · `session.turn_verified`: 372 · `mission.completed`: 235 · `session.distilled`: 144 · `session.compaction`: 121 · `session.start`: 98 · `spec.candidate`: 73 · `duo.completed`: 68 · `duo.round`: 56 · `power.sleep`: 53 · `power.wake`: 25 · `maintenance.completed`: 7 · `sidecar.unhealthy`: 7 · `sidecar.recovered`: 2.
- **Top failing (del snapshot)**: `DocsVerifierAgent` (100% fail, 6 execs), `DuoOrchestrator:analysis-duo` (100%, 18), `DuoOrchestrator:plan-verify` (100%, 19), `DuoOrchestrator:security-duo` (100%, 72), `E2ETestAgent` (100%, 19), `DuoOrchestrator:patch-verify` (88.9%, 27), `CodeGenerationAgent` (87.7%, 65), `DuoOrchestrator:codegen-verify` (84.2%, 57), `DiffReviewAgent` (71.4%, 7), `SecurityAgent` (70.0%, 10).
- **Power Governor (`GET /api/v1/power/status`)**: `mode: "on"`, 11 servicios monitoreados (`7` dormibles, todos `active`, `sleep_count: 0`, `wake_count: 0`).
- **Dependencias (`GET /api/health/dependencies`)**: `agents_registered: 49`, `dataset_examples: 155,806`, `llm`: healthy (`gemini-flash-lite-latest`), `media`/`prediction`/`dev-gateway`: healthy.

### Smoke Test (`POST :8084/api/v1/subagents/smoke` — wall: `2,707 ms`)
- **Resultado**: **9 / 10 PASS, 1 FAIL, 0 skipped_asleep**.
- **Fallo único**:
  - `DocsVerifierAgent` (`doc_verify`, `869 ms`): `Docs verification failed: factcheck HTTP 401 Unauthorized: {"error":"unauthorized","message":"API key requerida: Authorization: Bearer <key> o header x-api-key","status":"error"}`. Causa raíz: `:8087` exige `BYEBUT_FACTCHECK_API_KEYS` (configurada en `rust-prediction-sidecar/.env`), mientras `:8084` no tiene `BYEBUT_FACTCHECK_KEY` configurada en `.env` ni en `ecosystem.config.cjs`.
- **Los 9 PASS**: `PredictionsAgent` (598 ms), `WebSearchAgent` (738 ms), `WiringAuditAgent` (793 ms), `CasinoGameAgent` (855 ms), `CompassAgent` (866 ms), `FusionDelegateAgent` (906 ms), `ContextBrokerAgent` (928 ms), `DocumentationAgent` (1013 ms), `ObservabilityAgent` (2639 ms).
- **Nota de staleness en `FusionDelegateAgent` smoke preview**: devuelve `"main_model": "qwen2.5-coder:7b"` (default viejo de `fusion.rs` sobre Ollama CPU).

### Inventario Completo de los 49 Agentes (`contracts` + `capacity`)

| # | Agente | write_scope | Ejecuciones | Success Rate | avg_ms | avg_wall_ms | p95_ms | Smoke | Fallback |
|---:|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | AccessibilityTestAgent | read_only | 11 | 100.0% | 0 | — | — | n/a | Lighthouse manual / revisión manual WCAG |
| 2 | AutoDiscoveryAgent | read_only | 7 | 100.0% | 4385 | 7442 | 21637 | n/a | WiringAuditAgent para wiring, RepoInspectorAgent para grep puntual |
| 3 | AutoRepairAgent | read_only | 58 | 100.0% | 2 | 52962 | 74 | n/a | CompilerFixAgent para errores rustc puntuales |
| 4 | CasinoGameAgent | delegates_http | 839 | 97.5% | 549 | 14043 | 925 | PASS (855ms) | rust-game-dev-sidecar caído → ninguna (fail explícito) |
| 5 | ChronosAgent | read_only | 106 | 33.0% | 38 | 2154 | 423 | n/a | cargo check manual / CompilerFixAgent |
| 6 | CodeAnalysisAgent | read_only | 35 | 100.0% | 1429 | 8504 | 6847 | n/a | DebtTrackerAgent para deuda profunda |
| 7 | CodeGenerationAgent | workspace_write | 65 | 12.3% | 209944 | 212706 | 2100028 | n/a | Si no está registrado: WorkspaceWriterAgent para docs, PatchAgent para ediciones |
| 8 | CompassAgent | delegates_http | 537 | 98.9% | 6022 | 21182 | 11743 | PASS (866ms) | GET /api/v1/compass/state directo con JWT admin |
| 9 | CompilerFixAgent | read_only | 8 | 75.0% | 4 | 141384 | 33 | n/a | PatchAgent para aplicar el fix sugerido |
| 10 | ContextAgent | read_only | 108 | 100.0% | 1020 | 17523 | 5247 | n/a | ContextBrokerAgent si se necesita también evidencia web |
| 11 | ContextBrokerAgent | delegates_http | 1145 | 100.0% | 9590 | 50649 | 13705 | PASS (928ms) | ContextAgent (solo canónico, ~22ms) |
| 12 | CreativityAgent | llm_generate | 13 | 92.3% | 49712 | 118628 | 613065 | n/a | PlanningAgent para planear la implementación |
| 13 | DebtTrackerAgent | read_only | 114 | 95.6% | 2188 | 10458 | 15987 | n/a | CodeAnalysisAgent para métricas rápidas |
| 14 | DiffReviewAgent | read_only | 7 | 28.6% | 28618 | 193390 | 193129 | n/a | Revisión manual / SemanticReviewAgent para dead-code (rol distinto) |
| 15 | DocFreshnessAgent | workspace_write | 302 | 100.0% | 27049 | 21107 | 60380 | n/a | Edición manual con convención addendum fechado |
| 16 | DocsVerifierAgent | delegates_http | 7 | 0.0% | 23 | 459 | 61 | FAIL (869ms) | DocFreshnessAgent para drift estructural de docs (fechas/refs); verificación manual de claims puntuales |
| 17 | DocumentationAgent | delegates_http | 1079 | 92.5% | 4758 | 39203 | 7229 | PASS (1013ms) | WebSearchAgent para búsqueda general |
| 18 | E2ETestAgent | read_only | 19 | 0.0% | 45402 | 103714 | 507404 | n/a | IntegrationTestAgent para APIs/DB |
| 19 | EnvMeshAgent | read_only | 203 | 99.0% | 11318 | 1293 | 49145 | n/a | Revisión manual de .env + envs/envs.json |
| 20 | FusionDelegateAgent | delegates_http | 920 | 99.5% | 1002 | 13193 | 1072 | PASS (906ms) | PanelRagAgent para consultas LLM locales sin sesión |
| 21 | GroundTruthAgent | read_only | 6 | 100.0% | 19 | 3092 | 70 | n/a | Leer reports/VALUATION_LATEST.json directo o ruta Express /api/v1/valuation |
| 22 | GuardianBriefingAgent | read_only | 182 | 100.0% | 109 | 282 | 236 | n/a | GET /api/v1/subagents/guardian/briefing (último persistido) |
| 23 | ImprovementDiscoveryAgent | workspace_write | 76 | 98.7% | 12291 | 40426 | 41865 | n/a | CodeAnalysisAgent para métricas puntuales, SemanticReviewAgent para dead-code |
| 24 | InsightsAgent | llm_generate | 157 | 98.7% | 15445 | 26246 | 12930 | n/a | CodeAnalysisAgent para métricas deterministas |
| 25 | IntegrationTestAgent | read_only | 14 | 57.1% | 71015 | — | 300694 | n/a | UnitTestAgent para tests unitarios |
| 26 | MarketAgent | llm_generate | 17 | 82.4% | 119889 | 302924 | 702195 | n/a | WebSearchAgent para datos web actuales |
| 27 | MigrationValidatorAgent | read_only | 14 | 57.1% | 8 | 83261 | 38 | n/a | Revisión manual del SQL |
| 28 | NexusAgent | read_only | 21 | 100.0% | 3 | 170642 | 42 | n/a | AgentRegistry rule-based routing (default del orchestrator) |
| 29 | ObservabilityAgent | delegates_http | 1213 | 100.0% | 2366 | 29283 | 2399 | PASS (2639ms) | GET :9093/api/v2/alerts directo + GET /api/v1/subagents/events |
| 30 | OutputTransformerAgent | llm_generate | 6 | 100.0% | 3588 | 266852 | 6821 | n/a | null |
| 31 | PatchAgent | workspace_write | 90 | 43.3% | 22 | 1371 | 96 | n/a | WorkspaceWriterAgent para reescritura completa de docs |
| 32 | PerformanceTestAgent | read_only | 7 | 100.0% | 0 | — | — | n/a | UnitTestAgent para verificar correctness primero |
| 33 | PlanningAgent | llm_generate | 37 | 100.0% | 48590 | 64909 | 207667 | n/a | Chain manual vía parameters.chain en /subagents/execute |
| 34 | PredictionValidationAgent | read_only | 1539 | 99.4% | 12462 | 15969 | 85002 | n/a | null |
| 35 | PredictionsAgent | delegates_http | 1145 | 100.0% | 2249 | 19057 | 9477 | PASS (598ms) | ContextAgent para evidencia canónica sin predicción |
| 36 | RepoInspectorAgent | read_only | 350 | 98.3% | 6556 | 66476 | 15208 | n/a | null |
| 37 | SecurityAgent | read_only | 10 | 30.0% | 6 | 21258 | 39 | n/a | SecurityTestAgent para scans de dependencias |
| 38 | SecurityTestAgent | read_only | 283 | 76.7% | 24362 | 15908 | 72010 | n/a | SecurityAgent para assessment semántico |
| 39 | SemanticReviewAgent | read_only | 24 | 100.0% | 74 | 871 | 278 | n/a | WiringAuditAgent para orphan detection base |
| 40 | ServiceGuardianAgent | service_control | 40 | 100.0% | 1971 | 470 | 3473 | n/a | ObservabilityAgent para triage antes de actuar |
| 41 | TechnologyAgent | llm_generate | 13 | 100.0% | 1265 | 259721 | 5846 | n/a | PlanningAgent para plan de migración |
| 42 | TestExecutionAgent | read_only | 9 | 100.0% | 56222 | 2380 | 239621 | n/a | UnitTestAgent/IntegrationTestAgent según el tipo de test |
| 43 | UnitTestAgent | read_only | 1450 | 91.0% | 59490 | 123919 | 404404 | n/a | IntegrationTestAgent para tests que requieren servicios |
| 44 | UptimeSentryAgent | service_control | 34 | 97.1% | 2480 | 3090 | 8834 | n/a | ServiceGuardianAgent para health_sweep/restart manual |
| 45 | WarningCleanerAgent | workspace_write | 5 | 60.0% | 666097 | — | 1515046 | n/a | CompilerFixAgent para errores (no warnings) |
| 46 | WebSearchAgent | delegates_http | 1137 | 90.2% | 15016 | 52437 | 15755 | PASS (738ms) | DocumentationAgent para docs técnicas específicas |
| 47 | WiringAuditAgent | delegates_http | 2554 | 81.0% | 5601 | 45656 | 19467 | PASS (793ms) | RepoInspectorAgent para verificaciones puntuales |
| 48 | WorkflowAgent | llm_generate | 29 | 96.6% | 23401 | 64105 | 5543 | n/a | PlanningAgent para plan de optimización |
| 49 | WorkspaceWriterAgent | workspace_write | 62 | 46.8% | 21 | 4361 | 86 | n/a | PatchAgent para ediciones quirúrgicas |

> **Keys adicionales presentes en `/capacity` (sin `AgentContract`, 9 entradas)**:
> `DuoOrchestrator:security-duo` (72 exec, 0.0%, p95 196189ms), `DuoOrchestrator:codegen-verify` (57 exec, 15.8%, p95 631571ms), `DuoOrchestrator:patch-verify` (27 exec, 11.1%, p95 318195ms), `DuoOrchestrator:plan-verify` (19 exec, 0.0%, p95 260574ms), `DuoOrchestrator:analysis-duo` (18 exec, 0.0%, p95 383366ms), `PowerGovernor` (2 exec, 0%), `unassigned` (2 exec, 0%), `nonexistent_agent_probe` (1 exec, 0%), `SPARK` (1 exec, 0%).

---

## 4. Estado de los 5 Superpoderos y DRP en `:8091` (`rust-sidecar-core`)

| Componente / Endpoint | Status medido | Latencia | Estado real en código vs docs |
|---|---|---:|---|
| `GET /api/v1/drp/status` | 200 | 39.5 ms | `phase: Smoke`, `health_level: Nominal`, `failure_count: 0` (estático: el loop DRP NO corre en `:8091`, corre en `:8080`) |
| `POST /api/v1/drp/smoke-test` | 200 | 806.2 ms | `passed: true`, `tests_run: 5`, `tests_failed: 0` (784 ms) |
| `POST /api/v1/co2/calculate-savings` | 200 | 13.3 ms | **Único superpoder completo con endpoints HTTP reales** (`/calculate-savings`, `/track`, `/validate-credit`, `/batch-process`, `/{org}/esg-metrics`, `/{org}/report`) |
| `GET /api/v1/agent/sentry/status` | 200 | 14.7 ms | **Stub hardcodeado** en `main.rs:175` — devuelve JSON fijo (`is_armed: true, blocked_attempts_count: 0`); `SecuritySentry` está instanciado en `app_data` pero nunca consultado ni expuesto para `validate_path` / kill-switch / audit log |
| `GET /api/v1/agent/chat` (NLP local) | — | — | `POST /api/v1/agent/chat` en `main.rs:187` es `"Echo: {message}"`. `IntelligenceEngine` (Local AI NLP + DPI + RuleEngine) existe en `modules/intelligence_engine.rs`, pero NO tiene endpoints NLP/Rule HTTP en `:8091` (solo `imperial-intelligence/{scan,vulnerabilities,opportunities}`) |
| Crypto Envelope (`crypto_envelope.rs`) | **404** | 13.4 ms | KeyRing + Ed25519/AES-256 viven en `modules/crypto_envelope.rs`, pero **0 rutas HTTP en `:8091`** (`/api/v1/crypto/keyring/status` → 404). Las rutas viven en `:8080` bajo `/api/crypto/keyring` (200 `[]`, no `/api/v1/...`). En `:8091` solo están montados `/api/v1/blind-relay/*` y `/api/v1/zkp/*` |
| Rule Engine (`IntelligenceEngine` + `PolicyValidator`) | — | — | Ambos están en `modules/` y `app_data`, pero **0 rutas HTTP** de evaluación de reglas o validación de políticas en `:8091` (solo lectura estática `/api/v1/wellness/curfew/status`) |
| `GET /api/v1/zkp/relay-auth/health` | **404** | 1.5 ms | **Bug de shadowing Actix-Web** en `main.rs:569-570`: `zkp::configure` (`/api/v1/zkp`) se registra ANTES que `zkp_relay_auth::configure` (`/api/v1/zkp/relay-auth`) y captura todas las rutas por prefijo |
| `GET /api/v1/swarm-gate/status` | 200 | 15.1 ms | `{"initialized": false, "sink_ready": false}` — degradado en runtime |
| `GET /api/v1/esg/demo` | 200 | 467.0 ms | Devuelve `"data_mode": "simulated"`, pero **`"is_auditable": true`** (contradice `POST /esg/report` que fuerza `false`) |
| `GET /api/v1/blind-relay/status` | 200 | 30.6 ms | `status: "ready"`, `active_sessions_count: 0` |
| `GET /api/v1/zkp/health` | 200 | 14.6 ms | `{"status": "ok", "module": "zkp-gate"}` |
| `GET /api/imperial-intelligence/vulnerabilities` | 200 | 17.8 ms | `[]` (en memoria, sin scan previo) |
| `GET /api/imperial-intelligence/opportunities` | 200 | 11.7 ms | `[]` |

---

## 5. Estado del Loop LLM `:8092` (`rust-llm-sidecar`)

### Routing UCB1 (`POST :8092/api/v1/route`)

| `task_type` probado | Modelo elegido | `reason` | Latencia | Bloque `ucb` / Observación |
|---|---|---|---:|---|
| `general` | `gemini-3.6-flash` | `route_table` | 503.1 ms | Cold-start `<10` muestras con `task_type='general'` |
| `code_generation` | `openai/gpt-oss-120b` | `route_table` | 64.6 ms | `<10` muestras reales en `llm_requests` |
| `audit` | `gemini-3.6-flash` | `route_table` | 48.1 ms | `<10` muestras |
| `analysis` | `gemini-3.6-flash` | `route_table` | 49.5 ms | `<10` muestras |
| `summary` | `gemini-flash-lite-latest` | `route_table` | 44.1 ms | `<10` muestras |
| `e2e_tasktype_probe` | `gemini-3.6-flash` | `route_table` | 46.9 ms | `<10` muestras |
| `selfplay_llm` | **`GLM-5.3`** | `learned_ucb1_explore` | 49.9 ms | **`25` muestras (`gemini-flash-lite-latest` ok, avg 3380ms) → UCB1 activo, explorando brazo no jugado `GLM-5.3` (SambaNova)** |
| `doc_verify` | `gemini-3.6-flash` | `route_table` | 39.8 ms | `<10` muestras |

### `llm_sidecar.db` (evidencia real de inferencias)
- **Volumen por endpoint**: `embed` ok `78,084` (avg 29.3s, 2.49M tok), `embed` `remote_error` `4,123` (`gemini-embedding-001` quota 429), `embed` `runner_error` `666`, `embed` `error` `154`, `openai_chat` ok `668` (avg 2.29s), `generate` ok `507` (avg 38.0s), `generate` `cache_hit` `364` (avg **13.4ms**), `chat` ok `270` (avg **196.6s**), `chat` error `172` (avg **924.4s**), `fusion_main` ok `5` (avg 154.5s), `fusion_sidekick` ok `3` (avg 14.5s), `route` ok `19`.
- **Gap de `task_type`**: de ~85k+ requests históricos, prácticamente todos tienen `task_type = NULL` salvo `selfplay_llm` (25), `fusion_turn` (3), `fusion_delegate_manual` (2). El UCB1 solo tiene datos suficientes en `selfplay_llm`.
- **Modelos lentos/muertos en histórico**: `byebut-mistral:latest` (175 errors avg 919s), `qwen2.5-coder:7b` (18 ok avg 364s, 16 error avg 1008s, 14 runner_error avg 261s).

### Billing y Cache (`:8092`)
- **Billing**: `GET /api/v1/billing/plans` → 200 (`billing_configured: false` porque falta `BYEBUT_MP_ACCESS_TOKEN`; planes `pro` $29/mes y `business` $199/mes). `llm_api_keys` tiene `0` filas, `llm_subscriptions` tiene `0` filas. `GET /api/v1/billing/usage-cost` y `/api/v1/usage` responden 200 sin API key (`auth_required: false`).
- **Cache**: `llm_cache` tiene **443 entradas** y **364 hits** (`cache_hit` avg 13.4ms). Es un cache **exacto normalizado** (`endpoint|model|whitespace_lowercase_4000c`), NO semántico por embeddings. El cache semántico real (`Adaptive Memory` en `:8087`) está en `mode: "shadow"`, `records_total: 0`, `hits: 0`, `shadow_hits: 0`.

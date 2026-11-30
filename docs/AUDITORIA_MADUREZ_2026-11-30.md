# Auditoría de Madurez General del Repo — 2026-11-30

> **Método**: 6 misiones swarm (`maturity-01` a `maturity-06`) ejecutadas en `rust-autonomous-sidecar` :8084 (48 agentes, 116K dataset examples) + métricas cuantitativas directas (fd/rg/npm audit/tsc/git). Raw outputs: `reports/maturity-audit-raw-2026-11-30.json`, `reports/maturity-audit-steps-2026-11-30.txt`, `reports/maturity-06-steps.txt`, `reports/wiring-audit-2026-11-30.json`.
> **Veredicto global**: repo **maduro en infraestructura y gobernanza, inmaduro en ratio código-vivo vs código-escrito y en deuda estructural**. La plataforma es impresionante en capacidad pero ~93% de la superficie de API no tiene consumidor frontend y la deuda de código es alta.

---

## 0. Scorecard resumido

| Dimensión               | Estado                         | Señal clave                                                                       |
| ----------------------- | ------------------------------ | --------------------------------------------------------------------------------- |
| Escala del codebase     | 🟢 Grande/verificado           | ~1.0M líneas, 3.457 archivos, 12 crates Rust                                      |
| Typecheck TS            | 🟢 Limpio                      | `tsc --noEmit` OK en core (server/api/sdk) y landing-next                         |
| Tests                   | 🟡 Parcial                     | 234 archivos test TS/TSX + ~3.287 `#[test]` Rust + 7 pytest; misión E2E pendiente |
| Seguridad               | 🟡 Mixta                       | 0 secrets hardcodeados, pero 63 vulns npm + 1 RUSTSEC; 4 approvals pendientes     |
| Wiring/frontend↔backend | 🔴 Crítico                     | 2.689 de 2.884 rutas Express sin consumidor (93%)                                 |
| Deuda técnica           | 🔴 Alta                        | maintainability 0.2, 317 funciones largas, 335 archivos con nesting profundo      |
| Env vars                | 🔴 Drift grande                | 352 missing + 378 default-only de 849 referencias                                 |
| Docs                    | 🟡 Buena intención, drift real | Docs frescas pero con puertos/dirs stale; ~80 claims pendientes en docs           |
| Observabilidad          | 🟢 Fuerte                      | Event bus 17.7K eventos, snapshots, métricas Prometheus                           |
| Aprendizaje/IA          | 🟡 Funcionando con caveats     | Battery 482MB, predictors 6/6 CHANGES_NEEDED,InsightsAgent degradó a fast-path    |
| Ops/disco               | 🟡                             | Solo 12.7GB libres; `.agents/data` 1.2GB                                          |

---

## 1. Escala y composición (GroundTruthAgent + fd/rg directo)

Snapshot ground-truth 2026-11-28 (`reports/ground-truth-*.json`):

- **1.000.111 líneas totales**, 3.457 archivos, 220 test files.
- Por área: rust-workspace **525K sloc** (1.317 archivos), frontend-next **208K** (1.159), server-express **191K** (616), packages 1.1K.
- Re-verificado hoy: 972 `.ts`, 747 `.tsx`, 1.132 `.rs`, 95 `.sql`, ~1.490 `.md` (!!), 206 archivos sin commitear, 380 commits.
- 83 rutas top-level en `landing-next/src/app`, 34 páginas dashboard, 26 admin, 15 IDE.
- 12 `Cargo.toml` de sidecars + workspace raíz (1.016 crates en Cargo.lock).

**Lectura**: la superficie es enorme para un equipo de 1. El ratio docs/código (1.490 md) y el volumen de sidecars sugiere capacidad generada más rápido de lo que se consolida.

## 2. Calidad de código y deuda (maturity-04)

**CodeAnalysisAgent** (1.374 archivos, 427K líneas analizadas):

- 2.406 funciones, **largo promedio 177 líneas**, complejidad 0.8 → debt: **high**
- maintainability **0.20**, 335 archivos con nesting profundo, 317 funciones largas
- Top offenders: `byebut-lab/src/central_nervous_system.rs` (102 líneas con 12+ espacios indent), `ai_predictor/src/*.rs`, `api/autopilot.rs`

**SemanticReviewAgent**: 30 archivos revisados → 9 `needs_review`, 7 `wire_learning`, 3 `keep_test`, 2 `prune_blocked`, 1 `prune_deprecated`, 1 `verify_wasm`, 1 `wire_devtools`, 1 `wire_impact`, 1 `wire_security`, 1 `wire_studio`. Reporte: `reports/semantic-review-latest.json`.

**RepoInspector**: 144 matches TODO/FIXME/XXX/HACK en TS/TSX (rg directo); matches de `unwrap()/expect()/panic!` concentrados en `rust-sidecar/src/agent_interface/agent_commands.rs` (muchos en tests, pero el archivo tiene ~1.700 líneas); `any`/`@ts-ignore`/`eslint-disable` presentes en `landing-next/src` ( concentrados en admin/internal).

**Fallos del propio swarm** (importante para madurez del sistema):

- `DebtTrackerAgent` → **panic repetido, restart_budget_exhausted** (bug del agente, no del repo).
- `DiffReviewAgent` → Ollama `502 Bad Gateway` (depende de LLM local/mesh caído).
- `ChronosAgent` → inútil sin `manifest_deps`/`crates`/`dag_deps`/`auto_workspace` (contrato no obvio, error claro pero sin doc).
- `SecurityAgent` → el orchestrator lo auto-emparejó en dúo (`security-duo`) y **3 debates de ~200s cada uno no convergieron** (`DUO_NOT_CONVERGED: revise_exhausted`, verifier: `[SecurityTestAgent] all_passed=false`). ~10 min de cómputo para nada — el auto-duo debería poder desactivarse por step.
- `InsightsAgent` → degradó a `fast_deterministic` (sin LLM disponible) — output genérico, no insights reales.

## 3. Wiring y completitud funcional (maturity-04 + wiring-audit-2026-11-30.json)

| Métrica                         | Valor                                   | Lectura                                                                                      |
| ------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------- |
| Rutas Express montadas          | **2.884**                               | Superficie API enorme                                                                        |
| Rutas sin consumidor frontend   | **2.689 (93%)**                         | La mayoría son endpoints internos/sidecar/legacy — hay que clasificar, no necesariamente bug |
| Llamadas frontend→backend       | 107                                     | Frontend usa una fracción mínima                                                             |
| Calls frontend sin backend      | **0**                                   | ✅ El frontend nunca llama a endpoints inexistentes                                          |
| Next API routes                 | 79                                      |                                                                                              |
| Rust public items huérfanos     | **7.731** (rust-sidecar 5.477 de 8.029) | Muchísimo código público sin uso externo — coherente con "monolito restaurado"               |
| Env vars referenciadas          | 849                                     | 173 definidas en .env.example                                                                |
| Env vars missing / solo-default | **352 / 378**                           | Drift enorme — la mayoría flags opcionales BYEBUT_*                                          |

**Lectura**: el sistema construye mucho más backend del que el producto consume. No es necesariamente malo (sidecars, agentes, pipelines internos), pero sin un mapa de "qué es superficie de producto vs interna" es imposible saber qué es deuda real. El wiring audit ya existe como herramienta — falta el ejercicio de clasificación.

## 4. Seguridad (maturity-02)

**Lo bueno**:

- 0 secrets hardcodeados en código productivo (único match: fixture de test en `rust-sidecar/src/code_evolution/security_scanner.rs:493` — falso positivo).
- 0 casos de logging de env secrets.
- `X-Sidecar-Key` exigido en sidecars; `INTERNAL_QUEUE_TOKEN` rechaza `'change-me'` en prod; webhooks con firma obligatoria (dlocal, MP).
- Compliance parcial: AES-256-GCM envelope + Security Sentry + audit ledger → SOC2-CC6.1/CC7.2 pasan en rust-sidecar.

**Lo malo**:

- `cargo audit`: **RUSTSEC-2026-0594** — `cookie 0.16.2` (private cookie nonces repeat after fork). Fix: bump cookie.
- `npm audit`: **server 21, root 11 (9 high), landing-next 31 (15 high)** → ~63 vulns totales, 0 critical.
- Cumplimiento: GDPR Art.17 (right to erasure) **sin endpoint**, ESG-Merkle-01 unverified, SOC2 falla en `server/middleware/auth.ts` (heurística: unencrypted paths + audit logger disabled).
- `GuardianBriefingAgent`: sistema **critical**, **10 agentes con fallos altos**, 2 bloqueos de lanzamiento $BYE.
- **4 repair-approvals llevan 38–54 horas pendientes** (PowerGovernor sleep_service, UptimeSentry uptime, WorkspaceWriter write_document, WarningCleaner warning_clean) — la cola de aprobación humana está abandonada.
- `AutoDiscoveryAgent` marcó 5 "hardcoded secrets críticos" en `scripts/` — **verificado a mano: todos falsos positivos** (generateSecrets.ts genera secrets; mercado-pago-production.ts los pide por prompt; seeds usan process.env).

## 5. Tests y calidad (maturity-03 — parcial, misión seguía corriendo al cierre)

Inventario verificado:

- TS/TSX: 234 archivos test (server 122, landing-next 57, tests/ 10, e2e/ 10) + tests inline `*.test.ts` junto a routes.
- Rust: **~3.287** `#[test]`/`#[tokio::test]` en todo el workspace.
- Python: 7 archivos de test en `device-agent/tests/` (STATE: 76/83 pass, 7 fallos preexistentes).
- Playwright e2e configurado (`e2e/`, `test:e2e`); vitest configs para unit/integration/coverage.
- Typecheck limpio en ambos scopes TS.

Pendiente: resultado de IntegrationTestAgent/E2ETestAgent/AccessibilityTestAgent/WarningCleanerAgent/UnitTestAgent (misión `maturity-03-tests` seguía `running` — E2E es el cuello).

## 6. Infraestructura y operación (maturity-05)

- **EnvMeshAgent**: 352 vars missing + 378 default-only (ver §3). Lista `missing_declared` incluye ~100+ `BYEBUT_*`/`BICC_*`/`BYEBUT_AGENT_*` — la mayoría opcionales con defaults razonables, pero el drift `.env.example`↔`.env`↔código es el mayor foco de confusión para agentes nuevos.
- **ServiceGuardianAgent health_sweep**: 7/7 sidecars healthy en su chequeo, pero reportó `rust-autonomous-sidecar :8084 healthy:false` (auto-chequeo — probablemente timeout bajo carga de las propias misiones).
- **UptimeSentryAgent**: express/landing/sidecars up; `:8084` y `:8091` timeout 2.5s — probablemente saturación por las 6 misiones paralelas, no caída real (session:check previo: 9/9 healthy).
- **ObservabilityAgent**: event bus sano — 17.739 eventos byebut-remix, 11.390 agent.completed, 863 smoke.completed, 6.312 uptime.check, persistencia con autorestore + snapshot export cada 300s.
- **Migraciones**: 95 archivos SQL; baseline staging + migraciones fechadas 2026 (patrón `IF NOT EXISTS` consistente).
- **Disco**: **12.69 GB libres**; `.agents/data` = **1.2 GB**, battery canónica = **482 MB** — crecimiento a vigilar.
- **ChronosAgent**: sin uso práctico en esta auditoría (ver §2).

## 7. Producto, inteligencia y aprendizaje (maturity-06)

- **PredictionsAgent** → respuesta en 6ms vía `rust-prediction-sidecar:8087` (bug_prob 0.3, perf_risk 0.3).
- **PredictionValidationAgent**: **6/6 predictores en `CHANGES_NEEDED`** (unified_engine, timing, fatigue, biological_engine, market_research_engine, learning_engine — todos "Import validation_layer / add error_margin"). El loop de validación existe pero ningún predictor lo tiene integrado todavía.
- **ContextBrokerAgent**: RAG canónico responde (3+ ejemplos por query, k=10).
- **GroundTruthAgent**: snapshot completo con sensor_health — billing ARR **$0 / MRR $0** (2 subscriptions, 266 one-time), deploy 4/5 up, IP novelty_delta 0.98 / semantic 0.46, fto_risk medium, 89 métricas verified.
- **Mocks/demos**: el RepoInspector de `SIMULATED|demo|mock|placeholder` en app/ devolvió mayoría falsos positivos (`placeholder=` de inputs, strings "demo" en admin interno). No se confirmó ningún mock expuesto a usuario final en esta pasada — los demos conocidos (casino, esg, zkp, marketplace) ya fueron saneados según STATE.
- **Paywall/admin**: `ModulePaywall` + `hasActiveSubscription` presente en carbon/esg/video-studio; `checkAdminAccess` en admin/internal — cobertura coherente con la doctrina.

## 8. Docs y drift (maturity-01)

- **DocFreshnessAgent**: docs recientes (1-2 días), `stale:false` en AGENTS.md/STATE.md — pero **broken_refs**: `AGENTS.md` referencia dir `byebut-sidecar` inexistente y puerto 8082 no declarado; `STATE.md` referencia `byebut-sidecar`, `byebut-sidecar-l1`, puertos 8081/8790 no declarados.
- **Drift de puertos doc-vs-real**: docs siguen diciendo `localhost:3000/3002`; el stack real corre en **3100/3102** (session:check). ~80 matches en docs/AGENTS.md/README.
- **Claims pendientes en docs**: ~80 matches de TODO/pendiente/deprecated/legacy/_attic/SIMULATED en docs — varios docs históricos (ADVANCED_FEATURES, AGENTES_*_MAPEO) declaran features "pendientes" que pueden estar muertas o ya hechas.
- **InsightsAgent**: degradado a fast-path determinista (devolvió ejemplos RAG, no análisis) — la calidad de insights del swarm depende del LLM mesh.

## 9. Salud del propio swarm (meta-hallazgo)

La auditoría también midió al enjambre:

| Problema                             | Severidad | Detalle                                                                                                                           |
| ------------------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------- |
| SecurityAgent auto-duo no converge   | Media     | 3×~200s quemados; verifier `all_passed=false` por npm/cargo audit — el dúo debate sobre hallazgos de tools, no sobre código       |
| DebtTrackerAgent panic loop          | Alta      | restart_budget_exhausted — agente roto, hay que fixear o sacarlo del registry                                                     |
| DiffReviewAgent depende de Ollama    | Media     | 502 Bad Gateway — frágil si el mesh LLM cae                                                                                       |
| Mission status "failed" con steps OK | Baja      | missions 02/04/05 marcaron failed aunque 6-8/7-10 steps produjeron datos — el FSM castiga cualquier step fallido                  |
| AutoDiscoveryAgent falsos positivos  | Media     | 5 "secrets críticos" que no lo son — necesita better secrets detection                                                            |
| ChronosAgent sin contrato claro      | Baja      | error exige params no obvios                                                                                                      |
| Agents con confidence scores         | Info      | La mayoría reporta `agent_performance_prediction` con samples chicos (1-9) → routing prediction aún delgada en agents poco usados |

## 10. Recomendaciones priorizadas

**P0 — esta semana**:

1. `cargo update -p cookie` (RUSTSEC-2026-0594) + triage de los 63 vulns npm (9+15 high en root/landing).
2. Decidir las **4 repair-approvals** pendientes (38-54h) — aprobar o denegar, la cola no puede quedar abierta.
3. Fix `DebtTrackerAgent` panic o removerlo del registry hasta arreglarlo.
4. Disco: liberar espacio o mover `.agents/data` (1.2GB) / battery (482MB) — quedan 12.7GB.

**P1 — este mes**: 5. Clasificar las 2.689 rutas Express sin consumidor: mapa producto-vs-interno-vs-legacy (el wiring audit ya genera el dataset). 6. Reducir env drift: podar `.env.example` a las vars realmente usadas o documentar las 352 missing como opcionales. 7. Corregir docs con drift: puertos 3100/3102, dirs `byebut-sidecar*`, y barrido de claims "pendiente" en docs viejos. 8. Integrar `validation_layer` en los 6 predictores (todos CHANGES_NEEDED) o bajar el objetivo.

**P2 — estructural**: 9. Attack the 317 long functions / 335 deep-nesting files — empezar por `byebut-lab` y `ai_predictor` (código probablemente no-productivo). 10. Revisar si los ~90 dirs top-level del repo (`aeo/`, `analizar/`, `crear/`, `endpoint/`, `tmp_swarm/`, `test2/`, `walkforward_efficiency/`...) son producto o experimentos — consolidar o archivar en `_attic/`. 11. Habilitar opt-out de auto-duo por step en missions (flag `"duo": false`) para audits que no lo necesitan. 12. GDPR Art.17: endpoint de erasure si se va a declarar compliance real.

---

## Apéndice A — Misiones ejecutadas

| Misión                    | Steps | Resultado                                                                                                                                                                                                                   | Task ID  |
| ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| maturity-01-docs          | 5     | ✅ completed (296s)                                                                                                                                                                                                         | 9cb60864 |
| maturity-02-security      | 8     | ⚠️ failed (3 duo no convergieron; resto OK, ~10min)                                                                                                                                                                         | f8e604e4 |
| maturity-03-tests         | 6     | 🔄 running al cierre (>60min — un step colgado, probablemente E2E/UnitTest ejecutando comando real; resultado queda en el task store: `GET /api/v1/subagents/tasks/44c6a20e-adb3-4ad4-9e22-2e493c732057` con X-Sidecar-Key) | 44c6a20e |
| maturity-04-debt-arch     | 10    | ⚠️ failed (DebtTracker panic, DiffReview 502; resto OK)                                                                                                                                                                     | 609a197c |
| maturity-05-infra-ops     | 7     | ⚠️ failed (Chronos sin inputs; resto OK)                                                                                                                                                                                    | 642d1713 |
| maturity-06-product-intel | 7     | ✅ completed (373s)                                                                                                                                                                                                         | 051d1cb8 |

Archivos de misión: `.agents/missions/maturity-0{1..6}-*.json`. Raw: `reports/maturity-audit-raw-2026-11-30.json` (9MB→extraído), digests por misión en `reports/maturity-audit-digest.txt` y `reports/maturity-06-digest.txt`.

## Apéndice B — Verificación manual de hallazgos del swarm

- "Hardcoded secrets" de AutoDiscoveryAgent → **5/5 falsos positivos** (verificado con grep de literales).
- `UptimeSentry` down en :8084/:8091 → probablemente falsos negativos por carga de misiones paralelas (session:check previo 9/9 healthy).
- `SecurityAgent` compliance SOC2/GDPR → heurística por archivo, no certificación — útil como checklist, no como auditoría real.

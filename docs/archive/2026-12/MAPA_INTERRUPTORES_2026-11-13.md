> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# MAPA DE INTERRUPTORES FALTANTES — 2026-11-13

> Auditoría de wiring real (disco, no docs). Cada módulo "apagado" con **exactamente** qué falta para encenderlo: ruta, config, dep o wiring en `main.rs`.
> Generado por triple auditoría paralela sobre `rust-sidecar`, `api/`, crates, byebut-lab, sidecars y generated_apps.
> Regla del repo: **disco > este archivo**. Si algo cambió, gana el disco.

---

## LEYENDA

| Estado           | Significado                                                |
| ---------------- | ---------------------------------------------------------- |
| 🟢 LIVE          | Cableado y expuesto                                        |
| 🟡 OFF-NO-ROUTE  | Compila, declarado, sin ruta ni consumidor                 |
| 🟠 OFF-NO-CONFIG | Wiring existe pero bloqueado por feature flag o comentario |
| 🔴 OFF-NO-DECL   | En disco, ni siquiera declarado en `mod.rs`                |
| ⚫ DEAD/STUB     | No compila, duplicado, placeholder o cadena muerta         |

**Lo que falta** se clasifica: `RUTA` (crear/montar endpoint) · `CONFIG` (descomentar/flag) · `DEP` (dependencia faltante) · `WIRE` (instanciar en main.rs) · `DECIDIR` (duplicado → elegir canónico) · `BORRAR`.

---

## PARTE 0 — BUILD BREAK CRÍTICO (enfix en curso)

| #   | Problema                                                | Evidencia                                                                                                                  | Fix                                                                                           |
| --- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 0.1 | `api::evolution` declarado sin archivo → probable E0583 | `api/mod.rs:39`, `main.rs:2292`                                                                                            | Agente FIX-1 decidiendo: crear `api/evolution.rs` sobre `src/evolution/` o borrar mod+llamada |
| 0.2 | Triple `/api/api/...`                                   | `analysis.rs:220`, `biological_healing.rs:1370`, `security.rs:223` montados dentro de scope `/api`                         | FIX-1 ajusta scopes internos                                                                  |
| 0.3 | `neural_media::configure` duplicado                     | `main.rs:2133` + `2366` (este último genera `/api/api/v1/media` muerto)                                                    | FIX-1 quita el 2366                                                                           |
| 0.4 | `esg_drp` montado ×2                                    | `main.rs:2458` + `2460`                                                                                                    | FIX-1 deja uno                                                                                |
| 0.5 | `api/unified.rs` huérfano                               | `api/mod.rs:89`, `unified_routes()` sin referencias                                                                        | FIX-1 monta o borra                                                                           |
| 0.6 | `api/energy_discovery.rs` cadáver                       | No declarado; importa `modules::energy_discovery` inexistente                                                              | FIX-1 borra                                                                                   |
| 0.7 | Devtools en raíz = RCE latente                          | `main.rs:2491-2497` comentados: web_browser, file_system, git_operations, command_executor, debugger, iterative_refinement | FIX-1 los monta bajo `/api/v1/devtools/*` + gate `ENABLE_DEVTOOLS`                            |

---

## PARTE 1 — MONOLITO `rust-sidecar/src/modules/` (~140 módulos)

### 🟢 LIVE (~85) — no tocar

Incluye: blockchain/ (35 submods), presentation_agent/, extraordinary/ (vía IntelligenceCore), mirror/, code_evolution/, knowledge/, byebut_notebook/, autonomous/ (30K líneas), meta_orchestrator + plugins, unified_prediction_engine (⚠️ duplicado funcional con :8087 — migración pendiente, no wiring), landing_* ×6, media_generation/ (24/26), scientific_calculator/, nuclear_* ×5 + iaea_*, wellness/curfew/habits/heartbeat, UDLP, verifiable_credentials, proof_of_reserves, sentient_architect, decision_fabric, strategic_risk, biomimesis, swarm/, websocket/, data_aggregation, agent_interface, llm_integration, tick_scheduler, optimization, vision/audio/interactive/speech dirs.

### 🟡 OFF-NO-ROUTE (~41) — compilan, cero consumidores

**Alto valor — candidatos a producto/próxima prioridad:**

| Módulo                                                                             | Qué es                                                                           | Qué falta                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `swarm_mesh.rs`                                                                    | Mesh P2P zero-trust Ed25519 + consenso + cuarentena (distinto de `sidecar_mesh`) | RUTA+WIRE — solo lo usa `bin/demo_swarm_mesh.rs`. Decidir: ¿reemplaza/complementa sidecar_mesh?                                                                            |
| `financial_sovereignty.rs`                                                         | Cap table + runway + tokenomics $BYE Monte Carlo                                 | RUTA+WIRE — cero refs. Producto fintech potencial                                                                                                                          |
| `code_clone_army.rs` + `landing_generator_v2.rs`                                   | Par demo (v2 usa a clone_army)                                                   | RUTA — solo `bin/landing_v2_demo.rs`. Producto ya vendible ($49)                                                                                                           |
| `ab_testing.rs` + `ab_testing_engine.rs`                                           | Dos engines de A/B testing sin usar                                              | DECIDIR uno + RUTA+WIRE                                                                                                                                                    |
| `autonomous_mode.rs`                                                               | Modo autónomo (importa unified_knowledge_engine)                                 | WIRE — cero refs                                                                                                                                                           |
| `sentiment_analyzer.rs`                                                            | Análisis de sentimiento (fraud indicators)                                       | DECIDIR vs `intelligence_engine::Sentiment` (api/ai ya usa ese)                                                                                                            |
| `webhook_system.rs`                                                                | Sistema de webhooks                                                              | RUTA+WIRE                                                                                                                                                                  |
| `event_sourcing.rs`                                                                | Event sourcing                                                                   | RUTA+WIRE — probablemente dep de blockchain/agent                                                                                                                          |
| `feature_flags.rs`                                                                 | **Sistema de feature flags sin usar**                                            | WIRE — meta: usarlo para gatear los propios OFF                                                                                                                            |
| `health_monitor.rs` / `task_health_monitor.rs`                                     | Monitores de salud                                                               | DECIDIR vs `api/health` + TickScheduler                                                                                                                                    |
| `alerting_engine.rs`                                                               | Alertas                                                                          | WIRE con console_alert_system (LIVE)                                                                                                                                       |
| `model_persistence.rs`                                                             | Persistencia de modelos                                                          | Verificar si executor/meta_learning la necesitan                                                                                                                           |
| `test_generator.rs`                                                                | Generador de tests                                                               | WIRE como subagente OMNI-TEST del swarm                                                                                                                                    |
| `general_knowledge.rs`                                                             | Base de conocimiento general                                                     | Evaluar merge con unified_knowledge_engine                                                                                                                                 |
| `local_scraper.rs`                                                                 | Scraper local                                                                    | WIRE — ¿dep de web_search_client?                                                                                                                                          |
| `modality_ml_model.rs`                                                             | Modelo ML por modalidad                                                          | Evaluar — ¿dep de media_generation?                                                                                                                                        |
| `redis_cache_service.rs`                                                           | Cache Redis                                                                      | WIRE — hay `SEARCH_CACHE_DB_PATH` y BICC; decidir cache canónico                                                                                                           |
| `learning_queue.rs` + `hybrid_knowledge_storage.rs` + `learning_sqlite_storage.rs` | Cadena de learning muerta (sqlite solo la usa hybrid, hybrid no la usa nadie)    | DECIDIR — probablemente reconectar a meta_learning_engine                                                                                                                  |
| `adaptive_batching.rs`                                                             | Batch adaptativo                                                                 | Verificar si executor lo necesita                                                                                                                                          |
| `activation_report_generator.rs`                                                   | Reportes de activación                                                           | RUTA — refs comentadas en api/imperial:19, lib.rs:93                                                                                                                       |
| `git_hook.rs`                                                                      | Git hooks                                                                        | Verificar si un script .git/hooks lo invoca (no Rust)                                                                                                                      |
| `security_middleware.rs`                                                           | Middleware de seguridad                                                          | DECIDIR vs api/common/middleware + api/security                                                                                                                            |
| `security_sentry.rs`                                                               | Sentry (el vivo es `agent_interface::security_sentry`)                           | DECIDIR — duplicado funcional                                                                                                                                              |
| `orchestrator.rs`                                                                  | Orquestador (api/orchestrator usa meta_orchestrator::UserFlowPlugin, NO este)    | BORRAR o DECIDIR — duplicado funcional                                                                                                                                     |
| `common.rs`                                                                        | Utilidades                                                                       | Cero `modules::common::` en src — ¿re-exportar o borrar?                                                                                                                   |
| `cicd_generator.rs`, `docker_generator.rs`, `logging_generator.rs`                 | Generadores de scaffolding                                                       | WIRE — candidatos a headless/API de generación                                                                                                                             |
| `byebut_rag_enhanced.rs` + `candle_mistral.rs`                                     | RAG local con Candle                                                             | **WIRE barato**: `cohesion_bridge::with_rag_enhanced` existe pero solo se llama en test bin → `rag_enhanced: None` en prod. Llamarla en `init_global_bridge` (main.rs:517) |

**Bajo valor / deprecados — candidatos a `_attic`:**

| Módulo                                     | Razón                                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `agent_prompt_generator.rs`                | `#[deprecated]` — sucesor: `meta_orchestrator::AiPlugin`                                                                    |
| `curfew_engine.rs`                         | `#[deprecated]` → wellness_engine                                                                                           |
| `rule_engine.rs`                           | `#[deprecated]` → intelligence_engine::RuleEngine                                                                           |
| `bicc/` (7 archivos)                       | **Segunda implementación BICC sin consumidores** — la canónica patentada es `rust-shared-modules::bicc`. Candidato `_attic` |
| `fusion/` (quantum_simulator + re-exports) | Los 7 engines reales se consumen vía shared-modules en media-sidecar; `modules::fusion` sin uso                             |

### Submódulos OFF dentro de dirs LIVE

| Dir                 | Huérfanos                                                                                 | Qué falta                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `blockchain/`       | `memtable.rs`, `crypto_batch.rs`, `parallel_executor.rs`, `genesis.rs`                    | Declarados pero sin consumidor — wire a state_db/consenso o `pub(crate)`                       |
| `biological/`       | `immune_system.rs`, `bacterial_module.rs`, `octopus_brain.rs`, `recovery_orchestrator.rs` | BiologicalRecoveryPlugin reimplementa el suyo (meta_orchestrator.rs:1619) — DECIDIR consolidar |
| `media_generation/` | `asset_library.rs`, `predictive_assets.rs`                                                | WIRE o archivar                                                                                |

### 🟠 OFF-NO-CONFIG (12) — bloqueados por feature flags

`Cargo.toml [features]`: `default = []`; flags `llm-client`, `training-engine`, `lexicon-updater`, `feedback-system`, `documentation-automation`, `broadcaster`, `learning-engine`, `all-autonomous` — todos OFF.

| Módulo                                                                                                 | Bloqueo                                                                                                | Qué falta                                                     |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `web_browser`, `file_system`, `git_operations`, `command_executor`, `debugger`, `iterative_refinement` | `.configure()` comentado main.rs:2491-2497 + `set_llm_client` 575-578                                  | FIX-1 los monta bajo `/api/v1/devtools/*` + `ENABLE_DEVTOOLS` |
| `training_engine`                                                                                      | `#[cfg(feature="training-engine")]` main.rs:738 + `TRAINING_ENABLED` + `GROQ_API_KEY`/`OPENAI_API_KEY` | Activar feature + envs                                        |
| `lexicon_updater`                                                                                      | `#[cfg(feature="lexicon-updater")]` — depende de training_engine                                       | Cadena: necesita ambos flags                                  |
| `feedback_system`                                                                                      | `#[cfg(feature="feedback-system")]` — depende de lexicon                                               | Cadena de 3 flags                                             |
| `state_tracker`, `file_organizer`                                                                      | `#[cfg(feature="documentation-automation")]` main.rs:845-846                                           | Flag                                                          |
| `websocket_broadcaster`                                                                                | `#[cfg(feature="broadcaster")]` main.rs:969                                                            | Flag                                                          |
| `learning-engine` feature                                                                              | `LearningEngine::new()` main.rs:1210 **sin import visible** → probablemente NO COMPILA al activar      | Revisar import antes de flaggear                              |

**Cadena de activación**: `all-autonomous` enciende todo en orden training→lexicon→feedback→doc→broadcaster. Riesgo: `learning-engine` puede romper el build — verificar primero.

### 🔴 OFF-NO-DECL (2)

| Archivo                         | Estado                                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nuclear_orchestrator.rs`       | Comentado mod.rs:215 — "fusionado en meta_orchestrator::NuclearPlugin". El vivo es api/nuclear_orchestration → meta_orchestrator. Candidato `_attic` |
| `extraordinary_orchestrator.rs` | Comentado mod.rs:72 — el vivo es `meta_orchestrator::ExtraordinaryPlugin`. Candidato `_attic`                                                        |

---

## PARTE 2 — byebut-lab (el compa / Fusión Divina)

| Módulo                             | Líneas | Estado                                                                                                                                    | Qué falta                                       |
| ---------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `sentinel_security.rs`             | 725    | Imports fantasma ("No existe") — pero security_sentry, DLP, legal_compliance SÍ existen                                                   | Agente FIX-2 re-cableando a módulos reales      |
| `predictive_debugger.rs`           | 781    | 1 import activo (UnifiedPrediction enum usado como servicio — raro) + 3 comentados que existen (anomaly_detector, anticipation, debugger) | FIX-2                                           |
| `omniscient_tester.rs`             | ~700   | Imports rotos "No existe" — TestGenerator SÍ existe en `rust_shared_modules::omni_test`                                                   | FIX-2                                           |
| `quantum_performance_optimizer.rs` | ~820   | Auto-contenido + PerformanceMetrics resuelve                                                                                              | Cablear métricas reales (hoy stores en memoria) |
| `central_nervous_system.rs`        | 554    | 12 imports comentados; `process_request()` devuelve string sin llamar engines                                                             | FIX-2: pipeline real sobre MetaOrchestrator     |
| `quantum_speculative_engine.rs`    | ~800   | **DUPLICADO** del canónico en producción                                                                                                  | FIX-2: re-export o borrar copia                 |

**Dependencia estructural**: `byebut-lab → byebut-sidecar` arrastra 400K líneas para compilar 6 archivos. FIX-2 evalúa migrar a `rust-shared-modules` para que el lab sea subagente liviano del swarm (:8084).

---

## PARTE 3 — Crates internos

| Crate                                     | Estado                                                                                                                                                                                                                                                                                                                                            | Qué falta                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar/crates/nervio/`             | ⚠️ **DEAD disfrazado**: lib.rs declara solo 5 módulos; **14 archivos fuente nunca compilan** (body, medulla, reflex, kill, commitment... referencian `crate::Result`/`Body` inexistentes). `NervioBridge`/`NervioSwarmInterceptor` en src/ son STUBs (`Vec<Value>` en memoria) que fingen telemetría — `/nervio/*` endpoints devuelven datos fake | DECIDIR: (a) declarar los 14 mods + definir Result/Body y reescribir bridge sobre el crate real, o (b) eliminar crate + dep `Cargo.toml:25` + `pub use nervio` lib.rs:42 + stubs. **Nervio es de las invenciones más originales del repo — recomiendo (a)** |
| `rust-sidecar-core/crates/swarm-harness/` | 🟢 CONSUMED real: gate en dispatch loop del swarm + ZKP gate solo en core (`api/zkp.rs`)                                                                                                                                                                                                                                                          | Monolito NO tiene ZKP gate equivalente — migrar si se unifica                                                                                                                                                                                               |
| `intelligence-feed-poc`                   | ❌ NO EXISTE en disco (AGENTS.md lo menciona — quedó en el borrado)                                                                                                                                                                                                                                                                               | Actualizar doc                                                                                                                                                                                                                                              |
| `rust-sidecar/src/modules/bicc/`          | ⚫ Segunda implementación sin consumidores                                                                                                                                                                                                                                                                                                        | `_attic` (canónica = shared-modules)                                                                                                                                                                                                                        |

## PARTE 4 — rust-shared-modules (LIB-ONLY = sin consumidores)

| Módulo                                                                                                                                     | Estado                                                                                                                                                                                                                                               | Decisión                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `marketing/` (9 archivos)                                                                                                                  | LIB-ONLY — hay implementación TS paralela en `server/routes/marketing.ts` que NO lo usa                                                                                                                                                              | Exponer vía API o conectar Express al crate     |
| `post_quantum_lattice/`                                                                                                                    | LIB-ONLY (monolito eliminó su copia 2026-11-13)                                                                                                                                                                                                      | Wire a crypto/verifiable_credentials o archivar |
| `common/`, `traits/`                                                                                                                       | LIB-ONLY — re-exports sin uso externo                                                                                                                                                                                                                | Dead abstractions — revisar                     |
| `build_verifier*/`, `drift_detector*/`, `tech_debt_register*`, `excellence_standard`, `supabase_training_loop`, `orchestrator_coordinator` | LIB-ONLY — ya marcados huérfanos en ORPHAN_MODULES_REVIEW                                                                                                                                                                                            | Candidatos `_attic` o wire al dev-gateway       |
| `crypto/`, `knowledge/`, `prediction/` (dirs)                                                                                              | Stubs de 4 líneas "DEPRECATED: moved to sidecars"                                                                                                                                                                                                    | Borrar stubs                                    |
| CONSUMED-BY real                                                                                                                           | bicc (intelligent-cache + 6 bins), diana/spark/nexus/chronos/guardian (autonomous-sidecar), llm/ (4 crates), fusion/ (media-sidecar), learning/battery (prediction+game-dev), meta_orchestrator (los 5 sidecars), marketplace, omni_test, web_search | —                                               |

## PARTE 5 — rust-sidecar-core vs monolito (duplicación divergente)

19 módulos duplicados; algunos **divergentes** (wellness_engine difiere). Shims correctos ya hechos: co2_tracker, crypto_envelope, intelligence_engine.

**Único-en-core** (justificaría mantenerlo o migrar): `api/zkp.rs` (ZKP gate), `swarm_integration.rs` (persistencia sqlx), `telemetry.rs` (SPARK sampler 30s), `compliance.rs` (GUARDIAN monitor 60s), `launch_orchestrator.rs`, `staging_validator.rs`, `services/service_bridge.rs`, `api/certificates.rs` (comentado — pqcrypto roto en Windows).

**Decisión pendiente**: migrar lo único-en-core al monolito y retirar core, o mantener core como servicio :8091. Puerto: core default :8091; `start-all-sidecars.ps1` lo pinea a :8080 (colisión histórica).

## PARTE 6 — Sidecars y apps

| Item                                        | Estado                                                                                                                                               | Qué falta                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `rust-media-sidecar` :8083                  | 🟢 REAL — BSRE procedural determinista + 7 fusion engines                                                                                            | Env override para `bsre_base_url` hardcodeado en `landing_asset_coordinator.rs:81`  |
| `rust-autonomous-sidecar` :8084             | 🟢 REAL — ~30 subagentes                                                                                                                             | Auth key guard ausente                                                              |
| `rust-prediction-sidecar` :8087             | 🟢 REAL — factcheck+battery+billing                                                                                                                  | —                                                                                   |
| `rust-game-dev-sidecar` :8090               | 🟢 REAL pero puerto **hardcodeado 127.0.0.1** sin env ni auth                                                                                        | Env var + SIDECAR_API_KEY                                                           |
| `rust-dev-core-gateway` :4040               | 🟡 HÍBRIDO — proxy+dashboard+nexus reales; **5 stubs Phase-1**: websocket (501), build_watcher, cache/prefetch, debt/file_watcher, inspector parsers | Implementar los 5 o documentar no-listo                                             |
| `generated_apps/code_clone_army/`           | 🟢 CLI real standalone (`cca`, workspace propio, exe prebuilt)                                                                                       | Integración con `modules/code_clone_army` del monolito                              |
| `generated_apps/landing_generator/backend/` | 🔴 **Billing FAKE** — `pref_uuid` + URL MP inventada; contenido hardcodeado; bindea :8080 (colisión)                                                 | NO usar su `/api/subscription/create`; billing real = `server/services/mercadoPago` |
| `generated_apps/parental_control_lite/`     | 🟡 Solo spec + shared crate (crypto_envelope, swarm_mesh); **no existen android/ ni ios/**                                                           | Toda la app móvil                                                                   |
| `generated_apps/headless/`                  | ⚫ Scaffold vacío (solo manifest+README)                                                                                                             | Pipeline real = `server/services/generatorEngine.ts`                                |
| `device-agent/`                             | 🟢 REAL — Python, Windows enforcement (firewall/DNS/kill), fail-closed, Ed25519, DPAPI, installers                                                   | —                                                                                   |
| `landing-next` billing                      | 🟢 REAL — `/api/checkout` → Express → `server/services/mercadoPago` (SDK oficial, webhook security)                                                  | —                                                                                   |

## PARTE 7 — Wiring incompleto (no es módulo, es plumbing)

| Item                               | Estado                                                                                                                 | Qué falta                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ServiceBridge` registry           | Declarado, nunca inyectado — `service_bridge_config` (services/service_bridge.rs:254) sin llamar en main.rs            | WIRE — y OJO: "core" apunta a :8080 pero core real es :8091 |
| `SidecarMesh`/`MeshCohesionBridge` | Inicializado main.rs:521-524, health checks corren, pero `mesh_bridge` no va a `app_data`                              | WIRE — nadie consume el sync                                |
| Ollama :11434                      | Hardcodeado en 7+ archivos                                                                                             | Env `LOCAL_AI_URL` solo existe en local_llama — unificar    |
| URLs Express                       | `agent_http_client.rs` → :3002, `heartbeat.rs` → :3001 default, drp → :3002 — **inconsistencia de puerto documentada** | Unificar env `NODE_BACKEND_URL`                             |
| `:8091`/`:4040`                    | Cero referencias en monolito                                                                                           | Decidir si el monolito consume gateway/core                 |

---

## ORDEN DE EJECUCIÓN RECOMENDADO

1. **FIX-1** (en curso): build break evolution + scopes duplicados + devtools gate
2. **FIX-2** (en curso): rescate byebut-lab
3. `cargo check -p byebut-sidecar` + `cargo check -p byebut-lab` + tests
4. Encender `byebut_rag_enhanced` en `init_global_bridge` (main.rs:517) — 1 línea, enciende Candle RAG local
5. Activar feature `all-autonomous` tras verificar `learning-engine` compila
6. Decidir nervio (recomiendo reescribir — es la invención más original)
7. Decidir sidecar-core: migrar único-en-core → retirar
8. `_attic`: bicc/ duplicado, orchestrators comentados, deprecados, stubs 4-líneas
9. Productizar OFF-NO-ROUTE de alto valor: swarm_mesh, financial_sovereignty, code_clone_army+landing_v2, feature_flags (meta)

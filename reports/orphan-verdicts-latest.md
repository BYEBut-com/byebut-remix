# Orphan Verdicts — análisis semántico de items Rust muertos

> 2026-11-18 · Basado en `reports/orphan-analysis-latest.json` (10.984 items clasificados)
> De los ~7.340 "huérfanos" del audit original, solo **767 son deuda real**
> (642 unreachable + 40 dead_island + 85 dead_undeclared_module).
> El resto (~6.500) son falsos positivos: están wired por módulos hermanos,
> tests, otros crates o uso interno del propio archivo.

## Veredictos por archivo (top por bucket)

### WIRE_IT — capacidad real que merece conectarse

| Archivo                                              | Items           | Por qué sirve                                                                                                                                                |
| ---------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rust-sidecar/src/modules/multi_agent_capture.rs`    | 9               | Captura conversaciones/decisiones de TODOS los agentes SWARM+Autonomous para el Neural Learning Bridge — **cierra el loop de learning que hoy está abierto** |
| `rust-sidecar/src/autonomous/continuous_learning.rs` | 7               | Track accuracy de predicciones + healing success + lessons — el flywheel de learning existe pero no aprende de ejecuciones reales                            |
| `rust-sidecar/src/modules/meta_learning_engine.rs`   | 7               | Fusión de 4 sistemas de learning (engine + neural bridge + roadmap + cross-agent) — la pieza que haría al sistema meta-aprendiz                              |
| `rust-sidecar/src/modules/ab_testing_engine.rs`      | 6               | A/B testing predictivo con auto-deploy de variantes — **monetización directa** (conversión de landing)                                                       |
| `rust-sidecar-core/src/modules/co2_tracker.rs`       | 11              | CO2/ESG/carbon credits — capability lista para el wedge "certificados de impacto"                                                                            |
| `rust-sidecar-core/src/swarm_integration.rs`         | 8 (dead_island) | TraceSink Supabase para decision traces multi-tenant — observabilidad/audit trail                                                                            |
| `byebut-lab/src/sentinel_security.rs`                | 15              | Fusión Security Sentry + DLP + secret detection + incident response — security suite completa sin conectar                                                   |
| `rust-sidecar/src/modules/debugger.rs`               | 17              | Suite "Quantum Debugging" (breakpoints, watches, memory profiling, deadlock detection) — dev-tools capability, alineado con wedge DIANA/SPARK                |

### PRUNE — código muerto declarado o superado

| Archivo                                                                                    | Items             | Por qué                                                                                                                  |
| ------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `rust-sidecar/src/modules/curfew_engine.rs`                                                | 23                | Header literal: **"DEPRECATED - Use WellnessEngine instead"** — reemplazado, 1.260 líneas muertas                        |
| `rust-sidecar/src/modules/blockchain/block.rs`                                             | 9                 | Estructura de bloques L1 — el token/L1 está `blocked` por launch gate; R&D sin roadmap de conexión                       |
| `rust-sidecar/src/knowledge/{part1,final_part1,runtime_new,temp_runtime_memory}.rs`        | ~53 (undeclared)  | 4 archivos-fragmento del mismo "Runtime Memory" — nunca declarados como mod, son restos de generación                    |
| `rust-autonomous-sidecar/src/{system_architecture,realtime_intelligence}.rs`               | ~16 (undeclared)  | Módulos de "patrones y best practices" — documentación con struct, no funcionalidad                                      |
| `rust-sidecar/src/heatmap.rs`                                                              | 11 (undeclared)   | Dice "compiled to WebAssembly (wasm-pack)" — **verificar**: si se compila aparte como bin wasm, NO es dead; si no, prune |
| `rust-sidecar/src/modules/{git_hook,cicd_generator,docker_generator,logging_generator}.rs` | ~15 (dead_island) | Generadores de scaffolding código — islas declaradas sin consumidor                                                      |

### EVALUAR — casos que necesitan decisión de producto

| Archivo                                                                                                  | Items            | Duda                                                                                                              |
| -------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar/src/modules/unified_knowledge_engine.rs`                                                   | 15               | El archivo es CLAVE (HybridRAG vive acá) — los 15 items son API surface interna no usada; podar items, no archivo |
| `byebut-lab/src/{omniscient_tester,predictive_debugger}.rs`                                              | ~16              | byebut-lab es sandbox de experimentos — definir si el lab es producto o attic                                     |
| `rust-sidecar/src/modules/console_alert_system.rs`                                                       | 6                | Alertas de consola — probablemente superseded por ObservabilityAgent/Alertmanager                                 |
| `rust-sidecar/src/modules/media_generation/image_generator.rs`                                           | 6                | Generación de imágenes — feature incompleta o planeada                                                            |
| `rust-sidecar/src/autonomous/tool_composition.rs`                                                        | 7                | Composición de tools para agentes — infra del swarm, evaluar wiring                                               |
| `rust-dev-core-gateway/src/{cache/prefetch,debt/file_watcher,dispatcher/build_watcher,inspector/mod}.rs` | ~8 (dead_island) | Piezas del gateway dev-core — alguna puede ser hot-path no detectado                                              |

## Duplicados estructurales (el problema "dos verdades")

**1.059 nombres pub existen en >1 crate.** Los más graves (en 5-6 crates):
`health_check`, `get_all_metrics`, `RiskLevel`, `ValidationResult`, `predict`,
`ServiceRegistry`, `ServiceBridge`, `get_service_url`, `call_service`,
`ServiceBridgeError`, `TaskStatus`.

→ Esto es la duplicación monolito `rust-sidecar` vs crates que la auditoría
ya sospechaba, ahora cuantificada. No es "código muerto" — es **deuda de
diseño**: la misma abstracción reimplementada 6 veces diverge.
Recomendación: NO podar — consolidar vía `rust-shared-modules` (que ya existe
para eso) en una migración dedicada, no en esta limpieza.

### VERIFICADO 2026-11-18 (lectura de fuentes)

- **`knowledge/{part1,final_part1,runtime_new,temp_runtime_memory}.rs`** → PRUNE **EJECUTADO** (2026-11-18, `git rm`).
  `knowledge/mod.rs` lo documenta literalmente: _"TRUNCATED patch drafts of
  runtime_memory.rs (unclosed delimiters) — intentionally not declared"_.
  También eliminados los scripts residuo del mismo parche:
  `fix_runtime_memory.py`, `modify_runtime_memory.awk`, `patch_runtime_memory.py`.
  `knowledge/` quedó solo con módulos canónicos + `mod.rs`.
- **Generators (`git_hook`, `cicd_generator`, `docker_generator`,
  `logging_generator`)** → NO son deuda: son el pipeline de generación de
  ByeBut Studio (Dockerfile, GitHub Actions, git pre-push, logging/metrics
  para apps generadas). Veredicto corregido: **WIRE_IT → Studio/generatorEngine**.
  `code_clone_army.rs` ya los referencia en comentarios ("No existe" — el
  wiring quedó a medias).
- **`co2_tracker.rs` (rust-sidecar-core)** → YA está wired:
  `api/co2.rs` expone `/api/v1/co2/{calculate-savings,track,validate-credit,
batch-process,esg-metrics,/{org}/report}` y `batch_process` devuelve
  `BatchEsgResult` que INCLUYE `EsgAuditCertificate` + `merkle_root`.
  Los certificados ESG ya fluyen E2E. Pendiente menor: `Co2PolicyEngine`
  (budget→CurfewAgent) y endpoint GET de certificado por ID.
- **`swarm_integration.rs` (rust-sidecar-core)** → dead island REAL:
  declarado en lib.rs:41, cero referencias. Implementa `TraceSink` para
  Supabase (decision traces multi-tenant). Deps `swarm-harness`+`sqlx` ya
  están en Cargo.toml → wireable directo al flujo de decisiones del swarm.
- **`sentinel_security.rs` (byebut-lab)** → byebut-lab es lib de
  experimentos (0 entry_wired). Conectarlo requiere decidir si sus
  capacidades (vuln scanning, dependency audit, secret detection) se
  promueven a un sidecar o quedan en el lab.

## SemanticReviewAgent (2026-11-18)

Nuevo subagente en `rust-autonomous-sidecar` que hace la review semántica
que antes hacía un humano leyendo fuentes: para cada archivo en los buckets
muertos del orphan-analysis, lee el header y clasifica por INTENCIÓN en
`prune_deprecated | prune_fragment | prune_blocked | wire_learning |
wire_impact | wire_security | wire_studio | wire_devtools |
wire_observability | verify_wasm | keep_test | needs_review`.

- Archivo: `rust-autonomous-sidecar/src/subagents/semantic_review_agent.rs`
- Registro: `subagents/mod.rs` (mod + orchestrator)
- Output: `reports/semantic-review-latest.json`
- Uso: `POST :8084/api/v1/subagents/execute {"agent_name":"SemanticReviewAgent"}`
  (parámetros: `report`, `max_files`)
- `cargo check -p rust-autonomous-sidecar` ✓ — requiere rebuild+restart de :8084 para activarse

## Recomendación de ejecución (oleadas seguras)

1. **Oleada 0 — verificar build**: `cargo check --workspace` baseline antes de tocar nada.
2. **Oleada 1 — undeclared (85 items, ~8 archivos)**: borrar archivos de
   `knowledge/*` fragmentos + `system_architecture`/`realtime_intelligence` +
   `heatmap.rs` (tras verificar wasm). Son los más seguros: ni siquiera compilan.
3. **Oleada 2 — dead_island (40 items, ~11 archivos)**: borrar archivos-isla
   (`git_hook`, `cicd_generator`, etc.) tras `cargo check` por crate.
4. **Oleada 3 — curfew_engine (1.260 líneas)**: borrar archivo completo —
   está DEPRECATED por el propio equipo.
5. **Oleada 4 — unreachable items (642)**: podar items individuales SOLO en
   archivos vivos, con `cargo check` por crate. Empezar por rust-sidecar-core
   y los crates chicos (menos riesgo), dejar rust-sidecar para el final.
6. **NO tocar**: `crate_internal` (4.791), `module_internal` (2.711),
   `cross_crate` (1.203), `test_only` (80), `entry_wired` (1.432) — están wired.
7. **WIRE_IT**: los 8 archivos de la tabla — eso es FEATURES apagadas, no deuda.
   Cada uno es una misión de conexión concreta para el swarm.

## Estado del gate

`rust_dead_items_real` = 767 quedó fijado como baseline en
`scripts/wiring-contract/baseline.json`. Cualquier oleada de poda que salga
bien debe terminar con `npm run wiring:baseline` para bajar el techo.

## Corrección post-verificación manual (2026-11-18, sesión WIRE_IT)

- `chat_interface.rs` — veredicto `prune_deprecated` CORREGIDO a **vivo**: `ChatInterface` se instancia en `main.rs:637`, se inyecta como `app_data` y lo usan 7+ handlers de `api/agent.rs` (montado vía `agent_routes()`). FALSO POSITIVO del reviewer.
- `curfew_engine.rs` — `prune_deprecated` CONFIRMADO y **ejecutado**: cero imports de `modules::curfew_engine::` (el `CurfewEngine` vivo es `wellness_engine::CurfewEngine`); `wellness_engine` define sus propios tipos compat, no re-exporta. Removido `pub mod` + archivo (`git rm`). `cargo check -p byebut-sidecar --lib` OK.
- `prune_blocked` (block.rs, validator_onboarding.rs) — CONSERVADOS: gate legal de lanzamiento, no son deuda.
- `prune_fragment` (4 knowledge/*) — YA eliminados en sesión anterior.

## Re-review needs_review (2026-11-18, verificación de referencias real)

| Archivo                                               | Veredicto final         | Evidencia                                                                      |
| ----------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| rust-dev-core-gateway/src/cache/prefetch.rs           | `stub_phase1` conservar | CachePrefetcher BICC, 0 usos — placeholder documentado (11 líneas)             |
| rust-dev-core-gateway/src/debt/file_watcher.rs        | `stub_phase1` conservar | DebtFileWatcher notify, 0 usos — placeholder documentado                       |
| rust-dev-core-gateway/src/dispatcher/build_watcher.rs | `stub_phase1` conservar | BuildWatcher CHRONOS, 0 usos — placeholder documentado                         |
| rust-prediction-sidecar/src/api/repo.rs               | `wired`                 | API repo context del predictor, montada en /api/v1/predictions/repo            |
| rust-autonomous-sidecar/src/realtime_intelligence.rs  | `dead_undeclared`       | 983 líneas reales, SIN `mod` declaration → no compila, código atrapado         |
| rust-autonomous-sidecar/src/system_architecture.rs    | `dead_undeclared`       | 554 líneas reales, SIN `mod` declaration → no compila                          |
| rust-media-sidecar/src/service_bridge_example.rs      | `dead_undeclared`       | Ejemplo sin `mod` declaration → no compila (candidato a mover a examples/)     |
| byebut-lab/src/quantum_performance_optimizer.rs       | `keep`                  | Declarado en byebut-lab lib.rs — crate experimental por diseño                 |
| rust-autonomous-sidecar/src/cache.rs                  | `wired`                 | RedisCache usado por subagents/mod.rs:61,674,875 (orchestrator cache)          |
| rust-shared-modules/src/nexus/agent_coordinator.rs    | `keep_api`              | nexus/mod.rs lo declara; shared-modules = API pública de library               |
| rust-sidecar-core/src/modules/crypto_envelope.rs      | `keep_api`              | `pub use` en lib.rs:47 — API pública de sidecar-core (ZK envelope Blind Relay) |
| rust-sidecar/src/autonomous/tool_composition.rs       | `unwired_module`        | Declarado en autonomous/mod.rs pero 0 usos de ToolComposition → wire o attic   |
| rust-sidecar/src/modules/unified_knowledge_engine.rs  | `wired`                 | API knowledge_synthesizer + bins + shared-modules knowledge                    |
| rust-sidecar/src/swarm/orchestrator.rs                | `wired`                 | crate::swarm::SwarmOrchestrator usado por api/mirror.rs y más                  |

## Resolución needs_review (2026-11-18, post-fix)

- `realtime_intelligence.rs` → **RESCATADO**: eras borrador generado con 37 variantes duplicadas en EventType (serde derive explotaba). Dedup + wire a event_hub (SeverityLogProcessor) → compilado y consumiendo eventos agent.* en vivo.
- `system_architecture.rs` → **RESCATADO**: 7 duplicados en ArchitectureStyle/QualityAttribute. Dedup + `all_patterns()` + API `/api/v1/architecture/patterns` en :8084 → compilado y sirviendo registry real.
- `service_bridge_example.rs` → **RESCATADO**: ejemplo simulado → bridge REAL media→autonomous (orchestrate + health deps con pings reales). Fix dotenvy en media-sidecar.
- `tool_composition.rs` → **WIRED**: executor registry real + API `/api/v1/autonomous-tools` con 3 tools vivas (cohesion/ab_tests/knowledge_graph). Ejecución simulada eliminada — sin executor = error.
- Resto (wired/keep_api/keep/stub_phase1) → sin acción, veredicto confirmado.

## Cierre generators→Studio + poda de slop (2026-11-18, segunda pasada)

- Generadores Rust (`cicd`/`docker`/`logging`/`git-hook`) → **CONSUMIDOR REAL**: Express `server/routes/studio.ts` expone `POST /api/v1/studio/generators/{docker,cicd,logging,git-hook/install,git-hook/uninstall}` (requireAdmin, merge de defaults, proxy a :8080 con `x-sidecar-key` server-side). Frontend `StudioPanel.tsx` sección "Activos DevOps": botones post-generación que llaman los 5 endpoints vía proxy Next `/api/v1/studio/[...path]` → Express → Rust. Verificado: ruta registrada (401 sin auth), Rust genera output real (docker-compose + workflow github).
- `realtime_intelligence.rs` 945→153 líneas: podado bloque `User events` (~790 variantes UserShare* generadas, cero usos — solo SystemMetric/ApplicationError/SystemStartup referenciados).
- `system_architecture.rs` 552→286 líneas: podado run `Self*` de ArchitectureStyle (~216 variantes buzzword) y cola `*Leadership` de QualityAttribute (~50 variantes marketing). Quedan estilos/atributos reales; único patrón seedeado (microservices) intacto, API `/patterns` verificada post-rebuild.

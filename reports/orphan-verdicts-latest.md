# Orphan Verdicts — análisis semántico de items Rust muertos

> 2026-11-29 · Basado en `reports/orphan-analysis-latest.json` (11.866 items clasificados, audit 2026-11-28)
> cruzado con `reports/semantic-review-latest.json` (44 archivos revisados por SemanticReviewAgent,
> 2026-11-28) y verificación manual contra disco.
>
> De los items potencialmente muertos, solo **638 son deuda real**
> (614 unreachable + 13 dead_island + 11 dead_undeclared_module — esta última es un solo archivo:
> `heatmap.rs`). Bajó de 767 (2026-11-18): las oleadas de poda/wiring ejecutadas esos días
> (curfew_engine, knowledge fragments, rescue de módulos trapped) ya están dentro del audit nuevo.
> El resto (~11.228) está wired: crate_internal 5.254, module_internal 2.972,
> entry_wired 1.647, cross_crate 1.278, test_only 77.

## Veredictos por bucket (top archivos del audit nuevo)

### WIRE_IT — capacidad real que merece conectarse

| Archivo                                                        | Items          | Veredicto y por qué                                                                                                                                                                                                                                           |
| -------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar/src/modules/debugger.rs`                         | 17 unreachable | `wire_devtools` (SemanticReview). Suite "Quantum Debugging" (breakpoints, watches, memory profiling, deadlock detection) — dev-tools, alineado con wedge DIANA/SPARK. SIN CAMBIOS vs 2026-11-18.                                                              |
| `rust-sidecar/src/modules/unified_knowledge_engine.rs`         | 15 unreachable | `needs_review` del reviewer pero **YA RESUELTO**: archivo clave (HybridRAG vive acá) — los items son API surface interna no usada; veredicto manual: podar items, NO el archivo. Wired.                                                                       |
| `byebut-lab/src/sentinel_security.rs`                          | 15-26          | `wire_security`. Fusión Security Sentry + DLP + secret detection + incident response. byebut-lab es lib experimental (0 entry_wired): conectar requiere decidir si se promueve a sidecar o queda en el lab. SIN CAMBIOS.                                      |
| `rust-sidecar-core/src/modules/co2_tracker.rs`                 | 11 unreachable | `wire_impact` — **YA RESUELTO 2026-11-18**: `api/co2.rs` expone `/api/v1/co2/*` E2E con `EsgAuditCertificate` + merkle_root. Los items unreachable son API interna no consumida; pendiente menor: `Co2PolicyEngine` y GET certificado por ID.                 |
| `rust-sidecar/src/modules/blockchain/block.rs`                 | 9 unreachable  | `prune_blocked` — estructura de bloques L1; el token/L1 está `blocked` por launch gate. CONSERVADO: gate legal, no deuda.                                                                                                                                     |
| `rust-sidecar/src/modules/multi_agent_capture.rs`              | 9 unreachable  | `wire_learning` — captura conversaciones/decisiones de TODOS los agentes SWARM+Autonomous para el Neural Learning Bridge. **Sigue siendo la pieza que cerraría el loop de learning abierto.** SIN CAMBIOS.                                                    |
| `rust-sidecar/src/autonomous/continuous_learning.rs`           | 7 unreachable  | `wire_learning` — track accuracy de predicciones + healing success + lessons. SIN CAMBIOS.                                                                                                                                                                    |
| `rust-sidecar/src/modules/meta_learning_engine.rs`             | 7 unreachable  | `wire_learning` — fusión de 4 sistemas de learning; la pieza meta-aprendiz. SIN CAMBIOS.                                                                                                                                                                      |
| `rust-sidecar/src/modules/console_alert_system.rs`             | 6 unreachable  | `wire_learning` según reviewer; evaluación manual previa: probablemente superseded por ObservabilityAgent/Alertmanager — mantener como EVALUAR hasta decidir.                                                                                                 |
| `rust-sidecar/src/modules/media_generation/image_generator.rs` | 6 unreachable  | `wire_studio` según reviewer — pipeline de generación de imágenes, candidata al Neural Media Studio (rust-media-sidecar :8083). EVALUAR: ¿feature incompleta o ya cubierta por BSRE?                                                                          |
| `rust-sidecar-core/src/swarm_integration.rs`                   | —              | `wire_observability` → **YA WIRED**: `api/swarm_gate.rs` lo consume (`get_harness`, `get_sink`, `before_dispatch_hook`, `set_tenant_autonomy`). Por eso salió de dead_island en el audit nuevo. TraceSink Supabase multi-tenant operativo vía API swarm-gate. |

### PRUNE — código muerto declarado o superado

| Archivo / bucket                                                                    | Items         | Veredicto                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rust-sidecar/src/heatmap.rs` (dead_undeclared_module)                              | 11            | `verify_wasm` — el header dice "compiled to WebAssembly (wasm-pack)" y usa `wasm_bindgen`, pero el archivo NO está declarado como `mod` en rust-sidecar → no compila en el crate actual. **Decisión pendiente**: mover a un crate/target wasm o borrar. Es el ÚNICO dead_undeclared_module que queda. |
| `rust-sidecar/src/modules/blockchain/block.rs` + `validator_onboarding.rs`          | 14            | `prune_blocked` — gate legal de lanzamiento, CONSERVADOS a propósito.                                                                                                                                                                                                                                 |
| `rust-shared-modules/src/proptest_utils.rs` (dead_island)                           | 8             | `keep_test` — utils de proptest para tests del crate shared; dead_island por ser pub sin refs externas pero con uso test-only interno.                                                                                                                                                                |
| `rust-sidecar/src/agent_interface/chat_interface.rs`                                | 5 unreachable | **FALSO POSITIVO confirmado**: `prune_deprecated` del reviewer es incorrecto — `ChatInterface` se instancia en `main.rs` y lo usan 7+ handlers de `api/agent.rs`. Los 5 items son métodos de sesión no llamados externamente (superficie de API). VERIFICADO en disco 2026-11-18, sigue vivo.         |
| `rust-sidecar/src/modules/curfew_engine.rs`                                         | —             | YA PODADO (2026-11-18, `git rm`). NO aparece en el audit nuevo → la poda funcionó. `Cargo.toml`/`lib.rs` limpios.                                                                                                                                                                                     |
| `rust-sidecar/src/knowledge/{part1,final_part1,runtime_new,temp_runtime_memory}.rs` | —             | YA PODADOS (2026-11-18). Eran drafts truncados nunca declarados como mod.                                                                                                                                                                                                                             |
| `rust-autonomous-sidecar/src/{realtime_intelligence,system_architecture}.rs`        | —             | YA RESCATADOS (2026-11-18): dedup de variantes generadas + wired a event_hub y API `/api/v1/architecture/patterns` en :8084. Los archivos existen en `rust-autonomous-sidecar/src/` (el audit los clasifica por refs, no como dead_undeclared).                                                       |
| `rust-media-sidecar/src/service_bridge_example.rs`                                  | —             | YA RESCATADO (2026-11-18): ejemplo → bridge REAL media→autonomous.                                                                                                                                                                                                                                    |
| `rust-sidecar/src/autonomous/tool_composition.rs`                                   | 8 entry_wired | YA WIRED (2026-11-18): executor registry + API `/api/v1/autonomous-tools` con 3 tools vivas. En el audit nuevo sus items figuran como `entry_wired` — confirmado wired.                                                                                                                               |
| Generadores `git_hook/cicd_generator/docker_generator/logging_generator`            | —             | YA CONSUMIDOS: Express `server/routes/studio.ts` → `POST /api/v1/studio/generators/*` (requireAdmin) → Rust :8080; frontend StudioPanel los llama. Veredicto 2026-11-18: WIRE_IT→Studio **ejecutado**. Ya no son dead_island.                                                                         |

### needs_review del SemanticReviewAgent — estado real (todos ya resueltos)

El reviewer regenerado hoy (2026-11-28) volvió a marcar 15 archivos como `needs_review`, pero son los MISMOS 15 que la revisión manual del 2026-11-18 ya resolvió — el reviewer es heurístico por header y no conoce las resoluciones. Estado real verificado:

| Archivo                                                                                              | Veredicto manual (vigente)                                                 |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `rust-dev-core-gateway/src/cache/prefetch.rs`, `debt/file_watcher.rs`, `dispatcher/build_watcher.rs` | `stub_phase1` — placeholders documentados (BICC/notify/CHRONOS), conservar |
| `rust-prediction-sidecar/src/api/repo.rs`                                                            | `wired` — API repo context montada en `/api/v1/predictions/repo`           |
| `rust-autonomous-sidecar/src/realtime_intelligence.rs`, `system_architecture.rs`                     | rescatados + podados (945→153 y 552→286 líneas)                            |
| `rust-media-sidecar/src/service_bridge_example.rs`                                                   | rescatado → bridge real                                                    |
| `byebut-lab/src/quantum_performance_optimizer.rs`                                                    | `keep` — crate experimental por diseño                                     |
| `rust-autonomous-sidecar/src/cache.rs`                                                               | `wired` — RedisCache usado por orchestrator                                |
| `rust-shared-modules/src/nexus/agent_coordinator.rs`                                                 | `keep_api` — API pública de library                                        |
| `rust-sidecar-core/src/modules/crypto_envelope.rs`                                                   | `keep_api` — `pub use` en lib.rs (ZK envelope Blind Relay)                 |
| `rust-sidecar/src/autonomous/tool_composition.rs`                                                    | `wired` — `/api/v1/autonomous-tools`                                       |
| `rust-sidecar/src/modules/unified_knowledge_engine.rs`                                               | `wired` — knowledge_synthesizer + bins + shared-modules                    |
| `rust-sidecar/src/swarm/orchestrator.rs`                                                             | `wired` — usado por `api/mirror.rs` y más                                  |
| `rust-sidecar/src/modules/curfew_engine.rs`                                                          | YA ELIMINADO                                                               |

## Duplicados estructurales

**1.127 nombres pub existen en >1 crate** (eran 1.059 el 2026-11-18 — la duplicación CRECIÓ).
Los más graves (5-6 crates): `health_check`, `get_all_metrics`, `analyze`, `as_str`,
`RiskLevel`, `ValidationResult`.

→ Deuda de diseño, NO código muerto: la misma abstracción reimplementada N veces diverge.
Recomendación sin cambios: consolidar vía `rust-shared-modules` en migración dedicada,
no en limpieza de huérfanos.

## Recomendación de ejecución (actualizada)

1. **`heatmap.rs` (11 items, único dead_undeclared_module)**: decidir wasm crate vs borrar.
   Es el único archivo que literalmente no compila.
2. **dead_island residual (13 items)**: `proptest_utils` (keep_test), `inspector/mod` +
   `llm/mod` de rust-shared-modules (API pública de library — keep_api salvo decisión),
   `api/repo.rs` de prediction-sidecar (wired según revisión manual — verificar bucket).
3. **unreachable 614 items**: podar items individuales SOLO en archivos vivos, con
   `cargo check` por crate. Empezar por rust-sidecar-core (18) y crates chicos; rust-sidecar
   concentra 438 — dejar para el final. Antes de podar cada archivo WIRE_IT, ejecutar su
   misión de conexión: debugger→devtools, multi_agent_capture→learning bridge,
   sentinel_security→decidir lab vs sidecar, console_alert_system→verificar superseded.
4. **NO tocar**: crate_internal/module_internal/cross_crate/test_only/entry_wired (~11.2K) — wired.
5. **swarm_integration.rs**: RESUELTO — wired vía `api/swarm_gate.rs` (verificado 2026-11-29).

## Estado del gate

El baseline `rust_dead_items_real` de `scripts/wiring-contract/baseline.json` quedó en 767
(2026-11-18). Con el audit nuevo la deuda real es **638** — correr `npm run wiring:baseline`
para bajar el techo una vez verificados los 638 (incluye los 11 de heatmap solo si se decide
borrar; si va a crate wasm, restan 627).

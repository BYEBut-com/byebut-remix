# ORPHAN CODE RECOVERY — 2026-11-11

> Auditoría y rescate de código huérfano: archivos que existían en disco pero no
> estaban declarados, montados ni compilados. Todo lo viable fue wireado;
> lo no viable quedó documentado abajo.

## Contexto

- `cargo clean` liberó **~64 GB** en `target/` (disco estaba 100% lleno).
- `cargo check -p byebut-sidecar`: los módulos recuperados **compilan**.
  Los únicos errores restantes están en `api/blockchain_esg.rs`, archivo
  nuevo de trabajo concurrente (no tocado por esta recuperación).

## Lo que volvió a la vida

### rust-sidecar — módulos declarados en `modules/mod.rs`

| Módulo                 | Estado                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `ab_testing`           | A/B testing coordination (distinto de `ab_testing_engine`)                                            |
| `autonomous_mode`      | Operación 100% local, zero egress                                                                     |
| `curfew_engine`        | DEPRECATED → usar `wellness_engine`                                                                   |
| `event_sourcing`       | Event log inmutable / audit trail                                                                     |
| `habit_tracker`        | DEPRECATED → usar `wellness_engine`                                                                   |
| `hybrid_rag_promlines` | Structs residuales de prompts HybridRAG                                                               |
| `local_ai`             | DEPRECATED → usar `intelligence_engine` (child-safety classifier)                                     |
| `marketing_agent`      | Agente de marketing en redes sociales (941 líneas)                                                    |
| `orchestrator`         | User Flow Orchestrator (landing→signup→onboarding→dashboard)                                          |
| `physics_simulation`   | Core de simulación molecular/cuántica — **reparado**: ~570 líneas de métodos estaban fuera del `impl` |
| `rule_engine`          | DEPRECATED → usar `intelligence_engine` (AST evaluator + DPI)                                         |
| `smart_cache`          | Capa de cache TTL centralizada                                                                        |
| `webhook_system`       | Dispatcher de webhooks centralizado                                                                   |

### rust-sidecar — árboles top-level en `lib.rs`

- `collaboration/` — MultiUserCollaborationManager (sesiones, mensajes, tasks)
- `headless/` — CLI de generación de apps para CI/CD (`--headless`)
- `public_agent/` — Agente autónomo multi-modelo sin auth
- `visualization/` — KnowledgeGraphVisualizer

### rust-sidecar — API montada en `main.rs` + `api/mod.rs`

| Scope                    | Ruta                   | Auth                                                 |
| ------------------------ | ---------------------- | ---------------------------------------------------- |
| `collaboration_routes()` | `/collaboration/*`     | Data con manager (requiere LLM client)               |
| `dialogue_routes()`      | `/internal/dialogue/*` | Data Option — "Advanced systems not enabled" sin LLM |
| `public_agent_routes()`  | `/public-agent/*`      | Sin auth (público por diseño)                        |
| `visualization_routes()` | `/visualization/*`     | Data con visualizer                                  |

Estados creados en `main.rs`: `UnifiedKnowledgeBase` compartida,
`KnowledgeBridge` + `UnifiedOrchestrator` + `MetaOrchestrator` (biological
defense) + `DialogueManager` (solo si hay `llm_client`),
`MultiUserCollaborationManager`, `KnowledgeGraphVisualizer`,
`PublicAutonomousAgent`.

**NO montado**: `api/energy_discovery.rs` — referencia
`crate::modules::energy_discovery` que no existe (reemplazado por
`energy_discovery_v2`, ya montado).

### rust-sidecar — sub-módulos declarados

- `autonomous/`: `autonomous_learning` (990 líneas, self-evolving),
  `compilation_watcher` (cargo check watcher)
- `code_evolution/`: `auto_optimizer` (optimización AI-level)
- `extraordinary/`: `quantum_architecture` (generador de arquitectura cuántica)
- `websocket/`: `auth` (DeviceClaims JWT)
- `knowledge/`: `part1.rs`, `final_part1.rs`, `runtime_new.rs`,
  `temp_runtime_memory.rs` — **NO declarados**: son drafts truncados de
  `runtime_memory.rs` (delimitadores sin cerrar). Quedan en disco.
- `modules/blockchain/`: `generated_code.rs`, `p2p_network_new.rs` —
  **NO declarados**: templates de codegen incompletos (tipos sin importar).
- `modules/fusion/`: 6 stubs declarados (`arg,bvg,epq,evm,iaf,ufe` engines).
  Los 4 stubs que duplicaban engines reales (`cag,bnf,dqg,qsp`) NO se
  declararon — los engines reales de `rust-shared-modules` ahora se
  re-exportan todos (antes solo 4 de 7).

### rust-shared-modules

- `marketing/`: `email_connector` + `youtube_connector` declarados y
  re-exportados (faltaban; LinkedIn/Instagram/X ya estaban).

## Reparaciones necesarias para compilar

- `physics_simulation.rs`: bloque `impl PhysicsSimulationCore` faltante
  (~570 líneas de métodos huérfanos).
- `auto_optimizer.rs`: string con comillas sin escapar, `SidecarError::io`
  → `Io`, `external_service` → `Other`, `HashMap<String, Vec<_>>` →
  `HashMap<String, _>`, derives `PartialOrd/Ord`, campo `learning_rate`.
- `autonomous_learning.rs`: `log::` → `tracing::`, `std::time::sleep` →
  `tokio::time::sleep`, `rand::random::<usize>` → `<u64>`, chrono
  `Duration` vs `std::time::Duration`, borrows (`gap.domain`,
  `associative_network.entry`), `adjust_meta_learning` → `_parameters`.
- `quantum_architecture.rs`: derive `PartialOrd/Ord` en `ComplexityLevel`,
  clone de `component_type`.
- `public_agent/mod.rs`: `SidecarError::external_service` → `Other`,
  método `generate_professional_solution_general` implementado (faltaba,
  era llamado por `solve_problem`).
- `headless/`: `serde_json::from_str` con tipo, borrows de `app_id`/`template`.
- `compilation_watcher.rs`: clone de `file_path` antes de moverlo al evento.
- `api/dialogue.rs`: imports rotos → `interactive::DialogueManager`,
  `integration::biological_defense::MetaOrchestrator`,
  `knowledge::UnifiedKnowledgeBase`.

## TypeScript (server/)

- `loader.ts`: montados `/eco-points` y `/content-generation` con
  `extractJWT + authenticateUser` (no tenían auth propia).
- `content-generation.ts`: `return` faltante en respuestas 200/500
  (TS7030).
- `runMigrations.ts`: **NO montado** — endpoint temporal que ejecuta SQL
  crudo; self-describe como "should be removed".

## Lo que quedó fuera (no viable / intencional)

- `api/energy_discovery.rs` — engine v1 inexistente.
- `knowledge/` patch drafts (4 archivos truncados).
- `blockchain/generated_code.rs`, `p2p_network_new.rs` — templates
  incompletos.
- `rust-sidecar/crates/swarm-harness` — duplicado de
  `rust-sidecar-core/crates/swarm-harness` (el dep apunta al de core).
- `rust-sidecar/contracts-sdk` — crate suelto sin referencias.
- `rust-device-agent` — crate Rust separado (existe también `device-agent/`
  en Python; no es miembro del workspace).
- `rust-media-sidecar/src/modules/.disabled/` — media engine apagado
  intencionalmente (20 archivos).
- `sdk/` (`@byebut/sdk`) — paquete npm fuera de workspaces, sin imports.
- `generated_apps/{calcpro,parental_control_lite}` — apps standalone.
- `api/blockchain_esg.rs` — WIP de sesión concurrente; sus ~37 errores
  son de ese trabajo en curso, no de esta recuperación.

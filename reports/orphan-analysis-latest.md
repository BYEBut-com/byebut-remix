# Orphan Analysis — items Rust "huérfanos" clasificados

> 2026-11-28T22:50:48.762Z · método: token-index reachability — nombre referenciado en cualquier .rs del workspace

## Buckets

| Bucket                 | Items | Significado                                               | Acción                                    |
| ---------------------- | ----- | --------------------------------------------------------- | ----------------------------------------- |
| entry_wired            | 1647  | citado en main/lib                                        | nada — conectado                          |
| crate_internal         | 5254  | usado por módulos hermanos                                | **falso positivo del audit** — está wired |
| test_only              | 77    | solo tests lo usan                                        | mantener (cobertura) o evaluar            |
| cross_crate            | 1278  | otro crate lo usa                                         | mantener — API compartida                 |
| module_internal        | 2972  | usado solo dentro de su propio archivo (módulo vivo)      | **falso positivo** — está wired           |
| dead_island            | 13    | archivo declarado pero ningún item tiene refs externas    | **borrar archivo entero**                 |
| dead_undeclared_module | 11    | archivo no declarado como mod                             | **borrar archivo entero**                 |
| unreachable            | 614   | declarado, módulo vivo, pero el item no se usa ni adentro | candidato real a poda                     |

Total clasificados: **11866**

## Por crate

| Crate                                    | wired | interno | test | cross | mod-internal | dead-island | undeclared | unreachable |
| ---------------------------------------- | ----- | ------- | ---- | ----- | ------------ | ----------- | ---------- | ----------- |
| rust-sidecar                             | 978   | 3694    | 70   | 382   | 1917         | 0           | 11         | 438         |
| rust-sidecar-core                        | 49    | 102     | 0    | 376   | 95           | 0           | 0          | 18          |
| rust-autonomous-sidecar                  | 242   | 330     | 7    | 91    | 329          | 0           | 0          | 66          |
| rust-media-sidecar                       | 53    | 9       | 0    | 17    | 19           | 0           | 0          | 2           |
| rust-prediction-sidecar                  | 56    | 279     | 0    | 195   | 177          | 1           | 0          | 7           |
| rust-game-dev-sidecar                    | 21    | 126     | 0    | 13    | 124          | 0           | 0          | 2           |
| rust-dev-core-gateway                    | 15    | 35      | 0    | 14    | 23           | 2           | 0          | 3           |
| rust-shared-modules                      | 176   | 602     | 0    | 135   | 142          | 10          | 0          | 35          |
| rust-patent-forge                        | 42    | 52      | 0    | 6     | 25           | 0           | 0          | 3           |
| byebut-lab                               | 0     | 25      | 0    | 49    | 121          | 0           | 0          | 40          |
| generated_apps/landing_generator/backend | 15    | 0       | 0    | 0     | 0            | 0           | 0          | 0           |

## Top archivos por bucket (unreachable = poda priorizada)

### unreachable (614 items)

- `rust-sidecar/src/modules/debugger.rs` — 17 items
- `rust-sidecar/src/modules/unified_knowledge_engine.rs` — 15 items
- `byebut-lab/src/sentinel_security.rs` — 15 items
- `rust-sidecar-core/src/modules/co2_tracker.rs` — 11 items
- `rust-sidecar/src/modules/blockchain/block.rs` — 9 items
- `rust-sidecar/src/modules/multi_agent_capture.rs` — 9 items
- `byebut-lab/src/omniscient_tester.rs` — 9 items
- `rust-sidecar/src/autonomous/continuous_learning.rs` — 7 items
- `rust-sidecar/src/modules/meta_learning_engine.rs` — 7 items
- `byebut-lab/src/predictive_debugger.rs` — 7 items

### dead_island (13 items)

- `rust-shared-modules/src/proptest_utils.rs` — 8 items
- `rust-dev-core-gateway/src/inspector/mod.rs` — 2 items
- `rust-shared-modules/src/llm/mod.rs` — 2 items
- `rust-prediction-sidecar/src/api/repo.rs` — 1 items

### module_internal (2972 items)

- `rust-sidecar/src/api/agent.rs` — 63 items
- `rust-sidecar/src/api/biological_healing.rs` — 46 items
- `rust-sidecar/src/api/dashboard.rs` — 45 items
- `rust-sidecar/src/modules/landing_generator_v2.rs` — 44 items
- `rust-sidecar-core/src/modules/co2_tracker.rs` — 39 items
- `rust-prediction-sidecar/src/api/predictions.rs` — 35 items
- `rust-game-dev-sidecar/src/modules/casino/games/slots.rs` — 32 items
- `rust-sidecar/src/api/quantum_swarm.rs` — 30 items
- `rust-sidecar/src/api/neural_media.rs` — 28 items
- `rust-sidecar/src/modules/blockchain/rpc_server.rs` — 27 items

### cross_crate (1278 items)

- `rust-sidecar/src/modules/unified_prediction_engine.rs` — 47 items
- `rust-prediction-sidecar/src/prediction_modules/neural_learning_types.rs` — 37 items
- `rust-sidecar-core/src/modules/system_bridge.rs` — 36 items
- `rust-prediction-sidecar/src/prediction_modules/imperial_intelligence_engine.rs` — 29 items
- `rust-sidecar-core/src/modules/co2_tracker.rs` — 27 items
- `rust-sidecar-core/src/modules/intelligence_engine.rs` — 27 items
- `rust-sidecar/src/modules/system_bridge.rs` — 24 items
- `rust-sidecar-core/src/modules/auth.rs` — 23 items
- `rust-sidecar-core/src/modules/nuclear_security_integration.rs` — 23 items
- `rust-prediction-sidecar/src/prediction_modules/unified_engine.rs` — 23 items

### test_only (77 items)

- `rust-sidecar/src/modules/biological/bacterial_module.rs` — 8 items
- `rust-sidecar/src/modules/cohesion_bridge.rs` — 7 items
- `rust-sidecar/src/modules/drp_orchestrator.rs` — 7 items
- `rust-sidecar/src/modules/wellness_engine.rs` — 7 items
- `rust-sidecar/src/autonomous/tech_radar.rs` — 6 items
- `rust-sidecar/src/modules/plugin_marketplace.rs` — 3 items
- `rust-sidecar/src/modules/unified_knowledge_engine.rs` — 3 items
- `rust-sidecar/src/optimization/load_testing.rs` — 3 items
- `rust-sidecar/src/swarm/agents/learning_agent.rs` — 3 items
- `rust-autonomous-sidecar/src/services/prediction_bridge.rs` — 3 items

### crate_internal (5254 items)

- `rust-sidecar/src/modules/meta_orchestrator.rs` — 57 items
- `rust-sidecar/src/modules/unified_knowledge_engine.rs` — 43 items
- `rust-sidecar/src/modules/unified_prediction_engine.rs` — 43 items
- `rust-shared-modules/src/learning/battery.rs` — 37 items
- `rust-sidecar/src/modules/blockchain/state_db.rs` — 34 items
- `rust-sidecar/src/modules/neural_learning_types.rs` — 28 items
- `rust-sidecar/src/modules/uruguay_digital_legislative_protocol.rs` — 28 items
- `rust-sidecar/src/modules/strategic_risk_orchestrator.rs` — 27 items
- `rust-sidecar/src/modules/quantum_speculative_engine.rs` — 26 items
- `rust-sidecar/src/modules/blockchain/launch_config.rs` — 26 items

### entry_wired (1647 items)

- `rust-sidecar/src/modules/meta_orchestrator.rs` — 19 items
- `rust-media-sidecar/src/main.rs` — 19 items
- `rust-autonomous-sidecar/src/subagents/predictions.rs` — 18 items
- `rust-sidecar/src/modules/unified_prediction_engine.rs` — 16 items
- `generated_apps/landing_generator/backend/src/main.rs` — 15 items
- `rust-sidecar/src/modules/blockchain/consensus_engine.rs` — 14 items
- `rust-autonomous-sidecar/src/subagents/evolution/mod.rs` — 13 items
- `rust-sidecar/src/modules/meta_learning_engine.rs` — 12 items
- `rust-sidecar/src/modules/blockchain/rpc_server.rs` — 12 items
- `rust-sidecar/src/modules/unified_knowledge_engine.rs` — 10 items

## Duplicados entre crates: 1127 nombres en >1 crate

- `health_check` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-shared-modules
- `get_all_metrics` → rust-sidecar, rust-autonomous-sidecar, rust-media-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-shared-modules
- `RiskLevel` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, byebut-lab
- `analyze` → rust-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-shared-modules, rust-patent-forge
- `as_str` → rust-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-shared-modules
- `ValidationResult` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-shared-modules
- `get_metrics` → rust-sidecar, rust-autonomous-sidecar, rust-media-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar
- `status` → rust-sidecar, rust-sidecar-core, rust-prediction-sidecar, rust-dev-core-gateway, rust-shared-modules
- `predict` → rust-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-shared-modules, byebut-lab
- `from_env` → rust-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-dev-core-gateway, rust-shared-modules
- `ServiceRegistry` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar
- `get_service_url` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar
- `ServiceBridge` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar
- `call_service` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar
- `ServiceBridgeError` → rust-sidecar, rust-sidecar-core, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar

_Detalle completo en `reports/orphan-analysis-latest.json`._

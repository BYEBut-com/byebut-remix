# Swarm Harness — runtime de los agentes propios

Kiro = agentes que **escriben código**.  
Swarm Rust + Device Agent Python = agentes que **mueven el producto**.

Mismo contrato, dos superficies.

| Concepto       | Kiro                              | Swarm / Device Agent                                                         |
| -------------- | --------------------------------- | ---------------------------------------------------------------------------- |
| Contract       | `.kiro/trace/contracts/ACTIVE.md` | `PolicyEnvelope` por tenant+agent                                            |
| Sensor         | hooks PreToolUse                  | `run_sensors` en el dispatch                                                 |
| Gate           | exit 2 bloquea el tool            | `GateDecision::Block`                                                        |
| Trace          | `trace/decisions`                 | `TraceSink` / swarm_state.enc                                                |
| Deviation loop | max 3 + reviewer                  | max 3 + `Correction` (Drop / RevertLearning / RejectEnvelope / StopAskHuman) |
| Bench          | `bench.py`                        | `cargo test` invariantes                                                     |

Default autonomía familias: **Shadow**. Full es opt-in informado.

Instalación y cableado: `INTEGRATION.md`.
Crate: `crates/swarm-harness`.

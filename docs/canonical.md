# Canonical Training Datasets — ByeBut
**Created**: 2026-11-06 (Ola 2.5 of `reports/FLOW_INCONSISTENCY_AUDIT_2026-11-06.md`)
**Last verified against disk**: 2026-11-11 (post-restore `c5314b60` de `rust-sidecar/` — los facts que digan "rust-sidecar eliminado" están OBSOLETOS, ver §Rules)
**Purpose**: Single source of truth for all datasets used to train/fine-tune ByeBut agents and the `byebut-mistral` Ollama model.
## Layout
| Dir               | Files                                          | Domain                                                                                                                                               | Records |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `cross_agent/`    | `cross_agent_learning_dataset.jsonl`           | Cross-agent task→expected_output (legal, ESG, etc.)                                                                                                  | 34      |
| `cross_agent/`    | `cross_agent_learning_emerging_markets.jsonl`  | Emerging markets analysis                                                                                                                            | 12      |
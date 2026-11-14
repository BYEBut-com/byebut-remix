# Canonical Training Datasets — ByeBut

**Created**: 2026-11-06 (Ola 2.5 of `reports/FLOW_INCONSISTENCY_AUDIT_2026-11-06.md`)
**Last verified against disk**: 2026-11-11 (post-restore `c5314b60` de `rust-sidecar/` — los facts que digan "rust-sidecar eliminado" están OBSOLETOS, ver §Rules)
**Purpose**: Single source of truth for all datasets used to train/fine-tune ByeBut agents and the `byebut-mistral` Ollama model.

## Layout

| Dir               | Files                                          | Domain                                                                                                                                                                                                                    | Records |
| ----------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `cross_agent/`    | `cross_agent_learning_dataset.jsonl`           | Cross-agent task→expected_output (legal, ESG, etc.)                                                                                                                                                                       | 34      |
| `cross_agent/`    | `cross_agent_learning_emerging_markets.jsonl`  | Emerging markets / vertical pain points                                                                                                                                                                                   | 34      |
| `cross_agent/`    | `repo_facts_subagents.jsonl`                   | Repo facts SFT (subagentes, registry, training paths)                                                                                                                                                                     | 4       |
| `prompts/`        | `ultra_maestro_rust_excellence.jsonl`          | Rust code excellence prompts (context.sidecar="rust-sidecar" — existe de nuevo)                                                                                                                                           | 11      |
| `prompts/`        | `ultra_master_ide_dashboards_ux.jsonl`         | IDE/dashboard/UX design prompts                                                                                                                                                                                           | 11      |
| `prompts/`        | `chuven_end2end_master.jsonl`                  | Prompt maestro end-to-end para completar apps (caso Chuvén)                                                                                                                                                               | 3       |
| `research/`       | `construction_ai_training_dataset.jsonl`       | Construction AI job records                                                                                                                                                                                               | 10      |
| `research/`       | `esg_research_context.jsonl`                   | ESG standards/certifiers context                                                                                                                                                                                          | 10      |
| `research/`       | `esg_unified_dataset.jsonl`                    | ESG certification task→output                                                                                                                                                                                             | 27      |
| `research/`       | `monetization_research_context.jsonl`          | Monetization market context (legal-tech India etc.)                                                                                                                                                                       | 8       |
| `research/`       | `monetization_certifications_industries.jsonl` | Monetización existente, garantías, certificados ESG, industrias evaluadas/no                                                                                                                                              | 10      |
| `research/`       | `disruptive_innovations_50.jsonl`              | Las 50 innovaciones disruptivas (A1-E10) con assets del repo                                                                                                                                                              | 50      |
| `codebase/`       | `codebase_facts.jsonl`                         | Repo facts SFT (workspace, ports, pipeline, rules) — ⚠️ records 001-003 parcialmente obsoletos (dicen rust-sidecar eliminado; restaurado 2026-11-11)                                                                      | 18      |
| `codebase/`       | `capability_inventory_2026_11.jsonl`           | Inventario completo post-restore: frontend, ~175 routes, sidecars, blockchain, gaps, esg-onchain                                                                                                                          | 19      |
| `operations/`     | `agent_operations.jsonl`                       | How-tos operativos: endpoints, engines, research/LLM pipeline, self-training                                                                                                                                              | 25      |
| `operations/`     | `sidecar_runtime_map.jsonl`                    | Mapa runtime: puertos, APIs por sidecar, dataset reload, auth stack, deploy                                                                                                                                               | 14      |
| `pricing/`        | `pricing_calculations.jsonl`                   | Fórmulas SSOT: corporate tiers, ROI, calculatePerformanceBill, ESG share                                                                                                                                                  | 6       |
| `fusion/`         | `fusion_calculations.jsonl`                    | Lógica matemática de DPG, CAG, CO2 loss y motores de fusión                                                                                                                                                               | 4       |
| `self_generated/` | `self_training.jsonl`                          | Ejemplos SFT auto-generados por agentes (append-only, validados)                                                                                                                                                          | 26      |
| `self_generated/` | `math2corpus.jsonl`                            | Corpus matemático ES/EN para retrieval de fusion engines                                                                                                                                                                  | 636     |
| `self_generated/` | `research_learnings.jsonl`                     | Conocimiento destilado por el research endpoint (knowledge flywheel)                                                                                                                                                      | 11      |
| `self_generated/` | `prediction_feedback.jsonl`                    | Ground truth predicción→outcome real (POST /predictions/feedback, dedup por prediction_id)                                                                                                                                | 0       |
| `self_generated/` | `battery_regulated.jsonl`                      | Regulator: research web automático para dominios bajo mínimo (battery_regulator.rs, source "automated", conf 0.4)                                                                                                         | 0       |
| `self_generated/` | `battery_inbox.jsonl`                          | Ingesta genérica vía POST /api/v1/battery/record — incluye hook de subagentes (agent executions → domain "agent:<name>", source "agent:<name>", dedup por task_id)                                                        | 0       |
| `self_generated/` | `github_repos.jsonl`                           | Top repos públicos por vertical (scripts/github_harvest.py → POST /battery/record, file "github_repos", source "github_harvest", domain = watchlist, dedup_key domain:repo). Solo metadata + extracto README — sin código | 1       |

**Total canonical**: 21 files / 972 records (conteo verificado por líneas JSON 2026-11-11; curated 297 + `self_generated/` 675).

## NOT included here (by design)

- `ai_predictor/byebut_training_data.jsonl` + `landing_phase2_training_data.jsonl` — predictor-local datasets. `ai_predictor/src/main.rs` ya NO los lee (usa `CanonicalDataset::load_repo`); quedan como legacy/artifacts locales.
- `ai_predictor/byebut_canonical_merged.jsonl` — artefacto regenerable vía `scripts/build_training_dataset.sh` (gitignored).
- `.harness/trace/sessions/*.jsonl` — session telemetry, not training data.
- `.nervio/events.jsonl` — agent event logs.
- `docs/training/` — **deleted 2026-11-06**; was byte-identical duplicates (verified via md5) of `research/esg_*` files.

## Schema note

Schemas are heterogeneous (legacy accumulation):

- Instruction format: `{"task_id","domain","input":{"query","context"},"expected_output":{...}}` — preferred for SFT.
- Context records: `{"domain","context":{...}}` — RAG/reference material, not direct SFT.
- Job records: `{"job_id","customer_id",...}` — domain data (construction).

When building the fine-tune set, filter to instruction-format records or convert context records into instruction pairs.

`CanonicalDataset::load` indexa solo registros con `input.query` + `expected_output` (SFT) y knowledge records `{pain_point, solution, capability_byebut}`. Los job records (construction) no son recuperables como ejemplos.

## Usage

```bash
# Merge canonical sets into a single JSONL (artefacto, no fuente de verdad):
./scripts/build_training_dataset.sh   # → ai_predictor/byebut_canonical_merged.jsonl

# La inferencia NO necesita rebuild: CanonicalDataset::load_repo lee este
# directorio en cada arranque/reload del sidecar.
```

## Self-training loops (actualizado 2026-11-12)

**Knowledge battery** (`rust-shared-modules/src/learning/battery.rs`, expuesta vía `rust-prediction-sidecar` :8087): recorder compartido `BatteryRecorder` (SFT + dedup por query/`dedup_key` + anti-`[SIMULATED]`) y medidor `BatteryStats`. Endpoints: `GET /api/v1/battery/stats` (totales, por dominio/source/archivo, growth 24h), `POST /api/v1/battery/record` (ingesta genérica HTTP para cualquier sidecar/agente) y `GET /api/v1/battery/quality` (quality gate 2026-11-13: cruza records contra ground truth verificado — `verified_ratio`, `fine_tune_eligible` con confidence >= 0.7, por dominio), `GET /api/v1/battery/export?min_confidence=` (subset fine-tune-ready en NDJSON) y `GET /api/v1/battery/finetune-progress?target=` ({eligible, target, pct} — pct >= 1.0 = masa crítica). El battery regulator loguea el progreso a fine-tune en cada ciclo. Override de raíz: `BYEBUT_CANONICAL_DIR`.

Vías de crecimiento del dataset, todas append-only en `self_generated/`:

1. `self_training.jsonl` — `rust-autonomous-sidecar` vía `POST /api/v1/subagents/dataset/examples` (`subagents/self_training.rs`). Rechaza outputs con `"simulated": true` o `[SIMULATED]`; recarga el dataset en memoria inmediatamente.
2. `research_learnings.jsonl` — knowledge flywheel del prediction engine: `interpretation::record_learning` (ahora delega en `BatteryRecorder`) escribe tras `POST /api/v1/predictions/research/query` en `mode=llm` (confidence 0.55, `source: "automated"`, dedup por query). **Desde 2026-11-12** el fast-path determinista (default, sin LLM) también aprende con `domain: "research:fast_digest"`, confidence 0.4. Desactivable con `learn=false`.
3. `prediction_feedback.jsonl` — **nuevo 2026-11-12**: `POST /api/v1/predictions/feedback` destila cada outcome real (predicted vs actual) como ejemplo SFT con `confidence: 0.8`, `source: "feedback"`, dedup por `prediction_id` (primer outcome gana).
4. `battery_inbox.jsonl` — **nuevo 2026-11-12**: ingesta genérica vía `POST /api/v1/battery/record` {query, output, domain?, confidence?, source?, file?, dedup_key?, metadata?} — cualquier productor puede enchufarse por HTTP. **Desde 2026-11-13**: `SubagentOrchestrator.execute_for_agent` llama `subagents/battery_hook.rs::maybe_record` tras CADA ejecución exitosa — los ~30 agentes alimentan el dataset automáticamente (fire-and-forget POST a :8087, salta fallos/simulados, output cap 8K chars, `BYEBUT_BATTERY_AGENT_HOOK=off` desactiva).
5. `battery_regulated.jsonl` — **nuevo 2026-11-12**: battery regulator (`prediction_modules/battery_regulator.rs`) — scheduler en main.rs cada `BYEBUT_BATTERY_INTERVAL_SECS` (default 6h) + `POST /api/v1/battery/balance` on-demand. Detecta dominios de la watchlist bajo `BYEBUT_BATTERY_MIN_DOMAIN` (default 3) records y corre `WebResearchClient` fast-path (sin LLM) grabando con `domain` = dominio objetivo. Watchlist default: 10 verticales ByeBut; override `BYEBUT_BATTERY_DOMAINS` (`dominio=keywords;...`). Off: `BYEBUT_BATTERY_REGULATOR=off`.
6. `math2corpus.jsonl` — corpus matemático generado por fusion engines (commit `6eb7109f`), curado offline.
7. `self_training.jsonl` también recibe ingesta del oráculo de entrenamiento: `scripts/training_oracle.py` + `GET/POST :8084 /api/v1/training/{gap-analysis,generate-questions}` (ver `docs/TRAINING_LOOP.md`).

No editar los archivos de `self_generated/` a mano salvo curación explícita.

## Rules

1. **No simulated outputs**: never add examples generated by agents marked `[SIMULATED]` (los structs de `subagents/testing.rs` no están registrados; el `TestExecutionAgent` registrado es real — `test_execution_agent.rs`).
2. New datasets go directly into the matching subdirectory — do not create new root-level or `docs/training/` JSONLs.
3. This directory is tracked in git (exception to the `.agents/` ignore rule).
4. `rust-sidecar/` fue eliminado el 2026-11-08 y **RESTAURADO COMPLETO el 2026-11-11** (commit `c5314b60`, miembro del workspace, `cargo check` pasa). Los records que digan "eliminado"/"no existe" son obsoletos — el estado vigente está en `docs/CAPABILITY_INVENTORY_2026-11-11.md` y AGENTS.md §0.3.

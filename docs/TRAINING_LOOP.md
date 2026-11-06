# Training Loop — ByeBut Agents & byebut-mistral

**Created**: 2026-11-06 (Ola 3.11)
**Prerequisito**: Ola 1.4 completada — los agentes `[SIMULATED]` ya están etiquetados y **no deben alimentar el dataset**.

## Pipeline

```
.agents/training/canonical/**/*.jsonl   (fuente única de verdad)
        │
        ▼  scripts/build_training_dataset.sh
ai_predictor/byebut_canonical_merged.jsonl
        │
        ▼  ollama create (Modelfile)
byebut-mistral:latest  →  http://localhost:11434
        │
        ▼  rust-sidecar OllamaClient / ai_predictor
Inferencia local en producción
```

## Pasos

```bash
# 1. Mergear datasets canónicos
./scripts/build_training_dataset.sh

# 2. Asegurar Ollama corriendo y modelo base presente
ollama serve &
ollama pull mistral:7b-instruct-q4_K_M   # solo si no existe

# 3. Crear/actualizar el modelo fine-tuneado
#    (ajustar ai_predictor/Modelfile si el dataset cambió de nombre)
ollama create byebut-mistral -f ai_predictor/Modelfile

# 4. Verificar
curl -s http://localhost:11434/api/generate \
  -d '{"model":"byebut-mistral","prompt":"Explicá el Unified Prediction Engine","stream":false}'
```

## Reglas (heredadas de MANIFEST.md + política NO ESPECULACIÓN)

1. **Nunca** incluir outputs de agentes marcados `[SIMULATED]` (`subagents/predictions.rs`, `subagents/testing.rs` en rust-autonomous-sidecar).
2. Datasets nuevos van a `.agents/training/canonical/<dominio>/` — no crear JSONL sueltos en raíz ni en `docs/training/`.
3. `ai_predictor/*.jsonl` quedan locales al predictor (path relativo en `main.rs`); si se mueven, actualizar el código.
4. Schemas heterogéneos: para SFT filtrar formato `{"task_id","input","expected_output"}`; los registros `{"domain","context"}` son material de referencia/RAG.

## RAG en inferencia (vía CPU-friendly, 2026-11-06)

`rust-shared-modules::llm::canonical_rag` indexa el dataset canónico en memoria
(143 ejemplos recuperables: 81 SFT + 62 knowledge records) y expone
`OllamaClient::generate_with_rag(dataset, query, k, max_tokens)` que inyecta
los `k` ejemplos más relevantes como few-shot + `BYEBUT_SYSTEM_PROMPT`.

```rust
use rust_shared_modules::llm::{CanonicalDataset, OllamaClient, OllamaConfig};

let dataset = CanonicalDataset::load(".agents/training/canonical")?;
let client = OllamaClient::new(OllamaConfig::default());
let answer = client
    .generate_with_rag(&dataset, "¿Qué capability cubre el pain point de farmers sin digitalizar?", 3, 512)
    .await?;
```

Esto es **domain adaptation por contexto**, no fine-tuning de pesos.
El path de peso real (QLoRA/unsloth) requiere GPU y queda como trabajo separado.

## Consumo por agentes (wiring 2026-11-06)

`rust-autonomous-sidecar` ya consume el dataset canónico en inferencia:

- `subagents/predictions.rs` — los 7 agentes del panel (CodeAnalysisAgent + 6 RAG: Insights, Technology, Predictions, Workflow, Creativity, Market) usan `OllamaClient::generate_with_rag` sobre un `CanonicalDataset` cacheado en `RwLock<Arc<..>>`.
- `subagents/debt_tracker.rs` — `llm_remediation_brief` (opt-in `llm_summary: true`) usa el mismo dataset.
- Recarga en caliente: `POST /api/v1/subagents/reload-dataset` y tarea periódica `spawn_dataset_refresher()` en `main.rs` (fingerprint de mtimes, intervalo `DATASET_REFRESH_SECS`, default 600s). `GET /api/v1/subagents/dataset` reporta examples + self_generated + fingerprint; `/health` incluye `dataset_examples`.
- **Self-training**: `POST /api/v1/subagents/dataset/examples` ({query, output, domain?, source_agent?}) valida y persiste ejemplos SFT en `.agents/training/canonical/self_generated/self_training.jsonl` (rechaza `simulated`/`[SIMULATED]`, mínimo 10 chars), recarga el dataset y devuelve el nuevo total. `GET .../dataset/examples?limit=N` lista los últimos. Proxy Express: `/api/v1/autonomous-rust/dataset*` en `server/routes/autonomous-rust.ts`.
- **Auto-ingesta**: `PredictionValidationAgent` persiste automáticamente los resultados verificados de `validate_predictors` (estados `ALREADY_VALIDATED`/`CHANGES_NEEDED`, nunca FAILED por I/O) como ejemplos SFT `domain: repo:predictor_validation`, con dedup por query (`self_training::existing_queries`). Opt-out: `parameters.feed_dataset=false`. El response incluye `dataset_examples_ingested`.
- `TestExecutionAgent` registrado = `test_execution_agent.rs` (OMNI-TEST + ejecución real de tests con `target_path`). `testing::UnitTestAgent` también es real pero no registrado; el resto de `testing.rs` sigue `[SIMULATED]` y no registrado.
- **Async agent tasks** (2026-11-06): `POST /api/v1/subagents/tasks` (o `/engine/{engine}/tasks`) devuelve `202` + `task_id` al instante; `GET /api/v1/subagents/tasks/{id}` consulta estado (`running|completed|failed` + `response`); `GET .../tasks` lista los últimos 50. Registro en memoria (`AsyncTaskRecord`, máx 256, efímero ante reinicio) — pensado para agentes LLM de ~4min en CPU. Alias `/api/v1/autonomous/tasks*`.
- **Model tiering** (2026-11-06): los agentes RAG eligen modelo por tarea — `parameters.model` explícito, `parameters.fast:true`/`speed:"fast"` → `BYEBUT_FAST_MODEL` (default `qwen2.5:1.5b-instruct`, ~25s vs ~224s medido), resto → `BYEBUT_LLM_MODEL` (default `byebut-mistral:latest`). El modelo usado se reporta en `result.model`.
- **Dependency health**: `GET /api/health/dependencies` sondea Ollama (`OLLAMA_URL`), sidecars media/prediction/dev-gateway (`*_SIDECAR_URL`/`DEV_GATEWAY_URL`, timeouts 1.5s) y reporta dataset + agentes registrados.

## Estado conocido

- Dataset canónico actual: 11 archivos / ~217 ejemplos curados + `self_generated/` append-only (`MANIFEST.md`); `CanonicalDataset::load_repo` indexa ~249 (SFT + knowledge + chunks de docs + self-generated).
- Nuevo dir `operations/agent_operations.jsonl`: 18 how-tos operativos (engine endpoints, ChronosAgent params, self-training contract, dataset API, panel agents, TestExecutionAgent, health, schemas) — conocimiento destilado por LLM para los agentes.
- Modelo existente: `byebut-mistral:latest` (4.4 GB, Mistral 7B Q4_K_M + SYSTEM prompt de dominio en `ai_predictor/Modelfile`).
- El fine-tune periódico queda cubierto por la recarga en caliente del dataset + `build_training_dataset.sh` para regenerar `byebut_canonical_merged.jsonl`. El self-training loop ya permite que los agentes aporten ejemplos validados (`self_generated/`). Pendiente separado: fine-tune de pesos (QLoRA, requiere GPU) y curación automática de qué outputs de agentes son lo bastante confiables para auto-ingestarse (hoy la ingesta es explícita vía endpoint).

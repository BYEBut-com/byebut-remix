# Training Loop — ByeBut Agents & byebut-mistral

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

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
- **Knowledge flywheel (fix 2026-11-11)**: `record_learning` ahora escribe formato SFT canónico (`task_id`/`domain`/`input.query`/`expected_output`) con dedup por query — antes escribía `{prompt,response}` que `CanonicalDataset` descartaba silenciosamente. Los 3 registros legacy en `research_learnings.jsonl` se rescatan vía Schema 3 en `canonical_rag.rs`.
- **Prediction learning persistente**: `PredictionLearningEngine` (compartido por `/learning/*` y el orchestrator vía `with_shared_systems`) ahora persiste cada `PredictionExecutionRecord` en `.agents/state/prediction_execution_records.jsonl` (gitignored) y lo replaya al arranque — las métricas de accuracy y los unknown-unknowns sobreviven restarts.
- **Feedback escalar**: `POST :8087 /api/v1/predictions/learning/feedback-scalar` acepta {prediction_id?, domain?, predicted_value, actual_value, confidence_pct?, was_successful} y mapea al record canónico (el escalar se replica en impact/cost/time). `GET .../learning/unknown-unknowns` expone las anomalías. Express `training-feedback-loops.ts` ya apunta a estos endpoints reales.
- **Training loop API (:8084)**: `GET /api/v1/training/metrics` (dataset + agentes + fingerprint), `POST /api/v1/training/train-agent` (ejecuta el agente real vía orchestrator), `GET /api/v1/training/gap-analysis` (cobertura por dominio + unknown-unknowns priorizados), `POST /api/v1/training/generate-questions` ({limit, use_llm} → preguntas de entrenamiento priorizadas).
- **Oráculo de entrenamiento**: `scripts/training_oracle.py ask|ingest|status` — genera preguntas desde los gaps, el oráculo (humano/LLM/agente) responde en `answers.jsonl`, y `ingest` las postea a `dataset/examples`. Artefactos en `.agents/training/oracle/` (gitignored).
- `TestExecutionAgent` registrado = `test_execution_agent.rs` (OMNI-TEST + ejecución real de tests con `target_path`). `testing::UnitTestAgent` también es real pero no registrado; el resto de `testing.rs` sigue `[SIMULATED]` y no registrado.
- **Async agent tasks** (2026-11-06): `POST /api/v1/subagents/tasks` (o `/engine/{engine}/tasks`) devuelve `202` + `task_id` al instante; `GET /api/v1/subagents/tasks/{id}` consulta estado (`running|completed|failed` + `response`); `GET .../tasks` lista los últimos 50. Registro en memoria (`AsyncTaskRecord`, máx 256, efímero ante reinicio) — pensado para agentes LLM de ~4min en CPU. Alias `/api/v1/autonomous/tasks*`.
- **SSE task stream** (2026-11-06): `GET /api/v1/subagents/tasks/{id}/stream` emite `event: task` + JSON cada ~1.5s hasta estado terminal (~15min cap). Proxy Express dedicado con pipe crudo en `server/routes/autonomous-rust.ts` (`/tasks/:taskId/stream`). Hook frontend `landing-next/src/hooks/useAgentTasks.ts` (`submitTask`, `submitEngineTask`, `useAgentTasks`) usa EventSource con fallback a polling 3s.
- **Model tiering** (2026-11-06): los agentes RAG eligen modelo por tarea — `parameters.model` explícito, `parameters.fast:true`/`speed:"fast"` → `BYEBUT_FAST_MODEL` (default `qwen2.5:1.5b-instruct`, ~25s vs ~224s medido), resto → `BYEBUT_LLM_MODEL` (default `byebut-mistral:latest`). El modelo usado se reporta en `result.model`.
- **Dependency health**: `GET /api/health/dependencies` sondea Ollama (`OLLAMA_URL`), sidecars media/prediction/dev-gateway (`*_SIDECAR_URL`/`DEV_GATEWAY_URL`, timeouts 1.5s) y reporta dataset + agentes registrados.
- **Semantic RAG híbrido** (2026-11-06): `generate_with_rag_semantic` en `ollama.rs` — embeddings `nomic-embed-text` (`BYEBUT_EMBED_MODEL`) vía `/api/embed` + keyword, score `0.65·coseno + 0.35·keyword`. Índice global en `canonical_rag.rs` (268 vectores, rebuild en background tras cada `reload_canonical_dataset`, throttle 120s en fallos). Opt-out: `RAG_SEMANTIC=0`. Reporta `result.semantic_rag`.
- **Redis Streams** (2026-11-06, VERIFICADO; corregido 2026-11-15): `publish_agent_event` en `main.rs` hace XADD fire-and-forget a `byebut:agent_events` en cada ejecución (timeout 5s, solo si `REDIS_URL`). **OJO**: el `.env` actual apunta a `REDIS_URL=redis://:***@127.0.0.1:6379` (Redis real con password — el 6379 del Docker proxy ya no está colgado); el fallback local sin password sigue en `C:\Users\byebu\redis-local\` puerto **6380** (`scripts/redis-local/start-redis.bat`). Desde 2026-11-15 el publish pasa por `rust_shared_modules::events` (campos +`source`/`payload`) y hay consumer XREAD + stats en `GET /api/v1/subagents/events`. Verificado: `XRANGE byebut:agent_events` muestra `agent.completed` con task_id/agent_name/success/ms; cache `agent:result:*` también activo (TTL 5min). **Bug real corregido**: el puerto 6379 falso (Docker proxy sin RESP) colgaba `RedisCache::get` 27min — connect/GET ahora tienen timeout 2s.
- **External LLM provider** (2026-11-06): `rust-shared-modules::llm::external::ExternalLlmClient` — cualquier endpoint OpenAI-compatible (`EXTERNAL_LLM_URL`, `EXTERNAL_LLM_API_KEY`, `EXTERNAL_LLM_MODEL`). Opt-in por task (`parameters.provider="external"`) o global (`BYEBUT_LLM_PROVIDER=external`). Usa el mismo RAG canónico (keyword retrieve) + `BYEBUT_SYSTEM_PROMPT`; errores se reportan sin fallback silencioso. Cuando haya acceso a modelos más potentes, solo hacen falta las env vars — el wiring ya está.
- **Circuit breaker** (2026-11-06): `server/routes/autonomous-rust.ts` — 3 fallos consecutivos (red/5xx) abre el circuito por upstream 30s → `503 CIRCUIT_OPEN` rápido en vez de colgar requests.

## Peso Cero — Adaptive Memory (2026-11-28)

Fine-tuning **sin GPU y sin tocar pesos**: la battery deja de ser insumo
pasivo de un fine-tune futuro y pasa a ser memoria activa que se sirve en
inference time. 4 loops que comparten el mismo dataset:

```
gap-analysis (:8084)          battery verified (:8087)
      │                              │
      ▼                              ▼
curriculum (auto-preguntas)   Adaptive Memory (cache semántico)
      │                        sirve respuestas en ~ms sin LLM
      ▼                              ▲
fast model responde ──► battery ◄────┘
      │
      ▼ (opt-in)
Duo Engine verifica → confidence 0.8
```

1. **Adaptive Memory** (`rust-shared-modules/src/llm/adaptive_memory.rs`):
   subset elegible de `self_generated/*.jsonl` (output string, dominio no
   selfplay, repo local, `legitimacy_check` OK, confidence ≥
   `BYEBUT_AM_MIN_CONFIDENCE` default 0.7) indexado por embeddings
   (`nomic-embed-text`, vectores persistentes en
   `.agents/data/adaptive_memory_vectors.sqlite`, rebuild incremental por
   fingerprint de archivos). En `generate_with_rag_semantic_for`, si el
   coseno query↔record ≥ `BYEBUT_AM_THRESHOLD` (default 0.90) el modo
   `live` sirve la respuesta almacenada **sin llamar al LLM**.
   - `BYEBUT_AM_MODE`: `shadow` (default, solo loguea hits hipotéticos en
     `.agents/data/adaptive_memory/usage.jsonl`), `live`, `off`.
   - Status: `GET :8087/api/v1/battery/adaptive-memory`.
   - Auto-destilación post-LLM: `BYEBUT_AM_DISTILL=on` re-ingesta la
     respuesta del cache-miss al battery con confidence 0.5 (tier honesto
     `adaptive_memory_distill`); allowlist `BYEBUT_AM_DISTILL_CALLERS`.
2. **Auto-curriculum** (`rust-autonomous-sidecar/src/training/curriculum.rs`):
   scheduler cada `BYEBUT_CURRICULUM_INTERVAL_SECS` (default 6h, primer
   ciclo tras 300s). `gap_analysis` → `generate_questions` (sin LLM) →
   fast model (`BYEBUT_FAST_MODEL`) responde con RAG → POST
   `/api/v1/battery/record` en `curriculum_learnings.jsonl` con
   confidence 0.6 (`curriculum:auto`) — alimenta few-shot pero NO es
   eligible para AM ni fine-tune. `BYEBUT_CURRICULUM_DUO_TOP=N` deriva las
   primeras N preguntas al Duo Engine: si converge con verdict `approve`
   entran con confidence 0.8 (`curriculum:duo-verified`). Estado en
   `.agents/data/curriculum/state.json`. `BYEBUT_CURRICULUM=off` apaga.
3. **Export de graduación**: `GET :8087/api/v1/battery/export/sft?format=
chatml&exclude_selfplay=1&min_confidence=0.7` — el flag
   `exclude_selfplay` saca las ~226K métricas selfplay del dataset SFT
   para que el LoRA real futuro no se contamine. Es el mismo dataset que
   alimenta AM/curriculum: cuando haya GPU, este export es el insumo.
4. **Fine-tune de pesos (pendiente, requiere GPU)**: sin cambios — QLoRA/
   unsloth sobre el export SFT cuando exista hardware o GPU rentada.

Regla de honestidad: AM solo sirve records `verified`/confidence ≥0.7;
las respuestas `curriculum:auto` (0.6) y `adaptive_memory_distill` (0.5)
nunca se promueven solas — la promoción a verified pasa por los
verificadores objetivos existentes (battery_verifier, Duo, fact-check).

## Estado conocido

- Dataset canónico actual: 14 archivos / 214 records JSONL (195 curated + 19 `self_generated/` append-only; ver `MANIFEST.md`). `CanonicalDataset::load_repo` indexa SFT + knowledge + chunks de docs + self-generated; el conteo exacto de ejemplos recuperables se reporta en `GET /api/v1/subagents/dataset`.
- **Repo namespacing (2026-11-19)**: cada record nuevo lleva `"repo"` top-level; `CanonicalDataset::load` y `interpretation::load_internal_context` solo indexan records del repo local (`BYEBUT_REPO` o `"byebut-remix"`; records sin `repo` = histórico ByeBut). `build_training_dataset.sh`/`merge_canonical_dataset.ps1` mergean vía `scripts/canonical_repo_filter.mjs` — el dataset de fine-tune es por-repo. Ver MANIFEST.md §17 para el contrato completo.
- `operations/agent_operations.jsonl`: 19 how-tos operativos (engine endpoints, ChronosAgent params, self-training contract, dataset API, panel agents, TestExecutionAgent, health, schemas) — conocimiento destilado por LLM para los agentes.
- Modelo existente: `byebut-mistral:latest` (4.4 GB, Mistral 7B Q4_K_M + SYSTEM prompt de dominio en `ai_predictor/Modelfile`).
- El fine-tune periódico queda cubierto por la recarga en caliente del dataset + `build_training_dataset.sh` para regenerar `byebut_canonical_merged.jsonl`. El self-training loop ya permite que los agentes aporten ejemplos validados (`self_generated/`). Pendiente separado: fine-tune de pesos (QLoRA, requiere GPU) y curación automática de qué outputs de agentes son lo bastante confiables para auto-ingestarse (hoy la ingesta es explícita vía endpoint).

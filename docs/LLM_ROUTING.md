# LLM_ROUTING — Quién usa qué modelo, dónde y por qué (verificado 2026-11-22)

> Auditoría de consumo LLM en el monorepo. Precedencia: código > este doc.
> Regla práctica: **todo backend Rust comparte UN solo cliente**
> (`rust-shared-modules/src/llm/ollama.rs` → re-exportado como
> `crate::modules::ollama_client` en los sidecars). El endpoint se decide
> por env, no por código:

```
BYEBUT_OLLAMA_URL  >  OLLAMA_URL  >  default http://127.0.0.1:11434
BYEBUT_OLLAMA_TIMEOUT_SECS (default 120s)
```

## 1. Los dos backends

| Backend                                      | Qué es                                                                                                                                                                       | Modelos                                                                                                                                          | Extra                                                                                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `:11434` **Ollama crudo**                    | llama.cpp server de Ollama                                                                                                                                                   | blobs .gguf en `~/.ollama/models`                                                                                                                | Nada: sin cuota, sin billing, sin routing                                                                                                                                      |
| `:8092` **rust-llm-sidecar (ByeBut Fusion)** | API compatible-Ollama que sirve LOS MISMOS blobs .gguf vía `llama-server.exe` directo (cero copia) + runners LRU + auth/quota (`BYEBUT_LLM_API_KEY`) + logging por task_type | `byebut-mistral` (mistral:7b + system prompt canónico ByeBut), `mistral:7b`, `qwen2.5-coder:7b/14b`, `qwen2.5:1.5b-instruct`, `nomic-embed-text` | **Fusion**: orquestación main(frontier)+sidekick(barato), compactación de contexto, swap de modelo por rol/precio (`BYEBUT_FUSION_MAIN_MODEL`, `BYEBUT_FUSION_SIDEKICK_MODEL`) |

**Verdad incómoda**: :8092 no tiene pesos "superiores" — son los mismos
.gguf. La arquitectura superior es la **capa de orquestación**: system
prompt canónico (`byebut-mistral`), quota/billing, runners gestionados,
Fusion multi-modelo y telemetría por task_type. El modelo base sigue
siendo ~7B local en CPU.

## 2. Quién usa :11434 directo (default actual — `.env` no setea OLLAMA_URL)

| Consumidor                                                                                                                                                                                 | Modelo default                                                                                                                                                                    | Para qué                                      | ¿Debería ir a :8092?                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `CodeGenerationAgent` (autonomous :8084)                                                                                                                                                   | `BYEBUT_CODEGEN_MODEL` = `qwen2.5-coder:7b` (fallback idem, timeout 600s)                                                                                                         | Generar archivos completos de código          | **SÍ** — es el que reescribió casinoAudio.ts/avatars.tsx a ciegas el 2026-11-22. Por :8092 tendría quota + logging + Fusion |
| `DiffReviewAgent` (:8084)                                                                                                                                                                  | `BYEBUT_REVIEW_MODEL` = `qwen2.5-coder:7b`                                                                                                                                        | Review de diffs (VERDICT approve/changes)     | Sí — mismo modelo, pero con telemetría                                                                                      |
| `PlanningAgent` (:8084)                                                                                                                                                                    | `BYEBUT_PLANNING_MODEL` = `byebut-mistral:latest`                                                                                                                                 | Descomponer goals en steps                    | Ya usa el modelo ByeBut; solo cambia el endpoint                                                                            |
| `predictions.rs` / PanelRag (:8084)                                                                                                                                                        | `BYEBUT_LLM_MODEL` = `byebut-mistral:latest`; embeds `BYEBUT_EMBED_MODEL`                                                                                                         | RAG canónico + respuestas                     | Sí — :8092 sirve nomic-embed-text también                                                                                   |
| `context_agent.rs` (:8084)                                                                                                                                                                 | embed `BYEBUT_EMBED_MODEL`                                                                                                                                                        | Retrieval semántico                           | Sí                                                                                                                          |
| `context_broker`, `main.rs:2590`                                                                                                                                                           | varios                                                                                                                                                                            | Contexto/orquestación                         | Sí                                                                                                                          |
| `rust-game-dev-sidecar` (`modules/llm.rs`)                                                                                                                                                 | design→`BYEBUT_GAME_DEV_DESIGN_MODEL`=`byebut-mistral`; translate→`BYEBUT_GAME_DEV_TRANSLATE_MODEL`=`qwen2.5-coder:7b`; fast→`BYEBUT_GAME_DEV_FAST_MODEL`=`qwen2.5:1.5b-instruct` | GDD/design/translate de juegos + casino agent | **SÍ, prioridad alta** — hoy bypassea Fusion/billing llamando a byebut-mistral crudo                                        |
| `rust-prediction-sidecar` (interpretation, strategic, unified_engine)                                                                                                                      | varios                                                                                                                                                                            | Interpretación de predicciones                | Sí                                                                                                                          |
| `rust-patent-forge` (claims/llm, prior_art/embeddings)                                                                                                                                     | coder + embed                                                                                                                                                                     | Claims de patentes, prior art                 | Sí                                                                                                                          |
| `rust-sidecar` (unified_prediction_engine, presentation_agent, ollama_client, landing_copy_generator, voice_pipeline, local_llama, bins code_trainer/ai_predictor/architecture_innovation) | varios                                                                                                                                                                            | Motor principal :8080                         | Sí, por fases                                                                                                               |
| `ai_predictor/`, `generated_apps/code_clone_army`                                                                                                                                          | varios                                                                                                                                                                            | Predictor + código generado                   | Sí                                                                                                                          |
| **Express `server/`** (no usa el cliente Rust — fetch directo)                                                                                                                             | ver abajo                                                                                                                                                                         | —                                             | —                                                                                                                           |

## 3. Express :3002 — fetch directo a :11434 (NO pasa por el cliente Rust)

Estos ignoran `BYEBUT_OLLAMA_URL` porque pegan con `fetch` propio:

| Archivo                                | Env                                                     | Default                                                                                             | Uso                                      |
| -------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `server/routes/studio.ts:406`          | `OLLAMA_URL`, `STUDIO_LLM_MODEL`, `STUDIO_REPAIR_MODEL` | `qwen2.5-coder:7b`                                                                                  | Studio app-generator (generate + repair) |
| `server/services/promptInterpreter.ts` | `OLLAMA_URL`, `STUDIO_LLM_MODEL`                        | **`qwen2.5:1.5b-instruct`** ⚠️ drift: comparte el nombre de env con studio.ts pero default distinto | Blueprint JSON desde prompt              |
| `server/services/llmRepairLoop.ts`     | `OLLAMA_URL`, `STUDIO_REPAIR_MODEL`                     | `qwen2.5-coder:7b`                                                                                  | Reparar archivos generados por studio    |
| `server/services/surgeonAgent.ts`      | `OLLAMA_URL`, `SURGEON_MODEL`                           | `qwen2.5-coder:7b`                                                                                  | Cirugía de código                        |

**Ojo al drift**: `STUDIO_LLM_MODEL` tiene dos defaults distintos
(studio.ts → coder:7b, promptInterpreter.ts → 1.5b). Si se setea la env,
ambos la comparten y uno cambia de comportamiento.

## 4. Quién SÍ usa :8092 hoy

| Consumidor                                                      | Cómo                                                                                   |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `FusionDelegateAgent` (:8084)                                   | `BYEBUT_FUSION_URL` default `http://127.0.0.1:8092` — única vía a Fusion main+sidekick |
| `content-generation.ts`                                         | → prediction-sidecar `/api/v1/predictions/ollama-inference` con `byebut-mistral`       |
| `predictions-rust.ts` (comentario)                              | byebut-mistral para panel IDE post-task                                                |
| Cualquier cliente con `BYEBUT_OLLAMA_URL=http://127.0.0.1:8092` | :8092 es API-compatible `/api/generate`+`/api/tags` — drop-in                          |

## 5. Por qué qwen2.5-coder para código (y cuándo está justificado)

- Es el mejor modelo **code-specialist** del roster local. `byebut-mistral`
  es instruct-general (mistral:7b + prompt ByeBut) — mejor para chat/RAG/
  planning, peor para sintaxis de código.
- qwen2.5:1.5b-instruct = tier "fast" (~7s vs ~6min en CPU) para drafts.
- **El problema no es el modelo, es el uso**: CodeGenerationAgent lo usa
  para reescritura ciega de archivos existentes → destruyó casinoAudio.ts
  y avatars.tsx el 2026-11-22. El modelo chico no puede regenerar 600+
  líneas preservando APIs sin ver el original.

## 6. Recomendación de consolidación (sin tocar código)

1. **Setear `BYEBUT_OLLAMA_URL=http://127.0.0.1:8092`** en el entorno de los
   sidecars → TODO el cliente Rust compartido pasa por Fusion (quota,
   logging por task_type, runners LRU) sin recompilar. :8092 sirve los
   mismos modelos, es drop-in.
2. **Express necesita su propio paso**: studio/promptInterpreter/
   llmRepairLoop/surgeonAgent usan `OLLAMA_URL` — setear
   `OLLAMA_URL=http://127.0.0.1:8092` los migra también (mismo protocolo).
3. **Corregir el drift** `STUDIO_LLM_MODEL`: unificar default o separar
   envs (`STUDIO_BLUEPRINT_MODEL` vs `STUDIO_CODE_MODEL`).
4. **Regla de modelos** (documentada para agentes):
   - Código completo nuevo → `qwen2.5-coder:7b` (o 14b si hay GPU)
   - Edits sobre archivos existentes → NO codegen; PatchAgent (determinista)
   - Chat/RAG/planning/hosts → `byebut-mistral:latest`
   - Drafts rápidos → `qwen2.5:1.5b-instruct`
   - Embeddings → `nomic-embed-text`
5. **Autenticación**: si :8092 tiene `BYEBUT_LLM_API_KEY` habilitada, los
   clientes necesitan `Authorization: Bearer` — hoy el cliente compartido
   no la manda; verificar `auth_required` antes de migrar el env.

## 7. Cómo verificar en runtime

```sh
curl http://localhost:8092/api/v1/models   # roster servido por Fusion
curl http://localhost:11434/api/tags       # roster crudo Ollama
# Quién pegó a dónde: rust-llm-sidecar loguea llm_requests por task_type
# (api.rs record_task) — métricas en GET :8092/api/v1/metrics
```

---

## Addendum 2026-11-22 — Consolidación a :8092 + hardening de CodeGenerationAgent

**Verificado en vivo**: `rust-llm-sidecar` :8092 es drop-in compatible con el
protocolo Ollama (`/api/generate` probado con `qwen2.5:1.5b-instruct` → OK;
`/api/tags` y `/api/embed` existen en `api.rs`). `auth_required: false` hoy
(no hay `BYEBUT_LLM_API_KEYS` ni keys en store).

**Routing activado**: `.env` raíz ahora define
`BYEBUT_OLLAMA_URL=http://127.0.0.1:8092` y `OLLAMA_URL=http://127.0.0.1:8092`.
Los sidecars Rust leen `.env` vía dotenvy al arrancar → **requieren restart**
para tomar el routing. Express toma `OLLAMA_URL` igual. Los binarios que
hardcodean `:11434` quedan fuera (deuda conocida).

**CodeGenerationAgent hardened** (`code_generation_agent.rs` +
`codegen_verifier.rs`):

- **Context injection**: si un `allowed_file` con `mode=Overwrite` ya existe
  en disco, su contenido (hasta 48KB) se inyecta en el prompt con instrucción
  explícita de preservar exports/firmas/comportamiento. Antes el modelo
  reescribía a ciegas → incidente `casinoAudio.ts`/`avatars.tsx`.
- **Guardrail de tamaño**: Overwrite de archivo >64KB se rechaza con
  instrucción de usar PatchAgent (el modelo no puede reproducirlo entero).
- **Verificación de exports**: `verify_written_files_with_baseline` compara
  los exports públicos del contenido previo vs el nuevo (TS/JS `export`,
  Rust `pub`); si la reescritura eliminó API existente → error aunque
  compile. `MAX_PROMPT_BYTES` subió de 8KB a 64KB para alojar el contexto.
- Fix menor: `main.rs` borrow-after-move de `result.error` (bin no compilaba).

**Pendiente (Opción E continuación)**: benchmark comparativo de modelos,
canario por agente antes de declarar migración completa, y persistencia de
tasks background del swarm fuera de memoria.

### Addendum 2 — Persistencia de tasks + benchmark (2026-11-22)

- **Tasks async persistidas**: `main.rs` ahora guarda records completed/failed
  en `.agents/data/async_tasks.json` (cap 200, escritura atómica tmp+rename,
  restore al boot; `Running` huérfanas → `Failed` + `INTERRUPTED_BY_RESTART`).
  `AgentExecutionResponse.error_code` pasó de `Option<&'static str>` a
  `Option<String>` para poder deserializar. Verificado E2E: task
  ObservabilityAgent completó y el archivo se escribió.
- **Benchmark**: `scripts/llm_model_benchmark.py` — corre prompts fijos
  (code_patch / plan_json / rag_answer) contra los modelos vía :8092 y
  genera `reports/llm-benchmark-<ts>.json`. Smoke test OK (1.5b, 17.5s).
- **Política de canario** (pendiente de aplicar por agente): para migrar un
  agente a un modelo candidato, correr su `SmokeProbe` de `agent_contracts`
  con `BYEBUT_*_MODEL` override + benchmark, comparar `agent_perf` antes de
  promover. Nunca migrar todos los agentes a la vez.

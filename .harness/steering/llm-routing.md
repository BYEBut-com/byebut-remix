# Matriz canónica de routing LLM — ByeBut

> Fuente de verdad para qué modelo atiende cada tarea. Actualizado 2026-11-22.
> Regla de oro: **el tier lo decide la tarea, no el modelo**. Si dudás, bajá de tier.

## Tiers

| Tier     | Modelo default                    | Env var                                       | Uso                                                               |
| -------- | --------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- |
| FAST     | `qwen2.5:1.5b-instruct` (~1 GB)   | `BYEBUT_FAST_MODEL`                           | chat en vivo, intents, drafts, resúmenes, respuestas de ≤3 líneas |
| STANDARD | `byebut-mistral:latest` (~4.4 GB) | `BYEBUT_LLM_MODEL`, `BYEBUT_PLANNING_MODEL`   | RAG con contexto, planning, interpretación estratégica            |
| CODE     | `qwen2.5-coder:7b` (~4.7 GB)      | `BYEBUT_CODEGEN_MODEL`, `BYEBUT_REVIEW_MODEL` | generar/parchar código, reviews de diff                           |
| EMBED    | `nomic-embed-text` (~0.3 GB)      | `BYEBUT_EMBED_MODEL`                          | solo embeddings, nunca chat                                       |

## Matriz task_type → tier

| task_type / consumidor           | Tier                 | Env var                                        | Notas                          |
| -------------------------------- | -------------------- | ---------------------------------------------- | ------------------------------ |
| avatar_chat / concierge chat     | FAST                 | hardcodeado en frontend → `:8092`              | nunca subir de tier en vivo    |
| panel_rag_answer                 | STANDARD             | `BYEBUT_LLM_MODEL`                             | si es chit-chat → FAST         |
| planning / goal_decompose        | STANDARD             | `BYEBUT_PLANNING_MODEL`                        |                                |
| strategic interpretation         | STANDARD, retry FAST | `BYEBUT_STRATEGIC_FAST_MODEL`                  |                                |
| code_generation / code_patch LLM | CODE                 | `BYEBUT_CODEGEN_MODEL` (+ `_FALLBACK`)         | edits → PatchAgent, no codegen |
| diff_review / surgeon            | CODE                 | `BYEBUT_REVIEW_MODEL`, `SURGEON_MODEL`         |                                |
| game_dev design                  | STANDARD             | `BYEBUT_GAME_DEV_DESIGN_MODEL`                 |                                |
| game_dev translate               | CODE                 | `BYEBUT_GAME_DEV_TRANSLATE_MODEL`              | `"fast":true` → FAST           |
| game_dev fast                    | FAST                 | `BYEBUT_GAME_DEV_FAST_MODEL`                   |                                |
| embeddings / RAG index           | EMBED                | `BYEBUT_EMBED_MODEL`                           |                                |
| fusion main / sidekick           | CODE / FAST          | `BYEBUT_FUSION_MAIN_MODEL` / `_SIDEKICK_MODEL` | sidekick = borrador barato     |

## Reglas duras

1. Chat en vivo (avatar, concierge, cualquier UI reactiva) **nunca** usa CODE ni STANDARD por default — FAST siempre.
2. Respuestas de ≤3 líneas o clasificación → FAST, sin excepción.
3. Código nuevo completo → CODE. Edits sobre archivos existentes → **PatchAgent** (determinista), no codegen.
4. Embeddings → EMBED únicamente.
5. Migración por **canario**: un agente/task_type a la vez; medir `llm_requests` antes de promover. Nunca migrar todo junto.

## Operación

- `BYEBUT_LLM_MAX_RUNNERS`: default 2 → **recomendado 3-4** (evita thrashing del LRU al alternar FAST/STANDARD/CODE).
- `BYEBUT_LLM_IDLE_SECS`: 1800 default — subir si hay recargas constantes.
- Benchmark: `python scripts/llm_model_benchmark.py --url http://127.0.0.1:8092 --quick`
- Telemetría: `GET :8092/api/v1/metrics` + tabla `llm_requests` (task_type + latencia por request).
- `:8092` (`rust-llm-sidecar`) es la puerta única de inferencia — prohibido bypassear a Ollama `:11434` desde código nuevo.

## Drift conocido (corregir al tocar cada archivo)

- `STUDIO_LLM_MODEL` / `STUDIO_REPAIR_MODEL` / `SURGEON_MODEL`: defaults inconsistentes con la matriz.
- `BYEBUT_EMBED_OLLAMA_URL` apunta a `:11434` — bypasea `:8092`.
- Algunos binarios tienen `:11434` hardcodeado.
- `ConciergeLayer` usaba `byebut-mistral` para chat en vivo → migrado a FAST (`qwen2.5:1.5b-instruct`) el 2026-11-22.

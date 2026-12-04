# LLM_ROUTING — Quién usa qué modelo, dónde y por qué

> **Verificado contra código y runtime el 2026-11-28.** Precedencia: código > este doc.
> Ollama/llama.cpp local está **retirado** (`byebut-ollama` detenido, `BYEBUT_LLM_DISABLE_LOCAL=1` en :8092). Toda la inferencia pasa por `rust-llm-sidecar` en `:8092`.

## 1. Arquitectura vigente

```
agentes/código → BYEBUT_LLM_URL (:8092 rust-llm-sidecar)
                     ├─ cache semántico (llm_cache en llm_sidecar.db — hits = 0 tokens)
                     ├─ route_table por task_type → provider remoto
                     ├─ providers: Groq (openai/gpt-oss-120b, gpt-oss-20b, qwen3.8-27b)
                     │             Gemini (gemini-3.6-flash, flash-lite-latest, embedding-001)
                     └─ billing: llm_requests (tokens, latencia, status) por task_type
```

- **Env canónico**: `BYEBUT_LLM_URL` (default chain: `BYEBUT_LLM_URL` → `BYEBUT_OLLAMA_URL` → `OLLAMA_URL` → `:11434`). Aliases legacy `BYEBUT_OLLAMA_*`/`OLLAMA_URL` siguen leyéndose como fallback transitorio.
- **Embeddings**: `BYEBUT_EMBED_URL`/`BYEBUT_EMBED_MODEL` (= `gemini-embedding-001`, vectores 3072d).
- **Kill-switch**: `BYEBUT_LLM_DISABLE=1` (o legacy `BYEBUT_OLLAMA_DISABLE`) → toda generación falla rápido.
- **Timeout**: `BYEBUT_LLM_TIMEOUT_SECS` (default 120s en shared-modules; `.env` lo sube a 1800 para codegen).

## 2. Route table (:8092, `api.rs`)

| task_type                                 | Modelo                     | Provider              |
| ----------------------------------------- | -------------------------- | --------------------- |
| `code_*`, `repair`                        | `openai/gpt-oss-120b`      | Groq (gratis, ~1s)    |
| `audit`, `document`, `report`, `analysis` | `gemini-3.6-flash`         | Gemini free           |
| `summary`, `classification`               | `gemini-flash-lite-latest` | Gemini free (más RPM) |
| `chat`, `general`, `marketing`            | `gemini-3.6-flash`         | Gemini free           |
| `embed`                                   | `gemini-embedding-001`     | Gemini free           |

Routing aprendido: `model_stats` por task_type en `llm_sidecar.db` pisa la tabla estática cuando hay evidencia (`cache_hit` cuenta como éxito sin ensuciar latencia).

**Loop cerrado (workforce→fusion, 2026-12)**: `OllamaClient` (rust-shared-modules) consulta `POST :8092/api/v1/route` antes de cada generación cuando hay `task_type` ambiental (scope `LLM_TASK_TYPE` del orquestador :8084) — la elección de modelo la toma el router (env override → request → UCB1 aprendido → tabla). Cache por task_type: TTL 60s éxito / 15s fallo; timeout 3s; fallback silencioso a `config.model`. Kill-switch: `BYEBUT_LLM_ROUTE_VIA_SIDECAR=off`. Auth opcional: `BYEBUT_LLM_API_KEY` (header `x-api-key` + Bearer). Callers fuera del orquestador sin `LLM_TASK_TYPE` scopeado siguen con modelo estático.

## 3. Quién usa qué env (:8084 autonomous-sidecar)

| Consumidor           | Env                                                                | Valor actual                                       |
| -------------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| PlanningAgent        | `BYEBUT_PLANNING_MODEL` + `BYEBUT_PLANNING_MODE=llm`               | `openai/gpt-oss-120b`                              |
| CodeGenerationAgent  | `BYEBUT_CODEGEN_MODEL` (+fallback `BYEBUT_CODEGEN_FALLBACK_MODEL`) | `openai/gpt-oss-120b` → `gemini-3.6-flash`         |
| RAG/embeddings       | `BYEBUT_EMBED_MODEL`                                               | `gemini-embedding-001`                             |
| PanelRag/predictions | `BYEBUT_LLM_MODEL` / `BYEBUT_FAST_MODEL`                           | `openai/gpt-oss-120b` / `gemini-flash-lite-latest` |

Otros sidecars (`rust-prediction-sidecar`, `rust-sidecar`, `rust-game-dev-sidecar`) leen los mismos envs canónicos con fallback legacy.

## 4. Reglas duras

- **Ningún agente debe intentar spawnear llama.cpp** — `BYEBUT_LLM_DISABLE_LOCAL=1` lo garantiza en :8092.
- **DeepSeek y SambaNova están fuera del mapa** (sin tarjeta, decisión del usuario 2026-11-28). Solo providers gratuitos: Groq + Gemini.
- Todo lo que genera texto serio (docs/auditorías) → Gemini 3.6-flash; código → Groq gpt-oss-120b; trivial → flash-lite.
- Medición: `GET :8087/api/v1/battery/sense` reporta cuota/errores/hit-rate por provider; `llm_sidecar.db` tiene el detalle por request.

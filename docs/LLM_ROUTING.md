# LLM_ROUTING — Quién usa qué modelo, dónde y por qué

> **Verificado contra código y runtime el 2026-12-05.** Precedencia: código > este doc.
> Toda la inferencia y routing pasan por `rust-llm-sidecar` en `:8092`. El modo híbrido vigente (`BYEBUT_LLM_DISABLE_LOCAL=0`) usa `llama-server` local (reutilizando el binario bundled de Ollama + blobs `~/.ollama/models`, puerto interno `:19100+`) para **embeddings locales** (`nomic-embed-text:latest`, 768d, `--parallel 4`), mientras que el **chat / generación** corre sobre **providers remotos** (Gemini / Groq).

## 1. Arquitectura vigente

```text
agentes/código → BYEBUT_LLM_URL (:8092 rust-llm-sidecar)
                     ├─ cache exacto normalizado (llm_cache en llm_sidecar.db — hits = 0 tokens)
                     ├─ cache semántico vectorial → Adaptive Memory en :8087 (hoy mode: "shadow")
                     ├─ route_table + UCB1 aprendido (store.rs + api.rs) por task_type
                     ├─ providers chat remotos: Gemini (gemini-3.6-flash, gemini-flash-lite-latest)
                     │                          Groq (openai/gpt-oss-120b, gpt-oss-20b, qwen3.8-27b)
                     ├─ embeddings locales: llama-server (:19100+, nomic-embed-text:latest, 768d)
                     └─ billing + telemetry: llm_requests (endpoint, model, task_type, tokens, latency, status)
```

- **Env canónico**: `BYEBUT_LLM_URL` (default chain: `BYEBUT_LLM_URL` → `BYEBUT_OLLAMA_URL` → `OLLAMA_URL` → `http://127.0.0.1:8092` en `rust-shared-modules/src/llm/ollama.rs`).
- **Embeddings**: `BYEBUT_EMBED_MODEL=nomic-embed-text:latest` (768d). `gemini-embedding-001` (3072d) superaba la cuota free-tier (1000 req/día → `remote_error` 429).
- **Concurrencia y fast-path de runner local (`runner.rs`, `config.rs`)**: `BYEBUT_LLM_PARALLEL=4` (`--parallel 4` en `llama-server`), fast-path de 10s reutilizando runner vivo sin bloquear con `/health`, 2 reintentos antes de marcar fallo y sin matar procesos ocupados en CPU.
- **Fusion (`fusion.rs`)**: defaults remotos `BYEBUT_FUSION_MAIN_MODEL=gemini-3.6-flash` y `BYEBUT_FUSION_SIDEKICK_MODEL=gemini-flash-lite-latest`.
- **Astra frontier (OpenAI, pago $8/$40)**: `gpt-6.3-astra` y `gpt-6.2-astra` se registran como `remote:openai` cuando hay `OPENAI_API_KEY`. **Nunca entran a `route_table` por default** (quemarían cuota paga) — se activan por request explícito o env `BYEBUT_LLM_ROUTE_<TASK_TYPE>=gpt-6.3-astra`. Superficie completa:
  - `POST /v1/chat/completions` con `reasoning_effort` (`low|medium|high|xhigh|max`) y `service_tier` (Fast mode; NO Ultrafast/Pro) — solo se forwardean a remote.
  - `POST /v1/responses` + `GET /v1/responses/{id}` — passthrough a la Responses API (video/audio understanding, tools: web/file search, code interpreter, MCP, computer use). Timeout `BYEBUT_LLM_RESPONSES_TIMEOUT_SECS` (default 1800s).
  - `POST/GET/DELETE /v1/files[/{id}[/content]]` — Files API completa (uploads `purpose=user_data` para video/audio; el `file` se stremeá a temp en disco, cap `BYEBUT_LLM_MAX_UPLOAD_MB` default 4GB, timeout `BYEBUT_LLM_FILES_TIMEOUT_SECS` 900s).
  - `POST /api/v1/persistent` + `GET /api/v1/persistent/{id}` — persistent reasoning como servicio: fuerza `background:true`+`store:true`, spawnea polling interno (`BYEBUT_LLM_PERSISTENT_POLL_SECS` 20s, techo `BYEBUT_LLM_PERSISTENT_MAX_SECS` 24h), resultado final persistido en llm_cache.
  - `ChatMessage.content` acepta string u OpenAI content-parts (multimodal `image_url`).
  - `model_quality("*astra*")=3` (tier premium).
- **Consumer media**: `POST /api/v1/media/analyze-media` (JWT, `server/services/mediaAiReview.ts`) — sube video/audio a `/v1/files` y corre Responses API (`video_read` tool / `input_audio`). `persistent:true` para tareas largas + `GET /api/v1/media/analyze-media/persistent/:id`. Solo `url`/`base64` (nunca `path` local — anti-exfiltración). Requiere `OPENAI_API_KEY` en :8092.
- **Caller swarm (persistent opt-in)**: `rust-shared-modules/src/llm/ollama.rs` — cuando `LLM_TASK_TYPE` (scoped por `execute_for_agent` en :8084) matchea `BYEBUT_LLM_PERSISTENT_TASKS` (CSV de substrings, vacío = nadie), `post_generate` va por `POST /api/v1/persistent` + polling `GET /api/v1/persistent/{id}` en vez de `/api/generate`. Knobs: `BYEBUT_LLM_PERSISTENT=off` (kill-switch), `BYEBUT_LLM_PERSISTENT_MODEL` (default `config.model` — debe ser `remote:openai`), `BYEBUT_LLM_PERSISTENT_DEADLINE_SECS` (1800), `BYEBUT_LLM_PERSISTENT_CLIENT_POLL_SECS` (15). **Fail-open**: cualquier error del camino persistente cae a `/api/generate` normal — el swarm nunca se rompe por Astra. Requiere `OPENAI_API_KEY` en :8092 (sin ella el endpoint rechaza y siempre cae al fallback).
- **Kill-switch**: `BYEBUT_LLM_DISABLE=1` (o legacy `BYEBUT_OLLAMA_DISABLE`) → falla rápido.
- **Observabilidad agregada**: `GET /api/v1/cache/stats` y `GET /api/v1/overview` (públicos, sin API key).

## 2. Route table + UCB1 (:8092, `api.rs`, `store.rs`)

| `task_type`                                                  | Modelo por tabla                     | Provider                          |
| ------------------------------------------------------------ | ------------------------------------ | --------------------------------- |
| `code_*`, `repair`, `review`, `spec`                         | `qwen/qwen3.8-27b`                   | Groq                             |
| `plan`, `architect`, `strateg`, `oracle`, `design`, `verify`, `duo*`, `debate*` | `anthropic/claude-sonnet-5@default` | Kaggle Model Proxy (premium) |
| `audit`, `document`, `report`, `analysis`                    | `gemini-3.6-flash`                   | Gemini                            |
| `summary`, `classification`                                  | `gemini-flash-lite-latest`           | Gemini (mayor RPM)                |
| `chat`, `general`, `marketing`                               | `gemini-3.6-flash`                   | Gemini                            |
| `embed`                                                      | `nomic-embed-text:latest`            | Local (`llama-server`)            |

**Precedencia** (`route_model_internal`): `BYEBUT_LLM_ROUTE_<TASK_TYPE>` (env) > `model` explícito del request > **route_table** > UCB1 aprendido > default. La tabla va ANTES del UCB1 a propósito: el aprendizaje optimiza ok_rate+latencia, no calidad, y degradaría el tier premium al modelo más rápido. UCB1 sigue activo para task_types sin entrada en tabla (`selfplay_llm`, `fusion`, `llm_delegate`, etc.).

**Tier premium — Kaggle Model Proxy** (`anthropic/*`, `openai/gpt-5*`, `google/gemini-3*`, `deepseek-ai/*`, `ibm/granite`): inferencia frontier **gratis** con cuota de ~$10/día + $100/mes. `MODEL_PROXY_API_KEY` se refresca sola cada 45min vía cron `kaggle-token-refresh` (el token dura ~2h; si cambia, reinicia `byebut-llm-sidecar`). Reservado a task_types de alto valor y bajo volumen — nunca bulk (`selfplay_llm`, embeddings, codegen). Fallback chain global: `BYEBUT_LLM_FALLBACK_MODELS=claude-sonnet-5 → gemini-3.5-flash → gemini-flash-lite` (`BYEBUT_LLM_REMOTE_FALLBACKS=3`).

### Routing aprendido (`UCB1`)

- `store::model_stats` usa `COALESCE(AVG(CASE WHEN status IN ('ok','cache_hit') THEN latency_ms END), 0.0)` para no descartar filas donde un modelo falló el 100% (`AVG(...) == NULL` antes rompía el `Option<f64>` y ocultaba errores).
- `route_model` filtra candidatos chat a providers remotos configurados (`remote::config_for().is_some()`), aplica cooldown cuando `n >= 3 && ok_rate < 0.2`, y penaliza fallos (`-1.5 * (1.0 - ok_rate)`).
- Los handlers `embed`, `generate_remote`, `chat_remote` y `openai_chat_remote` registran con `record_task(..., body.task_type.as_deref())` para alimentar el UCB1 por `task_type`.
- **Loop cerrado (`rust-shared-modules/src/llm/ollama.rs`)**: `OllamaClient` consulta `POST :8092/api/v1/route` cuando hay `LLM_TASK_TYPE` en el scope async (TTL 60s éxito / 15s fallo, timeout 3s, kill-switch `BYEBUT_LLM_ROUTE_VIA_SIDECAR=off`).

## 3. Quién usa qué env (`ecosystem.config.cjs`)

| Consumidor                      | Env                                                                                                             | Valor vigente                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `:8084` Planning/Codegen/Review | `BYEBUT_PLANNING_MODEL`, `BYEBUT_CODEGEN_MODEL`, `BYEBUT_REVIEW_MODEL`, `BYEBUT_LLM_MODEL`, `BYEBUT_FAST_MODEL` | `gemini-flash-lite-latest`                        |
| `:8084` / `:8087` Embeddings    | `BYEBUT_EMBED_MODEL`                                                                                            | `nomic-embed-text:latest`                         |
| `:8092` Fusion                  | `BYEBUT_FUSION_MAIN_MODEL` / `BYEBUT_FUSION_SIDEKICK_MODEL`                                                     | `gemini-3.6-flash` / `gemini-flash-lite-latest`   |
| `:8092` Runner local            | `BYEBUT_LLM_DISABLE_LOCAL=0`, `BYEBUT_LLM_PARALLEL=4`                                                           | Activo solo para embeddings / GGUFs en `./models` |

## 4. Reglas operativas

- Todo ambiente PM2 debe limpiar `http_proxy`/`https_proxy`/`HTTP_PROXY`/`HTTPS_PROXY` (`cleanProxyEnv` en `ecosystem.config.cjs`) para no enrutar tráfico `127.0.0.1` hacia proxies efímeros de shell.
- `billing_configured` en `:8092` depende de `BYEBUT_MP_ACCESS_TOKEN` (hoy ausente en dev local → planes visibles en `/api/v1/billing/plans`, cobro deshabilitado).
- Medición: `GET :8087/api/v1/battery/sense` (cache 60s, `?fresh=true` para forzar), `GET :8092/api/v1/overview`, `llm_sidecar.db`.

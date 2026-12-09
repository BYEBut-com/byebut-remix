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
- **Kill-switch**: `BYEBUT_LLM_DISABLE=1` (o legacy `BYEBUT_OLLAMA_DISABLE`) → falla rápido.
- **Observabilidad agregada**: `GET /api/v1/cache/stats` y `GET /api/v1/overview` (públicos, sin API key).

## 2. Route table + UCB1 (:8092, `api.rs`, `store.rs`)

| `task_type`                               | Modelo por tabla           | Provider               |
| ----------------------------------------- | -------------------------- | ---------------------- |
| `code_*`, `repair`                        | `openai/gpt-oss-120b`      | Groq                   |
| `audit`, `document`, `report`, `analysis` | `gemini-3.6-flash`         | Gemini                 |
| `summary`, `classification`               | `gemini-flash-lite-latest` | Gemini (mayor RPM)     |
| `chat`, `general`, `marketing`            | `gemini-3.6-flash`         | Gemini                 |
| `embed`                                   | `nomic-embed-text:latest`  | Local (`llama-server`) |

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

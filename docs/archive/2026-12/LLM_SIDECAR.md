> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# rust-llm-sidecar — "ByeBut Engine" (inference sidecar propio)

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> **Creado**: 2026-11-19 · **Puerto**: 8092 (default, `BYEBUT_LLM_SIDECAR_PORT`)
> **Estado**: MVP funcional verificado E2E — generate, chat, embed, streaming, usage.

Servidor de inferencia propio que expone el **protocolo Ollama** sobre runners
`llama-server` (llama.cpp, licencia MIT — el mismo binario que Ollama usa
internamente, autodetectado en `%LOCALAPPDATA%\Programs\Ollama\lib\ollama\`).

La idea: **llama.cpp hace las matemáticas; ByeBut posee la capa de serving**
(API, registry de modelos, auth, billing, métricas, observabilidad).

## Por qué existe

- Ollama es MIT: se puede forkear/mejorar legalmente, pero un sidecar en Rust
  encaja con la arquitectura del workspace y da control total.
- Drop-in replacement: los consumidores (`OllamaClient` en
  `rust-shared-modules/src/llm/ollama.rs`, `ollama_embed` en
  `canonical_rag.rs`) hablan el protocolo Ollama — apuntar
  `OLLAMA_URL`/`BYEBUT_OLLAMA_URL`/`base_url` a `:8092` y funcionan sin
  tocar código.
- Capa de negocio propia: API keys con planes, usage por tokens reales,
  log de requests — el mismo patrón que `factcheck_billing` en :8087.

## Arquitectura

```
cliente → :8092 (Actix) → auth/quota → RunnerPool → llama-server :19100+
                              │                            (1 proceso por gguf)
                              └→ SQLite llm_sidecar.db (keys, usage, log)
```

- **RunnerPool**: spawnea `llama-server --model <gguf> --port <libre>` por
  modelo bajo demanda, espera `/health`, LRU evicta si supera
  `BYEBUT_LLM_MAX_RUNNERS` (default 2), idle-evict cada 60s tras
  `BYEBUT_LLM_IDLE_SECS` (default 1800). `kill_on_drop` evita huérfanos.
- **Registry**: lee los manifests OCI de `~/.ollama/models/{manifests,
manifests-v2}` — el layer `image.model` apunta al blob `.gguf` (cero copia
  de pesos). Extrae también capas `image.system` (system prompt),
  `image.params` (num_predict, temperature, top_p, top_k, stop) e
  `image.template`. Suma `.gguf` sueltos de `BYEBUT_LLM_MODELS_DIR`.
  Dedup por nombre: `byebut-mistral` y `mistral:7b` comparten blob pero son
  modelos distintos (system prompt propio).
- **System prompt del manifest**: si el request no trae `system` (generate)
  o ningún mensaje `role:system` (chat), se inyecta el del manifest.
  `byebut-mistral` responde como ByeBut gracias a esto (verificado).
- **Kind Embed**: nombres con `embed|bge-|e5-|gte-` (o lista
  `BYEBUT_LLM_EMBED_MODELS`) levantan el runner con `--embeddings` y solo
  aceptan `/api/embed`.

## API

### Protocolo Ollama (drop-in)

| Endpoint             | Notas                                                                                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tags`      | Lista modelos (shape Ollama + bloque `byebut` extra)                                                                                                                                                        |
| `POST /api/generate` | `{model, prompt, system?, stream?, raw?, options}`. No-raw → chat completions (template instruct, paridad con Ollama `raw=false`); `raw:true` → `/completion` pelado. Stream = NDJSON con campo `response`. |
| `POST /api/chat`     | `{model, messages[], stream?, options}` → `/v1/chat/completions`. Stream = NDJSON con `message.content`.                                                                                                    |
| `POST /api/embed`    | `{model, input: string\|[string]}` → `{embeddings: [[...]]}`                                                                                                                                                |

### Superficie propia `/api/v1`

| Endpoint                                     | Auth          | Notas                                                           |
| -------------------------------------------- | ------------- | --------------------------------------------------------------- |
| `GET /health` `/live` `/ready` `/metrics`    | público       | Prometheus text en `/metrics`                                   |
| `GET /api/v1/models`                         | público       | Registry detallado + runner_port por modelo                     |
| `GET /api/v1/usage`                          | API key       | Uso hoy + history 7 días de la key                              |
| `POST/GET/DELETE /api/v1/admin/keys[/{key}]` | `x-admin-key` | Gestión de keys (requiere `BYEBUT_LLM_ADMIN_KEY`)               |
| `POST /api/v1/route`                         | API key       | Modelo sugerido por task_type — learned → env → request → tabla |
| `GET /api/v1/fusion/models`                  | público       | Modelos chat + pares main/sidekick sugeridos                    |
| `POST /api/v1/fusion/session`                | API key       | Crea sesión fusion `{task, main_model?, sidekick_model?}`       |
| `POST /api/v1/fusion/session/{id}/turn`      | API key       | Turno del loop main↔sidekick (delegación `[DELEGATE]`)          |
| `POST /api/v1/fusion/session/{id}/delegate`  | API key       | Delegación directa al sidekick                                  |
| `POST /api/v1/fusion/session/{id}/switch`    | API key       | Cambio manual de modelo mid-session `{role, model}`             |
| `GET/DELETE /api/v1/fusion/session/{id}`     | API key       | Estado / liberar sesión                                         |

> **ByeBut Fusion** (sesiones multi-modelo main+sidekick, compactación con
> cambio de modelo, costo estimado): detalle completo en `docs/FUSION.md`.

## Auth y billing

- `BYEBUT_LLM_API_KEYS="key1:pro,key2:free"` (comma-sep) = bootstrap env;
  DB (`llm_api_keys`) mergea y gana. **Sin keys configuradas = modo abierto**
  (dev), key `anonymous` plan `internal` sin límite.
- Auth: `Authorization: Bearer <key>` o header `x-api-key`.
- Planes y límite requests/día: `free`=200, `pro`=10.000,
  `business`/`enterprise`/`internal`=∞, desconocido=1.000
  (`store::plan_daily_limit`).
- Cada request (incl. stream) registra en `llm_requests`:
  key, modelo, endpoint, prompt/completion tokens, latencia, status.
  `llm_usage_daily` acumula por key/día. Base para billing por tokens
  reales (los tokens vienen de `usage` de llama-server).

## Variables de entorno

| Var                            | Default            | Qué hace                     |
| ------------------------------ | ------------------ | ---------------------------- |
| `BYEBUT_LLM_SIDECAR_PORT`      | `8092`             | Puerto del sidecar           |
| `BYEBUT_LLM_SIDECAR_HOST`      | `127.0.0.1`        | Bind                         |
| `LLAMA_SERVER_BIN`             | bundled de Ollama  | Path a llama-server.exe      |
| `OLLAMA_MODELS`                | `~/.ollama/models` | Raíz de manifests/blobs      |
| `BYEBUT_LLM_MODELS_DIR`        | —                  | .gguf sueltos extra          |
| `BYEBUT_LLM_MAX_RUNNERS`       | `2`                | Runners simultáneos (LRU)    |
| `BYEBUT_LLM_CTX`               | `8192`             | ctx-size por runner          |
| `BYEBUT_LLM_RUNNER_PORT_BASE`  | `19100`            | Puerto base runners          |
| `BYEBUT_LLM_RUNNER_READY_SECS` | `300`              | Timeout carga de modelo      |
| `BYEBUT_LLM_IDLE_SECS`         | `1800`             | Idle-evict (0=never)         |
| `BYEBUT_LLM_DB`                | `llm_sidecar.db`   | SQLite                       |
| `BYEBUT_LLM_API_KEYS`          | —                  | Bootstrap keys `key:plan`    |
| `BYEBUT_LLM_ADMIN_KEY`         | —                  | Habilita admin de keys       |
| `BYEBUT_LLM_EMBED_MODELS`      | —                  | Fuerza kind=embed por nombre |

## Uso

```powershell
cargo run -p rust-llm-sidecar
# o binario ya buildeado:
.\target\debug\rust-llm-sidecar.exe
```

Apuntar consumidores (ejemplo Rust): donde hoy se usa
`OllamaConfig{ base_url: "http://127.0.0.1:11434" }` → `:8092`.
Ollama sigue corriendo en paralelo — rollback = volver la URL.

## Verificado E2E (2026-11-19)

- `GET /api/tags` → 6 modelos: byebut-mistral, mistral:7b, nomic-embed-text,
  qwen2.5:1.5b, qwen2.5-coder:7b/14b.
- `/api/generate` qwen2.5:1.5b → respuesta Ollama-shape + eval_count.
- `/api/generate stream:true` → NDJSON con campo `response` por línea.
- `/api/chat` byebut-mistral → responde con su system prompt canónico
  ("Soy el asistente local de ByeBut...").
- `/api/embed` nomic-embed-text → vectores reales (RAG canónico OK).
- `/api/v1/usage` → requests/tokens registrados en SQLite.
- `GET /v1/models` → lista OpenAI-shape de los 6 modelos.
- `POST /v1/chat/completions` (stream y no-stream) → shape OpenAI completo
  (`choices`, `message`, `usage`, chunks SSE `chat.completion.chunk`).
- `POST /v1/embeddings` → vectores OpenAI-shape con nomic-embed-text.
- `POST /api/v1/route` → routing por `task_type`/agente/dominio
  (ej. `code_generation` → `qwen2.5-coder:7b`, `embed` → `nomic-embed-text`,
  default → `byebut-mistral`). Override por env `BYEBUT_LLM_ROUTE_<KEY>`.
- `GET /api/v1/billing/plans` + `POST /billing/checkout` + `POST /billing/webhook`
  - `GET /billing/usage-cost` → billing MP por tokens (patrón factcheck;
    sin `BYEBUT_MP_ACCESS_TOKEN` → 503 honesto).
- **Consumidores cableados por env** (2026-11-19): `OllamaConfig::default()`
  en rust-shared-modules, `ollama_inference.rs`/`unified_engine.rs` de
  prediction, `unified_prediction_engine.rs`/`ollama_client.rs`/
  `presentation_agent/llm_client.rs` del monolito, health-probe de
  autonomous :8084, embeds de context_agent/predictions, y
  game-dev `modules/llm.rs` — todos resuelven
  `BYEBUT_OLLAMA_URL` → `OLLAMA_URL` → `127.0.0.1:11434`. Para migrar:
  setear `BYEBUT_OLLAMA_URL=http://127.0.0.1:8092` en el entorno del
  sidecar correspondiente. Rollback = sacar la variable.

## Limitaciones conocidas (MVP)

- **Un slot de salida por request**: el runner pool no limita requests
  concurrentes por modelo — llama-server las encola internamente.
- **Chat template del manifest no se aplica**: se usa el template nativo
  de llama.cpp para la arquitectura. byebut-mistral usa formato Mistral
  estándar — equivalente en la práctica; si aparece un modelo con template
  exótico, revisar.
- **`num_ctx` del manifest no se propaga** al `--ctx-size` del runner
  (usa `BYEBUT_LLM_CTX` global).
- **Streaming no reporta tokens** en usage (se loguea request con 0 tokens).
- **Sin GPU tuning**: usa defaults de llama.cpp (auto-detect CUDA si hay).
- ~~**OllamaClient.base_url hardcodeado**~~ — RESUELTO 2026-11-19:
  `OllamaConfig::default()` y los defaults sueltos de los sidecars ahora
  leen `BYEBUT_OLLAMA_URL`/`OLLAMA_URL`. Quedan hardcodeados solo bins de
  desarrollo (`ai_predictor_simple`, `code_trainer`, `context_bench`,
  `voice_pipeline`) y `rust-patent-forge` (usa `PATENT_FORGE_OLLAMA_URL`
  propio, aislamiento deliberado).

## Roadmap (fases siguientes)

1. ~~**OpenAI-compat**~~ — HECHO: `/v1/models`, `/v1/chat/completions`
   (stream SSE + no-stream), `/v1/embeddings`. `ExternalLlmClient` puede
   apuntar a `EXTERNAL_LLM_URL=http://127.0.0.1:8092/v1`.
2. ~~**Routing por agente**~~ — HECHO: `POST /api/v1/route` con tabla
   task_type→modelo + override por env/request.
3. ~~**Billing por tokens**~~ — HECHO: `llm_subscriptions` + checkout/webhook
   MP + `usage-cost` con USD por 1M tokens según plan.
4. **Métricas Prometheus por modelo**: tokens/s, cola, RAM por runner —
   insumo para el ObservabilityAgent (:8084).
5. **Multi-tenant quotas por token** (hoy solo requests/día).
6. **Pull/registry propio**: descarga de .gguf desde HuggingFace con
   verificación sha256 + manifest de licencias.
7. ~~**Routing predictivo**~~ — PARCIAL 2026-11-20: `/api/v1/route` consulta
   `llm_requests.task_type` (nuevo paso "learned" antes de la tabla estática,
   ≥`BYEBUT_LLM_LEARNED_MIN_SAMPLES` muestras, ok_rate≥0.8, menor latencia).
   Los handlers aceptan `task_type` opcional en el body. Falta: feedback de
   calidad (hoy solo latencia/ok_rate) y evaluación periódica.
8. **ByeBut Fusion** — HECHO MVP 2026-11-20: sesiones multi-modelo
   main+sidekick en `src/fusion.rs` (`/api/v1/fusion/*`), compactación con
   rotación de modelo, costo proxy por tokens, logging `fusion_*` a
   `llm_requests`. Puente `FusionDelegateAgent` en :8084. Ver `docs/FUSION.md`.

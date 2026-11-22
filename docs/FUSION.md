# ByeBut Fusion — orquestación multi-modelo (main + sidekick)

> **Creado**: 2026-11-20 · **Implementado en**: `rust-llm-sidecar` (:8092) + puente `FusionDelegateAgent` en `rust-autonomous-sidecar` (:8084)
> **Inspiración**: Devin Fusion (Cognition, 2026) — agente frontier + sidekick barato en paralelo, cada uno con su contexto, y routing dinámico a mitad de sesión.

## Qué es

ByeBut Fusion son **sesiones multi-modelo** dentro del LLM sidecar: un agente
`main` (default `qwen2.5-coder:7b`) que planifica, interpreta ambigüedades y
revisa; y un `sidekick` barato (default `qwen2.5:1.5b-instruct`) que ejecuta
subtareas mecánicas delegadas. Cada rol mantiene **su propio historial de
mensajes** — el análogo local del "contexto cacheado por agente" del diseño
de Cognition.

Diferencia honesta con Devin Fusion: allá el "frontier" es un modelo cloud de
punta; acá el frontier es el modelo local más capaz instalado (coder:7b/14b).
El beneficio real es **costo/tiempo local** (el sidekick 1.5b responde en
segundos vs minutos del 7b en CPU) y el **aprendizaje acumulado** en
`llm_requests`, no paridad con modelos frontier de API.

## Arquitectura

```
cliente → :8092 POST /api/v1/fusion/session {task}
              └→ SessionState { main_messages[], sidekick_messages[], model_path[] }
        POST /api/v1/fusion/session/{id}/turn
              └→ loop: main.chat → [DELEGATE] → sidekick.chat → resultado al main → respuesta final
        POST /api/v1/fusion/session/{id}/delegate   (sidekick directo, sin main)
        POST /api/v1/fusion/session/{id}/switch     (cambio manual de modelo)
        GET/DELETE /api/v1/fusion/session/{id}
        GET /api/v1/fusion/models                   (registry + sugerencias)
```

- **Delegación**: el main escribe `[DELEGATE]...subtarea...[/DELEGATE]`
  (case-insensitive). Formato delimitado porque los ~7B no hacen
  function-calling confiable (mismo aprendizaje que `code_generation_agent`).
  Máximo `BYEBUT_FUSION_MAX_DELEGATIONS` (default 3) por turno; al tocar el
  tope se fuerza respuesta final.
- **Compactación + cambio de modelo**: cuando el historial del main supera
  `BYEBUT_FUSION_COMPACT_TOKENS` (default 6000 tokens estimados, chars/4), se
  compacta vía sidekick (resumen de 12 últimos mensajes) y se evalúa swap de
  modelo por rol desde `BYEBUT_FUSION_MAIN_MODELS` /
  `BYEBUT_FUSION_SIDEKICK_MODELS` (listas comma-sep). El clasificador es
  heurístico: prefiere modelos "coder" si el último input huele a
  debug/error/test, si no rota round-robin. Cada salto queda en `model_path`.
- **Costo estimado**: `est_cost_usd` = tokens × precio proxy por modelo
  (`BYEBUT_FUSION_PRICE_<MODELO_SANITIZADO>` USD/1M tokens; defaults por
  tamaño: ≤3b→0.01, 7-8b→0.03, resto→0.08). Es un proxy de tiempo/energía
  local, no USD de API.
- **Learning**: cada llamada interna loguea en `llm_requests` con
  `endpoint` = `fusion_main`/`fusion_sidekick`/`fusion_compact`/`fusion_delegate*`
  y `task_type` — alimenta el routing aprendido de `/api/v1/route`.

## Routing aprendido (`/api/v1/route`)

Nuevo paso entre "request explícito" y "tabla estática": si hay ≥
`BYEBUT_LLM_LEARNED_MIN_SAMPLES` (default 10) requests de inferencia real con
ese `task_type` y ok_rate ≥ 0.8, gana el modelo con menor latencia promedio.
Kill switch: `BYEBUT_LLM_LEARNED=off`. Los handlers `/api/generate`,
`/api/chat`, `/api/embed` y `/v1/*` aceptan `task_type` opcional en el body
para etiquetar las llamadas.

## Puente desde :8084

`FusionDelegateAgent` (registrado en `SubagentOrchestrator`) expone fusion al
resto del swarm:

```json
POST :8084/api/v1/subagents/execute
{ "agent_name": "FusionDelegateAgent",
  "parameters": { "prompt": "...", "mode": "turn", "session_id": "<opcional>" } }
```

- `mode="turn"` (default): crea sesión + turno completo. Devuelve
  `session_id` para multi-turno.
- `mode="delegate"`: delegación directa al sidekick.
- `mode="session"`: solo crea la sesión.
- Config: `BYEBUT_FUSION_URL` (default `http://127.0.0.1:8092`),
  `BYEBUT_LLM_API_KEY` (Bearer si :8092 tiene auth).
- Fallback honesto: si :8092 está caído → error explícito, sin fabricar.

## Variables de entorno

| Var                                   | Default                 | Qué hace                                                         |
| ------------------------------------- | ----------------------- | ---------------------------------------------------------------- |
| `BYEBUT_FUSION_MAIN_MODEL`            | `qwen2.5-coder:7b`      | Modelo principal de las sesiones                                 |
| `BYEBUT_FUSION_SIDEKICK_MODEL`        | `qwen2.5:1.5b-instruct` | Sidekick barato                                                  |
| `BYEBUT_FUSION_MAX_DELEGATIONS`       | `3`                     | Tope de delegaciones por turno                                   |
| `BYEBUT_FUSION_COMPACT_TOKENS`        | `6000`                  | Umbral de compactación (tokens estimados)                        |
| `BYEBUT_FUSION_MAIN_MODELS`           | —                       | Lista comma-sep para rotación en compactación                    |
| `BYEBUT_FUSION_SIDEKICK_MODELS`       | —                       | Ídem para sidekick                                               |
| `BYEBUT_FUSION_PRICE_<MODELO>`        | tabla por tamaño        | USD/1M tokens proxy (ej. `BYEBUT_FUSION_PRICE_QWEN2_5_CODER_7B`) |
| `BYEBUT_FUSION_URL`                   | `http://127.0.0.1:8092` | Usado por FusionDelegateAgent (:8084)                            |
| `BYEBUT_LLM_LEARNED` / `_MIN_SAMPLES` | on / `10`               | Routing aprendido en `/api/v1/route`                             |

## Ejemplo

```powershell
# Sesión fusion
curl -X POST http://127.0.0.1:8092/api/v1/fusion/session `
  -H "Content-Type: application/json" `
  -d '{"task":"Explicame qué hace runner.rs y delegá la lectura del archivo"}'

# Turno (el main decide si delegar al sidekick)
curl -X POST http://127.0.0.1:8092/api/v1/fusion/session/<id>/turn `
  -H "Content-Type: application/json" -d '{}'
```

## Limitaciones conocidas

- **Modelos chicos**: los 7B locales fallan delegaciones a veces (formato
  `[DELEGATE]` no garantizado) — el main tiene instrucción de fallback
  "si el sidekick falla, hacelo vos", pero esperá tasa de error no trivial.
- **RAM/CPU**: cada modelo = un runner llama-server. `BYEBUT_LLM_MAX_RUNNERS`
  debe ser ≥2 para main+sidekick simultáneos; 14b+7b juntos es inviable en
  CPU local.
- **Sin streaming** en fusion (turnos completos no-stream; el chat interno
  usa `/v1/chat/completions` non-stream).
- **Sesiones en memoria**: se pierden al reiniciar :8092 (no hay persistencia
  de historial — solo el log agregado en `llm_requests`).
- **Compactación con sidekick**: el resumen lo hace el modelo barato; si es
  crítico, swappear el sidekick a uno más capaz vía `/switch` o env.

## Roadmap

- Persistencia de sesiones (SQLite) + TTL/evict.
- Streaming NDJSON por turno.
- Routing aprendido con feedback de calidad (hoy solo latencia/ok_rate).
- Métricas Prometheus por sesión (tokens ahorrados vs main-only estimado).
- Benchmark propio vs main-only usando el loop `agent_perf` de :8087.

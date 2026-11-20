# Misiones versionadas + Mission Deductor

> Estado: implementado 2026-11-20 en `rust-autonomous-sidecar`.
> Archivos: `.agents/missions/*.json`, `src/subagents/mission_deducer.rs`.

## Qué resuelve

`/goal` delega la descomposición al PlanningAgent (planner LLM vía :8087)
— funciona, pero es genérico y no determinista. Las **misiones** son la
alternativa versionada: JSON checked-in en `.agents/missions/` con goal,
dominio, steps explícitos **o** `deduce: true` para que el
**MissionDeductor** componga el equipo de agentes de forma determinista
y auditable.

## Formato de misión

```json
{
  "name": "casino-e2e",
  "description": "Auditoría E2E del dominio casino",
  "goal": "Verificar el dominio casino end-to-end",
  "domain": "casino",
  "deduce": false,
  "auto_execute": true,
  "stop_on_failure": false,
  "step_parameters": { "...": "base para todos los steps" },
  "deduce_parameters": { "UnitTestAgent": { "timeout_secs": 600 } },
  "steps": [
    { "agent_name": "CasinoGameAgent", "task_type": "casino", "parameters": { "action": "list" } }
  ],
  "acceptance": ["criterios verificables documentados"]
}
```

- `deduce: false` (default) → ejecuta `steps` tal cual (valida contratos
  y rellena params que el agente exige: `pattern` de RepoInspector,
  `target_path`/`timeout_secs` de UnitTest, `required_capability` de
  CodeGeneration).
- `deduce: true` → el deductor infiere agentes desde `goal`/`domain`
  matcheando `task_types` de `agent_contracts::CONTRACTS`.
- `auto_execute: false` o `plan_only` en el request → devuelve la
  deducción + steps sin ejecutar (revisión previa).

## Cómo deduce el deductor

Determinista, sin LLM:

1. Tokeniza `goal` + `domain` (normalización, stopwords es/en, stem
   singular: `tests`→`test`).
2. Cada `task_type` de cada contrato matchea si todos sus tokens
   significativos aparecen en el goal.
3. Selecciona top `MAX_DEDUCED_AGENTS` (8) por score; **ejecuta
   ordenado por `write_scope`**: `read_only` → `llm_generate` →
   `delegates_http` → `workspace_write` → `service_control` (primero
   contexto/lectura, escritura al final).
4. Cada step lleva `goal`, `description` (purpose del contrato),
   `matched_keywords` + params de `deduce_parameters` del agente.
5. La respuesta incluye `deduction` completa: `selected` (agente,
   keywords matcheadas, score, rationale), `candidates` (todos los que
   matchearon), `parallel_safe_groups` (agentes consecutivos del mismo
   scope — el pipeline corre secuencial hoy; el DAG queda declarado
   para un executor paralelo futuro) y `warnings`.

## Endpoints

| Endpoint                                     | Descripción                                      |
| -------------------------------------------- | ------------------------------------------------ |
| `GET /api/v1/subagents/missions`             | Lista misiones (nombre, modo, steps, acceptance) |
| `POST /api/v1/subagents/mission/{name}`      | Ejecuta la misión                                |
| `POST /api/v1/autonomous-rust/missions`      | Proxy Express (GET)                              |
| `POST /api/v1/autonomous-rust/mission/:name` | Proxy Express (POST)                             |

Body opcional del POST: `{task_id, background, plan_only, auto_execute,
deduce, step_parameters}`. `background: true` → 202 + poll en
`/api/v1/subagents/tasks/{id}`.

## Ejemplos

```bash
# Ver qué equipo deduciría el swarm para un goal (sin ejecutar)
curl -X POST :8084/api/v1/subagents/mission/swarm-self-audit \
  -H 'content-type: application/json' -H "x-sidecar-key: $SIDECAR_API_KEY" \
  -d '{"plan_only": true}'

# Ejecutar misión explícita
curl -X POST :8084/api/v1/subagents/mission/casino-e2e \
  -H 'content-type: application/json' -H "x-sidecar-key: $SIDECAR_API_KEY" \
  -d '{"background": true}'
```

## Misiones incluidas

- `casino-e2e` — explícita: RepoInspector + CasinoGameAgent + WiringAudit.
- `swarm-self-audit` — deducida: docs freshness + wiring + observabilidad + seguridad.
- `release-check` — deducida: tests del crate + deuda + docs freshness.

## Límites honestos

- La deducción es por keywords de `task_types` — un goal muy genérico
  o muy criollo puede seleccionar agentes irrelevantes o ninguno
  (`NO_MISSION_STEPS`). El `rationale` expone qué matcheó para auditarlo.
- No reemplaza a `/goal` para trabajo nuevo y exploratorio: las misiones
  son para trabajo **recurrente y versionado**. Para goals únicos, `/goal`
  o `/pipeline` explícito siguen siendo la herramienta.
- El DAG es declarativo (`parallel_safe_groups`); la ejecución sigue
  secuencial hasta que exista un executor paralelo.
- `acceptance[]` se devuelve en la respuesta pero NO se auto-verifica —
  es contrato documental para el caller.

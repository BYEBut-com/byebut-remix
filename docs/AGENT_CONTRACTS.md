# Agent Contracts — contratos declarativos por subagente

> Estado: **actualizado 2026-12-05** en `rust-autonomous-sidecar`.
> Fuente de verdad en código: `src/agent_contracts.rs` (`CONTRACTS`, 52 contratos).

## Qué es

Cada agente registrado en `SubagentOrchestrator` tiene UN contrato
estático que declara, en una sola tabla legible:

| Campo         | Significado                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `purpose`     | Qué hace en una línea (el "núcleo").                                                                                                   |
| `task_types`  | Keywords de routing que lo seleccionan (espejo de `AgentRegistry`).                                                                    |
| `inputs`      | Claves de `task.parameters`/`task.context` que consume.                                                                                |
| `outputs`     | Claves del JSON de `result` que produce.                                                                                               |
| `limits`      | Límites operativos REALES: timeouts, caps, kill-switches, opt-ins, dependencias de servicios. Si no está acá, probablemente no existe. |
| `write_scope` | `read_only` \| `workspace_write` \| `service_control` \| `delegates_http` \| `llm_generate` — qué tan peligroso es invocarlo.          |
| `fallback`    | Qué usar si el agente/servicio no está disponible (`null` = no hay).                                                                   |
| `references`  | Docs/skills del repo que detallan el comportamiento.                                                                                   |

## Coordinación de escrituras del swarm (Nervio)

Todos los agentes mutantes del swarm pasan por `nervio_hook::maybe_intent`
antes de ejecutarse. Los contratos `workspace_write` deben declarar los
paths reales que van a modificar; PatchAgent usa `file_path` o
`proposal.files`, y CodeGenerationAgent usa `allowed_files[].path`.
La médula reserva cada intent admitido como commitment y rechaza intents
solapados hasta que el agente emita su evento de fin (`agent:execute` o
`implement`). Si el sidecar de Nervio no responde, la escritura se bloquea.

El gate está activo por defecto. `BYEBUT_NERVIO_GATE=off` lo convierte
explícitamente en advisory; no usar ese modo para ejecución coordinada del
swarm. Cuando el agente transfiere control entre pasos de una chain o un
dúo, emite `custom:agent:handoff` con agente origen/destino antes de
ejecutar el paso siguiente. Para paths que no permitan inferir la célula
por su prefijo, declarar `parameters.nervio_cell`.
Si un proceso termina abruptamente, revisar sus reservas con
`node scripts/nervio/activate-nervio-writes.mjs` y liberar el commitment
solo después de confirmar que el writer ya no puede modificar esos paths.

`AutoRepairAgent` tiene permisos por modo: `scan|propose` son read-only;
`apply|pipeline|full|verify_repair` pasan por Nervio con paths de escritura;
`restart_service` usa la política de control de procesos y acepta solo
nombres PM2 simples, sin sintaxis de shell. Los modos desconocidos se
clasifican como destructivos.

`SwarmDigestAgent` debe recibir `write_paths` para los dos archivos de
estado/digest y el directorio `reports` cuando persiste; su modo dry-run
declara intención read-only y no avanza el watermark.

## Por qué existe (patrón adaptado)

Se adaptó el patrón de "skills" (núcleo corto + referencias específicas +
límites operativos) a los agentes Rust del swarm. La fricción que resuelve:

- **Descubribilidad**: antes había que leer ~40 archivos `.rs` para saber
  qué parámetros acepta cada agente y qué devuelve.
- **Routing ciego**: sin contrato, un caller no sabe si `task_type` va a
  matchear o si el agente depende de un servicio externo caído.
- **Deriva doc↔código**: el contrato vive junto al registry; el test de
  cobertura obliga a actualizarlo cuando se agrega un agente.
- **Writes concurrentes**: intents admitidos mantienen un commitment
  temporal que la médula usa para serializar paths compartidos.

## Superficie HTTP (:8084)

- `GET /api/v1/subagents/contracts` — los contratos (uno por agente
  registrado; ver `docs/SUBAGENT_REGISTRY.md` para el conteo vigente) +
  `stats` vivas del
  event bus (executions, success_rate, capacity_pct, p95_ms) por agente.
- `GET /api/v1/subagents/capacity` — cada fila ahora incluye `contract`
  (mismo objeto) junto a las métricas. El dashboard consume esto sin
  cambios de frontend.
- `POST /api/v1/subagents/smoke` — corre las **smoke probes**
  (`SMOKE_PROBES` en `agent_contracts.rs`, hoy 10 sondas): una ejecución mínima por cada
  agente `delegates_http`, en paralelo y con timeout de 50s. Responde
  `{total, passed, failed, results[]}` con `ok`, `wall_ms`, `error` y
  `result_preview` por agente. Es el diagnóstico vivo del wiring
  agente→sidecar: detecta parámetros no forwardeados, sidecars caídos o
  endpoints movidos sin adivinar qué probar. Proxy Express:
  `POST /api/v1/autonomous-rust/smoke`.
- `GET /api/v1/subagents/overview` — snapshot agregado del orquestador (conteo de agentes, contratos, presets de `/compose`, métricas del event bus).
- `POST /api/v1/subagents/compose` — compone pipelines multi-agente declarativos o vía presets (`health_audit`, `docs_cycle`, `repo_audit`, `full_quality`). Protegido por `x-agent-vc` (`subagents:execute`, modo `enforce`).

## Artifacts (`result.artifacts[]`)

Convención de salida para resultados **revisables por humanos** (plan,
diff, screenshot, reporte, log). Un agente que produce un artefacto tangible
puede incluir en su `result`:

```json
"artifacts": [
  {
    "kind": "plan|diff|screenshot|report|log|file",
    "name": "implementation-plan.md",
    "path": "docs/plans/x.md",
    "uri": "file://... | https://... | data:...",
    "mime": "text/markdown",
    "summary": "qué contiene en una línea"
  }
]
```

Reglas:

- `kind` es obligatorio; `path` O `uri` debe estar presente.
- `path` es relativo al workspace root y debe existir en disco.
- Los agentes que ya lo declaran en `outputs`: PatchAgent (diff),
  PlanningAgent (plan), BrowserAgent (screenshot — ver abajo).
- El IDE/dashboard puede renderizar `artifacts[]` sin parsear el result
  completo — es la superficie de "Agent Edits" / review UX.

## Pares de dúo (`DUO_PAIRS`)

Además de contratos por agente, `agent_contracts.rs` declara **pares
proposer↔verifier** para el Duo Engine (`docs/DUO_ENGINE.md`):

```rust
pub struct DuoPair {
    pub name: &'static str,
    pub task_types: &'static [&'static str], // keywords duo_*/debate_*
    pub proposer: &'static str,              // cualquier write_scope
    pub verifiers: &'static [&'static str],  // solo read_only/llm_generate/delegates_http
    pub max_rounds: u8,
    pub notes: &'static str,
}
```

Pares actuales: `analysis-duo`, `codegen-verify`, `docs-duo`,
`facts-duo`, `patch-verify`, `plan-verify`, `security-duo`. Helpers:
`duo_pair_for_name`, `duo_pair_for_task_type`, `duo_pair_for_proposer`,
`duo_verifier_scope_allowed`, `duo_pairs_json()` (para `/duo/pairs`).

Invariantes forzadas por tests (`every_duo_pair_is_valid` +
`every_duo_verifier_is_safe`): proposer y verifiers existen en
`CONTRACTS`, son agentes distintos, los verifiers **nunca** tienen
write_scope mutante, y `max_rounds` está en 1..=5.

## Cobertura forzada

`cargo test --lib agent_contracts` incluye `every_registered_agent_has_contract`:
falla si un agente registrado no tiene contrato, o si un contrato apunta
a un agente no registrado. También `every_delegates_http_agent_has_smoke_probe`
(todo `delegates_http` necesita sonda), `contract_references_exist_on_disk`
(ninguna `references[]` apunta a un archivo fantasma) y
`casino_doc_params_covered_by_contract` (todo parámetro que
`docs/CASINO_GAMES.md` documenta debe estar en `inputs` del contrato —
drift doc↔código detectado en CI).
**Agregar un agente al orchestrator ⇒ agregar su contrato en el mismo
commit; si es `delegates_http`, también su smoke probe.**

## Cómo agregar un agente nuevo

1. Implementar el struct + `impl Subagent` en `subagents/`.
2. Registrarlo en `SubagentOrchestrator::with_prediction_bridge` y sus
   keywords en `AgentRegistry::new()` + `resolve_agent_with_prediction`.
3. Agregar su `AgentContract` en `CONTRACTS` (orden alfabético).
4. `cargo test --lib agent_contracts` debe pasar.
5. Documentar en `docs/SUBAGENT_REGISTRY.md` si tiene comportamiento
   no obvio (scheduler, circuit breakers, deps externas).

## Relación con otros módulos

- `agent_capabilities.rs` (`AgentCapabilitiesRegistry`) es un registry
  LEGACY de capacidades abstractas (code_generation, testing...) — no
  está cableado al orchestrator. Los contracts son la fuente operativa.
- Métricas vivas: `event_hub.rs` (`capacity_snapshot`, `stats_snapshot`).
- Registry humano: `docs/SUBAGENT_REGISTRY.md`.

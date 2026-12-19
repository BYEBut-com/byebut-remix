# Regla: SWARM-FIRST — el enjambre ejecuta, el agente externo habilita

> Directiva del usuario 2026-12-19. Complementa AGENTS.md §1.2 (regla madre).
> Aplica a TODO agente externo que trabaje en este repo: Devin, Kiro, Cursor,
> Claude Code, Windsurf, Codex, Copilot, Gemini CLI, Antigravity.

## La división de trabajo

**El Swarm labura. El agente externo habilita, enruta y monitorea.**

- El trabajo de producto/código (features, fixes, tests, docs de producto,
  specs, auditorías) se ejecuta vía el enjambre Rust (:8084):
  `POST /api/v1/subagents/mission/{name}` (misiones en `.agents/missions/*.json`),
  `/subagents/execute`, `/subagents/pipeline`, `/subagents/goal`,
  `/subagents/workflow`, `/subagents/compose`, `/subagents/duo`.
- El agente externo NO implementa código de producto directamente. Su rol es:
  1. **Habilitar**: declarar missions/steps con ownership claro (Nervio),
     verificar que los endpoints/sidecars estén vivos (`npm run session:check`).
  2. **Enrutar**: elegir el agente/task_type correcto según
     `docs/AGENT_CONTRACTS.md` y `docs/SUBAGENT_REGISTRY.md` — o dejar que
     `mission_deducer` deduzca cuando la misión es abierta.
  3. **Monitorear**: poll `/api/v1/subagents/tasks/{id}` y `/subagents/overview`,
     leer resultados, verificar con los 3 lentes.

## Cuándo el agente externo SÍ toca código

Solo cuando el swarm no puede o el loop está roto:

- **Capacidad faltante**: el swarm no tiene el agente/contrato para el trabajo
  (ej: credenciales OAuth externas, acciones que requieren cuenta humana).
- **Loop roto**: la ejecución falla en loop, el endpoint está caído, el gate
  rechaza por bug de infra, el deducer elige mal de forma sistemática.
- **Fix de infraestructura del propio loop**: endpoints, wiring, configs,
  hooks, docs de doctrina, scripts de setup/ops.

## Cómo lanzar trabajo al swarm

1. Escribir `.agents/missions/<nombre>.json` con `goal`, `domain`,
   `deduce:true` para misiones abiertas o `steps[]` explícitos
   (`agent_name` + `task_type` + `parameters` según AGENT_CONTRACTS).
   `context_from_results:true` en un step le pasa los resultados anteriores.
2. `POST http://127.0.0.1:8084/api/v1/subagents/mission/<nombre>?key=$SIDECAR_API_KEY`
   con body `{"background":true}` → devuelve `task_id` para polling.
3. Monitorear `/api/v1/subagents/tasks/{task_id}` hasta completed/failed.
4. Si falla por deducción pobre → reescribir con `steps[]` explícitos
   (evidencia 2026-12-19: deducer por keywords eligió DebtTrackerAgent para
   una misión de UX — "deuda"→"debt").

## Lo que NO cambia

- Precedencia de fuentes, prohibiciones y verificación (3 lentes) intactas.
- El swarm también comete errores: sus outputs se auditan igual que los del
  agente externo. Mock Transparency aplica a ambos.
- Trabajo que requiere credenciales/cuentas externas sigue siendo 👤 humano.

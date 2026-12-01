# Improvement Loop — Mission Control del swarm

> Implementado 2026-12-01. Driver persistente que conecta la maquinaria
> existente (missions, subagentes :8084, Compass/Escuadra, Scribe) en un
> ciclo de mejora continua con guardarraíles de autonomía acotada.

## Qué es

`scripts/improvement-loop/driver.mjs` — proceso Node bajo pm2
(`byebut-improvement-loop`) que cada `LOOP_TICK_MS` (default 2min):

1. Verifica kill switch (`.agents/data/improvement-loop/STOP` o `LOOP_STOP=1`).
2. Health check `:8084/health` — si cae, loguea y reintenta (no muere).
3. Toma el siguiente item `pending`/`scheduled` de `.agents/loop/queue.jsonl`
   rotando frentes `monitor → simplify → e2e_gap → innovate`.
4. Ejecuta según `kind` y registra resultado en
   `.agents/data/improvement-loop/log-YYYY-MM-DD.jsonl` + `report.md`.

## Cola

`.agents/loop/queue.jsonl` — un item por línea:

```json
{
  "id": "unique-id",
  "front": "monitor|simplify|e2e_gap|innovate",
  "kind": "mission|execute|probe|script",
  "ref": "nombre-mission (.agents/missions/*.json)",
  "agent_name": "...",
  "task_type": "...",
  "parameters": {},
  "urls": ["..."],
  "files": ["..."],
  "cmd": ["..."],
  "timeout_ms": 900000,
  "recurring_ms": 1800000,
  "not_before": "ISO-8601",
  "mutating": false,
  "status": "pending"
}
```

- `kind=mission` → `POST :8084/api/v1/subagents/mission/{ref}` background + poll `/tasks/{id}`.
- `kind=execute` → `POST :8084/api/v1/subagents/execute` background + poll.
- `kind=probe` → HTTP GET a `urls` + lee métricas de `files` JSON (compass/square).
- `kind=script` → spawn comando fijo; `${VAR}` se interpola desde `.env`/`process.env` (nunca escribir secrets en la cola).
- `recurring_ms` → tras éxito vuelve a `scheduled` con `not_before = now + recurring_ms`.
- Fallos → reintenta con backoff (30s→5min) hasta `LOOP_MAX_ATTEMPTS` (3) → `failed`.

## Mutating = pending_human (nunca auto)

Items que escriben código/docs del workspace NO corren solos — pasan a
`pending_human` y esperan implementación verificada por squads Devin:

- Agentes: `CodeGenerationAgent`, `PatchAgent`, `WorkspaceWriterAgent`,
  `WarningCleanerAgent` (write_scope real verificado en `agent_contracts`).
- Task types: `code_generation`, `code_patch`, `write_document`,
  `apply_patch`, `workspace_write` y duos mutantes
  (`duo_codegen`, `duo_docs`, `duo_patch` + variantes `debate_*`).
- `AutoRepairAgent` es `read_only` (genera findings, no aplica) → puede correr.
- Override explícito: `LOOP_ALLOW_MUTATING=1` (no recomendado sin humano).

## Operación

```bash
npm run loop:once      # un tick de prueba
npm run loop:start     # pm2 start (una vez; pm2 save para persistir)
npm run loop:status    # pm2 describe + resumen de cola
npm run loop:stop      # pm2 stop
npm run loop:kill      # STOP file — el driver sale en el próximo tick
node scripts/improvement-loop/driver.mjs --enqueue mas-items.jsonl
node scripts/improvement-loop/driver.mjs --dry-run
node scripts/improvement-loop/expire-approvals.mjs [--dry-run]  # janitor approvals stale
```

## Approval janitor

`scripts/improvement-loop/expire-approvals.mjs` corre como item recurrente
(`m-approval-janitor`, cada 6h): deniega (`decision:"deny"`,
`decided_by:"approval-janitor"`) toda repair-approval pending más vieja
que `APPROVAL_TTL_HOURS` (default 48h). Una aprobación de hace días no
debe ejecutarse con contexto viejo (ej. `sleep_service` pedido desde un
panel manual); el agente puede re-pedirla con contexto fresco y, si el
gate lo permite, se auto-aprueba. Además de la edad, el janitor verifica
**contexto del target** (capa 2): `params.service` debe existir en pm2 y
estar online para acciones sleep/restart/sweep (offline para wake/start),
y `target_path`/`path`/`file`/`dir` deben existir en disco — si el objeto
de la acción desapareció o cambió de estado, se deniega como
`stale_context` aunque sea reciente. Las decisiones quedan en el log JSONL.

## Estado y reportes

- `.agents/data/improvement-loop/log-YYYY-MM-DD.jsonl` — traza append-only.
- `.agents/data/improvement-loop/report.md` — resumen por estado/frente + log tail.
- `.agents/data/improvement-loop/STOP` — kill switch.
- `.agents/loop/queue.jsonl` — la cola (runtime; `queue.seed.jsonl` es la semilla inicial, merge por `id`).

## Límites honestos

- El driver NO escribe código ni reinicia servicios — eso queda para
  squads con verificación (tsc/tests) o para el humano vía repair gate.
- Missions LLM-dependientes pueden fallar por rate limits de providers
  gratuitos — el backoff lo absorbe; las deterministas no dependen de LLM.
- `pending_human` se revisa al volver: `node scripts/improvement-loop/driver.mjs --status`.

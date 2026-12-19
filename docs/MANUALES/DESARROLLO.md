# Manual de Desarrollo — ByeBut

> **Qué es**: cómo se ejecuta trabajo en este repo — protocolo, missions, verificación.
> **SWARM-FIRST**: el producto lo construye el swarm; este manual es para habilitarlo, no para reemplazarlo.
> **Invalidan este manual**: cambio de endpoints del sidecar, nuevo formato de mission, cambio de gates (binning/containment/nervio).

## 1. Protocolo de tarea (resumen — el completo está en AGENTS.md §6)

1. `npm run session:check` — preflight obligatorio.
2. Entender contra disco (fuentes de verdad de AGENTS.md §2).
3. **Decidir quién ejecuta**: si el swarm puede, se lanza como mission/task (§3). El agente externo solo toca código cuando el swarm no puede, el loop falla, o es infra del loop.
4. Implementar → verificar (test/typecheck más específico) → actualizar docs vivos → knowledge-distill si hubo aprendizaje reusable.

## 2. Verificación canónica

| Área | Comando |
|---|---|
| Typecheck landing | `cd landing-next && npx tsc --noEmit` |
| Tests landing | `cd landing-next && npx vitest run` (o archivo específico) |
| Tests server | `cd server && npx vitest run` |
| Wiring | `npm run wiring:contract` |
| KeepHonest | `npm run keep:honest` |
| Docs vs disco | `npm run docs:verify` |
| Facts | `node scripts/docs/gen-facts.mjs` |
| Preflight | `npm run session:check` |

## 3. Missions — contrato operativo

### Formato

```json
{
  "name": "kebab-case-fecha",
  "goal": "qué se quiere lograr (una línea)",
  "domain": "área: react nextjs ux frontend ...",
  "deduce": false,
  "auto_execute": true,
  "stop_on_failure": false,
  "parallel": false,
  "synthesize": true,
  "steps": [{ "agent_name": "...", "task_type": "...", "parameters": {} }],
  "acceptance": ["criterios verificables"]
}
```

### Reglas duras (aprendidas por las malas — 2026-12-19)

- **`deduce:false` + `steps[]` explícitos**: el deductor es keyword-naive; para trabajo real declarás los pasos.
- **WorkspaceWriterAgent**: `task_type:"plan_step"` (NO `write_docs` — mapea a familia "write" grado B y la celda del agente es C → SILICON REJECTED). `parameters` exige `task_id`, `file_path`, `description`, `mode` (`Create`|`Overwrite`|`Append` exacto) + `instruction` para que el oráculo genere contenido. NUNCA pasar la instrucción en `content` (escribe basura literal).
- **PatchAgent**: dos caminos — `instruction` (el oráculo genera `edits`, solo en mission path) o `edits:[{search,replace}]`/`ops[]` explícitos (determinístico, usar cuando el cambio se conoce exacto). En `/pipeline` directo `instruction` sola NO alcanza.
- **DocsVerifierAgent**: `parameters.files[]` (array de paths) o `claims[]`/`text` — no `files` suelto ni a otro nivel.
- **NERVIO**: cada write declara `write_intent`; paths solapados entre missions paralelas chocan. Para docs compartidos (`docs/*`), serializar missions o aceptar retry.
- **Contención**: rachas de fallos suspenden pares `agente|task_type` por 1h y abren circuit breakers. Antes de reintentar en loop, mirar `/api/v1/subagents/containment/status` y `agent_dlq.jsonl`.

### Launch

```bash
# Contra el slot ACTIVO (leer .local-runtime/subagent-active.json — hoy :9084)
curl -X POST "http://127.0.0.1:9084/api/v1/subagents/mission/MI_NAME?key=$SIDECAR_API_KEY"
# Pipeline ad-hoc de steps:
curl -X POST "http://127.0.0.1:9084/api/v1/subagents/pipeline?key=$SIDECAR_API_KEY" \
  -H 'Content-Type: application/json' -d '{"steps":[...],"stop_on_failure":false}'
```

## 4. Decisiones de diseño no negociables (apuntan a AGENTS.md)

- Contratos auth/schema/endpoints: AGENTS.md §4.
- Tres lentes en todo lo que toque wiring/métricas/docs: `.agents/rules/three-lenses-verification.md`.
- Oracle-first: consultar al predictor antes de decisiones de diseño (`.agents/rules/oracle-first-design.md`).
- Prohibiciones y deuda técnica intencional: AGENTS.md §8.
- Excepciones temporales y bleeding edge: AGENTS.md §18-19.

## 5. Dónde va cada archivo nuevo

- Docs de producto/decisión → `docs/`
- Manuales de flujo → `docs/MANUALES/`
- Missions → `.agents/missions/`
- Reglas de agente → `.agents/rules/` o `AGENTS.md` (solo invariantes)
- Scripts → `scripts/` (nunca raíz — hay ruido acumulado, ver AGENTS.md §3)

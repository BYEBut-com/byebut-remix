# Playbook — Arnés, sensores y loop de corrección (Kiro + otros agentes)

Fecha: 2026-08-27  
Repo destino: `C:\Users\byebu\Desktop\ByeBut Remix`  
Pack: `artifacts/KIRO_HARNESS/`

Esto no es un prompt más. Es un **sistema operativo de agentes**: contexto persistente, sensores que dicen cuándo/dónde/por qué, ledger de decisiones, y un loop que obliga a corregir cuando se desvían.

## El problema real

Kiro (y cualquier coding agent) optimiza “completar el turno”. Sin arnés pasa esto:

- No hay rastro de _por qué_ eligió X
- El siguiente chat no sabe qué se decidió
- El agente se auto-aprueba
- Inventa scope (Ceibal, E2E “completo”, Rust-agent-prod)
- No hay bench del _repo_, solo vibe

El modelo es el fulcro. El harness es la palanca. Acá movemos la palanca.

## Arquitectura del pack

```
AGENTS.md                          # contrato corto, siempre on
.kiro/steering/                    # contexto técnico + producto + honestidad
.kiro/hooks/                       # sensores en el loop de Kiro
.kiro/agents/                      # orchestrator / implementer / reviewer / security
.kiro/skills/                      # workflows on-demand
.kiro/harness/sensors/             # Python determinista (Windows-ok)
.kiro/trace/                       # memoria entre sesiones
```

Capas, de más barato a más caro en tokens:

1. **Steering corto** (always) — reglas que no pueden olvidarse
2. **Hooks + scripts** — no le pidas al LLM que “se acuerde de loguear”
3. **Skills** — se cargan cuando el pedido matchea
4. **Custom agents** — roles con tools distintos
5. **Specs Kiro** — trabajo ≥3 archivos

Error clásico: meter todo en steering. Eso pudre el context window y el agente ignora la mitad.

## Sensores — cuándo, dónde, por qué

| Hook             | Cuándo             | Dónde escribe                                   | Por qué existe                                      |
| ---------------- | ------------------ | ----------------------------------------------- | --------------------------------------------------- |
| SessionStart     | Arranca el chat    | stdout → contexto del agente + `trace/sessions` | No amnesia: ve contract, last decisions, deviations |
| UserPromptSubmit | Mandás un mensaje  | sessions jsonl + reminder                       | Empuja a crear contract si no hay                   |
| PreToolUse       | Antes de cada tool | block exit 2 o warning                          | Bloquea `.env`, writes sin contract, avisa claims   |
| PostToolUse      | Después del tool   | sessions jsonl                                  | Trazabilidad de tools/paths                         |
| PostFileSave     | Guardó un file     | sessions + claim-scan                           | “dónde” exacto + hits de marketing mentiroso        |
| Stop             | Terminó el turno   | reminder stdout                                 | Si hubo writes y no hay decision log, lo grita      |
| Pre/PostTaskExec | Spec task          | ledger                                          | Une specs Kiro con el contract                      |

El PreToolUse es el único que **bloquea** (exit code 2). El resto observa e inyecta texto. No automatizamos el producto. Automatizamos la _disciplina_.

## Feedback loop (esto es lo que corrige)

```
                    humano
                      │
                      ▼
                 CONTRACT
                      │
          ┌───────────┴───────────┐
          ▼                       ▼
        PLAN                  non-goals
          │
          ▼
     IMPLEMENTER  ──────►  self-check (no vale como done)
          │
          ▼
      REVIEWER  (otro agente, tools de write recortados)
          │
     PASS │ FAIL
          │    └── DEVIATION (dónde / qué / por qué / fix)
          │              │
          │              └── loop ≤3 ──► si 3: STOP + humano
          ▼
        BENCH (repo, no LMSYS)
          │
          ▼
      DECISION LOG  → tarea cerrada
```

Regla de oro: **quien genera no evalúa**. El `reviewer` tiene `write` excluido a propósito.

## Benchmarks reales (no el leaderboard de Kiro)

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
python .kiro/harness/sensors/bench.py --suite claims
python .kiro/harness/sensors/bench.py --suite all
```

Hoy miden cosas que _siempre_ existen:

- hay contract activo
- git responde
- los sensores están
- el session_start inyecta contexto
- claim-scan sobre landings/README/T&C

Skip ≠ pass. Si no hay `package.json` o `cargo`, el bench de web/agent sale `skip` con razón. El reviewer decide si ese skip es aceptable _para ese contract_.

Cuando el repo tenga runners estables, agregá en `bench.py`:

- test del paquete tocado
- typecheck
- lighthouse de la landing estática
- `cargo test` del crate tocado

No fingas un bench que no corre en tu Windows.

## Cómo se usa el día 1 (30 min)

1. Copiá el pack a la raíz del repo (ver `KIRO_HARNESS/README_INSTALAR.md`).
2. Pegá el snippet de gitignore.
3. En Kiro, elegí el agente `orchestrator` o pegá `MASTER_PROMPT.md`.
4. Primera tarea de prueba, propositalmente chica:

```
Creá un contract para: añadir un comentario HTML invisible NO.
En serio: contract de prueba que solo escribe
.kiro/trace/contracts/ACTIVE.md y corre bench smoke.
No toques producto.
```

5. Confirmá que `session_start` inyecta el bloque `HARNESS CONTEXT`.
6. Recién ahí le das una tarea real (header/landings, agent, lo que sea).

## Cómo se usa con _otros_ agentes (Cursor, Claude Code, Codex, Aider)

No tienen hooks de Kiro. Les queda:

- `AGENTS.md` en la raíz (casi todos lo leen)
- el master prompt pegado
- los scripts a mano: `bench.py`, `claim_scan.py`
- la convención de `trace/contracts|decisions|deviations`

Si el otro agente no puede ejecutar hooks, **el humano corre el bench y el claim-scan** antes de merge. El harness no es magia. Es un checklist que deja archivos.

## Otras palancas que sí suben eficiencia (sin automatizar el producto)

1. **Una sesión = una tarea.** `/chat new` cuando cambia el goal. Compactar contexto sucio es más barato que dejar que alucine con un hilo de 3 horas.
2. **Subagentes para explorar.** No explotes el repo y edites en el mismo contexto. El orchestrator lee; el implementer escribe.
3. **Specs Kiro para lo gordo.** Requirements (EARS) → design → tasks. El harness engancha Pre/PostTaskExec.
4. **Permission model.** Deny writes a `.env` y delete de `.kiro/hooks`. Ask para commit/push.
5. **Budget de archivos.** Default 12. Fuerza a partir el trabajo.
6. **Steering lean.** Si un archivo de steering supera ~200 líneas, es skill o reference, no always-on.
7. **Knowledge / index del repo** cuando el tree sea grande. Steering no reemplaza eso.
8. **No dejes que el agente “actualice el harness”** como parte de una feature. El harness es un contract aparte.
9. **Review humano en 3 gates:** claims, datos de menores, money/crypto. El resto puede ir más rápido.
10. **Cadencia de poda.** Cada upgrade de modelo, recortá reglas que ya no hacen falta. Harness que crece sin techo se vuelve ruido.

## Qué _no_ hacer

- Desactivar hooks “porque molestan”
- Dejar que el implementer se auto-review
- Meter Hospital/Ceibal/ESG de un markdown de julio “porque estaba en el repo”
- Usar Coding Agent Index / Terminal-Bench como criterio de done
- Pedirle al LLM que sea el sensor (olvida, miente, se lo saltea)

## Definición de done de _cualquier_ tarea

- [ ] Contract en `trace/contracts/` + `ACTIVE.md`
- [ ] Diff dentro de in-scope
- [ ] Reviewer `PASS`
- [ ] Bench del contract `pass` o `skip` justificado
- [ ] Decision log escrito
- [ ] Si hubo desvío: deviation file + loops ≤3

Si falta uno, no está done. Punto.

## Conflicto de docs del propio proyecto

Hay dos lineas en memoria:

- 6 Ago: foco único FAMILIA
- 17 Ago: GTM Empresas → Familias → Escuelas

Este harness toma **17 Ago** como GTM y **6 Ago** como regla de honestidad/anti-scope-histórico. Si vas a cambiar eso, es decisión humana en `trace/decisions/`, no un side-effect de un agent.

## Swarm runtime (agentes propios Rust / Python)

El pack `SWARM_HARNESS/` aplica el mismo contrato al sidecar:

- crate `swarm-harness` entra en `SwarmOrchestrator` — no es un 7º agente
- Device Agent Python solo aplica comandos con `gate=execute` + `correlation_id`
- Node bridge no inventa comandos sin correlation id
- benches: `cargo test` adentro del crate

Cableado: `SWARM_HARNESS/INTEGRATION.md`.

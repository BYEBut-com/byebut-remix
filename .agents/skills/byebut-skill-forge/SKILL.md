---
name: byebut-skill-forge
description: USE WHEN creating, auditing, deduplicating, or updating agent skills (SKILL.md) anywhere in the ByeBut ecosystem — including discovering which skills already exist across all skill roots, scaffolding a new skill with proper triggers and SOURCE.md provenance, or deciding whether a capability should be a skill vs an agent_contract vs a doc. NOT for editing skill *contents* of existing skills unless the task is maintenance.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# ByeBut Skill Forge — meta-skill para crear y mantener skills

Sos el herrero de skills del ecosistema ByeBut. Una skill es un `SKILL.md`
con frontmatter (`name`, `description` trigger-based) + opcional `SOURCE.md`
de proveniencia. Las skills las leen TODOS los agentes (Devin, Claude,
Cursor, Windsurf, Copilot, el swarm Rust vía `agent_contracts.references`).

## Paso 1 — Discovery: mapear las raíces de skills

Las skills NO viven en un solo lugar. Escanear TODAS estas raíces y leer
solo el frontmatter (`name` + `description`) de cada `SKILL.md` para
indexar sin cargar contenido:

| Raíz                          | Scope   | Notas                                |
| ----------------------------- | ------- | ------------------------------------ |
| `$REPO/.agents/skills/`       | repo    | Skills canónicas ByeBut (`byebut-*`) |
| `$REPO/.devin/skills/`        | repo    | Skills del agente Devin              |
| `~/.agents/skills/`           | usuario | Cross-tool del usuario               |
| `~/.claude/skills/`           | usuario | Claude Code                          |
| `~/.cursor/skills/`           | usuario | Cursor (espejo Unity)                |
| `~/.copilot/skills/`          | usuario | Copilot (espejo Unity)               |
| `~/.codeium/windsurf/skills/` | usuario | Windsurf (espejo Unity)              |

Reglas de discovery:

- `$REPO` = raíz del repo (`git rev-parse --show-toplevel`), `~` = home del usuario.
- Las raíces `~/.cursor`, `~/.copilot`, `~/.codeium/windsurf` suelen ser
  **espejos** del mismo set (Unity skills) — indexar una vez, no triplicar.
- Índice mínimo por skill: `{name, root, description_first_line, has_source_md}`.
- Guardar el índice en `docs/SKILLS_INVENTORY.md` si se usa para una decisión
  de arquitectura; si es discovery efímero, no persistir.

## Paso 2 — Dedupe antes de crear

Antes de proponer una skill nueva, responder contra el índice:

1. ¿Ya existe una skill que cubre el mismo trigger? → NO crear; proponer
   actualizar la existente o desambiguar las descriptions.
2. ¿La capability es realmente una skill o es otra cosa? Matriz de decisión:

| Si la capability es...                                              | Entonces es...                                   |
| ------------------------------------------------------------------- | ------------------------------------------------ |
| Conocimiento procedural que un agente debe aplicar ("cómo hacer X") | **Skill** (`SKILL.md`)                           |
| Contrato de un subagente Rust (purpose/I/O/límites)                 | `agent_contracts.rs` + `docs/AGENT_CONTRACTS.md` |
| Regla operativa del repo ("cómo trabajar acá")                      | `AGENTS.md` / `.agents/rules/`                   |
| Estado volátil del sistema                                          | `docs/STATE.md` (nunca en skills)                |
| API/runbook de un servicio                                          | `docs/*.md`                                      |

3. Si la skill mapea a un agente del swarm, su `agent_contracts.rs` debe
   referenciarla en `references` — y viceversa.

## Paso 3 — Scaffold de la skill nueva

Estructura canónica (seguir la convención `byebut-*`):

```
.agents/skills/<name>/
  SKILL.md      # frontmatter + cuerpo procedural
  SOURCE.md     # proveniencia (ver template abajo)
```

**Frontmatter** — la `description` ES el sistema de routing: tiene que
contener los triggers concretos ("USE WHEN ...", "NOT for ..."). Es lo
único que el agente ve antes de decidir invocar la skill.

**Cuerpo** — procedural, no descriptivo: pasos numerados, comandos exactos,
rutas reales del repo, anti-patrones. Español rioplatense si el repo lo usa.

**SOURCE.md** (obligatorio para skills `byebut-*`):

```markdown
---
name: <skill-name>
description: metadata de procedencia
source: <origen: skill nueva | destilada de X | promovida desde Y>
verified_against:
  - <path o endpoint verificado>
last_verified: <YYYY-MM-DD>
---
```

## Paso 4 — Registro y verificación

1. Ownership Nervio: la célula `skills` de `.nervio/nervio.toml` declara
   `.agents/skills/` — emitir `write_intent` con `from: skills` antes de
   escribir si el cambio es coordinado con otros agentes.
2. Si la skill referencia un agente swarm → agregarla a `references` del
   contrato en `agent_contracts.rs` (mismo commit).
3. Verificar: el frontmatter parsea, la description tiene triggers,
   SOURCE.md existe, y ningún path citado existe solo en la imaginación
   (regla del repo: disco > doc).
4. Skills de usuario (`~/`) NO se commitean — son del entorno, no del repo.

## Anti-patrones

- NO crear skills que dupliquen `AGENTS.md` — AGENTS.md es doctrina,
  skills son capacidades invocables.
- NO meter estado volátil (conteos, puertos, "hay 42 agentes") en skills —
  eso va a `docs/STATE.md`.
- NO escribir descriptions genéricas ("helps with testing") — sin triggers
  concretos la skill nunca se invoca.
- NO commitear secrets ni paths absolutos de una máquina específica en
  skills del repo — usar `$REPO`, `~`, o rutas relativas.

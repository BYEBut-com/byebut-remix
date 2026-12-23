# SKILLS_SWARM_SPEC — Enjambre de Skills Ejecutables

> **Estado**: ✅ Spec iterada contra el sistema real (2026-12-21) — pendiente de implementación por fases, delegación definida en §8.1.
> **Autor**: sesión Devin + humano.
> **Precedencia**: este doc es diseño; si contradice disco, gana disco y se corrige.

## 1. Visión

Hoy una skill es un `SKILL.md` — conocimiento procedural que un agente lee si el
routing del system prompt lo decide. Funciona, pero es **pasivo**: no se puede
medir, no se dispara sola, no reporta salud, y cada agente la interpreta a su
manera.

El objetivo: convertir las skills en un **enjambre de capacidades** — cada una
declarativa, enrutable, ejecutable por el mejor executor disponible, medida por
eventos reales y auditada con los tres lentes. No es un enjambre de agentes:
es un enjambre de *capacidades* donde el agente es solo uno de los executors
posibles.

La frase que lo resume: **la skill dice QUÉ y CÓMO; el manifest dice QUIÉN la
ejecuta, CUÁNDO se despierta y CÓMO se mide; Nervio es el sistema nervioso que
transporta los eventos; el swarm Rust es el músculo cuando hace falta cómputo
real.**

## 2. Las 4 capas del modelo

```text
┌─────────────────────────────────────────────────────────────────┐
│ CAPA 4 — NERVIO (sistema nervioso)                                │
│   events.jsonl · ownership (.agents/skills/) · medula rejects     │
│   → transporte de eventos, coordinación de writes, prueba de vida │
├─────────────────────────────────────────────────────────────────┤
│ CAPA 3 — TELEMETRÍA + AUDITORÍA                                   │
│   skill.invoke / skill.ok / skill.fail / skill.latency            │
│   skills:audit (tres lentes) · skills:health → Compass/Escuadra   │
├─────────────────────────────────────────────────────────────────┤
│ CAPA 2 — MANIFIESTO (contrato declarativo por skill)              │
│   skill.json: triggers, executor, events, health, references      │
├─────────────────────────────────────────────────────────────────┤
│ CAPA 1 — SKILL (conocimiento procedural)                          │
│   SKILL.md (frontmatter + pasos) + SOURCE.md (proveniencia)       │
└─────────────────────────────────────────────────────────────────┘
```

Regla de oro: **una skill sin manifest es legacy; un manifest sin SKILL.md es
un agente disfrazado** (eso es `agent-forge`, no esto). El manifest orquesta,
la skill instruye.

## 3. Formato del manifiesto

Cada skill gana un `skill.json` junto a su `SKILL.md` (o frontmatter extendido
`---` si el parser lo tolera — decidir en Fase 1; JSON separado es más
portable entre agentes que no parsean YAML completo).

```json
{
  "name": "byebut-motion-craft",
  "version": 1,
  "description": "Doctrina de motion/scroll para landings...",
  "triggers": {
    "keywords": ["landing", "scroll", "animación", "scrollytelling", "hero"],
    "paths": ["landing-next/src/**", "**/*.css"],
    "tools": ["write", "edit"],
    "semantic": true
  },
  "executor": {
    "type": "agent_doc",
    "fallback": "contract",
    "contract_ref": null,
    "script": null
  },
  "io": {
    "inputs": ["contexto de la tarea", "archivos target"],
    "outputs": ["código/componente", "decisiones de estilo"]
  },
  "events": {
    "auto": [],
    "on_invoke": ["skill.invoke", "skill.ok|skill.fail"],
    "cron": null
  },
  "health": {
    "requires": ["SKILL.md", "SOURCE.md"],
    "check_paths": ["landing-next/src/components/interactive/MotionPrimitives"],
    "max_source_age_days": 180
  },
  "references": ["docs/MANUALES/DISENO.md"],
  "provenance": { "source": "skill-forge", "last_verified": "2026-12-21" }
}
```

### 3.1 `executor.type` — los 4 tiers

| Tier | Tipo | Qué es | Cuándo usarlo |
|---|---|---|---|
| 0 | `agent_doc` | Status quo: un agente lee el SKILL.md y obedece | Conocimiento que requiere juicio (diseño, doctrina, debugging) |
| 1 | `script` | Comando determinista (`npm run skills:audit`) | Verificaciones, generación de inventario, transforms mecánicos |
| 2 | `hook` | Disparo automático en SessionStart/Stop/UserPromptSubmit/cron | Cosas que deben pasar SIEMPRE, sin depender de que el modelo se acuerde |
| 3 | `contract` | `agent_contract` Rust vía `/api/v1/subagents/*` | Ejecución con cómputo real, sidecars, pipelines multi-agente |

`fallback` define la degradación: si el executor primario no está disponible
(p.ej. sidecar caído), el manifest declara a quién recurrir o `null` = falla
honesta reportada por telemetría.

### 3.2 `events.auto` — auto-disparo

Los valores válidos mapean a infraestructura existente:

- `session_start` → hook SessionStart (`.devin/hooks.v1.json` ya existe)
- `session_stop` → hook Stop (ya existe, con session-proof)
- `prompt_match` → UserPromptSubmit hook que evalúa `triggers.keywords`
- `cron:<expr>` → scheduler pm2 (patrón de los 8 schedulers actuales)
- `nervio:<cell>` → suscripción a eventos del bus Nervio
- `endpoint:<path>` → POST externo o tarea encolada

**Regla**: un skill con `auto` NO vacío debe tener `executor.type != agent_doc`
o declarar explícitamente que su auto-disparo solo *prepara contexto*
(p.ej. inyectar un recordatorio), nunca que *ejecuta trabajo* sin humano/agente.

## 4. El registro: índice machine-readable

Hoy el "registro" de skills es el system prompt del agente + convención de
carpetas. Propuesta:

1. **`docs/SKILLS_INVENTORY.md`** — generado desde disco por
   `scripts/skills/gen-inventory.mjs` (patrón `docs:gen`/`gen-facts.mjs`).
   Tabla: name, raíz, executor, triggers (keywords count), health status,
   last_verified. Sección GENERATED, no editar a mano.
2. **`.harness/skills/index.json`** — el mismo índice en JSON para consumo
   machine (router, auditor, dashboard). Es el "mapa del enjambre".
3. **Dedupe automático**: el generador detecta descriptions solapadas
   (mismo trigger keywords ∩ >60%) y lo reporta como warning en `skills:audit`.

Raíces escaneadas (de skill-forge Paso 1): `.agents/skills/`, `.devin/skills/`,
`~/.agents/skills/`, `~/.claude/skills/`, `~/.cursor/skills/`,
`~/.copilot/skills/`, `~/.codeium/windsurf/skills/` (espejos Unity se indexan
una vez por hash de contenido).

## 5. Routing: quién decide invocar

Tres niveles, en orden de costo:

1. **Keyword/path matcher** (gratis, determinista): los `triggers.keywords`
   matchean contra el prompt del usuario y los paths de archivos tocados.
   Implementación: `scripts/skills/match.mjs` invocable desde hooks.
2. **Semantic routing** (opcional, Fase 3): embeddings vía prediction-sidecar
   o llm-sidecar para triggers difusos. Solo si el keyword matcher deja gaps
   medidos — no agregar complejidad sin evidencia.
3. **Fallback universal**: si nada matchea, no pasa nada. El enjambre NO debe
   interrumpir el flujo normal — es infraestructura de apoyo, no un peaje.

El router emite `skill.route` con `{skill, confidence, reason}` antes de
`skill.invoke`. Eso permite medir **precision/recall del routing**: skills
invocadas que fallan vs. skills que debieron invocarse y no se invocaron
(señalado por el humano o por post-hoc en session-proof).

## 6. Ejecución y degradación

```text
Evento/trigger → router → skill.json → executor
                                    ├─ agent_doc  → agente lee SKILL.md (status quo)
                                    ├─ script     → npm run <cmd> (determinista)
                                    ├─ hook       → inyección en hook existente
                                    └─ contract   → POST /api/v1/subagents/* (Rust)
```

- **Circuit breaker por skill**: si una skill falla N veces seguidas
  (default 3, configurable en manifest), el router la marca `degraded` y los
  eventos lo reportan — mismo patrón que `rustBridge.ts` Circuit Breaker.
- **Timeouts por tier**: script 30s, contract 120s, agent_doc sin timeout
  (lo maneja el agente).
- **Idempotencia**: skills con `executor.type` script/hook/contract DEBEN ser
  idempotentes o declarar `idempotent: false` + guardas en el script.

## 7. Telemetría y salud (tres lentes aplicado a skills)

### 7.1 Eventos (Nervio / event stream :8790)

| Evento | Cuándo | Payload mínimo |
|---|---|---|
| `skill.route` | Router decidió | name, confidence, reason, trigger_matched |
| `skill.invoke` | Executor arrancó | name, executor.type, session_id |
| `skill.ok` / `skill.fail` | Executor terminó | name, duration_ms, error_kind |
| `skill.skip` | Executor no disponible | name, reason (breaker open, sidecar down) |
| `skill.health` | Auditor corrió | name, lens_results {wiring, freshness, claims} |

Los eventos van al mismo stream que `session-proof.mjs` ya lee — el gate de
cierre por evidencia aplica igual: **un skill.execute sin verify posterior =
block**, con checks sugeridos por el manifest.

### 7.2 `npm run skills:audit` — tres lentes

| Lente | Check |
|---|---|
| **Wiring** | ¿El skill está referenciado por algún `agent_contract.references`, hook, o se invocó en los últimos 30d de eventos? Skill huérfano = warning. |
| **Freshness** | `SOURCE.md last_verified` < `max_source_age_days`; `check_paths` existen; frontmatter parsea. |
| **Claims** | Paths citados en el cuerpo existen en disco; triggers no contradictorios entre skills (dedupe); `executor.contract_ref` apunta a un contrato real en `agent_contracts.rs`. |

Salida: tabla por skill + exit code (0 = limpio, 1 = críticos). Se integra a
`session-check.mjs` como check opcional (`--skills`) y a Compass/Escuadra como
señal `skills_health`.

### 7.3 Presión de selección (mutación)

Las skills también evolucionan — misma doctrina que el portfolio:

- Skill invocada + `skill.ok` recurrente → candidata a promoción de tier
  (agent_doc → script si es mecánica, → contract si necesita cómputo).
- Skill nunca invocada en 90d → `stale`, auditor la marca; humano decide
  retirar o re-disparar triggers.
- Skill con fail rate >30% → `degraded` automático + evento `skill.mutate`
  que propone fix (via duo o AutoRepairAgent).
- Skill nueva destilada de sesión (knowledge-distill) → entra como
  `agent_doc` tier 0 con `last_verified` = hoy; solo sube de tier con evidencia.

## 8. Integración con piezas existentes (verificado contra disco 2026-12-21)

| Pieza existente | Rol en el enjambre |
|---|---|
| `byebut-skill-forge` (skill) | Creador: Paso 3 se extiende para generar `skill.json` scaffold |
| `agent-forge.mjs` | Cuando `executor.type=contract`, el forge genera las 3 capas Rust y el manifest linkea `contract_ref` |
| `agent_contracts.rs` `references` (~79 contratos) | Bidireccional: contrato → skills que detalla; manifest → `contract_ref` |
| `resolve_agent_with_prediction` + prediction-sidecar :8087 | El predictor puede rankear qué skill/contract conviene invocar — insumo para routing semántico (Fase 3) |
| `OracleScribeAgent` ("Toth") + `oracle-first-design` | Patrón a imitar: el oráculo consulta archivos reales antes de decidir; el router de skills debería hacer lo mismo con el inventario antes de sugerir |
| `docs/AGENT_ROLES.md` + `pantheon.rs` (figuras) | Los "cybercards" del swarm: cada skill puede tener ficha de rol equivalente en el inventario (nombre, dominio, qué hace) — display en dashboards |
| Arita / `rust-superarita-sidecar` :8096 + scoreboard `/admin/internal/arita` | Precedente de "robot con métricas propias" — el enjambre de skills puede tener su propio scoreboard interno si escala |
| `.agents/training/` + `canonical_rag.rs` + `byebut-knowledge-distill` | Trainers: la battery canónica es donde el conocimiento destilado de sesiones ya vive; skills nuevas nacen de ahí (tier 0) |
| `.nervio/nervio.toml` célula `skills` | Ownership de writes sobre `.agents/skills/` — intents antes de crear/editar skills en sesiones coordinadas |
| `hooks.v1.json` | Superficie de auto-disparo (SessionStart/Stop/UserPromptSubmit/PostToolUse) — ya corre capture/distill/verify en :8790 |
| pm2 schedulers (8 activos) | Patrón para `events.cron` (knowledge-harvest, canonical-sync, duo-loop, etc.) |
| `docs:gen`/`docs:verify` | Patrón para `skills:inventory`/`skills:audit` |
| `session-proof.mjs` | Gate de evidencia — skills con executor no-doc quedan sujetas a verify |
| `byebut-knowledge-distill` | Alimenta tier 0: destila conocimiento de sesión → SKILL.md + skill.json |

### 8.1 Delegación al swarm: quién construye qué (SWARM-FIRST)

Regla madre del repo: el código de producto lo ejecuta el swarm; el agente
externo habilita, enruta y monitorea. Aplicado a este spec:

| Fase | Trabajo | Executor primario | Verifier |
|---|---|---|---|
| 0 | `gen-inventory.mjs` + `SKILLS_INVENTORY.md` | Devin (infra de docs, todo lectura) o `CodeGenerationAgent` vía :8084 | `OMNI-TEST` / `docs:verify` |
| 1 | `skill.json` schema + `validate.mjs` + backfill manifests | Devin spec → swarm implementa (`PlanningAgent` plan → writer agents) | `SecurityAgent` (audit estático) + `skills:audit` mismo |
| 2 | `match.mjs` + hook UserPromptSubmit + eventos `skill.*` | Devin (wiring de hooks = infra del loop) + swarm para match logic | `session-proof` (evidencia de eventos) |
| 2b | Telemetría: eventos al :8790 | Devin (capture.mjs pattern ya existe) | `verify.mjs` del observer |
| 3 | Primer `executor.type=contract` + primer `events.auto` | `agent-forge` genera contrato → swarm ejecuta | `AutoRepairAgent` si falla + session-proof |
| 4 | Reporte de selección + propuestas de mutación | `ChiefOfStaffAgent` (propone, no ejecuta) → humano aprueba → skill-forge | `duo` proposer↔verifier antes de aplicar |

**Métricas de la delegación misma** (dogfooding): cada tarea delegada emite
`dev_outcomes` como cualquier otra; se mide por agente — tasks completadas,
verify pass rate, retrabajos. La primera entrega del enjambre ya debería
producir sus propios eventos `skill.*` para las skills que toque (p.ej.
`byebut-skill-forge` invocada durante backfill → `skill.invoke` + `skill.ok`).

### 8.2 Lo que NO se delega

- Decisiones de schema del manifest y anti-patrones → humano + spec (este doc).
- Promoción de tier y retiro de skills → siempre humano (presión de selección
  propone, no decide).
- Writes coordinados en `.agents/skills/` → Nervio intent obligatorio.

## 9. Roadmap por fases

### Fase 0 — Inventario (todo lectura, ~1 sesión)

- `scripts/skills/gen-inventory.mjs`: escanea las 7 raíces, parsea frontmatter,
  genera `docs/SKILLS_INVENTORY.md` + `.harness/skills/index.json`.
- Detecta duplicados por hash de contenido (espejos Unity) y por keywords.
- **Done**: inventario commiteado, reporte de duplicados/dedupe candidates.

### Fase 1 — Manifiesto + auditor (lectura + docs)

- Schema `skill.json` v1 (este doc §3) + validador `scripts/skills/validate.mjs`.
- `skills:audit` con tres lentes (§7.2), empezando liviano: freshness + claims
  (paths existen) — wiring/telemetry llega en Fase 2.
- `byebut-skill-forge` actualizado: scaffold genera `skill.json`.
- Backfill: manifests mínimos para las ~20 skills `byebut-*` del repo.
- **Done**: `npm run skills:audit` exit 0 en skills canónicas, warnings
  documentados para el resto.

### Fase 2 — Routing + telemetría (escritura acotada)

- `scripts/skills/match.mjs`: keyword/path matcher sobre prompt + paths.
- Hook `UserPromptSubmit` (o PostToolUse) que loguea `skill.route` al :8790.
- Eventos `skill.invoke/ok/fail` emitidos manualmente primero (agentes los
  reportan), automática después.
- `skills:health` integrado a session-check como check informativo.
- **Done**: 2 semanas de eventos reales → reporte de precision/recall y
  skills nunca invocadas identificadas.

### Fase 3 — Executors no-doc

- Skills mecánicas existentes se migran a `executor.type=script`
  (candidatas: verify-docs, gen-facts — ya son scripts, solo falta el manifest
  que las declare disparables).
- Primera skill `executor.type=contract`: elegir una que ya mapee a un
  subagente existente (ej. a11y → AccessibilityAgent) — NO crear agente nuevo.
- `events.auto` piloto: UNA skill con `session_stop` (ej. audit liviano de
  docs-freshness) demostrando auto-disparo end-to-end.
- **Done**: una skill corre sola en un hook, emite eventos, y el session-proof
  la cuenta como evidencia.

### Fase 4 — Presión de selección + mutación

- Reporte mensual (o scheduler) de salud del enjambre: invocaciones, fail
  rate, stale, degraded.
- Propuestas de mutación automáticas → swarm (duo proposer↔verifier) →
  aprobación humana → skill-forge aplica.
- Candidato a Dashboard: panel "Skills" en Compass con estado por lente.
- **Done**: el enjambre se auto-reporta, se auto-degrada y propone su propia
  evolución — el loop completo.

## 10. Anti-patrones (prohibiciones del modelo)

- ❌ Skill que ejecuta side-effects sin `executor.type != agent_doc` y sin
  idempotencia declarada.
- ❌ Auto-disparo que haga trabajo pesado en hooks — hooks tienen timeout
  5-15s; lo pesado va a scheduler o endpoint.
- ❌ Router que interrumpe: match = sugerencia, nunca bloqueo del prompt.
- ❌ Skill con estado volátil (puertos, conteos) — eso es STATE.md.
- ❌ Duplicar una skill por raíz de usuario vs repo sin marcar
  `mirror_of` en el manifest.
- ❌ `executor.type=contract` sin `agent_contract` real — verificar contra
  `agent_contracts.rs` en audit (lens claims).
- ❌ Promover tier sin evidencia de eventos (≥10 invocaciones, fail rate
  <10%) — la promoción es por mérito medido, no por intuición.

## 11. Límites honestos

- **Skills ≠ procesos**: el 80% del valor inmediato está en Fases 0-2
  (visibilidad + medición), no en auto-ejecución. No prometer autonomía total:
  el juicio sigue siendo del agente.
- **Cross-tool**: `~/.claude`, `~/.cursor`, etc. son espejos del usuario — el
  repo no los controla; el inventario los reporta pero no los muta.
- **Semantic routing es Fase 3+**: embeddings para 20-40 skills probablemente
  no paguen su complejidad; medir primero con keywords.
- **Ruido**: cada evento nuevo es carga en el stream :8790 y en session-proof.
  Mantener payloads mínimos y sampling si crece.

## 12. Definition of Done del enjambre (visão final)

Un humano escribe "hacé una landing nueva" y el sistema:

1. Router matchea `byebut-motion-craft` + skills de diseño → emite `skill.route`.
2. `SKILL.md` se invoca como contexto del agente (tier 0) — el agente diseña.
3. Al Stop, un hook dispara `skills:audit` (tier 2) → eventos `skill.ok/fail`.
4. Session-proof ve la evidencia; Compass muestra salud del enjambre.
5. En 30 días, el reporte de selección propone: "motion-craft sube a script
   para la parte de tokens; X skill nunca se usó, retirar".

Eso es "lo que le sigue" a un enjambre de agentes: **capacidades que se
descubren, se miden, se ejecutan por el mejor camino disponible y evolucionan
bajo presión de selección — con la misma doctrina KeepHonest que el resto
del sistema.**

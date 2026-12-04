# Análisis de Features Antigravity vs ByeBut (2026-12-04)

> **Fuente**: documentación oficial Antigravity (https://antigravity.google/docs/features/) + subpáginas relevantes.
> **Objetivo**: absorber mejoras aplicables al swarm ByeBut, detectar gaps donde estamos atrás, y priorizar P0.

## Arquitectura de Antigravity

App + CLI corren el mismo agente. 5 piezas de personalización:

- **Skills**: carpetas con `SKILL.md` (instrucciones por tarea)
- **Rules**: instrucciones persistentes por workspace
- **MCP servers**: herramientas externas vía Model Context Protocol
- **Hooks**: scripts JSON en etapas del ciclo de vida (pre-tool-call, post-model, stop)
- **Plugins**: bundle versionado (skills + rules + MCP + hooks + subagentes) con `plugin.json`

## Feature por feature: qué hace, qué tenemos, qué falta

### Núcleo del agente

| Feature                                                                                          | Qué hace                                                                                                                     | Equivalente ByeBut                                                                             | Gap / acción                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Orchestrator** (planner/executor split)                                                        | Modelo grande planifica, modelo rápido ejecuta; devuelve control al planificador                                             | `rust-llm-sidecar` :8092 con router UCB1 por `task_type` + `PredictionBridge` + DUO pairs      | Tenemos la mitad: router elige modelo por tarea pero no distingue rol planner/executor. Acción: dos tiers de UCB1 (planner/executor) en :8092.                                       |
| **Subagentes** (contexto limpio, paralelo)                                                       | `invoke_subagent` con workspace `inherit`/`branch`/`share`, estados running/idle/killed, panel `/agents`                     | :8084 con ~52 subagentes Rust, `agent_contracts.rs`, `DUO_PAIRS`, smoke probes, capacity stats | Estamos adelante en gobernanza (contratos + write_scope + smoke), atrás en aislamiento de workspace. Acción: worktree por subagente `workspace_write` cuando el task lo amerite.     |
| **Dynamic Workflows** (`/run-workflow`)                                                          | El agente escribe un script Python que orquesta agentes con `parallel()`/`pipeline()`, fases nombradas, script re-ejecutable | `goal_pipeline.rs`, missions JSON, DUO                                                         | Gap grande: no tenemos un "workflow script" declarativo. Acción: `POST /subagents/workflow` con DAG JSON de phases/parallel/depends_on reutilizando execute_steps_parallel/pipeline. |
| **Slash commands** (`/plan`, `/goal`, `/swarm`, `/teamwork`, `/boost`, `/schedule`, `/grill-me`) | Comandos en chat que disparan modos                                                                                          | Missions JSON + panels IDE + skills                                                            | Parcial. Acción: commands `.md` en `.agents/commands/` resueltos por IDE/CLI.                                                                                                        |
| **Menciones `@` + Quote**                                                                        | Referenciar archivos/reglas/conversaciones sin búsqueda                                                                      | No existe en IDE interno                                                                       | Gap de UX. Acción: parser de `@` en chat del IDE.                                                                                                                                    |
| **Transcripción de voz**                                                                         | STT en vivo con contexto conversacional                                                                                      | `server/routes/voice.ts` (SSE + PendingDecision con confirmación), `/speech/transcribe         | synthesize`, `VoiceRecorder.tsx`                                                                                                                                                     | Estamos adelante en concepto (decisiones pendientes por voz). Falta loop bidireccional estilo Gemini Live. Acción: si LLM router soporta streaming audio, exponer "voice mode" propio. |

### Seguridad y permisos

| Feature                                                     | Qué hace                                                                                                                                      | Equivalente ByeBut                                                                           | Gap / acción                                                                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Permissions** (`action(target)`, Deny>Ask>Allow, presets) | Motor unificado: cada operación sensible es `action(target)` evaluado contra 3 listas; presets (Request Review/Auto/Turbo) + reglas por scope | `write_scope` en contracts + `BYEBUT_AGENT_VC_MODE=audit\|enforce` + `allowed_scopes` en VCs | Tenemos las piezas, falta el motor. Acción: formalizar policy engine `action(target)` con Deny>Ask>Allow + presets.         |
| **Sandbox de terminal**                                     | Comandos corren en sandbox aislado sin pedir permiso; fuera sandbox piden aprobación                                                          | Nada equivalente — sidecars corren con privilegios del usuario                               | Gap real de seguridad. Acción: dry-run mode + capability tokens (VC) + hooks PreToolUse con veto.                           |
| **Browser subagent**                                        | Subagente `browser` que abre páginas, clickea, lee consola/red, screenshots, verifica fixes visuales; paralelo en pestañas                    | `web_research.rs` en :8087 (fetch, no browser)                                               | Gap de producto enorme para QA visual. Acción: subagente `browser` con Playwright → screenshots → media-sidecar → verdict.  |
| **Hooks JSON**                                              | Scripts shell en etapas del ciclo (pre-tool-call, post-model, stop)                                                                           | `.devin/hooks.v1.json` (SessionStart/Stop/PostToolUse/UserPromptSubmit)                      | Tenemos hooks de observabilidad, no de control. Acción: agregar hook `PreToolUse`/matcher + equivalente en :804 middleware. |

### Extensibilidad y distribución

| Feature                                           | Qué hace                                                                                                                                                                                                                                                                  | Equivalente ByeBut                                                                                                                                                                 | Gap / acción                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Plugins** (`plugin.json`)                       | Bundle versionado: skills + rules + MCP + hooks + subagentes, una unidad desplegable                                                                                                                                                                                      | `.agents/skills/` sueltas, `.agents/rules/`, `AGENT_CONTRACTS.md`                                                                                                                  | El mayor vacío estratégico. Acción: definir **ByeBut Pack** = `pack.json` + registry en Supabase.                     |
| **Marketplace**                                   | Catálogo de plugins de Google + partners                                                                                                                                                                                                                                  | No existe                                                                                                                                                                          | Con ByeBut Pack, marketplace es la UI del dashboard + billing. Diferenciador: packs firmados con AgentCredentials/VC. |
| **Custom subagents .md**                          | YAML frontmatter + Markdown body, auto-discovery en dirs                                                                                                                                                                                                                  | Subagentes Rust hardcodeados + `agent_contracts.rs`                                                                                                                                | Acción barata: agentes declarativos `.md` ejecutados vía :8092.                                                       |
| **MCP / MCP Apps**                                | Tools MCP + vistas HTML interactivas en iframes con CSP                                                                                                                                                                                                                   | MCP config en `.harness/settings/mcp.json` (supabase, mercadopago)                                                                                                                 | Ya usamos MCP. MCP Apps es niche, no priorizar.                                                                       |
| **CLI headless** (`agy -p "..."`)                 | Modo no interactivo para scripts/CI, output machine-readable                                                                                                                                                                                                              | Bins sueltos + scripts `.mjs`/`.ps1`                                                                                                                                               | Gap de distribución. Acción: `byebut` CLI unificada que hable con :8084/:8092.                                        |
| **ACP (Agent Client Protocol)**                   | Protocolo abierto para embeber el agente en Zed/JetBrains/cualquier editor                                                                                                                                                                                                | No existe                                                                                                                                                                          | Implementar ACP server sobre :8084 = ByeBut embebible en cualquier editor.                                            |
| **Remote Control / Remote Agents / SSH**          | Controlar sesiones locales desde browser; agentes en VM remota de Google; conexión SSH a hosts                                                                                                                                                                            | pm2 local + dashboards + Devin sessions                                                                                                                                            | Parcial. Acción: exponer `/ide` + session monitor web (agent-observer :8790 + capacity).                              |
| **UX del App** (mayormente no aplica o cosmético) | Knowledge work vs Software eng layouts, side panel, overview panel, built-in browser, PDF viewer, Jupyter, artifacts, VCS panel, automations, search palette, conversaciones fuera de proyectos, multi-folder projects, statusline, Vim mode, headless diff/resume/rewind | IDE interno vs dashboards públicos ya separados por diseño. Gap menor: comentarios anclados Quote/Comment en docs/diffs, "Agent Edits" view en IDE, search FTS5 de conversaciones. |

## Donde Ellos Ganan vs Donde Nosotros Ganamos

**Antigravity adelante:**

1. Sandbox real de ejecución
2. Browser subagent con CDP
3. Worktrees por subagente
4. Plugins/marketplace versionado
5. UX de review (artifacts, diff viewer, VCS panel)
6. Infra remota gestionada (remote agents, Gemini Live voice)

**ByeBut adelante:**

1. Gobernanza de agentes (contratos + write_scope + smoke + tests forzados)
2. Identidad soberana de agentes (AgentCredentials Ed25519 con scopes, enforce en :8084)
3. Aprendizaje medido, no narrado (self-play probes 100% medidos → UCB1 → battery RAG)
4. Multi-vertical real (casino RTP empírico, fact-check propio, zkTLS, Shamir recovery, market data)
5. Velocidad (Rust sidecars + embeddings local 43ms vs cloud)

## Roadmap de absorción propuesto (priorizado por leverage/costo)

**P0 — Alto impacto, encaja con lo que ya existe:**

1. Workflow engine declarativo (`POST /subagents/workflow`, DAG JSON sobre :8084 con execute_steps_parallel/pipeline + contracts + event bus + FSM)
2. Policy engine `action(target)` (extender gate VC con Deny>Ask>Allow + presets)
3. Agentes declarativos `.md` (YAML frontmatter + body ejecutados vía :8092)

**P1 — Producto/distribución:** 4. ByeBut Pack (`pack.json` bundling skills+rules+missions+MCP+hooks) + registry 5. CLI `byebut` headless (`-p`, output JSON) hablando con :8084/:8092 6. ACP server sobre :8084 → ByeBut embebible en cualquier editor

**P2 — Capacidades nuevas:** 7. Browser subagent (Playwright → screenshots → media-sidecar → verdict) 8. Automations con jitter + model tier 9. Artifacts en contracts + "Agent Edits" view en IDE 10. Búsqueda FTS5 de conversaciones/traces/eventos

**P3 — Nice to have:** comentarios anclados Quote/Comment, rewind por FSM trace, statusline, voice mode bidireccional propio.

**No copiar:** sandbox de Google, dependencia de Gemini Live, MCP Apps iframe complejos, permisos que aprenden del usuario sin audit trail (nosotros tienen VC auditables con scope check).

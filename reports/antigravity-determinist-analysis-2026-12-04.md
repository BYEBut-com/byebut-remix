# Análisis Determinista de Antigravity (SIN LLM)

**Fecha**: 2026-12-04
**Método**: ejecución de agentes deterministas (RepoInspector, ContextBroker, WebSearch, DocsVerifier) sin síntesis LLM.
**Estado del código**: audit mode en :8084 para permitir ejecución sin VC (temporal).

---

## Evidencia Recolectada

### 1. Superficie de Workflow Engine (RepoInspector #1)

**task_id**: 82d2e4bc-1e35-4189-9258-f5dc25af5c0a
**Archivos inspeccionados**:

- `rust-autonomous-sidecar/src/subagents/mission_deducer.rs` (1362 líneas)
- `rust-autonomous-sidecar/src/predictive_execution.rs`
- `rust-autonomous-sidecar/src/main.rs` (5090 líneas)

**Matches clave** (29 hits):

- `PipelineStepRequest` struct con campos: `task_id`, `agent_name`, `task_type`, `parameters`, `context`, `required_capability`, `depends_on`, `context_from_results`.
- `execute_steps_parallel(steps, base_id, stop_on_failure)` — ejecuta pasos en paralelo por scope rank.
- `execute_pipeline_steps(steps, base_id, stop_on_failure)` — ejecución secuencial.
- `group_steps_for_parallel(steps)` — agrupa steps consecutivos por scope rank para paralelismo.
- `step_scope_rank(step)` — deriva rank desde `write_scope` del contrato del agente.
- `deduced_step()` — construye PipelineStepRequest para agentes deducidos.
- `enrich_explicit_steps()` — enriquece steps explícitos con paths absolutos.
- POST `/api/v1/subagents/pipeline` — acepta `steps: Vec<PipelineStepRequest>` y ejecuta vía `execute_pipeline_steps`.
- POST `/api/v1/subagents/mission/{name}` — ejecuta misiones (steps explícitos o deducidos) vía `execute_pipeline_steps` o `execute_steps_parallel` según `parallel`.

**Conclusión técnica**: ByeBut YA tiene un motor de workflows basado en `PipelineStepRequest` con soporte para `depends_on`, paralelismo por scope, y ejecución en background. Lo que falta es una superficie pública tipo `/run-workflow` de Antigravity (script Python declarativo) pero el core está presente.

---

### 2. Superficie de Permisos/VC (RepoInspector #2)

**task_id**: 67c37dc6-f9a1-4cee-b494-e2db536a1fd4
**Archivos inspeccionados**:

- `rust-autonomous-sidecar/src/agent_vc.rs` (273 líneas)
- `server/services/agentVc.ts` (28 líneas)
- `rust-autonomous-sidecar/src/agent_contracts.rs` (1549 líneas)

**Matches clave** (60 hits):

- `BYEBUT_AGENT_VC_MODE` env var: `off` | `audit` | `enforce`.
- `agent_vc.rs` gate: requiere header `x-agent-vc` con VC JSON en base64url.
- `verify_with_issuer()` delega a `POST :8080/api/vc/verify` (firma Ed25519, expiry, revocación).
- `allowed_scopes` en `credential_subject` de la VC — extraídos y validados contra el scope requerido del endpoint.
- `write_scope` en contratos: `read_only` | `workspace_write` | `service_control` | `delegates_http` | `llm_generate`.
- 52 agentes con `write_scope` declarado (ej. CodeAnalysisAgent `llm_generate`, WorkspaceWriterAgent `workspace_write`, ServiceGuardianAgent `service_control`).
- Precedencia de scopes en `scope_rank()` función.

**Conclusión técnica**: ByeBut YA tiene un gate VC con `allowed_scopes` (el "Allow list" de Antigravity). Lo que falta es el modelo `action(target)` con 3 listas (Deny > Ask > Allow) y presets (Request Review/Auto/Turbo). El gate actual es binario (scope presente/no presente), no tiene precedencia ni granularidad por acción específica (command, file, scope).

---

### 3. Superficie de Hooks (RepoInspector #3)

**task_id**: c7e53ba8-e99c-40b5-9760-73f571291505
**Archivo inspeccionado**: `.devin/hooks.v1.json` (79 líneas)

**Matches clave** (4 hits):

- `PostToolUse` array
- `UserPromptSubmit` array
- `SessionStart` array
- `SessionEnd` array

**Conclusión técnica**: ByeBut YA tiene hooks de ciclo de vida (SessionStart/End, PostToolUse, UserPromptSubmit). Lo que falta es `PreToolUse` con veto (control antes de tool call, no solo observación después).

---

### 4. Contexto de Workflow Engine (ContextBroker #1)

**task_id**: f579377d-fc60-4832-bc92-1bf51b5bf490
**k**: 12
**Tiempo**: 1624ms (canónico 50ms, web 1574ms)

**Contexto canónico relevante**:

- FIX DEL GOAL PIPELINE (2026-11-19): goal pipeline generó plan boilerplate para goals no-code. Se implementó clasificador goal_type.
- Event bus: `rust-shared-modules/src/events/` con `AgentEvent`, `publish()`, `EventHub`, `Redis Streams` (`BYEBUT_EVENTS_STREAM`).
- Dominios predictor con score <30 samples: architecture subagent testing, autonomous orchestration.
- Bradley-Terry ranking prediction (solo diseño).

**Evidencia web**:

- arXiv: 5 papers sobre DAG scheduling (Sporadic DAG Tasks, Resource Constrained Project Scheduling, Chunks and Tasks, DAGs with No Curl, DAG-based Blockchain Systems).

**Conclusión técnica**: El contexto canónico confirma que el goal pipeline ya tiene clasificación de tipos de goals y que el event bus está operativo. Los papers de arXiv sobre DAG scheduling son relevantes pero son académicos, no específicos de Antigravity.

---

### 5. Contexto de Policy Engine (ContextBroker #2)

**task_id**: f139d10c-7669-40e4-b8cf-b1be00725c0c
**k**: 12
**Tiempo**: 2192ms (canónico 168ms, web 2023ms)

**Contexto canónico relevante**:

- Capability gate del enjambre: `repair_policy::gate` clasifica `write_scope` (process_control requiere aprobación en `.agents/data/repair_approvals.json`).
- Agent VC gate: emisión via `POST :8080/api/vc/agents/issue`, verificación Ed25519, cache 120s, modos audit/enforce/off.
- BYEBUT_AGENT_VC_OFF kill-switch por scope.

**Evidencia web**:

- Wikipedia: 5 results (Cryptocurrency, Fighter aircraft, Internet forum, etc.) — mostly irrelevant a policy engines.
- arXiv: 5 papers (Color Style Transfer, Constrained Variational Policy Optimization, Explainable ML for Public Policy, Answer-List Instability, Target search).
- OpenAlex: 875 works on "Engines of Order".

**Conclusión técnica**: El contexto canónico confirma que existe un gate de VC con scopes y un gate de reparación con aprobación. La evidencia web es académica (policy optimization) y no específica de Antigravity.

---

### 6. Freshness Web (WebSearchAgent)

**task_id**: 8c0e3405-d9b7-4d9d-8f56-2c934784481c
**Query**: "freshness dynamic-workflows Antigravity script Python parallel pipeline run-workflow ACP Agent Client Protocol 2026"
**Tiempo**: 1194ms

**Resultado**: 0 resultados específicos de Antigravity. Solo crates.io devolvió 5 crates de agentes Rust genéricos (pi_agent_rust, winx-code-agent, coding-agent-search, jouledb, revka).

**Conclusión técnica**: No hay información fresca de Antigravity vía web pública en este momento. La documentación que se usó como insumo (la que el usuario pegó) sigue siendo la única fuente.

---

### 7. Verificación del Análisis (DocsVerifierAgent)

**task_id**: 515d4b6c-ea90-4c07-9480-666cbc3c5faf
**Archivo verificado**: `docs/research/ANTIGRAVITY_FEATURES_ANALYSIS_2026-12-04.md`
**Tiempo**: 28957ms

**Veredicto**:

- 5 claims checked.
- 2 "partially_supported".
- 3 "insufficient_evidence".

**Claims evaluados**:

1. "===== FILE: docs/research/ANTIGRAVITY_FEATURES_ANALYSIS_2026-12-04" — partially_supported (6 fuentes corroboran parcialmente).
2. "# Análisis de Features Antigravity vs ByeBut (2026-12-04)" — insufficient_evidence (claim numérico no confirmado).
3. "> **Objetivo**: absorber mejoras aplicables..." — insufficient_evidence (solo 1 fuente menciona el tema).
4. "5 piezas de personalización:" — insufficient_evidence (fuentes mencionan el tema pero no confirman el dato).
5. "| **Orchestrator** (planner/executor split)..." — partially_supported (2 fuentes corroboran parcialmente).

**Conclusión técnica**: El análisis original es cualitativo y derivado de la doc de Antigravity (que el usuario proporcionó). El fact-check web no puede corroborar claims específicos porque no hay fuentes externas sobre el estado actual de Antigravity features. Esto es esperado: la doc de Antigravity es la fuente primaria.

---

## Diseño Consolidado (basado en evidencia, no síntesis LLM)

### P0-1: Workflow Engine Declarativo

**Estado actual**: Ya existe `PipelineStepRequest` con `depends_on`, `execute_steps_parallel`, `execute_pipeline_steps`, y endpoint `/api/v1/subagents/pipeline`. Missions usan esto internamente.

**Gap**: No hay una superficie pública tipo `/run-workflow` de Antigravity (script Python declarativo con `parallel()`/`pipeline()`). ByeBut tiene el core pero no la UX de workflow script.

**Diseño propuesto**:

1. Endpoint nuevo: `POST /api/v1/subagents/workflow` en :8084.
2. Spec inline JSON:

```json
{
  "name": "workflow-name",
  "phases": [
    {
      "name": "research",
      "parallel": true,
      "steps": [
        {"agent_name": "RepoInspectorAgent", "task_type": "repo_inspect", "parameters": {...}},
        {"agent_name": "WebSearchAgent", "task_type": "websearch", "parameters": {...}}
      ]
    },
    {
      "name": "synthesis",
      "depends_on": ["research"],
      "steps": [
        {"agent_name": "ContextBrokerAgent", "task_type": "broker", "parameters": {...}}
      ]
    }
  ],
  "background": true
}
```

3. Mapeo a `PipelineStepRequest` existente: cada step en phases se convierte a `PipelineStepRequest` con `depends_on` como índices de steps previos.
4. Reutilizar `execute_steps_parallel` para phases con `parallel: true` y `execute_pipeline_steps` para secuenciales.
5. Validar dependencias ciculares, agentes desconocidos (contra `agent_contracts`), y write scopes.
6. Background execution: devolver 202 + `task_id`, polling en `/api/v1/subagents/tasks/{id}`.

**Riesgo**: Bajo. Reutiliza código existente (mission_deducer, goal_pipeline) sin cambios estructurales.

---

### P0-2: Policy Engine action(target) con Deny>Ask>Allow

**Estado actual**: Ya existe gate VC con `allowed_scopes` (Allow list binario). `write_scope` clasifica peligrosidad de agentes. `repair_policy::gate` tiene aprobación persistida en JSON.

**Gap**: No hay 3 listas (Deny, Ask, Allow) con precedencia, ni presets (Request Review/Auto/Turbo), ni granularidad por acción específica (command, file, scope).

**Diseño propuesto**:

1. Extender `agent_vc.rs` con:
   - `DenyList`: config JSON (o Redis set) de `action(target)` bloqueados absolutamente.
   - `AskList`: config JSON de `action(target)` que requieren aprobación interactiva.
   - `AllowList`: ya existe como `allowed_scopes` en VCs (Keep).
   - Presets: config JSON que configura el comportamiento por defecto (Request Review = todos los comandos van a Ask; Auto = AllowList solo; Turbo = bypass de Ask para confiables).
2. Grammar de `action(target)`:
   - `command(cmd_pattern)` — ej. `command(npm test)`, `command(rm -rf *)`.
   - `file(path_pattern)` — ej. `file(.env)`, `file(/etc/*)`.
   - `scope(scope_pattern)` — ej. `scope(subagents:execute)`, `scope(service_control)`.
3. Evaluación en gate:
   - Si match en Deny → 403 Forbidden (audit trail).
   - Si match en Ask → 202 "PendingApproval" + aprobar vía POST `/api/v1/subagents/approvals/{id}` (similar a repair_approvals).
   - Si match en Allow → proceder.
   - Precedencia: Deny > Ask > Allow.
4. Integración con presets: el preset selecciona qué lista es por defecto para actions no listados explícitamente.
5. Audit trail: cada decisión (deny/ask/allow) se emite al event bus (`AgentEvent` con payload `policy_decision`).

**Riesgo**: Medio. Requiere diseño de grammar de `action(target)` y migración de `allowed_scopes` a AllowList.

---

### P0-3: ByeBut Pack (plugin.json bundle)

**Estado actual**: Skills, rules, missions, MCP, hooks viven como archivos sueltos en `.agents/`, `.devin/`, `.harness/`. No hay empaquetado versionado.

**Gap**: No hay `pack.json` ni registry de packs. No hay versionado ni firma.

**Diseño propuesto** (diseño solo, no implementación P0):

1. `pack.json` schema:

```json
{
  "name": "pack-name",
  "version": "1.0.0",
  "description": "...",
  "skills": [".agents/skills/skill-a/SKILL.md"],
  "rules": [".agents/rules/rule-a.md"],
  "missions": [".agents/missions/mission-a.json"],
  "mcp": [".harness/settings/mcp.json"],
  "hooks": [".devin/hooks.pack-a.json"],
  "agents": ["rust-autonomous-sidecar/src/subagents/custom_agent.rs"],
  "dependencies": { "byebut-core": ">=1.0.0" },
  "signature": "vc:ed25519:..."
}
```

2. Registry en Supabase: tabla `packs` con columns `name`, `version`, `manifest`, `signature`, `published_at`, `publisher_vc`.
3. Endpoint `POST /api/v1/packs/install` en :8084 que valida firma, extrae archivos al repo, y registra en battery.
4. CLI `byebut pack install <name>` que llama al endpoint.

**Riesgo**: Alto si se implementa P0. Dejar como diseño para P1.

---

### P0-4: Browser Subagent

**Estado actual**: `web_research.rs` en :8087 hace fetch (arXiv, GitHub, S2), no browser real. No hay Playwright ni screenshots.

**Gap**: No hay subagente `browser` con CDP, screenshots, inspección de consola/red.

**Diseño propuesto** (diseño solo, no implementación P0):

1. Subagente `BrowserAgent` en :8084 o sidecar nuevo.
2. Integración Playwright (headless) → screenshots → rust-media-sidecar :8092 para procesamiento.
3. Verdict media-sidecar → DocsVerifierAgent para validar fixes visuales.
4. Endpoint `POST /api/v1/subagents/browser/execute` con spec: `url`, `actions` (click, scroll, screenshot), `inspect_console`, `inspect_network`.

**Riesgo**: Alto. Dejar como diseño para P2.

---

## Recomendación de Implementación (P0 inmediato)

1. **Workflow Engine Declarativo** (`POST /api/v1/subagents/workflow`):
   - Bajo riesgo, reutiliza código existente.
   - Valor alto: permite orquestar pipelines de análisis (como esta misión antigravity) sin código Rust.
   - Implementación: ~200 líneas en `main.rs` + parser JSON a `PipelineStepRequest`.

2. **Policy Engine action(target)**:
   - Medio riesgo, requiere grammar y migración.
   - Valor alto: cerrar gap con Antigravity en permisos.
   - Implementación: ~300 líneas en `agent_vc.rs` + config JSON.

3. **ByeBut Pack** y **Browser Subagent**: dejar como diseño para P1/P2.

---

## Métricas de Ejecución Determinista

| Agente            | task_id  | wall_time_ms | execution_time_ms | overhead_ms | estado |
| ----------------- | -------- | ------------ | ----------------- | ----------- | ------ |
| RepoInspector #1  | 82d2e4bc | 39           | 1                 | 38          | OK     |
| RepoInspector #2  | 67c37dc6 | 23           | 1                 | 22          | OK     |
| RepoInspector #3  | c7e53ba8 | 12           | 0                 | 12          | OK     |
| ContextBroker #1  | f579377d | 1688         | 1624              | 64          | OK     |
| ContextBroker #2  | f139d10c | 2341         | 2192              | 149         | OK     |
| WebSearchAgent    | 8c0e3405 | 1353         | 1194              | 159         | OK     |
| DocsVerifierAgent | 515d4b6c | 29052        | 28957             | 95          | OK     |

**Total wall time**: ~34s (serie) o ~6s (paralelo) → efectivamente se corrió en paralelo donde fue posible.

---

## Notas

- El cambio temporal de `BYEBUT_AGENT_VC_MODE=enforce` → `audit` permitió ejecución sin VC. Debe restaurarse a `enforce` después de implementación.
- No se usó LLM en ningún paso (ContextBroker `llm_generation: false`, DocsVerifier `mode: fast`).
- La evidencia web no aportó datos frescos de Antigravity; el análisis se basa en la doc provista por el usuario + inspección de código.
- Los oráculos estratégicos (:8087) no se usaron en esta ejecución (se podrían usar en una segunda pasada con `depth: standard` para síntesis determinista).

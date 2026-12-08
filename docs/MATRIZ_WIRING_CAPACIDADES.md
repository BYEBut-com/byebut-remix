# Matriz de Wiring: Agente ↔ Capacidad ↔ Consumer

**Referencia rápida** para identificar qué está desconectado y cómo conectarlo.

---

## Outputs Desconectados (Producer → ❌ Consumer)

| Producer                  | Output                                                   | Consumer Faltante                             | Endpoint/File                             | Acción                          |
| ------------------------- | -------------------------------------------------------- | --------------------------------------------- | ----------------------------------------- | ------------------------------- |
| ImprovementDiscoveryAgent | `proposals[]`                                            | Scheduler auto-apply                          | `improvement-loop.mjs`                    | pm2 ecosystem job diario        |
| DocFreshnessAgent         | `dormant_high_conf`                                      | Battery resurface                             | `:8080/api/learning/resurface`            | Crear endpoint + scheduler      |
| UptimeSentryAgent         | `uptime.check` events                                    | Auto-healing dispatch                         | EventHub observer                         | Subscribe + dispatch AutoRepair |
| SemanticReviewAgent       | `wire_*` veredictos                                      | Task dispatcher                               | `semantic-action-loop.mjs`                | Crear dispatcher por veredicto  |
| DebtTrackerAgent          | `auto_patches`                                           | Auto-apply                                    | `auto-apply-loop.mjs`                     | Ya existe, agregar a scheduler  |
| rust-sidecar :8080        | `/api/cohesion/domain/:domain`                           | Agentes adaptativos                           | UnitTestAgent, CodeGenAgent               | Consultar antes de execute      |
| rust-sidecar :8080        | `/api/canonical/delta`                                   | Cache invalidation                            | `:8087 prediction-sidecar`                | Listener Redis pub/sub          |
| rust-prediction :8087     | `/api/v1/battery/quality`, `/api/v1/predictions/metrics` | ContinuousLearningPanel (métricas observadas) | Proxy `server/routes/predictions-rust.ts` |
| rust-autonomous :8084     | `/api/v1/subagents/duo/pairs`                            | UI Duo Playground                             | `/admin/internal/duo`                     | Crear panel React               |
| rust-game-dev :8090       | `/api/v1/game-dev/generate-asset`                        | AssetGeneratorAgent                           | `asset_generator_agent.rs`                | Crear agente delegates_http     |
| rust-game-dev :8090       | `/api/v1/game-dev/*-plugin`                              | PluginBuilderAgent                            | `plugin_builder_agent.rs`                 | Crear agente delegates_http     |

---

## Inputs Latentes (Consumer ← ❌ Producer)

| Consumer            | Input Latente          | Producer Disponible      | Acción                                          |
| ------------------- | ---------------------- | ------------------------ | ----------------------------------------------- |
| CodeGenerationAgent | `evidence_files[]`     | Caller (scripts)         | Pasar schema/contracts como evidence            |
| UnitTestAgent       | `scope` adaptativo     | Battery domain `testing` | Consultar p95 → ajustar scope                   |
| CodeGenerationAgent | `max_complexity`       | Battery domain `codegen` | Consultar sr → ajustar complejidad              |
| DiffReviewAgent     | `instruction` specific | Caller                   | Pasar "check security", "verify error handling" |
| All LLM agents      | Routing UCB1           | `:8092 /api/v1/route`    | Middleware transparente en :8092                |

---

## Loops Sin Cerrar

| Loop                 | Faltante                    | Componentes Existentes           | Acción                             |
| -------------------- | --------------------------- | -------------------------------- | ---------------------------------- |
| Delegate-Verify      | Re-proposer con feedback    | Proposer, Verifier               | `delegate-verify-loop.mjs` wrapper |
| Improvement          | Auto-apply proposals        | ImprovementDiscovery, PatchAgent | Scheduler diario                   |
| Uptime               | Auto-restart caídos         | UptimeSentry, AutoRepairAgent    | EventHub observer                  |
| Learning Consumption | Agentes adaptan por battery | Battery, Agentes                 | `before_execute()` que consulta    |
| Duo Systematic       | Uso en workflows            | Duo Engine, 7 pares              | Integrar en pipelines              |

---

## Pares Duo Faltantes

| Proposer                  | Verifier            | Propósito                        | DUO_PAIRS Entry      |
| ------------------------- | ------------------- | -------------------------------- | -------------------- |
| DebtTrackerAgent          | CompilerFixAgent    | DIANA patches → verify build     | `debt-verify`        |
| ImprovementDiscoveryAgent | SemanticReviewAgent | Proposals → verify not dead code | `improvement-verify` |
| WorkspaceWriterAgent      | WiringAuditAgent    | Endpoints → verify callers       | `workspace-verify`   |
| CodeGenerationAgent       | EnvMeshAgent        | Env vars → verify .env.example   | `codegen-env-verify` |
| GapAnalyzerAgent          | UnitTestAgent       | Gaps → write tests               | `gap-test`           |

---

## Learning Loops Gaps

| Loop               | Componente           | Gap                                                                  | Acción                         |
| ------------------ | -------------------- | -------------------------------------------------------------------- | ------------------------------ |
| MultiAgentCapture  | Events captured      | `agent.failed`, `verification.rejected`, `proposal.*`, Nervio events | Formalizar en `events/mod.rs`  |
| CrossAgentLearning | Insights compartidos | BrowserAgent, GroundTruthAgent, CompassAgent sin `insight`           | Agregar field en learning_hook |
| KnowledgeGraph     | Patterns persistidos | ImprovementDiscovery, SemanticReview, EnvMesh, Uptime                | Calcular `quality` en output   |
| MetaLearning       | Meta-modelos         | Dominios qa_visual, valuation, strategy, improvement, docs           | Expandir `meta_learning.rs`    |
| FeedbackLoop       | Señales implícitas   | Rollbacks, edits post-codegen, proposals rejected                    | Instrumentar como feedback     |

---

## Frontend: Gaps y Provenance de Datos

| Component               | Endpoint Mock                                                  | Endpoint Real                                                                             | Acción                                                                                                |
| ----------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| PredictionsPanel        | Usa `RustAPI` (sin fallback de batería)                        | `/api/agent/imperial-intelligence/*`; `/api/v1/predictions/{engine}/analyze`              | Hay cliente y rutas proxy; falta E2E autenticado del panel                                            |
| ContinuousLearningPanel | Loops no conectados declarados como no disponibles             | `/api/v1/predictions/metrics` → proxy Express → :8087                                     | `authenticatedFetch`; test de UI valida métricas y estado no conectado; falta E2E live                |
| Carbon dashboard        | Claim legacy `totalOffset=1247` no encontrado en código actual | Enterprise: `/api/v1/carbon/organization/:id`; consumer: `/api/v1/dashboard/carbon/stats` | Enterprise usa fallback etiquetado `SIMULADO`; consumer usa `fetchCarbonStats`; falta E2E autenticado |
| CasinoFloor             | Error explícito si falla el upstream; sin métricas fabricadas  | `/api/casino/floor/status` → `:8090/api/v1/game-dev/casino/{games,stats}`                 | UI + proxy montados; tests 3/3; queda E2E con sidecar live                                            |

---

## Agentes Sin Stats (Nunca Ejecutados)

| Agente                | Smoke Probe | Acción       |
| --------------------- | ----------- | ------------ |
| AssetDiscoveryAgent   | Declarada   | Forzar en CI |
| RevenueValidatorAgent | Declarada   | Forzar en CI |

---

## Endpoints Sin UI

| Endpoint                                  | Funcionalidad        | UI Sugerida           | Ruta                  |
| ----------------------------------------- | -------------------- | --------------------- | --------------------- |
| `POST /api/v1/subagents/workflow`         | Workflow declarativo | WorkflowBuilder panel | `/ide`                |
| `POST /api/v1/subagents/duo/execute`      | Duo Engine           | Duo Playground        | `/admin/internal/duo` |
| `GET /api/v1/subagents/duo/trace/:id`     | Traza de rondas      | Visualizer de debate  | ídem                  |
| `POST /api/v1/subagents/tasks/:id/cancel` | Cancel task          | Botón Cancel          | `/ide` task list      |
| `POST /api/v1/acp`                        | ACP JSON-RPC         | Cliente externo       | Docs + examples       |

---

## Verificación de Wiring

### Checklist Pre-Implementación

- [ ] Leer contrato del agente (`agent_contracts.rs`)
- [ ] Verificar endpoint existe (curl/Postman)
- [ ] Verificar consumer puede alcanzar producer (network/ports)
- [ ] Implementar wiring mínimo (un solo caso)
- [ ] Verificar end-to-end (producer → consumer → output esperado)
- [ ] Agregar a scheduler si aplica
- [ ] Actualizar docs (AGENTS.md, STATE.md)

### Checklist Post-Implementación

- [ ] Stats del agente se actualizan (executions++)
- [ ] Capability Ledger refleja mejora (score↑)
- [ ] No hay regresiones (otros agentes siguen OK)
- [ ] Logs muestran el flujo correcto
- [ ] Battery/Learning recibe datos (si aplica)

---

**Uso de esta matriz**:

1. Identificar output/input desconectado
2. Encontrar en tabla correspondiente
3. Seguir "Acción" para wirearlo
4. Verificar con checklists

**Mantenimiento**: Actualizar cuando se agregue agente/endpoint nuevo.

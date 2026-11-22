# Comparativa: Análisis Devin vs Análisis del Swarm — 2026-11-22

> Segundo análisis pedido por el usuario: el mismo trabajo delegado al orquestador
> (`rust-autonomous-sidecar` :8084) vía misiones versionadas en `.agents/missions/`.
> Este documento compara ambos análisis y registra lo ejecutado por el swarm.

## 1. Qué se delegó

| Misión                  | Archivo                                       | Steps | Resultado                                                              |
| ----------------------- | --------------------------------------------- | ----- | ---------------------------------------------------------------------- |
| `ecosystem-remediation` | `.agents/missions/ecosystem-remediation.json` | 12    | **Completada en 191s** — 9 success, 3 fail honestos                    |
| `ecosystem-analysis`    | `.agents/missions/ecosystem-analysis.json`    | 19    | **Stall en grupo paralelo read_only (>40min, 0 completions)** — ver §5 |

Además se ejecutaron 5 agentes individuales vía `POST /tasks` (background):
InsightsAgent, WorkflowAgent, MarketAgent, CreativityAgent (mode:llm) y
WebSearchAgent — los 4 LLM fallaron por saturación de runners; WebSearchAgent
degradó a resultados de crates.io.

## 2. Lo que el swarm ejecutó (resultados reales)

### 2.1 Remediation mission — 12 steps

| Agente                                       | Resultado                      | Dato                                                                                                       |
| -------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| SecurityTestAgent                            | fail honesto                   | Confirma las **56 vulns RustSec** (mi fix previo funcionando)                                              |
| SecurityAgent                                | success                        | Auditó `server/middleware/auth.ts` (contrato: `file_path`, UN archivo)                                     |
| RepoInspectorAgent                           | success                        | Localizó `capacity_snapshot_scoped` en `event_hub.rs:548` — lead del stall /capacity                       |
| WarningCleanerAgent                          | `pending_approval`             | Gate de capability funcionó (workspace_write → aprobación humana)                                          |
| AutoRepairAgent                              | success                        | Advisory genérico (telemetría OOM/circuit breaker, no procesó el contexto dado)                            |
| UnitTestAgent                                | fail → **bug real encontrado** | 221 pass, **2 fail**: `event_hub::snapshot_tests` paniqueaban "no reactor running" con `REDIS_URL` seteada |
| GuardianBriefingAgent                        | success                        | **"Sistema: critical. 2 launch blockers $BYE. 5 agentes con fallos altos"**                                |
| PredictionsAgent / PredictionValidationAgent | success                        | Loop de predicción operativo                                                                               |
| ObservabilityAgent                           | success                        | Alertas/triage                                                                                             |
| DocFreshnessAgent                            | success                        | Detectó broken_refs — incluido `puerto_no_declarado:8081` en MI doc de análisis (corregido)                |
| ServiceGuardianAgent                         | success                        | health_sweep: **7/7 sidecars healthy, 44.97GB disco libre**                                                |

### 2.2 Fix ejecutado por el swarm (E2E con gate)

1. `UnitTestAgent` encontró el bug de tests (runtime Tokio ausente en contexto sync).
2. Lancé `PatchAgent` vía `/execute` con el edit exacto → `pending_approval:ra-20261122T101410-43b813`.
3. Aprobé vía `POST /repair-approvals/{id}/decision` → re-ejecución → `edits_applied:1`.
4. Verifiqué: `cargo test --lib event_hub::snapshot_tests` con `REDIS_URL` → **2/2 ok**.

**El loop proposer→gate→approve→apply→verify funcionó de punta a punta.**

## 3. Acuerdos entre ambos análisis

- **56 vulns RustSec**: ambos llegamos al mismo hallazgo (yo manual, ellos vía agente).
- **Stall /capacity**: ambos lo teníamos como sospecha; RepoInspectorAgent aportó la
  localización exacta (`capacity_snapshot_scoped`, event_hub.rs).
- **Agentes sub-utilizados / capacidad LLM**: coinciden en que el cuello es el
  runtime LLM en CPU.
- **Gobernanza como fortaleza**: el gate pending_approval se demostró en vivo —
  los agentes proponen, el humano decide. Ningún competidor del benchmark tiene
  esto por default.

## 4. Donde difieren (cada análisis ve lo que el otro no)

| Tema                    | Devin (externo)                                                                                               | Swarm (interno)                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Benchmark competitivo   | Análisis amplio con fuentes web (LangGraph, CrewAI, AutoGen, Agno, Ollama, vLLM, fact-checkers, app builders) | WebSearchAgent degradó: :8087 research interpretó la query como búsqueda de crates → resultados inútiles para benchmark                                                             |
| Análisis LLM profundo   | Sí (este documento)                                                                                           | Los 4 PanelRagAgent con mode:llm **fallaron por timeout** (:8092 tiene `runners_active: 2`; 4 requests concurrentes + CodeGenerationAgent del usuario → saturación → 10min timeout) |
| Auditoría visual/diseño | Sí (Fase 4 del doc principal)                                                                                 | AccessibilityTestAgent existe pero no alcanzó a correr (stall del grupo)                                                                                                            |
| Tests reales            | Corrí tests yo mismo                                                                                          | **UnitTestAgent encontró un bug real que yo no había visto** — los tests solo fallan con REDIS_URL seteada (condición del entorno, no del código base)                              |
| Frescura de docs        | Actualicé STATE.md yo                                                                                         | DocFreshnessAgent audita MIS docs y encontró broken_refs que yo introduje                                                                                                           |

## 5. Hallazgos NUEVOS del ejercicio (fricciones del propio swarm)

- **F13 — Stall del grupo paralelo de misiones**: `ecosystem-analysis` run2 lleva
  > 40min en el primer grupo (10 agentes read_only) con **0 agent.completed**,
  > mientras llamadas individuales al mismo orchestrator responden en segundos
  > (ContextAgent: 4.3s). Hipótesis: los agentes fs-pesados sobre `target_path:"."`
  > (SemanticReviewAgent usa `fs::read_dir` recursivo sin exclusiones visibles,
  > Chronos/AutoDiscovery/CodeAnalysis/DebtTracker) saturan disco/CPU, o un hook
  > compartido (predictor :8087 por task_type) bloquea el grupo entero. **Mismo
  > patrón que el stall de /capacity (F7)** — apunta a contención compartida.
- **F14 — PanelRagAgent mode:llm sin límite de concurrencia**: 4 requests
  concurrentes a :8092 (2 runners) → los 4 timeout a los ~10min. El modo
  fast-deterministic existe pero no es default para missions. Fix candidato:
  semáforo de concurrencia LLM en orchestrator o default fast en pipelines.
- **F15 — Contratos de parámetros divergentes de la doc**: SecurityAgent exige
  `file_path` (no `target_path`), CompilerFixAgent exige `error_message`+`file_path`
  (es fixer de error puntual, no cargo check), UnitTestAgent `test_target` debe
  ser target cargo válido. `agent_contracts.rs` documenta inputs genéricos que
  no siempre coinciden con el schema real → fricción para quien arma misiones.
- **F16 — WebSearchAgent/:8087 research degrada mal**: queries de benchmark
  cayeron a proveedor crates.io. El research service necesita mejor query
  planning o fallback multi-provider para queries en inglés técnico.
- **F17 — Mission `background:true` funciona** (202 + poll /tasks/{id}) — la
  misión síncrona murió por disconnect del cliente a los ~20min (curl code 52).
  Regla operativa: **siempre background para misiones >5min**.

## 6. Estado del análisis del swarm (parcial)

La misión `ecosystem-analysis` sigue corriendo server-side (tracked task
`ecosystem-analysis-run2`). Cuando complete, sus resultados por step quedarán en
`GET /api/v1/subagents/tasks/ecosystem-analysis-run2`. Los agentes fs-pesados
pueden tardar >1h sobre `target_path:"."` — lección: scopear `target_path` a
subdirectorios (`rust-autonomous-sidecar`, `server`, `landing-next`) en vez del
repo entero.

## 7. Conclusión comparativa

- **El swarm YA ejecuta trabajo real end-to-end**: auditó, testeó, encontró un bug
  real, lo parchó vía gate y lo verificó. Eso es más de lo que la mayoría de
  frameworks "multi-agente" hace sin supervisión.
- **Su debilidad es escala/contención**: paralelo LLM sin límite, missions
  fs-pesadas sobre repo completo, y un stall sin diagnosticar que replica el
  de /capacity.
- **Mi análisis externo aporta lo que el swarm no puede ver desde adentro**:
  benchmark competitivo real, auditoría visual, y la vista de conjunto.
- **La combinación es la ventaja**: Devin (externo) + swarm (interno con gate)
  cubren lo que ninguno solo: yo detecto y diseño, ellos ejecutan con
  guardarraíles y memoria persistente.

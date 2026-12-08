# Análisis de Viabilidad - Oportunidades de Innovación Técnica

> Fecha: 2026-12-05
> Objetivo: Analizar concatenación y cohesión de cada gap contra el swarm existente
> Método: Verificar si cada gap puede extender componentes existentes vs. crear desde cero

## Resumen Ejecutivo

De los 8 gaps analizados:
- **3 gaps** tienen alta cohesión con componentes existentes (extensión recomendada)
- **3 gaps** tienen cohesión parcial (extensión + nuevos componentes)
- **2 gaps** requieren componentes nuevos (low overlap con lo existente)

---

## 1. Agent Marketplace Interno

### Estado Existente
- **53 agentes** con contratos declarativos en `agent_contracts.rs`
- **Capability ledger** con 58 capabilities en `capability-ledger.mjs`
- **Event hub** con métricas vivas (success_rate, capacity_pct, executions)
- **GET /api/v1/subagents/contracts** ya expone contratos + stats vivas
- **GET /api/v1/subagents/capacity** ya expone capacity snapshot

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Puede extenderse desde lo existente

**Componentes existentes que pueden reutilizarse:**
1. `agent_contracts.rs` - ya tiene la estructura de contratos (purpose, task_types, inputs, outputs, limits)
2. `capability-ledger.mjs` - ya genera 58 capabilities con scores calculados
3. Event hub - ya tiene métricas vivas por agente
4. `/api/v1/subagents/contracts` - ya expone contratos + stats

**Nuevos componentes requeridos:**
1. UI React `/admin/internal/agent-marketplace` (dashboard)
2. Composition DSL (sintaxis para combinar agentes)
3. Leaderboard aggregator (ranking por éxito/latencia/costo)
4. Auto-tuning logic (bandit algorithm)
5. Eviction policy (thresholds, cleanup)

**Recomendación:**
- Extender `capability-ledger.mjs` para incluir leaderboard
- Agregar endpoints Express para marketplace (composición, evicción)
- Implementar DSL como extensión de GoalPipeline (ya tiene `depends_on` + `context_from_results`)
- Auto-tuning puede usar el learning loop existente (`learning_hook.rs` → battery)

**Redundancia:** NINGUNA - No hay marketplace UI ni composition DSL actualmente

---

## 2. Prediction-as-a-Service

### Estado Existente
- **rust-prediction-sidecar** (:8087) ya expone predictores especializados
- Predictores existentes: TimingPredictor, FatiguePredictor, BiologicalEngine
- **EnsembleForecaster** con pesos aprendidos
- **Validation layer** con calibración
- **Strategy registry** con overrides
- **GET /api/v1/predictions/*` endpoints ya existen

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Puede extenderse desde prediction sidecar existente

**Componentes existentes que pueden reutilizarse:**
1. Rust prediction sidecar (:8087) - infraestructura de predicción ya está
2. EnsembleForecaster - ya tiene pesos aprendidos
3. Validation layer - ya tiene calibración
4. Strategy registry - ya tiene overrides
5. Endpoints `/api/v1/predictions/*` - ya existen

**Nuevos componentes requeridos:**
1. API pública con OpenAPI spec + rate limiting + billing
2. Fine-tune per client (model versioning, tenant isolation)
3. Batch endpoint (async processing, job queue)
4. Streaming (WebSocket/SSE, backpressure)
5. Explainability (SHAP/LIME values)

**Recomendación:**
- Extender `rust-prediction-sidecar` con nuevos endpoints (public, batch, streaming, explain)
- Agregar layer de auth/billing/rate-limiting para API pública
- Batch puede usar cola existente o nueva en Rust
- Streaming puede usar ws-server existente (:8085) o nuevo endpoint SSE

**Redundancia:** PARCIAL - La infraestructura de predicción ya existe, pero los nuevos modos (public, batch, streaming, explain) son nuevos

---

## 3. Duo Engine Auto-Activation

### Estado Existente
- **Duo Engine** implementado en `rust-autonomous-sidecar/src/subagents/duo/`
- **DUO_PAIRS** canónicos en `agent_contracts.rs` (7 pares: analysis-duo, codegen-verify, docs-duo, facts-duo, patch-verify, plan-verify, security-duo)
- **BYEBUT_DUO_AUTO** env var para auto-activación
- **Trazas completas** en `.agents/data/duo/`
- **GET /api/v1/subagents/duo/pairs** - expone pares canónicos
- **GET /api/v1/subagents/duo/stats` - agregados de convergencia

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Puede extenderse desde Duo Engine existente

**Componentes existentes que pueden reutilizarse:**
1. Duo Engine (`duo/orchestrator.rs`) - ya tiene proposer↔verifier loop
2. DUO_PAIRS - ya tiene 7 pares canónicos con proposer + verifiers
3. Auto-duo (`BYEBUT_DUO_AUTO`) - ya tiene mecanismo de auto-activación
4. Trazas en `.agents/data/duo/` - ya tiene logging completo
5. Endpoints `/api/v1/subagents/duo/*` - ya existen

**Nuevos componentes requeridos:**
1. Smart verifier selection (heuristic, learned policy para elegir verifiers dinámicamente)
2. Confidence threshold integration (prediction bridge para obtener confidence del proposer)
3. Cost model (compute estimation, budget enforcement)
4. Analytics UI (aggregation, visualization de tiempo extra, value agregado)

**Recomendación:**
- Extender `duo/orchestrator.rs` con selector dinámico de verifiers (en vez de hardcodear DUO_PAIRS)
- Integrar confidence threshold con PredictionBridge (ya existe en autonomous sidecar)
- Implementar cost model como nuevo módulo en `duo/cost.rs`
- Analytics UI como nuevo dashboard `/admin/internal/duo-analytics`

**Redundancia:** PARCIAL - Duo Engine ya existe, pero smart selection, confidence threshold y cost model son nuevos

---

## 4. Nervio Multi-Process Coordination

### Estado Existente
- **nervio_hook** activo en autonomous sidecar (`nervio_hook::maybe_intent`)
- Commits proceso-local (write_intent, implement, handoff events)
- **CLI scripts/nervio/monitor-nervio.mjs** - monitoreo de nervio
- Médula reserva intents admitidos como commitments
- Gate activo por default (`BYEBUT_NERVIO_GATE`)

### Análisis de Concatenación
⚠️ **COHESIÓN PARCIAL** - Nervio existe pero solo a nivel proceso-local

**Componentes existentes que pueden reutilizarse:**
1. nervio_hook - ya tiene eventos write_intent, implement, handoff
2. Médula - ya tiene reserva de commitments
3. CLI monitor-nervio.mjs - ya tiene monitoreo básico
4. Eventos al bus - ya postea `agent:handoff`, `agent:execute`

**Nuevos componentes requeridos:**
1. Distributed lock manager (Redis-backed, lease expiry) - actualmente solo local
2. Conflict resolution (3-way merge, conflict detection) - actualmente sin resolver
3. Cluster-wide rollback (distributed transaction, compensation) - actualmente rollback solo local
4. Observability UI (commit timeline, conflict heatmap) - CLI existe pero no UI

**Recomendación:**
- Extender nervio_hook para usar Redis como backend distribuido (actualmente solo local)
- Implementar 3-way merge en `rust-shared-modules/src/nervio/merge.rs`
- Implementar compensation transaction en `rust-shared-modules/src/nervio/rollback.rs`
- Observability UI como nuevo dashboard `/admin/internal/nervio`

**Redundancia:** BAJA - Nervio existe pero solo a nivel proceso-local; multi-process es nuevo

---

## 5. Capability Loop Automatizado

### Estado Existente
- **capability-ledger.mjs** genera 58 capabilities con scores
- **ImprovementDiscoveryAgent** con proposals
- **proposal-loop.mjs** con execute + record_outcome
- **Circuit breaker** por pattern
- **Battery regulator** con learning loop

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Puede extenderse desde capability-ledger + ImprovementDiscoveryAgent

**Componentes existentes que pueden reutilizarse:**
1. capability-ledger.mjs - ya genera capabilities con scores
2. ImprovementDiscoveryAgent - ya genera proposals con score determinístico
3. proposal-loop.mjs - ya tiene execute + record_outcome
4. Circuit breaker - ya existe por pattern
5. Battery regulator - ya tiene learning loop

**Nuevos componentes requeridos:**
1. Continuous scheduler (cron-like, event-driven) - actualmente on-demand
2. Priority queue (heap-based, weight decay) - actualmente lista plana
3. Stopping criteria (multi-objective optimization) - actualmente sin criterios de parada
4. Impact measurement (A/B testing, causal inference) - actualmente sin medición de impacto

**Recomendación:**
- Extender proposal-loop.mjs con scheduler continuo (usar cron o event-driven)
- Implementar priority queue en Rust (`rust-autonomous-sidecar/src/capability/queue.rs`)
- Implementar stopping criteria en `rust-autonomous-sidecar/src/capability/stop.rs`
- Impact measurement puede usar PredictionBridge (ya existe en autonomous sidecar)

**Redundancia:** PARCIAL - Capability ledger y ImprovementDiscoveryAgent ya existen, pero continuous scheduler, priority queue y stopping criteria son nuevos

---

## 6. Multi-Agent Workflows Componibles

### Estado Existente
- **Goal Pipeline** implementado en `subagents/goal_pipeline.rs`
- **Pipeline Steps** con `depends_on` (deps por índice hacia atrás)
- **context_from_results** para síntesis (recibe resultados de steps anteriores)
- **execute_steps_parallel** para paralelismo
- **FailurePropagator** para propagación de fallos
- **POST /api/v1/subagents/goal** - descomposición automática vía PlanningAgent
- **POST /api/v1/subagents/pipeline** - ejecución de lista explícita de pasos

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Goal Pipeline ya tiene casi todo lo necesario

**Componentes existentes que pueden reutilizarse:**
1. Goal Pipeline - ya tiene depends_on, context_from_results, parallel execution
2. FailurePropagator - ya maneja fallos en pipeline
3. PlanningAgent - ya descompone goals en steps
4. Endpoints `/api/v1/subagents/{goal,pipeline}` - ya existen

**Nuevos componentes requeridos:**
1. Workflow DSL (YAML-like, validation) - actualmente JSON vía HTTP
2. Workflow library (catalog, discovery) - actualmente sin catálogo persistente
3. Workflow versioning (git-backed, diff) - actualmente sin versionado
4. Monitoring UI (execution graph, timing) - actualmente sin UI
5. Templates (parameterization, instantiation) - PlanningAgent ya hace algo similar pero sin templates

**Recomendación:**
- Implementar DSL YAML-like como parser para PipelineStepRequest (ya existe la estructura)
- Library puede ser simplemente archivos JSON/YAML en `workflows/` catalogados por CLI
- Versioning puede usar git para workflow files (similar a `docs/`)
- Monitoring UI como nuevo dashboard `/admin/internal/workflows`
- Templates pueden ser PipelineStepRequest con placeholders (ya existe la estructura)

**Redundancia:** BAJA - Goal Pipeline ya tiene la funcionalidad core, pero DSL, library, versioning y templates son nuevos

---

## 7. Swarm Self-Healing

### Estado Existente
- **Power Governor** (`power.rs`) con estados active/standby/asleep/waking
- **Supervisor** con restart budget (PM2)
- **ServiceGuardian** con circuit breaker
- **UptimeSentry** con health checks cada 60s
- **Compass** con estado del sistema
- **CalibrationMonitor** que monitorea prediction sidecar
- **Repair policy** con gate para mutaciones

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Power Governor + Supervisor + UptimeSentry ya cubren mucho

**Componentes existentes que pueden reutilizarse:**
1. Power Governor - ya tiene active/standby/asleep/waking + wake-on-demand
2. Supervisor (PM2) - ya tiene restart budget + autorestart
3. ServiceGuardian - ya tiene circuit breaker
4. UptimeSentry - ya tiene health checks + proof-of-uptime
5. Compass - ya tiene estado del sistema
6. Repair policy - ya tiene gate para mutaciones

**Nuevos componentes requeridos:**
1. Auto-detection logic (anomaly detection, pattern matching) - actualmente threshold simple
2. Remediation actions (action catalog, execution engine) - actualmente solo restart
3. Deep health probes (dependency checks, resource metrics) - actualmente solo HTTP 200
4. Chaos engineering (fault injection, scheduling) - actualmente no existe
5. Auto-scaling (metrics-based, predictive) - Power Governor ya hace algo similar pero sin auto-scaling horizontal

**Recomendación:**
- Extender Power Governor con anomaly detection (usar métricas de UptimeSentry + event hub)
- Agregar action catalog a RepairPolicy (actualmente solo tiene gate)
- Deep health probes pueden extender UptimeSentry (actualmente solo HTTP /health)
- Chaos engineering como nuevo módulo `rust-autonomous-sidecar/src/self_heal/chaos.rs`
- Auto-scaling puede extender Power Governor para escalar horizontalmente (actualmente solo sleep/wake)

**Redundancia:** PARCIAL - Power Governor + Supervisor + UptimeSentry ya cubren auto-detection + remediation básica, pero anomaly detection avanzado, chaos y auto-scaling horizontal son nuevos

---

## 8. Battery-Powered Knowledge Distillation

### Estado Existente
- **Battery** con quality/legitimacy reports
- **Learning loop** al battery (`learning_hook.rs` → `:8080/api/v1/learning/metrics`)
- **Skills** con triggers (`.agents/skills/`)
- **Knowledge distill skill** (`.agents/skills/byebut-knowledge-distill/`)
- **Canonical dataset** (`.agents/training/canonical/self_generated/*.jsonl`)
- **MultiAgentCapture** + **CrossAgentLearning** + **KnowledgeGraph** en :8080

### Análisis de Concatenación
✅ **ALTA COHESIÓN** - Battery + learning loop + skills ya existen

**Componentes existentes que pueden reutilizarse:**
1. Battery - ya tiene quality/legitimacy reports
2. Learning loop - ya postea a `:8080/api/v1/learning/metrics`
3. Skills - ya tienen triggers y estructura SKILL.md
4. Knowledge distill skill - ya existe para destilación manual
5. Canonical dataset - ya tiene `.jsonl` para learnings
6. MultiAgentCapture + CrossAgentLearning + KnowledgeGraph - ya existen en :8080

**Nuevos componentes requeridos:**
1. Auto-distillation pipeline (extraction, formatting, validation) - actualmente manual
2. Skill marketplace UI (catalog, rating, installation) - actualmente sin UI
3. Knowledge graphs (entity extraction, relation extraction) - KnowledgeGraph ya existe pero sin UI
4. Zero-shot transfer (domain adaptation, few-shot) - actualmente no existe
5. HITL interface (review queue, feedback integration) - actualmente no existe

**Recomendación:**
- Auto-distillation pipeline puede extender learning_hook para detectar patrones y generar skills automáticamente
- Marketplace UI como nuevo dashboard `/admin/internal/knowledge-marketplace`
- Knowledge graphs ya existe en :8080 - solo falta UI y entity extraction más avanzada
- Zero-shot transfer puede usar MultiAgentCapture (ya existe) con domain adaptation
- HITL interface como nuevo módulo `rust-autonomous-sidecar/src/distill/hitl.rs`

**Redundancia:** PARCIAL - Battery + learning loop + skills ya existen, pero auto-distillation, marketplace UI, zero-shot y HITL son nuevos

---

## Matriz de Viabilidad

| Gap | Cohesión | Redundancia | Recomendación | Prioridad |
|-----|----------|-------------|---------------|-----------|
| Agent Marketplace | Alta | Ninguna | Extender capability-ledger + GoalPipeline | Alta |
| Prediction-as-a-Service | Alta | Parcial | Extender prediction sidecar | Alta |
| Duo Engine Auto-Activation | Alta | Parcial | Extender Duo Engine | Alta |
| Nervio Multi-Process | Parcial | Baja | Extender nervio_hook + distributed lock | Media |
| Capability Loop | Alta | Parcial | Extender capability-ledger + ImprovementDiscoveryAgent | Alta |
| Multi-Agent Workflows | Alta | Baja | Extender Goal Pipeline + DSL | Alta |
| Swarm Self-Healing | Alta | Parcial | Extender Power Governor + Supervisor | Alta |
| Battery Knowledge Distillation | Alta | Parcial | Extender Battery + learning loop | Media |

---

## Priorización Sugerida

### Fase 1: Alta Cohesión + Alto Impacto (Quick Wins)
1. **Agent Marketplace** - Extender capability-ledger + GoalPipeline (DSL ya existe en GoalPipeline)
2. **Prediction-as-a-Service** - Extender prediction sidecar (infraestructura ya existe)
3. **Duo Engine Auto-Activation** - Extender Duo Engine (core ya existe)

### Fase 2: Alta Cohesión + Impacto Medio
4. **Multi-Agent Workflows** - Extender Goal Pipeline + DSL (depends_on ya existe)
5. **Swarm Self-Healing** - Extender Power Governor + Supervisor (core ya existe)
6. **Capability Loop** - Extender capability-ledger + ImprovementDiscoveryAgent (core ya existe)

### Fase 3: Cohesión Parcial + Impacto Alto (Más Complejo)
7. **Nervio Multi-Process** - Extender nervio_hook + distributed lock (requiere Redis distribuido)
8. **Battery Knowledge Distillation** - Extender Battery + learning loop (requiere HITL interface)

---

## Conclusiones

1. **Todos los gaps tienen cohesión alta o parcial** con componentes existentes - ninguno requiere construir desde cero
2. **Goal Pipeline es un pilar clave** - ya tiene depends_on, context_from_results, parallel execution; puede ser base para Agent Marketplace DSL y Multi-Agent Workflows
3. **Duo Engine ya tiene auto-activación básica** - BYEBUT_DUO_AUTO existe; solo falta smart selection, confidence threshold y cost model
4. **Power Governor + Supervisor + UptimeSentry ya cubren self-healing básico** - solo falta anomaly detection avanzado, chaos y auto-scaling horizontal
5. **Battery + learning loop + skills ya existen** - solo falta auto-distillation, marketplace UI, zero-shot y HITL

**Próximo paso:** Fase 1 - Extender los 3 gaps de alta cohesión + alto impacto (Agent Marketplace, Prediction-as-a-Service, Duo Engine Auto-Activation)

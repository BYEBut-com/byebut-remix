# Plan de Implementación - Oportunidades de Innovación Técnica

> Fecha: 2026-12-05
> Contexto: 53 agentes con contratos declarativos, capability ledger con 58 capabilities
> Objetivo: Delegar implementación full stack end-to-end al swarm ByeBut

## 1. Agent Marketplace Interno

### Estado Actual
- 53 agentes con contratos declarativos en `rust-autonomous-sidecar/src/agent_contracts.rs`
- Capability ledger con 58 capabilities en `scripts/strategy/capability-ledger.mjs`
- Métricas vivas en event hub (success_rate, capacity_pct, executions)
- Registry humano en `docs/SUBAGENT_REGISTRY.md`

### Innovación
1. **Capability Marketplace UI**: Exponer capabilities como productos internos
2. **Agent Composition DSL**: Composición de agentes como building blocks
3. **Performance Leaderboard**: Ranking de agentes por éxito/latencia/costo
4. **Auto-tuning**: Auto-ajuste de parámetros de agentes basado en historial
5. **Agent Eviction**: Evictar agentes poco usados o fallidos

### Gap Específico
- Marketplace UI (frontend + API endpoints)
- Composition DSL (sintaxis, parser, runtime)
- Leaderboard (agregación de métricas, ranking algorithm)
- Auto-tuning logic (bandit algorithm, hyperparameter search)
- Eviction policy (thresholds, cooldown, cleanup)

### Implementación Sugerida
- UI: `/admin/internal/agent-marketplace` (React dashboard)
- API: `server/routes/agent-marketplace.ts` (Express)
- DSL: `rust-autonomous-sidecar/src/composition/` (Rust parser + runtime)
- Leaderboard: `rust-autonomous-sidecar/src/leaderboard.rs` (aggregator)
- Auto-tuning: `rust-autonomous-sidecar/src/auto_tuning.rs` (bandit algorithm)
- Eviction: `rust-autonomous-sidecar/src/eviction.rs` (policy engine)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement UI components
- SPARK: Architecture design for DSL
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 2. Prediction-as-a-Service

### Estado Actual
- Predictores especializados: TimingPredictor, FatiguePredictor, BiologicalEngine
- EnsembleForecaster con pesos aprendidos
- Validation layer con calibración
- Strategy registry con overrides
- Rust sidecar en :8087 (`rust-prediction-sidecar`)

### Innovación
1. **Public API**: Exponer predictores como API pública
2. **Custom Models**: Fine-tune de predictores por cliente
3. **Batch Prediction**: Batch predictions en una request
4. **Real-time Streaming**: Predictions streaming (ej. para trading)
5. **Explainability**: SHAP/LIME values para explicar predictions

### Gap Específico
- API pública surface (OpenAPI spec, rate limiting, billing)
- Fine-tune per client (model versioning, tenant isolation)
- Batch endpoint (async processing, job queue)
- Streaming (WebSocket/SSE, backpressure)
- Explainability (feature importance, counterfactuals)

### Implementación Sugerida
- API: `rust-prediction-sidecar/src/api/public.rs` (OpenAPI)
- Fine-tune: `rust-prediction-sidecar/src/fine_tune.rs` (training pipeline)
- Batch: `rust-prediction-sidecar/src/batch.rs` (job queue)
- Streaming: `rust-prediction-sidecar/src/streaming.rs` (WebSocket)
- Explainability: `rust-prediction-sidecar/src/explain.rs` (SHAP/LIME)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement API endpoints
- SPARK: Architecture design for streaming
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 3. Duo Engine Auto-Activation

### Estado Actual
- Duo Engine implementado en `rust-autonomous-sidecar`
- DUO_PAIRS canónicos en `agent_contracts.rs`
- BYEBUT_DUO_AUTO para auto-activación
- Trazas completas en `.agents/data/duo/`

### Innovación
1. **Auto-duo Tasks**: Activar duo automáticamente para tareas mutantes
2. **Smart Verifier Selection**: Elegir verifiers dinámicamente por task_type
3. **Confidence Threshold**: Si proposer confidence < threshold → auto-duo
4. **Cost-aware Duo**: Limitar duo por costo (tiempo, compute)
5. **Duo Analytics**: Dashboard de tiempo extra, value agregado

### Gap Específico
- Smart verifier selection (heuristic, learned policy)
- Confidence threshold integration (prediction bridge)
- Cost model (compute estimation, budget enforcement)
- Analytics UI (aggregation, visualization)

### Implementación Sugerida
- Selection: `rust-autonomous-sidecar/src/duo/selector.rs` (policy)
- Threshold: `rust-autonomous-sidecar/src/duo/threshold.rs` (gating)
- Cost Model: `rust-autonomous-sidecar/src/duo/cost.rs` (estimator)
- Analytics: `rust-autonomous-sidecar/src/duo/analytics.rs` (aggregator)
- UI: `/admin/internal/duo-analytics` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement selection logic
- SPARK: Architecture design for cost model
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 4. Nervio Multi-Process Coordination

### Estado Actual
- Hook activo en autonomous sidecar (`nervio_hook`)
- Commits proceso-local
- Events write_intent, implement, handoff
- CLI scripts/nervio/monitor-nervio.mjs

### Innovación
1. **Multi-process Coordination**: Coordinar writes entre múltiples sidecars
2. **Distributed Lock Manager**: Lock manager distribuido (Redis/etcd)
3. **Conflict Resolution**: Auto-resolución de conflictos (merge strategies)
4. **Rollback Cluster-wide**: Rollback cluster-wide si un step falla
5. **Nervio Observability**: Dashboard de commits, conflicts, rollbacks

### Gap Específico
- Distributed lock manager (Redis-backed, lease expiry)
- Conflict resolution (3-way merge, conflict detection)
- Cluster-wide rollback (distributed transaction, compensation)
- Observability UI (commit timeline, conflict heatmap)

### Implementación Sugerida
- Lock Manager: `rust-shared-modules/src/nervio/lock.rs` (Redis lock)
- Conflict Resolution: `rust-shared-modules/src/nervio/merge.rs` (3-way merge)
- Rollback: `rust-shared-modules/src/nervio/rollback.rs` (compensation)
- Observability: `rust-autonomous-sidecar/src/nervio/observability.rs` (dashboard)
- UI: `/admin/internal/nervio` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement lock manager
- SPARK: Architecture design for distributed coordination
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 5. Capability Loop Automatizado

### Estado Actual
- capability-ledger.mjs genera 58 capabilities con scores
- ImprovementDiscoveryAgent con proposals
- proposal-loop.mjs con execute + record_outcome
- Circuit breaker por pattern

### Innovación
1. **Continuous Improvement Loop**: Loop continuo de mejora de capabilities
2. **Auto-execution**: Ejecución automática de propuestas de mejora
3. **Priority Queue**: Cola de prioridades basada en score + negocio
4. **Stopping Criteria**: Criterios de parada (target score, budget)
5. **Impact Measurement**: Medición de impacto de cada mejora

### Gap Específico
- Continuous scheduler (cron-like, event-driven)
- Priority queue (heap-based, weight decay)
- Stopping criteria (multi-objective optimization)
- Impact measurement (A/B testing, causal inference)

### Implementación Sugerida
- Scheduler: `rust-autonomous-sidecar/src/capability/scheduler.rs` (continuous)
- Priority Queue: `rust-autonomous-sidecar/src/capability/queue.rs` (heap)
- Stopping Criteria: `rust-autonomous-sidecar/src/capability/stop.rs` (optimizer)
- Impact Measurement: `rust-autonomous-sidecar/src/capability/impact.rs` (A/B)
- UI: `/admin/internal/capability-loop` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement scheduler
- SPARK: Architecture design for priority queue
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 6. Multi-Agent Workflows Componibles

### Estado Actual
- Goal Pipeline + Pipeline Steps con depends_on
- context_from_results para síntesis
- execute_steps_parallel
- FailurePropagator

### Innovación
1. **Workflow DSL**: DSL declarativo para workflows complejos
2. **Workflow Library**: Librería de workflows predefinidos (CI/CD, audits, etc.)
3. **Workflow Versioning**: Versionado de workflows con rollback
4. **Workflow Monitoring**: Dashboard de ejecución de workflows
5. **Workflow Templates**: Templates parametrizables por vertical

### Gap Específico
- DSL syntax (YAML-like, validation)
- Library (catalog, discovery)
- Versioning (git-backed, diff)
- Monitoring UI (execution graph, timing)
- Templates (parameterization, instantiation)

### Implementación Sugerida
- DSL: `rust-autonomous-sidecar/src/workflow/dsl.rs` (parser + validator)
- Library: `rust-autonomous-sidecar/src/workflow/library.rs` (catalog)
- Versioning: `rust-autonomous-sidecar/src/workflow/version.rs` (git-backed)
- Monitoring: `rust-autonomous-sidecar/src/workflow/monitor.rs` (dashboard)
- Templates: `rust-autonomous-sidecar/src/workflow/template.rs` (parameterization)
- UI: `/admin/internal/workflows` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement DSL parser
- SPARK: Architecture design for versioning
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 7. Swarm Self-Healing

### Estado Actual
- Supervisor con restart budget
- ServiceGuardian con circuit breaker
- UptimeSentry con health checks
- Compass con estado del sistema

### Innovación
1. **Auto-detection**: Detección automática de degradación de servicio
2. **Auto-remediation**: Remediación automática (restart, re-deploy, scale)
3. **Health Probes**: Health probes profundas (no solo HTTP 200)
4. **Chaos Engineering**: Chaos engineering integrado (chaos monkeys)
5. **Self-optimization**: Auto-optimización de recursos (scale up/down)

### Gap Específico
- Auto-detection logic (anomaly detection, pattern matching)
- Remediation actions (action catalog, execution engine)
- Deep health probes (dependency checks, resource metrics)
- Chaos integration (fault injection, scheduling)
- Auto-scaling (metrics-based, predictive)

### Implementación Sugerida
- Detection: `rust-autonomous-sidecar/src/self_heal/detect.rs` (anomaly)
- Remediation: `rust-autonomous-sidecar/src/self_heal/remediate.rs` (actions)
- Health Probes: `rust-autonomous-sidecar/src/self_heal/probes.rs` (deep checks)
- Chaos: `rust-autonomous-sidecar/src/self_heal/chaos.rs` (fault injection)
- Auto-scaling: `rust-autonomous-sidecar/src/self_heal/scale.rs` (autoscaler)
- UI: `/admin/internal/self-healing` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement detection logic
- SPARK: Architecture design for chaos integration
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## 8. Battery-Powered Knowledge Distillation

### Estado Actual
- Battery con quality/legitimacy reports
- Learning loop al battery
- Skills con triggers
- Knowledge distill skill

### Innovación
1. **Auto-distillation**: Destilación automática de conocimiento a skills
2. **Skill Marketplace**: Marketplace de skills generadas desde battery
3. **Knowledge Graphs**: Knowledge graphs de dominios cruzados
4. **Zero-shot Transfer**: Zero-shot transfer a nuevos dominios
5. **Human-in-the-Loop**: Human-in-the-loop para validación de knowledge

### Gap Específico
- Auto-distillation pipeline (extraction, formatting, validation)
- Marketplace UI (catalog, rating, installation)
- Graph construction (entity extraction, relation extraction)
- Zero-shot logic (domain adaptation, few-shot)
- HITL interface (review queue, feedback integration)

### Implementación Sugerida
- Pipeline: `rust-autonomous-sidecar/src/distill/pipeline.rs` (extraction)
- Marketplace: `rust-autonomous-sidecar/src/distill/marketplace.rs` (catalog)
- Graph: `rust-autonomous-sidecar/src/distill/graph.rs` (knowledge graph)
- Zero-shot: `rust-autonomous-sidecar/src/distill/zero_shot.rs` (transfer)
- HITL: `rust-autonomous-sidecar/src/distill/hitl.rs` (review queue)
- UI: `/admin/internal/knowledge-marketplace` (React dashboard)

### Agentes a Delegar
- PlanningAgent: Generate implementation plan
- CodeGenerationAgent: Implement pipeline
- SPARK: Architecture design for knowledge graph
- DIANA: Code quality review
- OMNI-TEST: Test generation

---

## Estrategia de Delegación

### Fase 1: Planificación (PlanningAgent)
Para cada gap:
1. Generar plan detallado de implementación
2. Identificar dependencias entre gaps
3. Priorizar por impacto y complejidad
4. Estimar esfuerzo y riesgo

### Fase 2: Implementación (CodeGenerationAgent + SPARK)
Para cada gap:
1. Implementar componentes Rust (sidecars)
2. Implementar endpoints Express (API)
3. Implementar UI React (dashboard)
4. Integrar con Nervio para writes coordinados

### Fase 3: Calidad (DIANA + OMNI-TEST)
Para cada gap:
1. Review de código (DIANA)
2. Generación de tests (OMNI-TEST)
3. Verificación de contratos
4. Validación de wiring

### Fase 4: Despliegue y Monitoreo
Para cada gap:
1. Deploy gradual (feature flags)
2. Monitoreo de métricas
3. Feedback loop al battery
4. Ajuste de parámetros (auto-tuning)

---

## Próximos Pasos

1. Ejecutar PlanningAgent para cada gap (8 planes)
2. Revisar planes y aprobar prioridades
3. Delegar implementación a CodeGenerationAgent
4. Monitorear progreso vía event hub
5. Validar resultados con DIANA + OMNI-TEST
6. Actualizar docs/STATE.md con nuevo estado

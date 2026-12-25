> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Cohesion Architecture — ByeBut Monorepo

## 1. Visión General

El **Cohesion Layer** (Capa de Cohesión Total) interconecta los más de 100 módulos del Rust Sidecar en un sistema unificado, eliminando la duplicación de código y permitiendo que cada avance o aprendizaje de un agente enriquezca al instante a toda la plataforma.

````┌─────────────────────────────────┐
                             │    Extraordinary Orchestrator   │
                             └────────────────┬────────────────┘
                                              │
                      ┌───────────────────────▼────────────────────────┐
                      │                 CohesionBridge                 │
                      │    (Singleton: OnceCell<Arc<CohesionBridge>>) │
                      └───┬─────────────┬─────────────┬────────────┬───┘
                          │             │             │            │
             ┌────────────▼──┐   ┌──────▼──────┐   ┌──▼─────────┐  │
             │ MultiAgent    │   │ Universal   │   │ CrossAgent │  │
             │ Capture Engine│   │ Knowledge   │   │ Learning   │  │
             │               │   │ Graph       │   │ Engine     │  │
             └───────────────┘   └─────────────┘   └────────────┘  │
                          │             │             │            │
     ┌────────────────────┼─────────────┼─────────────┼────────────┼───────────────────┐
     │                    │             │             │            │                   │
┌────▼───────┐    ┌───────▼────┐   ┌────▼───────┐ ┌───▼────────┐ ┌─▼───────────────┐ ┌──▼──────────────┐
│ Swarm      │    │ Autonomous │   │ Biological │ │ Blockchain │ │ Code Generator  │ │ Hybrid RAG       │
│ Agents (18)│    │ Subagents  │   │ Immune (10)│ │ Proof-of-  │ │ & Offline       │ │ & Knowledge      │
│            │    │ (50+)      │   │            │ │ Impact (6) │ │ Templates       │ │ Storage          │
└────────────┘    └────────────┘   └────────────┘ └────────────┘ └─────────────────┘ └──────────────────┘

```text
---

## 2. Subsistemas Conectados

### 2.1 Swarm (18 módulos)

- **Agentes**: `co2_agent`, `curfew_agent`, `learning_agent`, `security_agent`, `relay_agent`, `code_improvement_agent`, `sentiment_agent`, `web_filter_agent`.
- **Infraestructura**: `message_bus.rs`, `multi_agent_system.rs`, `orchestrator.rs`, `circuit_breaker.rs`.
- **Rol en Cohesión**: Emite telemetría de comportamiento, toques de queda y consumo de energía en tiempo real.

### 2.2 Autonomous (50+ módulos)

- **Orquestación**: `full_stack_orchestrator.rs`, `self_healing_orchestrator.rs`.
- **Subagentes**: `AutoDiscoveryAgent`, `FrontendGeneratorAgent`, `BackendGeneratorAgent`, `TestGeneratorAgent`, `DebtTrackerAgent`, `CICDPredictionAgent`, etc.
- **Aprendizaje**: `meta_learning.rs`, `pattern_repository.rs`.
- **Rol en Cohesión**: Recibe insights de comportamiento para generar y reparar código de producción.

### 2.3 Biological (10 módulos)

- **Simulador e Inmunidad**: `biomimesis_simulator.rs`, `immune_system.rs`, `shark_immune.rs`, `octopus_brain.rs`.
- **Consenso y Recuperación**: `swarm_consensus.rs`, `recovery_orchestrator.rs`, `prediction_engine.rs`.
- **Rol en Cohesión**: Convierte ataques y fallos en anticuerpos (reglas y patrones de mitigación) indexados en el Knowledge Graph.

### 2.4 Blockchain (6 módulos)

- **Consenso y Criptografía**: `consensus_engine.rs`, `impact_proof.rs`, `p2p_network.rs`, `merkle_patricia_trie.rs`.
- **Rol en Cohesión**: El consenso Proof-of-Impact provee validación verificable de métricas de impacto positivo.

### 2.5 Neural Learning Bridge & Predictor (12 módulos)

- **Tipos y Bridges**: `neural_learning_types.rs`, `neural_learning_bridge.rs`, `roadmap_auto_learner.rs`.
- **Optimización**: `prediction_optimizer.rs`, `context_analyzer.rs`, `modality_ml_model.rs`.

### 2.6 Code Generator & Evolution

- **Generación**: `code_generator.rs`, `code_generator_offline.rs`, `code_evolution.rs`, `static_analysis.rs`.

### 2.7 Hybrid RAG

- **Conocimiento**: `hybrid_rag.rs`, `hybrid_knowledge_storage.rs`, `hybrid_rag_metrics.rs`.

### 2.8 Extraordinary Orchestrator & Learning Engine

- **Hub Central**: `extraordinary_orchestrator.rs`.
- **Feedback Loops**: `learning_engine.rs`, `timing_predictor.rs`, `anomaly_detector.rs`.

---

## 3. Conexiones Implementadas

1. **Swarm ↔ Autonomous (Bidireccional)**:
   - `route_swarm_to_autonomous()`
   - `route_autonomous_to_swarm()`
1. **Biological ↔ Autonomous (Auto-curación e Inmunidad)**:
   - `route_biological_healing_to_code_quality()`
   - `route_code_quality_to_biological()`
1. **Blockchain → Swarm (Consenso e Impacto)**:
   - `route_blockchain_consensus_to_swarm()`
1. **CodeGenerator ↔ KnowledgeGraph (Patrones Reutilizables)**:
   - `register_code_pattern()`
   - `query_patterns_for_code_gen()`
1. **HybridRAG ↔ KnowledgeGraph (Enriquecimiento Contextual)**:
   - `enrich_rag_context()`
   - `store_rag_result()`
1. **ExtraordinaryOrchestrator → Todos (Difusión de Decisiones)**:
   - `broadcast_orchestrator_decision()`
1. **LearningEngine ↔ Todos (Eventos y Batches de Aprendizaje)**:
   - `submit_learning_event()`
   - `submit_learning_batch()`

---

## 4. Gestión del Singleton Global

- **Inicialización explícita en `main.rs`**:
  ```rust
  let _cohesion_bridge = init_global_bridge().await;
````

- **Acceso universal seguro**:
  ````rust
  let bridge = global_bridge();
  ```  `global_bridge()` es infallible y utiliza inicialización diferida protegida si se invoca antes del booteo principal.
  ````

---

## 5. Endpoints de Verificación

- `POST /api/v1/cohesion/test`: Valida cada enlace entre subsistemas de forma aislada.
- `GET  /api/v1/cohesion/status`: Retorna métricas en vivo (eventos enrutados, salud de enlaces, uptime).
- `POST /api/v1/cohesion/test-full-stack`: Demostración extremo a extremo de generación full-stack coordinada.

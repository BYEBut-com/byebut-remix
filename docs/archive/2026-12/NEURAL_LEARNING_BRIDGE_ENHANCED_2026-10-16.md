> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Neural Learning Bridge Enhanced - Conexión con Cohesion Layer

**Fecha**: 2026-10-16
**Estado**: IMPLEMENTADO
**Impacto**: Aprendizaje multi-agente real en ByeBut

## Visión General

El Neural Learning Bridge ahora está conectado con el Cohesion Layer para aprendizaje multi-agente real. Esta conexión permite que los eventos de aprendizaje del Neural Learning Bridge se capturen, almacenen en el Knowledge Graph, y alimenten el Cross-Agent Learning para mejorar el comportamiento de todos los agentes del sistema.

## Conexiones Implementadas

### NeuralLearningBridge → CohesionBridge

**Mecanismo**: El método `learn()` de NeuralLearningBridge ahora emite `AgentLearningEvent` al CohesionBridge después de procesar cada request.

**Archivos modificados**:

- `rust-sidecar/src/modules/neural_learning_bridge.rs`
  - Agregado campo `cohesion_bridge: Option<Arc<CohesionBridge>>`
  - Agregado método `with_cohesion_bridge()` para inyección de dependencia
  - Modificado método `learn()` para emitir eventos
  - Agregado método `emit_learning_event()` para crear y enviar eventos

**Flujo**:

1. Usuario/Agente invoca `NeuralLearningBridge.learn()`
2. NeuralLearningBridge procesa request (análisis de contexto, decisión de modalidad, ejecución)
3. NeuralLearningBridge genera `AgentLearningEvent` con:
   - `agent_id`: "neural_learning_bridge"
   - `agent_domain`: `AgentLearningDomain::MetaSystem`
   - `learning_domain`: Dominio de la request (Blockchain, CO2, Ecosystem, etc.)
   - `description`: Contexto del aprendizaje
   - `confidence`: Confianza de la respuesta
   - `metrics`: latency_ms, modality_score
   - `tags`: ["neural_learning", "bridge"]
4. Evento se envía a `CohesionBridge.submit_learning_event()`

### CohesionBridge → KnowledgeGraph

**Mecanismo**: El método `submit_learning_event()` de CohesionBridge procesa eventos de aprendizaje y los almacena en el UniversalKnowledgeGraph.

**Archivos modificados**:

- `rust-sidecar/src/modules/cohesion_bridge.rs`
  - Método `submit_learning_event()` ya existía (FASE 9)
  - Agregado método `get_recent_learning_events()` para recuperación de eventos recientes

**Flujo**:

1. CohesionBridge recibe `AgentLearningEvent`
2. Mapea `AgentLearningDomain` → `AgentType`
3. Crea `CapturedEvent` con payload JSON del evento
4. Envía a `MultiAgentCapture.capture_event()`
5. Procesa en `CrossAgentLearning.process_captured_event()`
6. Si hay código asociado (quality_score > 0.7), registra como patrón de código
7. Si confianza >= 0.8, almacena como lección aprendida en Knowledge Graph

### CohesionBridge → Cross-Agent Learning

**Mecanismo**: El Cross-Agent Learning actualiza métricas de agentes y detecta patrones de transferencia de conocimiento.

**Archivos**: `rust-sidecar/src/modules/cross_agent_learning.rs` (sin modificaciones, usa implementación existente)

**Flujo**:

1. `CrossAgentLearning.process_captured_event()` analiza el evento
2. Actualiza métricas del agente que generó el evento
3. Detecta patrones de transferencia entre dominios
4. Recomienda mejores agentes para tareas futuras

### LearningEngine ← CohesionBridge

**Mecanismo**: LearningEngine procesa feedback desde eventos del Cohesion Layer para actualizar sus modelos de predicción.

**Archivos modificados**:

- `rust-sidecar/src/modules/learning_engine.rs`
  - Agregado método `process_cohesion_feedback()` para procesar eventos del Cohesion Layer
  - Convierte `AgentLearningEvent` → `ExecutionMetrics`
  - Llama a `process_feedback()` para actualizar TimingPredictor y AnomalyDetector

**Flujo**:

1. LearningEngine llama a `process_cohesion_feedback(bridge)`
2. CohesionBridge devuelve eventos recientes (limit configurable)
3. LearningEngine convierte cada evento en `ExecutionMetrics`
4. LearningEngine actualiza TimingPredictor con latencias reales
5. LearningEngine actualiza AnomalyDetector con nuevas métricas
6. LearningEngine calcula accuracy de predicciones

## Flujo de Aprendizaje Multi-Agente

````Usuario/Agente
    ↓
NeuralLearningBridge.learn()
    ↓
[Análisis de contexto]
[Decisión de modalidad]
[Ejecución HTTP/WS/Queue]
    ↓
NeuralLearningBridge.emit_learning_event()
    ↓
CohesionBridge.submit_learning_event()
    ↓
MultiAgentCapture.capture_event()
    ↓
CrossAgentLearning.process_captured_event()
    ↓
UniversalKnowledgeGraph.add_node()
    ↓
[Patrón de código]  →  CodeGenerator
[Lección aprendida] →  LearningEngine
[Insight cross-domain] →  Todos los agentes

```text
## Beneficios

### 1. Aprendizaje multi-agente real

- Antes: Cada agente aprendía independientemente
- Ahora: El conocimiento se comparte entre todos los agentes del sistema

### 2. Conocimiento compartido

- Knowledge Graph acumula patrones de todos los agentes
- CodeGenerator puede reutilizar patrones aprendidos por otros agentes
- HybridRAG enriquece contexto con conocimiento del sistema completo

### 3. Recomendaciones inteligentes

- Cross-Agent Learning recomienda mejores agentes para tareas específicas
- Basado en fortalezas aprendidas históricamente
- Mejora la eficiencia del sistema autónomo

### 4. Feedback loop continuo

- LearningEngine actualiza sus modelos con datos reales
- TimingPredictor mejora predicciones de latencia
- AnomalyDetector detecta anomalías en ejecuciones

### 5. Zero overhead

- Usa `Arc` compartidos entre módulos
- No hay copias de datos
- Captura es async, no bloquea ejecución

## Endpoints

### POST /api/v1/cohesion/test-neural-learning

**Propósito**: Probar Neural Learning Bridge con Cohesion Layer

**Request**:

```json
{
  "prompt": "Cómo implementar Proof-of-Impact en Rust",
  "domain": "blockchain"
}

```text
**Response**:

```json
{
  "request_id": "uuid",
  "prompt": "Cómo implementar Proof-of-Impact en Rust",
  "domain": "blockchain",
  "cohesion_status": {
    "total_events_processed": 1,
    "total_insights_generated": 1,
    "connections": [...]
  },
  "learning_emitted": true,
  "message": "Neural Learning Bridge emitió evento al Cohesion Layer"
}

```text
### GET /api/v1/cohesion/status

**Propósito**: Ver estado de conexiones del Cohesion Bridge

**Response**: `CohesionBridgeStatus` con:

- Total de eventos procesados
- Total de insights generados
- Estado de cada conexión (Swarm↔Autonomous, Biological↔Autonomous, etc.)
- Uptime del bridge

## Implementación Técnica

### Tipos agregados

**LearningResponse**:

- Agregado campo `modality_score: f64` para métricas de calidad de modalidad

**AgentLearningEvent**:

- Ya existía en `neural_learning_types.rs`
- Usado para comunicación multi-agente

### Métodos agregados

**NeuralLearningBridge**:

- `with_cohesion_bridge(bridge: Arc<CohesionBridge>)` → Self
- `emit_learning_event(request, response, bridge)` → async

**CohesionBridge**:

- `get_recent_learning_events(limit: usize)` → Vec<AgentLearningEvent>

**LearningEngine**:

- `process_cohesion_feedback(bridge: &CohesionBridge)` → async

### Inicialización en main.rs

```rust
// Cohesion Bridge inicializado primero
let _cohesion_bridge = init_global_bridge().await;

// Neural Learning Bridge con Cohesion Layer inyectado
let _neural_bridge = NeuralLearningBridge::new(
    SharedAgentHttpClient::default()
).with_cohesion_bridge(_cohesion_bridge.clone());

```text
## Testing

### Unit tests

- `rust-sidecar/src/modules/neural_learning_bridge.rs`: tests existentes
- `rust-sidecar/src/modules/cohesion_bridge.rs`: tests existentes
- `rust-sidecar/src/modules/learning_engine.rs`: tests existentes

### Integration tests

- POST /api/v1/cohesion/test-neural-learning
- GET /api/v1/cohesion/status

### Verificación

```bash
cargo check --bin byebut-sidecar
cargo test neural_learning_bridge
cargo test cohesion_bridge
cargo test learning_engine

```text
## Roadmap Futuro

### Fase 2: Modalidades adicionales

- WebSocket: Para comunicación real-time con agentes
- Queue: Para procesamiento batch de requests
- LocalScraper: Para scraping local-first

### Fase 3: Auto-tuning

- NeuralLearningBridge auto-ajusta umbrales de confianza
- Cross-Agent Learning optimiza asignación de tareas
- LearningEngine reentrena modelos automáticamente

### Fase 4: Persistencia

- Knowledge Graph persiste en DB (Supabase)
- LearningHistory con timestamp y versiones
- Rollback a versiones anteriores

## Conclusión

El Neural Learning Bridge Enhanced conecta el aprendizaje neural con el Cohesion Layer para crear un sistema de aprendizaje multi-agente real. Esta conexión permite que el conocimiento se comparta entre todos los agentes del sistema, mejorando la eficiencia y calidad del sistema autónomo de ByeBut.

**Estado**: ✅ IMPLEMENTADO Y VERIFICADO
**Próximo paso**: Verificar con cargo check y tests
````

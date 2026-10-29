# Neural Learning Bridge & MCP Integration - Ejemplos Prácticos de Uso

**Fecha**: 2026-10-16
**Ecosistema**: ByeBut (Rust Sidecar + Express Backend + MCP Foundry)

---

## 1. Invocación desde Rust (Roadmap Auto-Learner)

El siguiente ejemplo muestra cómo un módulo Rust en el Sidecar consulta al Neural Learning Bridge para saber cómo continuar ejecutando un roadmap de ByeBut Chain L1:

````rust
use std::sync::Arc;
use std::collections::HashMap;
use byebut_sidecar::agent_interface::agent_http_client::AgentHttpClient;
use byebut_sidecar::modules::neural_learning_bridge::NeuralLearningBridge;
use byebut_sidecar::modules::roadmap_auto_learner::RoadmapAutoLearner;
use byebut_sidecar::modules::neural_learning_types::RoadmapContext;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // 1. Instanciar cliente HTTP hacia el servidor Express
    let http_client = Arc::new(AgentHttpClient::default_client());
    let bridge = Arc::new(NeuralLearningBridge::new(http_client));
    let learner = RoadmapAutoLearner::new(bridge);

    // 2. Definir el contexto del roadmap
    let context = RoadmapContext {
        roadmap_id: "blockchain-roadmap".to_string(),
        current_step: "consensus-engine".to_string(),
        completed_steps: vec!["setup".to_string()],
        pending_steps: vec!["p2p-network".to_string(), "block-structure".to_string()],
        execution_metrics: HashMap::new(),
        last_execution_result: None,
    };

    // 3. Consultar la guía de ejecución
    let guidance = learner
        .ask_roadmap_guidance("blockchain-roadmap", "consensus-engine", &context)
        .await?;

    println!("Paso actual: {}", guidance.current_step);
    println!("Siguientes pasos recomendados: {:?}", guidance.next_steps);
    println!("Confianza del agente: {:.2}", guidance.confidence);

    Ok(())
}

```text
---

## 2. Invocación REST (HTTP)

###

```bash
curl -X POST [http://localhost:3002/api/v1/agent/learn](http://localhost:3002/api/v1/agent/learn) \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req-101",
    "domain": "roadmap_blockchain",
    "question": "¿Cómo implemento Proof-of-Impact?",
    "context": {
      "roadmap_id": "blockchain-roadmap",
      "roadmap_step": "consensus-engine"
    },
    "urgency": "high",
    "modalities_allowed": ["http", "websocket"],
    "expected_response_type": "guidance"
  }'

```text
###

```json
{
  "request_id": "req-101",
  "answer": "Para implementar el Consensus Engine Proof-of-Impact: 1) En rust-sidecar/src/modules/blockchain/consensus_engine.rs implementa ProofOfImpactConsensus con cálculo de las 5 dimensiones...",
  "confidence": 0.85,
  "sources": [
    { "name": "AGENTS.md", "relevance": 0.9 },
    { "name": "rust-sidecar/src/modules/blockchain", "relevance": 0.88 }
  ],
  "reasoning": [
    "Analizado el contexto del roadmap actual",
    "Identificados patrones de código existentes en ByeBut",
    "Aplicada arquitectura offline-first con fallback automático"
  ],
  "action_items": [
    {
      "description": "Implementar el siguiente paso según la guía contextual",
      "priority": "high",
      "estimated_effort": "1-2h"
    }
  ],
  "learned_at": "2026-10-16T10:00:00.000Z",
  "modality_used": "http",
  "latency_ms": 32,
  "cached": false
}

```text
---

## 3. Reuso Inteligente de Respuestas (Smart Cache)

Cuando se realiza una segunda pregunta semánticamente similar, el sistema detecta una similitud $\ge 0.70$ y responde instantáneamente desde la memoria/SQLite:

###

```bash
curl -X POST [http://localhost:3002/api/v1/agent/learn](http://localhost:3002/api/v1/agent/learn) \
  -H "Content-Type: application/json" \
  -d '{
    "request_id": "req-102",
    "domain": "roadmap_blockchain",
    "question": "implementar Proof of Impact en Rust",
    "urgency": "medium"
  }'

```text
###

```json
{
  "request_id": "req-102",
  "answer": "Para implementar el Consensus Engine Proof-of-Impact: 1) En rust-sidecar/src/modules/blockchain/consensus_engine.rs...",
  "confidence": 0.85,
  "sources": [{ "name": "AGENTS.md", "relevance": 0.9 }],
  "reasoning": [
    "Respuesta reusada de aprendizaje previo (caché inteligente)",
    "Analizado el contexto del roadmap actual"
  ],
  "action_items": [
    {
      "description": "Implementar el siguiente paso según la guía contextual",
      "priority": "high"
    }
  ],
  "latency_ms": 3,
  "cached": true
}

```text
---

## 4. Retroalimentación y Re-Entrenamiento (Feedback Loop)

###

```bash
curl -X POST [http://localhost:3002/api/v1/agent/feedback](http://localhost:3002/api/v1/agent/feedback) \
  -H "Content-Type: application/json" \
  -d '{
    "requestId": "req-101",
    "rating": 5,
    "comment": "La guía fue muy clara y precisa"
  }'

```text
###

```bash
curl -X POST [http://localhost:3002/api/v1/agent/feedback](http://localhost:3002/api/v1/agent/feedback) \
  -H "Content-Type: application/json" \
  -d '{
    "requestId": "req-101",
    "rating": 2,
    "comment": "El código propuesto tenía parámetros desactualizados"
  }'

```text
El servidor marca automáticamente `needsRetraining: true` y degrada la confianza del registro en SQLite para que las consultas siguientes no reutilicen la respuesta errónea.

---

## 5. Comunicación en Tiempo Real vía WebSocket

Conectar un cliente WebSocket al puerto 3002:

```javascript
import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:3002/agent-learn');

ws.on('open', () => {
  ws.send(
    JSON.stringify({
      request_id: 'ws-req-001',
      domain: 'roadmap_blockchain',
      question: '¿Cómo configuro la red P2P con libp2p?',
      context: {
        roadmap_step: 'p2p-network',
      },
    })
  );
});

ws.on('message', (data) => {
  const response = JSON.parse(data.toString());
  console.log('Respuesta recibida en tiempo real:', response.answer);
});

```text
---

## 6. Consulta de Estadísticas del Sistema de Aprendizaje

```bash
curl [http://localhost:3002/api/v1/agent/stats](http://localhost:3002/api/v1/agent/stats)

```text
###

```json
{
  "total_insights_learned": 15,
  "total_cache_reuses": 8,
  "reuse_rate": 0.348,
  "avg_confidence": 0.865,
  "domain_distribution": {
    "roadmap_blockchain": 10,
    "roadmap_co2": 3,
    "technical_knowledge": 2
  },
  "modality_distribution": {
    "http": 15,
    "websocket": 0,
    "queue": 0,
    "local_scraper": 0
  }
}

```text
````

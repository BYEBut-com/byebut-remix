> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Guía de Integración MCP + Sistema de Aprendizaje Auto-Sustentable

**Fecha**: 2026-10-16
**Componente**: Neural Learning Bridge & ByeBut Chain L1
**Estado**: ✅ LIVE & VERIFICADO (Tests unitarios y de integración: 8/8 passing)

---

## 1. 🌟 Resumen Ejecutivo

Esta integración reemplaza los placeholders mock en `server/routes/agent_learning.ts` con una conexión completa a **MCP (Model Context Protocol / Microsoft Foundry)**, al tiempo que dota al sistema de un **Loop de Aprendizaje Continuo y Auto-Sustentable**.

El sistema no solo responde a las solicitudes del código Rust (`byebut-sidecar`), sino que:

1. **Recuerda** cada respuesta generada en una base de datos local SQLite (`server/data/agent_learning.sqlite`).
2. **Reusa** respuestas previas mediante búsqueda semántica/léxica de similitud (Jaccard + subcadena > 0.70) cuando la confianza es superior al 85%.
3. **Aprende de feedback**: permite a los usuarios y al sistema calificar respuestas (1-5 estrellas) y marca automáticamente para re-entrenamiento aquellas con calificación < 3.
4. **Envía telemetría a Rust**: alimenta el modelo ML (`modality_ml_model.rs`) mediante `/api/v1/learning/metrics`.
5. **Guía la ByeBut Chain L1**: asiste al motor de consenso Proof-of-Impact y a la red P2P (`libp2p`) para auto-configurarse sin depender de LLMs comerciales externos con cuotas frágiles.

---

## 2. ⚙️ Variables de Entorno

Agregar a `.env` y `.env.example`:

````bash
# ========================================
# MCP (MODEL CONTEXT PROTOCOL) / MICROSOFT FOUNDRY

MCP_ENDPOINT=[https://api.foundry.microsoft.com](https://api.foundry.microsoft.com)
MCP_API_KEY=tu_api_key_aqui
MCP_AGENT_ID=byebut-learning-agent

```text
###
- Si `MCP_API_KEY` no está configurada, está vacía o es `tu_api_key_aqui`, el cliente activa de inmediato el **Fallback Contextual Offline**, garantizando que el sistema jamás falle o se detenga.
- Si la llamada a MCP falla por timeout o error de red, el sistema registra la advertencia y recurre al fallback de forma transparente.

---

## 3. 🏗️ Arquitectura de la Integración

```mermaid
graph TD
    Rust[Rust Sidecar / RoadmapAutoLearner] --> | HTTP / WS | Express[Express server: agent_learning.ts]
    Express --> CacheCheck{¿Existe respuesta similar aprendida?}
    CacheCheck -- Sí (Similitud > 0.7 & Confianza > 0.85) --> SmartCache[Caché Inteligente (Reuso)]
    SmartCache --> ReturnResponse[Retornar Respuesta (5ms)]
    CacheCheck -- No --> MCPClient[Cliente MCP (Microsoft Foundry)]
    MCPClient -- Éxito --> RecordLearning[Guardar en Memoria + SQLite]
    MCPClient -- Error o Sin Credenciales --> FallbackMock[Fallback Contextual Offline-First]
    FallbackMock --> RecordLearning
    RecordLearning --> SendMetrics[Telemetría POST /api/v1/learning/metrics]
    SendMetrics --> RustML[Rust ModalityMLModel]
    ReturnResponse --> SendMetrics

```text
---

## 4. 🧠 Loop de Aprendizaje Continuo

### 4.1 Registro de Aprendizaje (`recordLearning`)

Cada respuesta se normaliza y se guarda con su clave canónica:

```typescript
export interface LearningRecord {
  id: string;
  learningKey: string;
  question: string;
  answer: string;
  confidence: number;
  domain: LearningDomain;
  context?: LearningContext;
  timestamp: Date;
  feedback?: number;
  feedbackComment?: string;
  usedCount: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  needsRetraining?: boolean;
}

```text
### 4.2 Algoritmo de Similitud (`calculateSimilarity`)

Combina coincidencias exactas de subcadena con similitud de Jaccard basada en palabras clave:

$$\text{Jaccard}(A, B) = \frac{ | A \cap B | }{ | A \cup B | }$$

- Umbral de reutilización: $\ge 0.70$
- Umbral de confianza: $\ge 0.85$

### 4.3 Persistencia SQLite

- Archivo: `server/data/agent_learning.sqlite`
- Modo: Write-Ahead Logging (`WAL`)
- Al arrancar el servidor Express, el almacenamiento en memoria se hidrata automáticamente con el historial previo.

---

## 5. 🔌 Endpoints de la API

### 5.1 POST `/api/v1/agent/learn`

Realiza una consulta individual de aprendizaje.

```json
{
  "request_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "domain": "roadmap_blockchain",
  "question": "¿Cómo implemento Proof-of-Impact?",
  "context": {
    "roadmap_id": "blockchain-roadmap",
    "roadmap_step": "consensus-engine"
  },
  "urgency": "high",
  "modalities_allowed": ["http", "websocket"],
  "expected_response_type": "guidance"
}

```text
### 5.2 POST `/api/v1/agent/feedback`

Registra retroalimentación sobre una respuesta generada.

```json
{
  "requestId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "rating": 5,
  "comment": "La guía sobre libp2p y pesos de impacto funcionó a la perfección"
}

```text
_Nota_: Si `rating < 3`, el registro se marca con `needsRetraining = true`, reduciendo su confianza para evitar que el caché inteligente vuelva a servir una respuesta errónea.

### 5.3 GET `/api/v1/agent/stats`

Devuelve métricas en tiempo real del sistema de aprendizaje:

```json
{
  "total_insights_learned": 42,
  "total_cache_reuses": 18,
  "reuse_rate": 0.3,
  "avg_confidence": 0.87,
  "domain_distribution": {
    "roadmap_blockchain": 20,
    "roadmap_co2": 12,
    "technical_knowledge": 10
  }
}

```text
### 5.4 POST `/api/v1/learning/metrics` (Rust Sidecar :8080)

Recibe la telemetría de latencia, confianza y modalidad desde Express para ajustar los pesos del modelo ML `ModalityMLModel`.

---

## 6. ⛓️ Integración con ByeBut Chain L1

Tanto el motor de consenso como la red P2P cuentan con métodos nativos para consultar al Neural Learning Bridge:

### 6.1 Consensus Engine Proof-of-Impact

En `rust-sidecar/src/modules/blockchain/consensus_engine.rs`:

```rust
pub async fn learn_and_tune_from_roadmap(
    &self,
    roadmap_learner: &RoadmapAutoLearner,
) -> Result<RoadmapGuidance, LearningError>

```text
Ajusta automáticamente las 5 dimensiones de impacto:

- Carbono (30%)
- ESG (25%)
- Energía (20%)
- Bienestar (15%)
- Screen-Time (10%)

### 6.2 P2P Network con libp2p

En `rust-sidecar/src/modules/blockchain/p2p_network.rs`:

```rust
pub async fn learn_and_configure_from_roadmap(
    &mut self,
    roadmap_learner: &RoadmapAutoLearner,
) -> Result<RoadmapGuidance, LearningError>

```text
Aprende la configuración ideal de Gossipsub, límites de spam y descubrimiento Kademlia.

---

## 7. 🧪 Verificación y Testing

Ejecutar la suite de pruebas unitarias y de integración:

```bash
npx vitest run server/routes/agent_learning.test.ts

```text
Resultado verificado:

```✓ server/routes/agent_learning.test.ts (8 tests)
Test Files  1 passed (1)
Tests       8 passed (8)

```text
````

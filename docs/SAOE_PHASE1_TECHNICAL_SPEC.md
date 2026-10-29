# SAOE Phase 1 MVP: Technical Specification

**Documento**: Technical Specification
**Fecha**: 2026-10-12
**Estado**: Ready for Implementation
**Autor**: Planning + Implementation Team

🚨 **CRITICAL**: Este documento define contratos de API, esquemas Postgres, y arquitectura de componentes para Phase 1 MVP. Desviaciones requieren aprobación del tech lead.

---

## 1. API CONTRACTS

### 1.1 REST Endpoints (Express + Rust Sidecar)

#### Registration & Discovery

##### `POST /api/v1/saoe/register`

**Descripción**: Registra una nueva app en el SAOE registry.

**Auth**: User JWT o Device JWT

**Request Body**:

````json
{
  "app_id": "iot-industrial-anomaly-detector",
  "segment": "iot-industrial",
  "version": "1.0.0",
  "capabilities": {
    "real_time_analysis": true,
    "predictive_maintenance": true,
    "max_throughput_events_per_sec": 10000
  },
  "health_endpoint": "[http://localhost:3001/health",](http://localhost:3001/health",)
  "health_check_interval_ms": 10000,
  "backup_app_id": "iot-industrial-backup-detector",
  "metadata": {
    "team": "IoT Platform",
    "owner": "alice@byebut.io"
  }
}

```text
**Response (200 OK)**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "registered_at": "2026-10-12T10:30:00Z",
  "registry_id": "saoe-registry-uuid",
  "next_heartbeat_due": "2026-10-12T10:30:10Z"
}

```text
**Response (400 Bad Request)**:

```json
{
  "error_code": "INVALID_SEGMENT",
  "error_message": "Segment 'iot-industrial' not recognized. Valid segments: [iot-industrial, iot-city, ...]"
}

```text
**Response (409 Conflict)**:

```json
{
  "error_code": "APP_ALREADY_REGISTERED",
  "error_message": "App 'iot-industrial-anomaly-detector' is already registered"
}

```text
**Validaciones**:

- `app_id`: [a-z0-9-]{3,63}, UNIQUE
- `segment`: Must match allowed segment list (enum)
- `health_endpoint`: Must be valid HTTP URL
- `health_check_interval_ms`: 5000-60000 (5s-60s)

**Rate Limit**: 100 req/min per user

---

##### `POST /api/v1/saoe/heartbeat`

**Descripción**: App envía heartbeat para indicar que sigue vivo.

**Auth**: App JWT o Device JWT

**Request Body**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "timestamp": "2026-10-12T10:30:05Z",
  "metrics": {
    "health": "healthy",
    "uptime_seconds": 3600,
    "requests_processed": 50000,
    "error_rate": 0.001,
    "latency_p95_ms": 45
  }
}

```text
**Response (200 OK)**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "heartbeat_received": true,
  "next_heartbeat_due": "2026-10-12T10:30:15Z",
  "registry_status": "Healthy"
}

```text
**Response (404 Not Found)**:

```json
{
  "error_code": "APP_NOT_REGISTERED",
  "error_message": "App 'iot-industrial-anomaly-detector' is not registered. Please call POST /api/v1/saoe/register first."
}

```text
**Rate Limit**: Unlimited (from registered apps only)

---

##### `GET /api/v1/saoe/registry`

**Descripción**: Lista todas las apps registradas (filtrable por segment).

**Auth**: User JWT

**Query Params**:

- `segment` (optional): Filter by segment
- `status` (optional): Filter by health status (Healthy, Degraded, Failed, Unknown)
- `limit` (optional): Max results (default 100, max 1000)
- `offset` (optional): Pagination offset (default 0)

**Example**: `GET /api/v1/saoe/registry?segment=iot-industrial&status=Healthy&limit=50`

**Response (200 OK)**:

```json
{
  "apps": [
    {
      "app_id": "iot-industrial-anomaly-detector",
      "segment": "iot-industrial",
      "version": "1.0.0",
      "health_status": "Healthy",
      "last_heartbeat": "2026-10-12T10:30:05Z",
      "registered_at": "2026-10-12T10:00:00Z",
      "capabilities": { "real_time_analysis": true },
      "metadata": { "team": "IoT Platform" }
    },
    {
      "app_id": "iot-industrial-backup-detector",
      "segment": "iot-industrial",
      "version": "0.9.8",
      "health_status": "Healthy",
      "last_heartbeat": "2026-10-12T10:30:04Z",
      "registered_at": "2026-10-12T09:00:00Z",
      "capabilities": { "real_time_analysis": false },
      "metadata": { "team": "IoT Platform" }
    }
  ],
  "total_count": 2,
  "limit": 50,
  "offset": 0
}

```text
**Rate Limit**: 1000 req/min per user

---

##### `GET /api/v1/saoe/registry/:app_id`

**Descripción**: Obtiene detalles de una app específica.

**Auth**: User JWT

**Response (200 OK)**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "segment": "iot-industrial",
  "version": "1.0.0",
  "health_status": "Healthy",
  "last_heartbeat": "2026-10-12T10:30:05Z",
  "registered_at": "2026-10-12T10:00:00Z",
  "circuit_breaker_state": "CLOSED",
  "failure_count_recent": 0,
  "capabilities": { "real_time_analysis": true, "max_throughput_events_per_sec": 10000 },
  "backup_app_id": "iot-industrial-backup-detector",
  "metadata": { "team": "IoT Platform", "owner": "alice@byebut.io" }
}

```text
**Response (404 Not Found)**:

```json
{
  "error_code": "APP_NOT_FOUND",
  "error_message": "App 'unknown-app' not found in registry"
}

```text
---

##### `DELETE /api/v1/saoe/registry/:app_id`

**Descripción**: Desregistra una app del SAOE.

**Auth**: User JWT or Admin

**Response (200 OK)**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "unregistered_at": "2026-10-12T10:30:10Z",
  "status": "removed_from_registry"
}

```text
---

#### Event Ingestion

##### `POST /api/v1/saoe/events`

**Descripción**: Ingests event de interacción entre apps (async).

**Auth**: App JWT

**Request Body**:

```json
{
  "app_id": "iot-industrial-anomaly-detector",
  "event_type": "cross_segment_call",
  "target_segment": "smart-city",
  "target_app_id": "smart-city-alert-manager",
  "latency_ms": 45,
  "request_size_bytes": 1024,
  "response_size_bytes": 2048,
  "success": true,
  "timestamp": "2026-10-12T10:30:05Z"
}

```text
**Response (202 Accepted)**:

```json
{
  "event_id": "evt-uuid-xxx",
  "status": "queued_for_processing",
  "processing_eta_seconds": 1
}

```text
**Behavior**: Event es encolado en background. No bloquea el request.

**Rate Limit**: Unlimited (from registered apps)

---

#### Pattern Learning & Routing

##### `GET /api/v1/saoe/suggest-route`

**Descripción**: Sugiere la ruta óptima entre dos segmentos.

**Auth**: User JWT

**Query Params**:

- `from_segment` (required): Source segment
- `to_segment` (required): Destination segment
- `sla` (optional): SLA requirement (99, 99.9, 99.99, 99.999)

**Example**: `GET /api/v1/saoe/suggest-route?from_segment=iot-industrial&to_segment=government&sla=99.9`

**Response (200 OK)**:

```json
{
  "suggested_route": {
    "path": ["iot-industrial", "smart-city", "government"],
    "estimated_latency_ms": 47,
    "estimated_cost_usd": 0.002,
    "confidence": 0.92,
    "pattern_frequency": 1247,
    "last_used": "2026-10-12T10:25:00Z"
  },
  "alternative_routes": [
    {
      "path": ["iot-industrial", "data-center", "government"],
      "estimated_latency_ms": 65,
      "estimated_cost_usd": 0.003,
      "confidence": 0.78
    }
  ],
  "sla_feasible": true,
  "sla_estimated_reliability": 0.999
}

```text
**Response (404 Not Found)**:

```json
{
  "error_code": "NO_ROUTE_FOUND",
  "error_message": "No known route between 'iot-industrial' and 'unknown-segment'",
  "suggestions": ["Check segment names", "Register apps in both segments", "Try direct connection"]
}

```text
---

##### `GET /api/v1/saoe/patterns`

**Descripción**: Lista todos los patrones de interacción conocidos.

**Auth**: User JWT

**Query Params**:

- `from_segment` (optional): Filter by source
- `to_segment` (optional): Filter by destination
- `min_frequency` (optional): Only patterns with freq ≥ N (default 1)
- `limit` (optional): Max results (default 100)

**Response (200 OK)**:

```json
{
  "patterns": [
    {
      "from_segment": "iot-industrial",
      "to_segment": "smart-city",
      "frequency": 1247,
      "latency_avg_ms": 42,
      "latency_p95_ms": 52,
      "latency_p99_ms": 67,
      "success_rate": 0.999,
      "last_observed": "2026-10-12T10:30:00Z"
    },
    {
      "from_segment": "iot-industrial",
      "to_segment": "government",
      "frequency": 234,
      "latency_avg_ms": 87,
      "latency_p95_ms": 105,
      "latency_p99_ms": 142,
      "success_rate": 0.995,
      "last_observed": "2026-10-12T10:28:00Z"
    }
  ],
  "total_count": 2,
  "limit": 100,
  "generated_at": "2026-10-12T10:30:10Z"
}

```text
---

##### `GET /api/v1/saoe/latency-matrix`

**Descripción**: Obtiene la matriz de latencias entre todos los segmentos conocidos.

**Auth**: User JWT

**Response (200 OK)**:

```json
{
  "matrix": {
    "iot-industrial": {
      "smart-city": { "latency_p50_ms": 42, "latency_p95_ms": 52, "latency_p99_ms": 67 },
      "government": { "latency_p50_ms": 87, "latency_p95_ms": 105, "latency_p99_ms": 142 }
    },
    "smart-city": {
      "government": { "latency_p50_ms": 35, "latency_p95_ms": 45, "latency_p99_ms": 58 }
    }
  },
  "last_updated": "2026-10-12T10:30:00Z",
  "measurement_count": 1000000
}

```text
---

### 1.2 WebSocket Events (Real-time)

**Endpoint**: `ws://localhost:8080/saoe/events`

**Connection**:

```javascript
const ws = new WebSocket('ws://localhost:8080/saoe/events');
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  // { type: "app_registered", "app_health_changed", "pattern_updated", etc. }
};

```text
**Message Types**:

#### `app_registered`

```json
{
  "type": "app_registered",
  "app_id": "iot-industrial-anomaly-detector",
  "segment": "iot-industrial",
  "timestamp": "2026-10-12T10:30:00Z"
}

```text
#### `app_health_changed`

```json
{
  "type": "app_health_changed",
  "app_id": "iot-industrial-anomaly-detector",
  "from_status": "Healthy",
  "to_status": "Degraded",
  "reason": "Error rate exceeded threshold",
  "timestamp": "2026-10-12T10:30:05Z"
}

```text
#### `circuit_breaker_state_changed`

```json
{
  "type": "circuit_breaker_state_changed",
  "app_id": "iot-industrial-anomaly-detector",
  "from_state": "CLOSED",
  "to_state": "OPEN",
  "failure_count": 5,
  "timestamp": "2026-10-12T10:30:10Z"
}

```text
#### `pattern_updated`

```json
{
  "type": "pattern_updated",
  "from_segment": "iot-industrial",
  "to_segment": "smart-city",
  "new_frequency": 1248,
  "latency_p95_ms": 51,
  "timestamp": "2026-10-12T10:30:15Z"
}

```text
---

## 2. DATABASE SCHEMA

### Migrations

#### `supabase/migrations/20261012000001_saoe_tables.sql`

```sql
-- SAOE App Registry
CREATE TABLE IF NOT EXISTS saoe_app_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- App identity
  app_id TEXT NOT NULL UNIQUE,
  segment TEXT NOT NULL,
  version TEXT,

  -- Health & status
  health_status TEXT NOT NULL DEFAULT 'Unknown'
    CHECK (health_status IN ('Healthy', 'Degraded', 'Failed', 'Unknown')),
  circuit_breaker_state TEXT NOT NULL DEFAULT 'CLOSED'
    CHECK (circuit_breaker_state IN ('CLOSED', 'OPEN', 'HALF_OPEN')),

  -- Heartbeat tracking
  last_heartbeat TIMESTAMP WITH TIME ZONE,
  heartbeat_interval_ms INTEGER NOT NULL DEFAULT 10000
    CHECK (heartbeat_interval_ms BETWEEN 5000 AND 60000),

  -- Endpoints & health checks
  health_endpoint TEXT,

  -- Failure tracking
  failure_count_recent INTEGER DEFAULT 0,
  failure_count_total INTEGER DEFAULT 0,
  last_failure_reason TEXT,

  -- Capabilities & metadata
  capabilities JSONB,
  metadata JSONB,
  backup_app_id TEXT,

  -- Ownership
  owner_id UUID NOT NULL REFERENCES auth.users(id),

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),

  -- Lifecycle
  deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_saoe_app_registry_segment ON saoe_app_registry(segment);
CREATE INDEX idx_saoe_app_registry_health_status ON saoe_app_registry(health_status);
CREATE INDEX idx_saoe_app_registry_owner_id ON saoe_app_registry(owner_id);
CREATE INDEX idx_saoe_app_registry_created_at ON saoe_app_registry(created_at DESC);

-- SAOE Patterns (cross-segment interactions)
CREATE TABLE IF NOT EXISTS saoe_patterns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Pattern identity
  from_segment TEXT NOT NULL,
  to_segment TEXT NOT NULL,

  -- Pattern metrics
  frequency INTEGER NOT NULL DEFAULT 0,
  latency_avg_ms DECIMAL(10, 2),
  latency_p50_ms INTEGER,
  latency_p95_ms INTEGER,
  latency_p99_ms INTEGER,
  success_rate DECIMAL(5, 4) DEFAULT 1.0,

  -- Timestamps
  last_observed TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_saoe_patterns_segment_pair
  ON saoe_patterns(from_segment, to_segment);
CREATE INDEX idx_saoe_patterns_frequency
  ON saoe_patterns(frequency DESC);
CREATE INDEX idx_saoe_patterns_updated_at
  ON saoe_patterns(updated_at DESC);

-- SAOE Events (raw event log for pattern extraction)
CREATE TABLE IF NOT EXISTS saoe_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Event identity
  app_id TEXT NOT NULL,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('cross_segment_call', 'health_check', 'error', 'scaling')),

  -- Source & target
  from_segment TEXT,
  to_segment TEXT,
  target_app_id TEXT,

  -- Metrics
  latency_ms INTEGER,
  request_size_bytes BIGINT,
  response_size_bytes BIGINT,
  success BOOLEAN,

  -- Error info
  error_code TEXT,
  error_message TEXT,

  -- Metadata
  metadata JSONB,

  -- Timestamp
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_saoe_events_app_id ON saoe_events(app_id);
CREATE INDEX idx_saoe_events_event_type ON saoe_events(event_type);
CREATE INDEX idx_saoe_events_created_at ON saoe_events(created_at DESC);
CREATE INDEX idx_saoe_events_segment_pair
  ON saoe_events(from_segment, to_segment, created_at DESC)
  WHERE event_type = 'cross_segment_call';

-- SAOE Latency Matrix (time-series data)
CREATE TABLE IF NOT EXISTS saoe_latency_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Segment pair
  from_segment TEXT NOT NULL,
  to_segment TEXT NOT NULL,

  -- Measurement
  latency_ms INTEGER NOT NULL,
  success BOOLEAN NOT NULL DEFAULT true,

  -- Timestamp (for time-series aggregation)
  measured_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_saoe_latency_segment_pair
  ON saoe_latency_measurements(from_segment, to_segment, measured_at DESC);

-- SAOE Circuit Breaker States (audit trail)
CREATE TABLE IF NOT EXISTS saoe_circuit_breaker_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- App & state
  app_id TEXT NOT NULL,
  from_state TEXT NOT NULL CHECK (from_state IN ('CLOSED', 'OPEN', 'HALF_OPEN')),
  to_state TEXT NOT NULL CHECK (to_state IN ('CLOSED', 'OPEN', 'HALF_OPEN')),

  -- Context
  failure_count INTEGER,
  reason TEXT,

  -- Timestamp
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_saoe_circuit_breaker_app_id
  ON saoe_circuit_breaker_events(app_id, created_at DESC);

-- RLS Policies
ALTER TABLE saoe_app_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE saoe_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE saoe_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE saoe_latency_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE saoe_circuit_breaker_events ENABLE ROW LEVEL SECURITY;

-- Users can only see their own apps
CREATE POLICY saoe_app_registry_own_apps ON saoe_app_registry
  FOR SELECT USING (auth.uid() = owner_id);

-- Apps can insert their own events
CREATE POLICY saoe_events_insert_own ON saoe_events
  FOR INSERT WITH CHECK (auth.uid() IN (
    SELECT owner_id FROM saoe_app_registry WHERE app_id = saoe_events.app_id
  ));

-- Users can see their own patterns
CREATE POLICY saoe_patterns_select_owned ON saoe_patterns
  FOR SELECT USING (
    from_segment IN (
      SELECT DISTINCT segment FROM saoe_app_registry
      WHERE owner_id = auth.uid()
    )
  );

```text
---

### Materialized Views (for Performance)

```sql
-- Cache aggregated latency metrics (refreshed every 1 min)
CREATE MATERIALIZED VIEW saoe_latency_matrix AS
SELECT
  from_segment,
  to_segment,
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY latency_ms) as p50_ms,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) as p95_ms,
  PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY latency_ms) as p99_ms,
  COUNT(*) as measurement_count,
  COUNT(CASE WHEN success THEN 1 END)::FLOAT / COUNT(*) as success_rate
FROM saoe_latency_measurements
WHERE measured_at > now() - interval '24 hours'
GROUP BY from_segment, to_segment;

CREATE UNIQUE INDEX idx_saoe_latency_matrix_pair
  ON saoe_latency_matrix(from_segment, to_segment);

```text
---

## 3. RUST SIDECAR ARCHITECTURE

### Module Structure

```rust-sidecar/src/modules/saoe/
├── mod.rs                    # Module entrypoint + re-exports
├── app_registry.rs           # AppRegistry trait + Postgres impl
├── auto_discover.rs          # AutoDiscoverEngine
├── pattern_learning.rs       # PatternLearningEngine
├── pattern_repository.rs     # PatternRepository (in-memory + persistent)
├── failure_isolation.rs      # FailureIsolationEngine
├── circuit_breaker.rs        # CircuitBreaker state machine
├── health_check.rs           # Health monitoring
├── routing_engine.rs         # Routing algorithm (Dijkstra)
├── latency_matrix.rs         # Latency measurements
└── models.rs                 # Data structures (AppMetadata, HealthStatus, etc.)

rust-sidecar/src/api/
└── saoe.rs                   # HTTP endpoints (GET, POST, etc.)

```text
### Key Data Structures

```rust
// models.rs

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppMetadata {
    pub app_id: String,
    pub segment: Segment,
    pub version: String,
    pub health_endpoint: String,
    pub capabilities: HashMap<String, serde_json::Value>,
    pub backup_app_id: Option<String>,
    pub metadata: HashMap<String, String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HealthStatus {
    Healthy,
    Degraded,
    Failed,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CircuitBreakerState {
    Closed,
    Open,
    HalfOpen,
}

#[derive(Debug, Clone)]
pub struct Pattern {
    pub from_segment: Segment,
    pub to_segment: Segment,
    pub frequency: u64,
    pub latency_avg_ms: f64,
    pub latency_p95_ms: u32,
    pub success_rate: f64,
    pub last_observed: DateTime<Utc>,
}

#[derive(Debug, Clone)]
pub struct Route {
    pub path: Vec<Segment>,
    pub estimated_latency_ms: u32,
    pub estimated_cost_usd: f64,
    pub confidence: f64,
}

#[derive(Debug)]
pub enum SaoeError {
    AppNotFound(String),
    AppAlreadyRegistered(String),
    InvalidSegment(String),
    CircuitBreakerOpen(String),
    DatabaseError(String),
    #[from]
    Other(#[from] Box<dyn std::error::Error>),
}

```text
### Circuit Breaker State Machine

```rust
// circuit_breaker.rs

pub struct CircuitBreaker {
    state: Arc<Mutex<CircuitBreakerState>>,
    failure_threshold: u32,        // 5 failures
    success_threshold: u32,        // 1 success in HALF_OPEN
    timeout: Duration,             // 30s before retry
    last_transition: Arc<Mutex<DateTime<Utc>>>,
}

impl CircuitBreaker {
    pub async fn record_failure(&self) -> Result<CircuitBreakerState> {
        let mut state = self.state.lock().await;
        match *state {
            CircuitBreakerState::Closed => {
                // Increment failure counter
                // If failures > threshold: transition to OPEN
                // Return current state
            }
            CircuitBreakerState::Open => {
                // If timeout elapsed: transition to HALF_OPEN
                // Otherwise: keep OPEN
            }
            CircuitBreakerState::HalfOpen => {
                // HALF_OPEN → OPEN (allow retry in test)
            }
        }
        Ok(*state)
    }

    pub async fn record_success(&self) -> Result<CircuitBreakerState> {
        let mut state = self.state.lock().await;
        match *state {
            CircuitBreakerState::HalfOpen => {
                *state = CircuitBreakerState::Closed;
                Ok(CircuitBreakerState::Closed)
            }
            _ => Ok(*state),
        }
    }

    pub async fn should_allow_request(&self) -> Result<bool> {
        let state = *self.state.lock().await;
        Ok(matches!(state, CircuitBreakerState::Closed | CircuitBreakerState::HalfOpen))
    }
}

```text
---

## 4. EXPRESS BACKEND INTEGRATION

### `server/routes/saoe.ts`

```typescript
import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { SaoeRustBridge } from '../services/saoeRustBridge';
import { validateRegistration } from '../middleware/saoe-validators';

const router = Router();
const rustBridge = new SaoeRustBridge();

// Public endpoints (authenticated)
router.post('/register', requireAuth, validateRegistration, async (req, res) => {
  try {
    const result = await rustBridge.registerApp(req.body);
    res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/heartbeat', requireAuth, async (req, res) => {
  try {
    const result = await rustBridge.heartbeat(req.body);
    res.status(200).json(result);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

router.get('/registry', requireAuth, async (req, res) => {
  try {
    const { segment, status, limit = 100, offset = 0 } = req.query;
    const result = await rustBridge.getRegistry({
      segment: segment as string,
      status: status as string,
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
    });
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/registry/:app_id', requireAuth, async (req, res) => {
  try {
    const result = await rustBridge.getApp(req.params.app_id);
    res.status(200).json(result);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

router.delete('/registry/:app_id', requireAuth, async (req, res) => {
  try {
    const result = await rustBridge.unregisterApp(req.params.app_id);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/events', requireAuth, async (req, res) => {
  try {
    // Async event ingestion (202 Accepted)
    rustBridge.ingestEvent(req.body).catch(console.error);
    res.status(202).json({ status: 'queued_for_processing' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/suggest-route', requireAuth, async (req, res) => {
  try {
    const { from_segment, to_segment, sla } = req.query;
    const result = await rustBridge.suggestRoute({
      from_segment: from_segment as string,
      to_segment: to_segment as string,
      sla: sla ? parseInt(sla as string) : undefined,
    });
    res.status(200).json(result);
  } catch (error) {
    res.status(404).json({ error: error.message });
  }
});

router.get('/patterns', requireAuth, async (req, res) => {
  try {
    const result = await rustBridge.getPatterns(req.query);
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/latency-matrix', requireAuth, async (req, res) => {
  try {
    const result = await rustBridge.getLatencyMatrix();
    res.status(200).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

```text
### `server/services/saoeRustBridge.ts`

```typescript
import fetch from 'node-fetch';
import { CircuitBreaker } from '../utils/circuitBreaker';

export class SaoeRustBridge {
  private baseUrl = '[http://localhost:8080/api/v1/saoe';](http://localhost:8080/api/v1/saoe';)
  private circuitBreaker: CircuitBreaker;

  constructor() {
    this.circuitBreaker = new CircuitBreaker({
      threshold: 5,
      timeout: 30000,
      name: 'saoe-rust-bridge',
    });
  }

  async registerApp(payload: any) {
    return this.circuitBreaker.execute(() =>
      fetch(`${this.baseUrl}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json())
    );
  }

  async heartbeat(payload: any) {
    return this.circuitBreaker.execute(() =>
      fetch(`${this.baseUrl}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json())
    );
  }

  // ... other methods
}

```text
---

## 5. TEST PLAN

### Unit Tests

```rust
// rust-sidecar/src/modules/saoe/tests/

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_app_registry_crud() {
        // Test: register, get, update, delete
    }

    #[tokio::test]
    async fn test_circuit_breaker_state_transitions() {
        // Test: CLOSED → OPEN → HALF_OPEN → CLOSED
    }

    #[tokio::test]
    async fn test_pattern_extraction_from_events() {
        // Test: 100 events → 5 unique patterns
    }

    #[tokio::test]
    async fn test_routing_algorithm_correctness() {
        // Test: Dijkstra finds optimal path
    }

    #[tokio::test]
    async fn test_latency_matrix_computation() {
        // Test: 1000 measurements → p50, p95, p99 computed
    }
}

```text
### Integration Tests

```typescript
// server/__tests__/saoe-integration.test.ts

describe('SAOE Integration', () => {
  test('register + heartbeat + get flow', async () => {
    // 1. POST /api/v1/saoe/register
    // 2. Wait 5s
    // 3. POST /api/v1/saoe/heartbeat
    // 4. GET /api/v1/saoe/registry
    // 5. Verify app appears with correct status
  });

  test('failure isolation: circuit breaker opens on repeated failures', async () => {
    // 1. Register app with mock health endpoint
    // 2. Mock endpoint returns 500 × 5 times
    // 3. Verify circuit breaker transitions to OPEN
    // 4. Verify next request is rejected
  });

  test('pattern learning: events extracted into patterns', async () => {
    // 1. POST 100 cross-segment events
    // 2. Wait for batch extraction (5 min or manual trigger)
    // 3. GET /api/v1/saoe/patterns
    // 4. Verify patterns correctly computed
  });
});

```text
### Performance Benchmarks

```bash
# Heartbeat latency (target: < 50ms p95)

cargo bench --bench saoe_heartbeat

# Pattern extraction (target: < 500ms for 10K events)

cargo bench --bench saoe_pattern_extraction

# Routing decision (target: < 5ms)

cargo bench --bench saoe_routing_decision

# Dashboard WebSocket updates (target: < 100ms)

npm run bench:saoe-dashboard

```text
---

## 6. DEPLOYMENT CHECKLIST

- [ ] Rust sidecar compiles without warnings
- [ ] All tests pass (unit + integration)
- [ ] API documentation generated (Swagger)
- [ ] Express backend integrates with Rust sidecar
- [ ] PostgreSQL migrations applied to test DB
- [ ] RLS policies verified
- [ ] Performance benchmarks within SLA
- [ ] Load testing (1000 concurrent heartbeats)
- [ ] WebSocket stability test (1h uptime)
- [ ] Documentation complete (README, API spec, deployment guide)

---

**Next**: See `SEGMENT_AWARE_ORCHESTRATION_ENGINE.md` for full roadmap and Phase 1 timeline.
````

# Rust Bridge Architecture — Express Proxy Layer

**Status**: Production Active (2026-11-07)
**Maintenance**: ByeBut Agent Team
**Implementation**: `server/services/rustBridge.ts` + `server/routes/rustBridge.ts`

---

## Overview

The **Rust Bridge** is a TypeScript/Express proxy layer that mediates all communication between the Node.js backend and the Rust sidecar ecosystem. It provides:

- **Circuit breaker pattern** for resilience
- **Exponential backoff with jitter** for retry logic
- **Unified endpoint mapping** to all Rust services
- **Comprehensive logging and metrics** for monitoring
- **Graceful degradation** when sidecars are unavailable

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     Express Backend (Port 3002)                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Routes (server/routes/*)                                │   │
│  │  ├─ /api/v1/autonomous/* → autonomousAgent              │   │
│  │  ├─ /api/v1/predictions/* → predictorBridge             │   │
│  │  ├─ /api/v1/media/* → mediaGenerator                    │   │
│  │  └─ /api/v1/health → rustBridge                         │   │
│  └──────────────────────────────────────────────────────────┘   │
│          ↓                                                       │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  RustBridge (server/services/rustBridge.ts)              │   │
│  │  ├─ Circuit Breaker (CLOSED/OPEN/HALF_OPEN)             │   │
│  │  ├─ Retry Logic (exponential backoff + jitter)          │   │
│  │  ├─ Endpoint Mapper                                      │   │
│  │  ├─ Metrics Collector                                   │   │
│  │  └─ Logger Integration                                  │   │
│  └──────────────────────────────────────────────────────────┘   │
│          ↓         ↓         ↓         ↓         ↓              │
└─────────┼────────┼────────┼────────┼────────┼──────────────────┘
          │         │        │        │        │
    ┌─────┴──┐  ┌───┴──┐  ┌──┴───┐ ┌─┴──┐  ┌─┴────┐
    │ 8087   │  │ 8084 │  │ 8083 │ │8080│  │ 4040 │
    │ Pred   │  │ Auto │  │Media │ │Core│  │Gway  │
    │ Sidecar│  │ Agnt │  │ Side │ │GW  │  │      │
    │        │  │      │  │ car  │ │    │  │      │
    └────────┘  └──────┘  └──────┘ └────┘  └──────┘
```

---

## Proxy Endpoints Mapping

### By Service

| Service                | Port | Base Path                          | Endpoints                                    |
| ---------------------- | ---- | ---------------------------------- | -------------------------------------------- |
| **Prediction Sidecar** | 8087 | `/api/v1/predictions/`             | analyze, feedback, metrics, tune, thresholds |
| **Autonomous Sidecar** | 8084 | `/api/v1/autonomous/`              | execute, status, reload-dataset, subagents   |
| **Media Sidecar**      | 8083 | `/api/v1/media/`                   | generate, upload, analyze                    |
| **Core Gateway**       | 8080 | `/api/v1/health`, `/api/v1/status` | health, version, metrics                     |
| **Dev Gateway**        | 4040 | `/api/gateway/`                    | admin, debug endpoints                       |

### Endpoint Categories

#### Predictions (→ 8087)

```
POST   /api/v1/predictions/analyze           Analyze code proposal
POST   /api/v1/predictions/feedback          Record execution feedback
GET    /api/v1/predictions/metrics           Get accuracy metrics
GET    /api/v1/predictions/metrics/:domain   Metrics by domain
POST   /api/v1/predictions/tune              Auto-tune thresholds
GET    /api/v1/predictions/thresholds        Get current thresholds
```

#### Autonomous (→ 8084)

```
POST   /api/v1/autonomous/execute            Execute task autonomously
GET    /api/v1/autonomous/status             Agent status
POST   /api/v1/autonomous/reload-dataset     Reload training dataset
GET    /api/v1/autonomous/subagents          List registered subagents
POST   /api/v1/autonomous/subagents/test     Run subagent tests
```

#### Media (→ 8083)

```
POST   /api/v1/media/generate               Generate media (image/video/audio)
POST   /api/v1/media/upload                 Upload reference media
POST   /api/v1/media/analyze                Analyze media assets
GET    /api/v1/media/status                 Media engine status
```

#### Health (→ 8080 fallback)

```
GET    /api/v1/health                       System health check
GET    /api/v1/status                       Detailed status
GET    /api/v1/version                      Service versions
```

---

## Circuit Breaker Pattern

### States

```
CLOSED (Normal)
  ↓ (failure threshold reached)
OPEN (Blocking calls)
  ↓ (timeout elapsed)
HALF_OPEN (Testing recovery)
  ├─ (success threshold reached) → CLOSED
  └─ (failures resume) → OPEN
```

### Configuration

```typescript
const CIRCUIT_BREAKER_CONFIG = {
  failureThreshold: 5, // Fail 5 times → OPEN
  successThreshold: 2, // Succeed 2 times → CLOSED
  timeoutMs: 60000, // 60s before HALF_OPEN
  halfOpenMaxCalls: 3, // Max 3 test calls in HALF_OPEN
};
```

### Behavior

| State         | Behavior                                                             | Metrics                               |
| ------------- | -------------------------------------------------------------------- | ------------------------------------- |
| **CLOSED**    | ✅ All calls allowed; failures tracked                               | failureCount++, reset on success      |
| **OPEN**      | 🚫 All calls rejected immediately (throws `CircuitBreakerOpenError`) | Fails fast; no timeout/retry overhead |
| **HALF_OPEN** | 🧪 Limited calls (3 max) allowed to test recovery                    | successCount++; resets on failures    |

### Error Example

```typescript
try {
  const response = await rustBridge.healthCheck();
} catch (error) {
  if (error instanceof CircuitBreakerOpenError) {
    // Circuit is OPEN — sidecar may be down
    // Fallback to graceful degradation UI
    logger.warn('Rust sidecar unavailable', { error: error.message });
    return fallbackResponse();
  }
  throw error;
}
```

---

## Retry Logic

### Exponential Backoff with Jitter

**Formula**:

```
delay = min(baseDelay * 2^attempt + random_jitter, maxDelay)
```

**Configuration**:

```typescript
const RETRY_CONFIG = {
  maxRetries: 3,        // Attempt up to 4 times (0, 1, 2, 3)
  baseDelay: 1000,      // 1 second base
  maxDelay: 30000,      // 30 second cap
  jitter: 0-100ms       // Random component
};
```

**Sequence** (example):

```
Attempt 0: immediate
Attempt 1: 1000ms + jitter = ~1050ms
Attempt 2: 2000ms + jitter = ~2075ms
Attempt 3: 4000ms + jitter = ~4022ms (capped at 30s)
Total time budget: ~7s
```

**Why jitter?** Prevents thundering herd when multiple clients retry simultaneously.

### Backoff Decision Tree

```
Request → Try (0)
  ├─ Success? → Return ✅
  ├─ Timeout? → Retry (1) after 1s
  │   ├─ Success? → Return ✅
  │   ├─ Connection error? → Retry (2) after 2s
  │   │   ├─ Success? → Return ✅
  │   │   └─ Fail? → Retry (3) after 4s
  │   │       ├─ Success? → Return ✅
  │   │       └─ Fail? → Throw SidecarUnavailableError ❌
  │   └─ Circuit OPEN? → Throw CircuitBreakerOpenError ❌
  └─ Circuit already OPEN? → Throw immediately ❌
```

---

## Latency SLOs

### Local Development (Same Machine)

| Operation          | Target | Actual (Measured) | Notes           |
| ------------------ | ------ | ----------------- | --------------- |
| Health check       | <10ms  | ~5ms              | Minimal I/O     |
| Prediction analyze | <500ms | ~200ms            | Local model     |
| Media generate     | 2-5s   | 3-4s              | GPU-accelerated |
| Dataset reload     | <1s    | ~800ms            | In-memory       |

### Production (Container Network)

| Operation          | Target | Realistic | Notes                  |
| ------------------ | ------ | --------- | ---------------------- |
| Health check       | <50ms  | ~20ms     | Same network           |
| Prediction analyze | <1s    | ~500ms    | Local model + network  |
| Media generate     | 5-10s  | 6-8s      | GPU + network overhead |
| Dataset reload     | <2s    | ~1.5s     | In-memory + network    |

### Timeout Settings

```typescript
const DEFAULT_TIMEOUT = 30000; // 30s general
const LONG_OPERATION_TIMEOUT = 120000; // 2m for media generation
const PREDICTION_TIMEOUT = 500; // 500ms (graceful fallback)
```

---

## Metrics & Monitoring

### Prometheus Metrics (Exposed at `/metrics`)

```
# HELP rust_bridge_requests_total Total requests to Rust sidecars
# TYPE rust_bridge_requests_total counter
rust_bridge_requests_total{service="predictions",status="success"} 12345
rust_bridge_requests_total{service="predictions",status="timeout"} 34
rust_bridge_requests_total{service="autonomous",status="success"} 5678

# HELP rust_bridge_success_rate Success rate (0-1)
# TYPE rust_bridge_success_rate gauge
rust_bridge_success_rate{service="predictions"} 0.997
rust_bridge_success_rate{service="autonomous"} 0.985

# HELP rust_bridge_latency_ms Latency histogram
# TYPE rust_bridge_latency_ms histogram
rust_bridge_latency_ms_bucket{service="predictions",le="10"} 1234
rust_bridge_latency_ms_bucket{service="predictions",le="50"} 10456
rust_bridge_latency_ms_bucket{service="predictions",le="500"} 12300
rust_bridge_latency_ms_bucket{service="predictions",le="+Inf"} 12345

# HELP rust_bridge_circuit_breaker_state Circuit breaker state (0=CLOSED, 1=OPEN, 2=HALF_OPEN)
# TYPE rust_bridge_circuit_breaker_state gauge
rust_bridge_circuit_breaker_state{service="predictions"} 0
rust_bridge_circuit_breaker_state{service="autonomous"} 0

# HELP rust_bridge_circuit_breaker_failures Failure count since last reset
# TYPE rust_bridge_circuit_breaker_failures gauge
rust_bridge_circuit_breaker_failures{service="predictions"} 0
```

### Real-Time Logs

```bash
# Example log entry
[RustBridge] POST /api/v1/predictions/analyze → 200 OK (127ms)
  ├─ endpoint: http://127.0.0.1:8087/api/v1/predictions/analyze
  ├─ request_size: 1234 bytes
  ├─ response_size: 567 bytes
  ├─ latency_ms: 127
  ├─ circuit_state: CLOSED
  └─ retry_count: 0
```

---

## Integration with Express Routes

### Pattern 1: Direct Proxy

```typescript
// server/routes/predictions.ts
router.post('/analyze', async (req, res) => {
  try {
    const result = await rustBridge.analyze(
      req.body.code,
      req.body.modulePath,
      req.body.featureType
    );
    res.json(result);
  } catch (error) {
    if (error instanceof CircuitBreakerOpenError) {
      res.status(503).json({ error: 'Service degraded' });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});
```

### Pattern 2: Autonomous Agent

```typescript
// server/services/autonomousAgent.ts
async function executeTask(task: Task) {
  try {
    const result = await rustBridge.executeAutonomous(task);
    return { success: true, result };
  } catch (error) {
    if (error instanceof SidecarUnavailableError) {
      logger.error('Cannot execute task without Rust sidecar', { task_id: task.id });
      return { success: false, reason: 'sidecar_unavailable' };
    }
    throw error;
  }
}
```

### Pattern 3: Prediction Bridge (Existing)

```typescript
// server/services/predictorBridge.ts
// Already implements timeout + fallback
const response = await requestPredictionSidecar(
  'post',
  '/api/v1/predictions/analyze',
  { code, context },
  PREDICTOR_TIMEOUT_MS // 500ms
);
```

---

## Troubleshooting

### Symptom 1: "Circuit Breaker OPEN"

**Cause**: Rust sidecar unreachable or crashing repeatedly

**Solution**:

```bash
# Check sidecar status
curl -v http://localhost:8087/api/v1/health

# Restart affected sidecar
cargo run -p rust-prediction-sidecar --release

# Monitor logs
tail -f server/logs/*.log | grep "CircuitBreaker"

# Check metrics
curl http://localhost:3002/metrics | grep circuit_breaker
```

### Symptom 2: "Request timeout after 30s"

**Cause**: Rust sidecar is slow or stuck

**Solution**:

```bash
# Check CPU/memory
top -p $(pgrep -f "rust-.*-sidecar")

# Increase timeout (if justified)
rustBridge.timeout = 60000  // 60s

# Check sidecar logs for bottlenecks
# Example: slow media generation
```

### Symptom 3: "Retry exhausted — SidecarUnavailableError"

**Cause**: Sidecar offline or network issue

**Solution**:

```bash
# Verify network connectivity
ping 127.0.0.1

# Check if sidecar is running
netstat -tulpn | grep 8087  # Prediction sidecar

# If port not in use, restart
pkill -f "rust-prediction-sidecar"
cargo run -p rust-prediction-sidecar --release
```

### Symptom 4: Metrics not updating

**Cause**: Metrics collection not initialized

**Solution**:

```bash
# Verify metrics endpoint responds
curl -s http://localhost:3002/metrics | head -20

# Check if rustBridge metrics middleware is mounted
grep "app.use.*metrics" server/index.ts
```

---

## Performance Optimization Tips

1. **Reuse connections**: HTTP keep-alive enabled by default (axios)
2. **Batch requests**: When possible, combine multiple queries into one
3. **Cache results**: Redis for frequently accessed prediction results
4. **Async/await**: Never block on Rust calls; use non-blocking I/O
5. **Monitor latency**: Check P95/P99 latencies regularly

---

## See Also

- `server/services/rustBridge.ts` — Implementation
- `server/routes/rustBridge.ts` — Route definitions
- `server/services/predictorBridge.ts` — Reference implementation
- `server/services/autonomousBridge.ts` — Autonomous agent proxy
- `docs/DEPLOYMENT.md` — Production deployment guide

---

**Last Updated**: 2026-11-07
**Version**: 2.0 (Circuit Breaker + Exponential Backoff)

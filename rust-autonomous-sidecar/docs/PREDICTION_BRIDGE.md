# Prediction Bridge Architecture

## Overview

El **Prediction Bridge** conecta `rust-autonomous-sidecar:8084` con `rust-prediction-sidecar:8087` para que predicciones reales fluyan desde el servicio especializado de predicciones al orquestador autónomo.

### Service Communication Flow

```
┌─────────────────────────────┐
│  rust-autonomous-sidecar    │
│         (8084)              │
│   ┌───────────────────┐     │
│   │ PredictionsAgent  │     │
│   └─────────┬─────────┘     │
│             │               │
│    ┌────────▼──────────┐    │
│    │ PredictionBridge  │    │
│    │  - Retry logic    │    │
│    │  - Circuit Break  │    │
│    │  - Metrics track  │    │
│    └────────┬──────────┘    │
└─────────────┼────────────────┘
              │ HTTP POST
              │ /api/v1/predictions/forecast
              │
              ▼
        ┌──────────────────────┐
        │rust-prediction-sid   │
        │    (8087)            │
        │ ┌────────────────┐   │
        │ │ForecastRequest │   │
        │ │- domain        │   │
        │ │- lookback_days │   │
        │ │- confidence    │   │
        │ └────────────────┘   │
        │                      │
        │ ┌────────────────┐   │
        │ │PredictionResult│   │
        │ │- bug_prob      │   │
        │ │- perf_risk     │   │
        │ │- confidence    │   │
        │ └────────────────┘   │
        └──────────────────────┘
```

## Request Flow

1. **User calls PredictionsAgent**

   ```bash
   POST /api/v1/autonomous/execute
   {
     "agent_name": "PredictionAgent",
     "target_path": "/workspace",
     "parameters": {"domain": "Technology"}
   }
   ```

2. **PredictionsAgent initializes PredictionClient**
   - Lee `RUST_PREDICTION_SIDECAR_URL` (default: `http://localhost:8087`)
   - Construye un `reqwest::Client` con timeout configurable

3. **Client calls prediction-sidecar:8087/api/v1/predictions/forecast**

   ```json
   {
     "domain": "Technology",
     "lookback_days": 30,
     "confidence_level": 0.95
   }
   ```

4. **Retry logic with exponential backoff**
   - Si falla: espera 100ms, reintenta (max 3 intentos por default)
   - Backoff: 100ms → 200ms → 400ms
   - Timeout total: 3 × 30s = 90s max

5. **Circuit Breaker monitoring**
   - Rastrea success_rate (éxitos / total)
   - Si success_rate < 50% durante 30s: estado → OPEN
   - En OPEN: rechaza nuevas requests, usa fallback
   - Intenta recuperarse cada 60s (HALF_OPEN)

6. **Response handling**
   ```json
   {
     "agent_name": "PredictionsAgent",
     "simulated": false,
     "result": {
       "source": "rust-prediction-sidecar:8087",
       "bug_probability": 0.23,
       "performance_risk": 0.18,
       "confidence": 0.89,
       "model_version": "arima_v2",
       "timestamp": "2026-11-07T11:30:00Z"
     },
     "success": true
   }
   ```

## Configuration

### Environment Variables

| Variable                      | Default                 | Description                           |
| ----------------------------- | ----------------------- | ------------------------------------- |
| `RUST_PREDICTION_SIDECAR_URL` | `http://localhost:8087` | Endpoint del prediction sidecar       |
| `PREDICTION_TIMEOUT_SECS`     | `30`                    | Timeout para requests individuales    |
| `PREDICTION_RETRY_MAX`        | `3`                     | Max intentos con retry logic          |
| `RUST_LOG`                    | `info`                  | Log level (debug para más verbosidad) |

### .env Example

```bash
RUST_PREDICTION_SIDECAR_URL=http://prediction-sidecar:8087
PREDICTION_TIMEOUT_SECS=30
PREDICTION_RETRY_MAX=3
RUST_LOG=debug
```

## Circuit Breaker States

### Closed (Normal Operation)

- ✅ Envía requests al prediction-sidecar
- 📊 Rastrea métricas
- 🔄 Transición a OPEN si success_rate < 50% por 30s

### Open (Failure Mode)

- ❌ Rechaza nuevas requests
- 📍 Retorna fallback predictions
- 🔄 Transición a HALF_OPEN cada 60s

### Half-Open (Recovery Attempt)

- ⚠️ Permite 1 request de prueba
- ✅ Si éxito: → CLOSED
- ❌ Si fallo: → OPEN (después de 30s)

## Fallback Behavior

Si el prediction-sidecar no responde (timeout, error 5xx, etc.):

1. **Retry phase** (3 intentos max)
   - Espera exponencial: 100ms, 200ms, 400ms
   - Timeout total: ~900ms

2. **Circuit breaker opens** (si success_rate < 50%)
   - Rechaza nuevas requests
   - Retorna predicciones conservadoras:
     ```rust
     PredictionResult {
         bug_probability: 0.15,
         performance_risk: 0.10,
         confidence: 0.60,
         model_version: "fallback_v1",
         timestamp: chrono::Utc::now(),
     }
     ```

3. **Local RAG fallback** (en PredictionsAgent)
   - Si bridge falla: usa Ollama + canonical dataset
   - Declara fuente como "fallback_rag"
   - No especula; mantiene transparencia

## Metrics & Monitoring

### Real-time Metrics

```bash
curl http://localhost:8084/api/v1/autonomous/metrics | jq .prediction_bridge
```

**Response:**

```json
{
  "prediction_bridge": {
    "successful_calls": 142,
    "failed_calls": 3,
    "success_rate": 0.979,
    "avg_latency_ms": 187.5,
    "circuit_breaker_state": "Closed"
  }
}
```

### Prometheus-compatible endpoint (planned)

```
/metrics

# HELP prediction_bridge_calls_total Total prediction bridge calls
# TYPE prediction_bridge_calls_total counter
prediction_bridge_calls_total{status="success"} 142
prediction_bridge_calls_total{status="failure"} 3

# HELP prediction_bridge_latency_ms Prediction bridge latency
# TYPE prediction_bridge_latency_ms histogram
prediction_bridge_latency_ms_bucket{le="100"} 45
prediction_bridge_latency_ms_bucket{le="200"} 120
prediction_bridge_latency_ms_bucket{le="500"} 142
```

## Architecture Components

### PredictionClient

```rust
pub struct PredictionClient {
    pub client: reqwest::Client,
    pub base_url: String,
}
```

Responsabilidades:

- HTTP POST a `/api/v1/predictions/forecast`
- Timeout & error handling
- JSON serialization/deserialization

### PredictionBridgeMetrics

```rust
pub struct PredictionBridgeMetrics {
    pub successful_calls: AtomicU32,
    pub failed_calls: AtomicU32,
    pub total_latency_ms: AtomicU32,
}
```

Responsabilidades:

- Atomic tracking de éxito/fallo
- Cálculo de success_rate & avg_latency
- Lock-free (Relaxed ordering)

### CircuitBreaker

```rust
pub struct CircuitBreaker {
    pub metrics: Arc<PredictionBridgeMetrics>,
    pub failure_threshold: f64,
    pub state: Arc<Mutex<CircuitState>>,
    pub last_state_change: Arc<Mutex<Instant>>,
}
```

Responsabilidades:

- State machine: Closed → Open → Half-Open → Closed
- Time-based transitions (30s fail, 60s recover)
- Threshold monitoring (default: 50%)

### PredictionsAgent

```rust
pub struct PredictionsAgent {
    ollama: OllamaClient,
}
```

Responsabilidades:

- Orquestar llamada al bridge
- Fallback a RAG si bridge falla
- Declarar fuente en resultado

## Testing

### Unit Tests

```bash
cargo test -p rust-autonomous-sidecar --lib prediction_bridge
```

Tests:

- ✅ Metrics tracking (success, failure, latency)
- ✅ Circuit breaker state transitions
- ✅ Exponential backoff timing
- ✅ Fallback behavior

### Integration Tests

```bash
cargo test -p rust-autonomous-sidecar --test prediction_bridge_integration
```

Tests:

- ✅ Client initialization
- ✅ Real predictions fetch (requiere 8087 alive)
- ✅ Retry logic with failures
- ✅ Circuit breaker open/close

### Manual Testing

**1. Verify services are running**

```bash
# Terminal 1
cargo run -p rust-prediction-sidecar

# Terminal 2
cargo run -p rust-autonomous-sidecar
```

**2. Health check**

```bash
curl http://localhost:8087/health  # prediction-sidecar
curl http://localhost:8084/health  # autonomous-sidecar
```

**3. Fetch real predictions**

```bash
curl -X POST http://localhost:8084/api/v1/autonomous/execute \
  -H "Content-Type: application/json" \
  -d '{
    "agent_name": "PredictionAgent",
    "target_path": "/workspace",
    "parameters": {"domain": "Technology"}
  }'
```

**Expected response (REAL predictions from 8087):**

```json
{
  "agent_name": "PredictionAgent",
  "simulated": false,
  "result": {
    "source": "rust-prediction-sidecar:8087",
    "bug_probability": 0.23,
    "performance_risk": 0.18,
    "confidence": 0.89,
    "model_version": "arima_v2",
    "timestamp": "2026-11-07T11:30:00Z"
  },
  "success": true,
  "latency_ms": 187
}
```

**4. Check metrics**

```bash
curl http://localhost:8084/api/v1/autonomous/metrics | grep prediction
```

**5. Simulate circuit breaker opening**

```bash
# Kill prediction-sidecar
# Make multiple requests to autonomous-sidecar
# Circuit breaker opens after 5-10 failures

curl http://localhost:8084/api/v1/autonomous/metrics | jq '.circuit_breaker_state'
# Output: "Open"

# Wait 60s + make 1 request
# Circuit breaker transitions to Half-Open, then either Closed or back to Open
```

## Docker Compose

```yaml
version: '3.8'
services:
  prediction-sidecar:
    image: byebut:rust-prediction-sidecar
    ports:
      - '8087:8087'
    environment:
      - RUST_LOG=info
      - DATABASE_URL=postgresql://user:pass@db:5432/predictions
    networks:
      - byebut
    healthcheck:
      test: ['CMD', 'curl', '-f', 'http://localhost:8087/health']
      interval: 10s
      timeout: 5s
      retries: 3

  autonomous-sidecar:
    image: byebut:rust-autonomous-sidecar
    ports:
      - '8084:8084'
    environment:
      - RUST_LOG=info
      - RUST_PREDICTION_SIDECAR_URL=http://prediction-sidecar:8087
      - PREDICTION_TIMEOUT_SECS=30
      - PREDICTION_RETRY_MAX=3
    depends_on:
      prediction-sidecar:
        condition: service_healthy
    networks:
      - byebut
    healthcheck:
      test: ['CMD', 'curl', '-f', 'http://localhost:8084/health']
      interval: 10s
      timeout: 5s
      retries: 3

networks:
  byebut:
    driver: bridge
```

## Troubleshooting

### "Prediction service error: 503"

- **Causa**: prediction-sidecar está overloaded o sin recursos
- **Solución**: Verificar CPU/memoria, increase pool size en 8087

### "HTTP request timeout"

- **Causa**: Red lenta o prediction-sidecar no responde
- **Solución**: Increase `PREDICTION_TIMEOUT_SECS`, verificar conectividad

### "Circuit breaker stuck in OPEN"

- **Causa**: prediction-sidecar offline por >60s
- **Solución**: Traer prediction-sidecar online, circuit breaker auto-recovers

### "success_rate 0.0"

- **Causa**: Todos los requests fallan
- **Solución**: Verificar logs en 8087, revisar network, aumentar timeout

## Performance Considerations

### Latency Budget

- Ideal: 50-150ms (network + processing)
- Acceptable: 150-500ms (includes retry wait)
- Timeout: 30s (muy raro, indica grave problema)

### Throughput

- Single connection: ~10-20 predictions/sec @ 100ms avg latency
- With connection pooling: ~100+ predictions/sec
- Circuit breaker overhead: <1ms state check

### Resource Usage

- Memory: ~10 MB (client + metrics + circuit breaker state)
- CPU: <1% (async I/O, not CPU-bound)
- Network: ~1 KB per request/response

## Future Enhancements

- [ ] Load balancing across multiple prediction-sidecars
- [ ] Async batch processing (/api/v1/predictions/batch)
- [ ] Caching predictions by (domain, time_window)
- [ ] Machine learning model for SLA prediction
- [ ] Distributed tracing (OpenTelemetry)
- [ ] Prometheus metrics export
- [ ] GraphQL subscription support

## References

- [Prediction Sidecar API](../rust-prediction-sidecar/docs/API.md)
- [Circuit Breaker Pattern](https://martinfowler.com/bliki/CircuitBreaker.html)
- [Exponential Backoff](https://en.wikipedia.org/wiki/Exponential_backoff)
- [Rust Async Patterns](https://tokio.rs/)

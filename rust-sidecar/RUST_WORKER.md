# RUST WORKER SIDECAR - ARQUITECTURA Y OPERACIÓN

**Proyecto**: ByeBut Remix - Rust High-Performance Sidecar  
**Versión**: 0.1.0  
**Fecha**: 22 Julio 2026  
**Lead**: Rust Team

---

## 🎯 MISIÓN DEL SIDECAR

El Rust Worker es un **sidecar de alto rendimiento** que maneja operaciones computacionalmente intensivas y críticas para latencia:

### Responsabilidades Core
1. **Análisis de Sentimiento en Alta Frecuencia** (48,500+ req/s)
2. **Cálculos de CO₂ Scope 2 & 3** (impacto ambiental en tiempo real)
3. **Motor de Curfew** (validación timezone-aware con anti-tampering)
4. **Agregación de Telemetría** (sensores ergonómicos, métricas de bienestar)
5. **Validación de Políticas** (compliance legal en tiempo real)

### Por Qué Rust
- **Performance**: <1ms latency para operaciones críticas
- **Memory Safety**: Zero-cost abstractions sin GC pauses
- **Concurrency**: Tokio async runtime + Rayon para SIMD
- **Reliability**: Type system previene errores en runtime
- **Scalability**: Bajo consumo de memoria (16MB vs 512MB Node.js)

---

## 🏗️ ARQUITECTURA ACTUAL

### Stack Tecnológico
```toml
[core]
runtime = "Tokio 1.35 (async/await)"
web_framework = "Actix-web 4.4"
serialization = "Serde + serde_json"
websocket = "tokio-tungstenite 0.21"

[database]
orm = "SQLx 0.7 (PostgreSQL)"
cache = "Redis 0.24 (future)"

[observability]
logging = "tracing + tracing-subscriber"
metrics = "prometheus (future)"

[performance]
simd = "Rayon (future for parallel processing)"
wasm = "wasm-bindgen (future for browser fallback)"
```

### Estructura de Módulos
```
rust-sidecar/
├── src/
│   ├── main.rs                 # Entry point + HTTP server
│   ├── lib.rs                  # Public API exports
│   ├── error.rs                # Centralized error handling
│   │
│   ├── modules/                # 🔥 CORE BUSINESS LOGIC
│   │   ├── curfew_engine.rs    # ✅ COMPLETO (timezone, anti-tampering)
│   │   ├── co2_tracker.rs      # ⚠️ BÁSICO (cálculos simples)
│   │   ├── habit_tracker.rs    # ⚠️ PLACEHOLDER (falta fraud detection)
│   │   ├── xp_calculator.rs    # ⚠️ PLACEHOLDER (falta anti-cheat)
│   │   ├── policy_validator.rs # ⚠️ PLACEHOLDER (falta legal compliance)
│   │   └── auth.rs             # ❌ NO IMPLEMENTADO
│   │
│   ├── api/                    # REST endpoints (Actix-web)
│   │   ├── health.rs           # ✅ Health check
│   │   ├── curfew.rs           # ✅ CRUD básico
│   │   ├── co2.rs              # ✅ Endpoints funcionales
│   │   ├── habits.rs           # ✅ CRUD básico
│   │   ├── xp.rs               # ✅ CRUD básico
│   │   ├── policy.rs           # ✅ CRUD básico
│   │   └── agent.rs            # ✅ Agent commands
│   │
│   ├── websocket/              # Real-time communication
│   │   ├── protocol.rs         # ✅ Message protocol
│   │   ├── server.rs           # ✅ WebSocket server
│   │   └── handler.rs          # ✅ Message handlers
│   │
│   ├── autonomous/             # 🤖 CAPACIDADES AVANZADAS
│   │   ├── self_questioning.rs # ✅ Auto-validación lógica
│   │   ├── decision_engine.rs  # ✅ Decisiones autónomas
│   │   ├── neuromarketing.rs   # ✅ Análisis conductual
│   │   └── ...                 # (12+ módulos avanzados)
│   │
│   └── extraordinary/          # 🚀 CAPACIDADES FUTURAS
│       └── ...                 # (12+ módulos de IA)
│
├── tests/                      # Tests unitarios
├── benches/                    # Benchmarks (Criterion)
├── Cargo.toml                  # Dependencias
└── Dockerfile                  # Container build
```

---

## 🔌 CONTRATO DE COMUNICACIÓN

### Protocolo 1: HTTP REST (Stateless)
**Uso**: Operaciones CRUD y cálculos puntuales  
**Puerto**: 8080 (configurable vía `PORT` env var)  
**Formato**: JSON

#### Endpoints Críticos
```bash
# Health Check
GET /api/health
→ { "status": "healthy", "version": "0.1.0", "uptime": 3600 }

# CO2 Calculation (HIGH PRIORITY)
POST /api/co2/calculate-savings
Content-Type: application/json
{
  "screen_time_hours": 2.5,
  "device_type": "laptop",
  "energy_efficiency": 0.065,  // kWh/hour
  "carbon_intensity": 0.5       // kg CO2/kWh
}
→ {
  "avoided_kg": 0.08125,
  "avoided_tons": 0.00008125,
  "equivalent_trees_planted": 0,
  "equivalent_car_km": 0,
  "calculation_method": "Screen time reduction method v1.0"
}

# Curfew Validation
POST /api/curfew/validate
{
  "user_id": "user_123",
  "config_id": "curfew_abc",
  "current_time": "2026-07-22T21:30:00Z"
}
→ {
  "status": "active",
  "remaining_minutes": 570,
  "next_end": "2026-07-23T07:00:00Z"
}
```

### Protocolo 2: WebSocket (Stateful, Real-time)
**Uso**: Telemetría en streaming, notificaciones push  
**Endpoint**: `ws://localhost:8080/ws`  
**Formato**: JSON con estructura `WebSocketMessage`

#### Message Structure
```typescript
interface WebSocketMessage {
  id: string;                    // UUID
  message_type: MessageType;
  payload: any;
  timestamp: string;             // ISO 8601
  client_id?: string;
}
```

#### Message Types Prioritarios
```rust
enum MessageType {
    // Sentimiento (ALTA PRIORIDAD - futuro)
    SentimentAnalysisRequest { text: string },
    SentimentAnalysisResponse { score: f64, emotion: string },
    
    // CO2 Real-time
    Co2SavingsRequest { screen_time_hours: f64, device_type: string },
    Co2SavingsResponse { avoided_kg: f64, equivalent_trees: u32 },
    
    // Curfew
    CurfewStatusRequest { user_id: string },
    CurfewStatusUpdate { user_id: string, status: CurfewStatusData },
    
    // System
    Heartbeat,
    HeartbeatAck,
    Auth { token: string },
    Error { code: string, message: string },
}
```

### Protocolo 3: gRPC (Futuro - Fase 2)
**Uso**: Comunicación backend-to-sidecar con baja latencia  
**Proto**: `proto/byebut.proto` (a definir)  
**Performance Target**: <0.5ms latency

---

## 🚀 CÓMO ARRANCAR EL SIDECAR

### Desarrollo Local

#### Prerequisitos
```bash
# Rust toolchain
rustup default stable
rustc --version  # 1.75+

# PostgreSQL (opcional para MVP)
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:15
```

#### Setup
```bash
cd rust-sidecar

# 1. Copiar .env
cp .env.example .env

# 2. Configurar variables (mínimo)
echo "HOST=127.0.0.1" >> .env
echo "PORT=8080" >> .env
echo "RUST_LOG=info" >> .env

# 3. Compilar
cargo build --release

# 4. Ejecutar
cargo run --release

# ✓ Server corriendo en http://127.0.0.1:8080
```

### Testing
```bash
# Tests unitarios
cargo test

# Tests con output
cargo test -- --nocapture

# Benchmarks
cargo bench

# Health check
curl http://localhost:8080/api/health
```

### Docker (Producción)
```bash
# Build
docker build -t byebut-sidecar:latest .

# Run
docker run -d \
  -p 8080:8080 \
  -e DATABASE_URL=postgres://user:pass@db:5432/byebut \
  -e RUST_LOG=info \
  --name byebut-rust \
  byebut-sidecar:latest
```

---

## 🔗 INTEGRACIÓN CON BACKEND NODE.JS

### Opción 1: HTTP Proxy (MVP Recomendado)
**Node.js backend** actúa como API Gateway y proxy requests pesados a Rust.

```typescript
// backend/src/services/rustBridge.ts
import axios from 'axios';

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

export class RustBridge {
  async calculateCO2(params: Co2CalculationParams): Promise<Co2Savings> {
    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}/api/co2/calculate-savings`,
        params,
        { timeout: 5000 }
      );
      return response.data;
    } catch (error) {
      // Fallback a cálculo simple en Node.js
      console.error('Rust sidecar unavailable, using fallback');
      return this.calculateCO2Fallback(params);
    }
  }

  async validateCurfew(userId: string, configId: string): Promise<CurfewStatus> {
    const response = await axios.post(
      `${RUST_SIDECAR_URL}/api/curfew/validate`,
      { user_id: userId, config_id: configId }
    );
    return response.data;
  }
}
```

### Opción 2: WebSocket Bridge (Real-time)
**Frontend React** se conecta directamente al WebSocket de Rust.

```typescript
// frontend/src/lib/rustWebSocket.ts
import { WebSocketMessage } from '@/types/rust';

class RustWebSocketClient {
  private ws: WebSocket | null = null;
  private url = 'ws://localhost:8080/ws';

  connect() {
    this.ws = new WebSocket(this.url);
    
    this.ws.onopen = () => {
      console.log('🦀 Connected to Rust sidecar');
      this.authenticate();
    };

    this.ws.onmessage = (event) => {
      const message: WebSocketMessage = JSON.parse(event.data);
      this.handleMessage(message);
    };
  }

  async calculateCO2(screenTimeHours: number, deviceType: string) {
    const message = {
      id: crypto.randomUUID(),
      message_type: {
        type: 'Co2SavingsRequest',
        data: { screen_time_hours: screenTimeHours, device_type: deviceType }
      },
      payload: {},
      timestamp: new Date().toISOString()
    };
    
    this.ws?.send(JSON.stringify(message));
  }
}

export const rustWS = new RustWebSocketClient();
```

### Opción 3: gRPC (Fase 2 - High Performance)
```protobuf
// proto/byebut.proto
service WellnessWorker {
  rpc CalculateCO2(CO2Request) returns (CO2Response);
  rpc ValidateCurfew(CurfewRequest) returns (CurfewStatus);
  rpc AnalyzeSentiment(SentimentRequest) returns (SentimentResponse);
}
```

---

## 📊 QUÉ SE CALCULA EN RUST VS NODE.JS

### 🦀 RUST (High Performance, Stateless)
- ✅ **Curfew Validation** - Timezone-aware, <1ms
- ✅ **CO2 Calculations** - Fórmulas complejas, múltiples factores
- 🔜 **Sentiment Analysis** - NLP con modelos ONNX/TensorFlow
- 🔜 **XP Anti-Cheat** - Detección de patrones fraudulentos
- 🔜 **Policy Compliance** - Validación legal en tiempo real
- 🔜 **Telemetry Aggregation** - Procesamiento batch de sensores

### 🟢 NODE.JS (Business Logic, Stateful)
- ✅ **Auth & Sessions** - JWT, OAuth, SSO
- ✅ **Database CRUD** - Organizations, Users, Subscriptions
- ✅ **Payment Processing** - Mercado Pago webhooks
- ✅ **Email/SMS** - Notificaciones
- ✅ **API Gateway** - Rate limiting, request routing
- ✅ **Frontend Serving** - Static files

### Criterio de Decisión
```
if (operation.latency_critical && operation.cpu_intensive) {
  → RUST
} else if (operation.io_bound || operation.requires_state) {
  → NODE.JS
} else {
  → NODE.JS (default)
}
```

---

## 🎯 ROADMAP - PRÓXIMAS 3 ITERACIONES

### Iteración 1: MVP Funcional (Semana 1-2)
**Objetivo**: Rust procesando requests reales en producción

**Tareas Core**:
- [x] ~~Setup Actix-web server~~
- [x] ~~Health check endpoint~~
- [x] ~~curfew_engine completo~~
- [ ] **Conectar SQLx a PostgreSQL real**
  - Crear tablas: curfew_configs, co2_calculations, telemetry
  - Migration scripts con SQLx CLI
  - Connection pool con retry logic
- [ ] **CO2 tracker con fórmulas reales**
  - Implementar cálculos Scope 2 (electricidad)
  - Implementar cálculos Scope 3 (commuting)
  - Agregar factores regionales (grid carbon intensity)
- [ ] **Node.js backend proxy funcional**
  - RustBridge service
  - Error handling + fallbacks
  - Logging de performance
- [ ] **Deploy a Cloud Run (sidecar pattern)**
  - Dockerfile optimizado
  - Health checks configurados
  - Auto-scaling basado en CPU

**Entregable**: 
- Rust sidecar deployado
- Node.js consumiendo Rust para curfew + CO2
- Latencia <50ms p99

### Iteración 2: Sentiment Analysis (Semana 3-4)
**Objetivo**: Análisis de sentimiento en alta frecuencia

**Tareas**:
- [ ] **Integrar modelo NLP**
  - Evaluar: ONNX Runtime, tract, candle
  - Cargar modelo pre-entrenado (BERT-tiny o DistilBERT)
  - Tokenización + inference en Rust
- [ ] **WebSocket streaming**
  - Batching de requests (100ms window)
  - Backpressure handling
  - Resultados en tiempo real
- [ ] **Benchmark performance**
  - Target: 48,500 req/s (single core)
  - Memory usage <100MB
  - Latency p50 <1ms, p99 <5ms
- [ ] **Fraud detection básico**
  - Detectar spam (mismo texto repetido)
  - Rate limiting por usuario
  - Confidence scores

**Entregable**:
- Sentiment API funcional
- Benchmark report publicado
- Frontend mostrando sentimiento real-time

### Iteración 3: Telemetry Aggregation (Semana 5-6)
**Objetivo**: Procesamiento masivo de telemetría ergonómica

**Tareas**:
- [ ] **Stream processing**
  - Ingest desde Redis Streams o Kafka
  - Agregación en ventanas de tiempo
  - Detección de anomalías
- [ ] **Métricas de bienestar**
  - Postura (sensores ergonómicos)
  - Tiempo de breaks
  - Exposición a pantalla
- [ ] **Rayon parallel processing**
  - SIMD para cálculos vectoriales
  - CPU parallelization automático
  - Memory-mapped files para datasets grandes
- [ ] **Export a BI tools**
  - Parquet files para analytics
  - API para Tableau/PowerBI
  - Real-time dashboard feed

**Entregable**:
- Pipeline de telemetría completo
- Dashboard real-time funcional
- Whitepaper técnico de arquitectura

---

## 📈 MÉTRICAS Y MONITORING

### KPIs Técnicos
```yaml
performance:
  latency_p50: <1ms
  latency_p99: <5ms
  throughput: >10,000 req/s (single instance)
  
resources:
  memory: <100MB (idle), <500MB (peak)
  cpu: <50% (p99)
  
reliability:
  uptime: >99.9%
  error_rate: <0.1%
```

### Logging (tracing)
```rust
// Structured logging
tracing::info!(
    user_id = %user_id,
    operation = "calculate_co2",
    duration_ms = elapsed.as_millis(),
    "CO2 calculation completed"
);
```

### Métricas (futuro - Prometheus)
```rust
// Counter
co2_calculations_total.inc();

// Histogram
co2_calculation_duration.observe(elapsed.as_secs_f64());

// Gauge
active_websocket_connections.set(connection_count);
```

---

## 🚨 TROUBLESHOOTING

### Sidecar no arranca
```bash
# Verificar puerto libre
netstat -an | grep 8080

# Logs detallados
RUST_LOG=debug cargo run

# Verificar PostgreSQL
psql $DATABASE_URL -c "SELECT 1"
```

### Performance degradado
```bash
# Profiling
cargo flamegraph --bin byebut-sidecar

# Memory leaks
valgrind --leak-check=full ./target/release/byebut-sidecar

# Benchmarks
cargo bench --bench curfew_engine
```

### WebSocket desconexiones
```rust
// En handler.rs - aumentar heartbeat timeout
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(5);
const CLIENT_TIMEOUT: Duration = Duration::from_secs(30);
```

---

## 👥 EQUIPO Y CONTRIBUCIÓN

### Ownership
- **Rust Core Modules**: Rust Team
- **WebSocket Protocol**: Rust + Frontend Team
- **Integration**: Full-stack Team
- **Deploy & Infra**: DevOps

### Convenciones
- Código: `rustfmt` + `clippy`
- Tests: Obligatorios para nuevos módulos
- PR: Requiere 1 approval + CI pass
- Benchmarks: Antes de optimizaciones

### Referencias Útiles
- [Actix-web Docs](https://actix.rs/)
- [Tokio Tutorial](https://tokio.rs/tokio/tutorial)
- [SQLx Guide](https://github.com/launchbadge/sqlx)
- [Rust Performance Book](https://nnethercote.github.io/perf-book/)

---

**Mantenido por**: Rust Team  
**Última actualización**: 22 Julio 2026  
**Próxima revisión**: Post Iteración 1

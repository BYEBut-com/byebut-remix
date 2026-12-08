# Sistema de Medición Universal - ByeBut
**Fecha:** 2026-12-05
**Objetivo:** Medir absolutamente todo en ByeBut internamente, sin comparaciones externas
**Principio:** Tiempo es lo que vale → mediciones rápidas, ecuaciones simples, reglas claras

---

## 1. Filosofía de Medición

**NO:**
- ❌ Comparar vs Geekbench, 3DMark, AnTuTu
- ❌ Benchmarking de negocios (competidores, referentes)
- ❌ Benchmarks externos de IA (MMLU, FrontierMath, FLEURS)
- ❌ Publicar rankings vs otros sistemas

**SÍ:**
- ✅ Medir absolutamente todo internamente
- ✅ Ecuaciones → datos instantáneos
- ✅ Reglas → métricas derivadas
- ✅ Mediciones de tiempo, potencia, recursos
- ✅ Métricas operativas en tiempo real

---

## 2. Taxonomía de Medición

### 2.1 Categorías de Métricas

| Categoría | Qué mide | Unidad | Frecuencia |
|----------|----------|--------|-----------|
| **Computo** | CPU, GPU, memoria | %, GB, TFLOPS | Segundo |
| **Red** | Latencia, throughput, errores | ms, req/s, % | Segundo |
| **Storage** | I/O, espacio, cache | MB/s, GB, % | Segundo |
| **Agentes** | Accuracy, tiempo, tokens | %, s, tokens | Por request |
| **Sidecars** | Health, latencia, errores | status, ms, % | Segundo |
| **UX** | Tiempo de respuesta, clicks | s, clicks | Por sesión |
| **Negocio** | Costo, valor, ROI | USD, score | Diario |
| **Energía** | Potencia, consumo | W, kWh | Hora |
| **Decomiso** | Pulsos, gallos, fuerzas | Hz, N, N·m | Evento |
| **Artefactos** | Archivos, tokens, pasos | count, size | Continuo |

---

## 3. Sistema de Medición en Tiempo Real

### 3.1 Arquitectura

```
┌─────────────────────────────────────────────────────────┐
│              Measurement Bus (Redis Pub/Sub)            │
└────────────┬────────────────────────────────────────────┘
             │
    ┌────────┴────────┐
    │                 │
┌───▼────┐     ┌────▼────┐     ┌─────▼────┐
│ Metrics│     │ Metrics │     │ Metrics  │
│ Engine │     │ Engine  │     │ Engine   │
│:8080   │     │:8084    │     │:8087     │
└───┬────┘     └────┬────┘     └─────┬────┘
    │                │                │
    └────────────────┴────────────────┘
             │
    ┌────────▼────────┐
    │  Central Store  │
    │  (Time Series)  │
    └─────────────────┘
```

### 3.2 Metrics Engine (:8080 - Rust Sidecar Principal)

**Responsabilidades:**
- Recibir métricas de todos los sidecars
- Agregar en time series (Redis)
- Calcular métricas derivadas (ecuaciones)
- Exponer API de consulta

**Ecuaciones Base:**

```rust
// Throughput = requests / tiempo
fn calculate_throughput(requests: u64, duration_ms: u64) -> f64 {
    if duration_ms == 0 { return 0.0; }
    (requests as f64) / (duration_ms as f64 / 1000.0)
}

// Latencia p95 = percentil 95 de latencias
fn calculate_p95(latencies: &Vec<u64>) -> u64 {
    let mut sorted = latencies.clone();
    sorted.sort();
    let idx = (sorted.len() as f64 * 0.95) as usize;
    sorted[idx.min(sorted.len() - 1)]
}

// Utilización = tiempo activo / tiempo total
fn calculate_utilization(active_ms: u64, total_ms: u64) -> f64 {
    if total_ms == 0 { return 0.0; }
    (active_ms as f64) / (total_ms as f64) * 100.0
}

// Accuracy = correctas / total
fn calculate_accuracy(correct: u64, total: u64) -> f64 {
    if total == 0 { return 0.0; }
    (correct as f64) / (total as f64) * 100.0
}
```

### 3.3 API de Medición

**POST /api/v1/metrics/emit**
```json
{
  "source": "planning_agent",
  "metric_name": "latency_ms",
  "value": 1250,
  "timestamp": 1701748472000,
  "labels": {
    "precision": "FP8",
    "goal_type": "standard"
  }
}
```

**GET /api/v1/metrics/query**
```json
{
  "metric_name": "latency_ms",
  "source": "planning_agent",
  "aggregation": "p95",
  "window_seconds": 3600
}
```

---

## 4. Métricas por Componente

### 4.1 Planning Agent (:8084)

**Métricas Base:**
- `planning_latency_ms` - Tiempo de generación de plan
- `planning_accuracy_score` - Accuracy del plan (0-100)
- `planning_tokens_used` - Tokens LLM usados
- `planning_precision_mode` - FP16/FP8/FP4

**Métricas Derivadas:**
- `planning_throughput_req_per_sec` = planes / hora
- `planning_cost_per_plan` = tokens × precio_token
- `planning_precision_effectiveness` = accuracy / tokens (eficiencia)

**Reglas:**
```rust
// Regla: Si precision_mode = FP8 y accuracy < 80%, alerta
if precision_mode == "FP8" && accuracy < 80.0 {
    emit_alert("FP8 accuracy below threshold");
}

// Regla: Si latency > 5s, suggest upgrade
if latency_ms > 5000 {
    emit_suggestion("Consider upgrading to FP16 for critical goals");
}
```

### 4.2 Subagentes (41 agentes)

**Métricas Base:**
- `agent_execution_time_ms` - Tiempo de ejecución
- `agent_success_rate` - Tasa de éxito (0-100)
- `agent_error_rate` - Tasa de error (0-100)
- `agent_resource_usage_cpu` - % CPU usado
- `agent_resource_usage_memory` - MB RAM usado

**Métricas Derivadas:**
- `agent_efficiency_score` = success_rate / (execution_time / 1000)
- `agent_cost_per_run` = CPU_hours × precio_hora

**Reglas:**
```rust
// Regla: Si error_rate > 20%, trigger auto-repair
if error_rate > 20.0 {
    trigger_auto_repair(agent_name);
}

// Regla: Si execution_time > 60s, timeout warning
if execution_time_ms > 60000 {
    emit_timeout_warning(agent_name);
}
```

### 4.3 Sidecars (9 sidecars)

**Métricas Base:**
- `sidecar_health_status` - healthy/unhealthy/degraded
- `sidecar_latency_ms` - Latencia de respuesta
- `sidecar_request_rate` - Requests por segundo
- `sidecar_error_rate` - Tasa de error

**Métricas Derivadas:**
- `sidecar_uptime_percentage` - Uptime en ventana de tiempo
- `sidecar_capacity_utilization` - request_rate / max_capacity

**Reglas:**
```rust
// Regla: Si health = unhealthy, auto-resurrect
if health_status == "unhealthy" {
    pm2_resurrect(sidecar_name);
}

// Regla: Si latency > 1s, alerta de degradación
if latency_ms > 1000 {
    emit_degradation_alert(sidecar_name);
}
```

### 4.4 GPU (si aplica)

**Métricas Base:**
- `gpu_utilization_percentage` - % GPU usado
- `gpu_memory_used_gb` - GB VRAM usado
- `gpu_temperature_celsius` - Temperatura en °C
- `gpu_power_draw_watts` - Potencia en Watts

**Métricas Derivadas:**
- `gpu_efficiency_tflops_per_watt` - TFLOPS / W
- `gpu_thermal_throttle_count` - Cantidad de throttles

**Reglas:**
```rust
// Regla: Si temperatura > 80°C, throttling warning
if temperature_celsius > 80.0 {
    emit_thermal_throttle_warning();
}

// Regla: Si memory > 90%, OOM risk
if memory_used_gb > total_memory_gb * 0.9 {
    emit_oom_risk_alert();
}
```

### 4.5 CPU

**Métricas Base:**
- `cpu_utilization_percentage` - % CPU usado
- `cpu_load_average_1m` - Load average 1 minuto
- `cpu_context_switches_per_sec` - Context switches
- `cpu_interrupts_per_sec` - Interrupts

**Métricas Derivadas:**
- `cpu_efficiency_score` - utilización / load_average
- `cpu_bottleneck_score` - si load > cores, bottleneck

**Reglas:**
```rust
// Regla: Si load > cores, CPU bottleneck
if load_average_1m > num_cores {
    emit_cpu_bottleneck_alert();
}
```

### 4.6 Storage (Disk)

**Métricas Base:**
- `disk_read_mb_per_sec` - Lectura MB/s
- `disk_write_mb_per_sec` - Escritura MB/s
- `disk_iops_per_sec` - IOPS
- `disk_usage_percentage` - % espacio usado

**Métricas Derivadas:**
- `disk_queue_depth` - profundidad de cola I/O
- `disk_bottleneck_score` - si queue_depth > 32, bottleneck

**Reglas:**
```rust
// Regla: Si queue_depth > 32, disk bottleneck
if queue_depth > 32 {
    emit_disk_bottleneck_alert();
}
```

### 4.7 Red (Latencia, Throughput)

**Métricas Base:**
- `network_latency_ms` - Latencia round-trip
- `network_throughput_mb_per_sec` - Throughput MB/s
- `network_packet_loss_percentage` - % pérdida de paquetes
- `network_jitter_ms` - Jitter (variación de latencia)

**Métricas Derivadas:**
- `network_health_score` - (throughput × (1 - loss)) / (latency × jitter)

**Reglas:**
```rust
// Regla: Si packet_loss > 5%, alerta de red
if packet_loss_percentage > 5.0 {
    emit_network_health_alert();
}
```

### 4.8 UX (Usuario)

**Métricas Base:**
- `ux_response_time_seconds` - Tiempo de respuesta
- `ux_clicks_per_session` - Clicks por sesión
- `ux_session_duration_seconds` - Duración de sesión
- `ux_error_rate` - Tasa de error

**Métricas Derivadas:**
- `ux_satisfaction_score` - (1 / response_time) × (1 / error_rate)
- `ux_efficiency_score` - objetivos_completos / clicks

**Reglas:**
```rust
// Regla: Si response_time > 10s, UX degradación
if response_time_seconds > 10.0 {
    emit_ux_degradation_alert();
}
```

### 4.9 Decomiso (Hardware Especializado)

**Métricas Base:**
- `decommission_frequency_hz` - Frecuencia de decomiso
- `decommission_amplitude_g` - Amplitud en gallos
- `decommission_force_n` - Fuerza en Newtons
- `decommission_power_watts` - Potencia instantánea

**Métricas Derivadas:**
- `decommission_energy_joules` - energía por evento = ∫ power(t) dt
- `decommission_efficiency_score` - (amplitud × frecuencia) / potencia

**Reglas:**
```rust
// Regla: Si amplitud > límite seguro, parada de emergencia
if amplitude_g > SAFETY_LIMIT {
    emergency_stop();
}

// Regla: Si frecuencia > resonancia, ajustar
if frequency_hz > RESONANCE_FREQ {
    adjust_frequency();
}
```

---

## 5. Ecuaciones Universales

### 5.1 Ecuación de Eficiencia General

```
Eficiencia = (Output) / (Input × Tiempo)

Output = valor generado (planes, tokens, acciones)
Input = recursos usados (CPU, GPU, energía, tokens)
Tiempo = tiempo total en segundos
```

**Aplicación a Planning Agent:**
```
Eficiencia_Planning = (planes_correctos) / (tokens_usados × tiempo_segundos)
```

### 5.2 Ecuación de Costo Operativo

```
Costo_Operativo = (CPU_horas × precio_CPU) + (GPU_horas × precio_GPU) + (Tokens × precio_token) + (Energía_kWh × precio_kWh)
```

### 5.3 Ecuación de Salud del Sistema

```
Salud_Sistema = (Uptime × Throughput × Accuracy) / (Errores × Latencia × Costo)
```

### 5.4 Ecuación de Valor

```
Valor = (Objetivos_Completos × Calidad) / (Tiempo × Costo)
```

---

## 6. Implementación

### 6.1 Metrics Engine (:8080)

**Archivo:** `rust-sidecar/src/metrics_engine.rs`

```rust
pub struct MetricsEngine {
    redis: RedisClient,
    time_series: TimeSeriesStore,
}

impl MetricsEngine {
    pub async fn emit(&self, metric: Metric) {
        // Guardar en Redis time series
        self.time_series.insert(metric).await;

        // Calcular métricas derivadas
        if metric.is_derivable() {
            let derived = self.calculate_derived(&metric).await;
            self.emit(derived).await;
        }
    }

    pub async fn query(&self, query: MetricQuery) -> MetricValue {
        self.time_series.query(query).await
    }
}
```

### 6.2 Middleware de Medición Automática

**Archivo:** `rust-autonomous-sidecar/src/metrics_middleware.rs`

```rust
pub async fn metrics_middleware(
    req: ServiceRequest,
    next: Next,
) -> Result<ServiceResponse, Error> {
    let start = Instant::now();

    let response = next.call(req).await?;

    let duration_ms = start.elapsed().as_millis();

    // Emitir métrica automáticamente
    let metric = Metric {
        source: "sidecar",
        metric_name: "request_latency_ms",
        value: duration_ms,
        timestamp: Utc::now(),
        labels: req.labels(),
    };

    metrics_engine().emit(metric).await;

    Ok(response)
}
```

### 6.3 Dashboard de Métricas

**Ruta:** `/ide/metrics`

**Componentes:**
- `MetricsDashboard.tsx` - Dashboard principal
- `MetricChart.tsx` - Gráfico de time series
- `MetricAlert.tsx` - Alertas en tiempo real
- `MetricRuleEngine.tsx` - Reglas y ecuaciones

**Métricas a mostrar:**
- Planning Agent: latencia, accuracy, tokens
- Subagentes: success rate, execution time
- Sidecars: health, latency, throughput
- GPU/CPU: utilización, temperatura
- UX: response time, satisfaction

---

## 7. Reglas de Acción Automática

### 7.1 Reglas de Performance

```rust
// Regla 1: Si latency > 5s, alerta
RULE: IF planning_latency_ms > 5000 THEN emit_alert("High latency")

// Regla 2: Si accuracy < 80%, downgrade precision
RULE: IF planning_accuracy < 80 AND precision_mode = "FP8" THEN switch_to("FP16")

// Regla 3: Si GPU > 80°C, throttling
RULE: IF gpu_temperature > 80 THEN reduce_clock_speed()
```

### 7.2 Reglas de Costo

```rust
// Regla 1: Si costo/hora > $10, alerta
RULE: IF hourly_cost > 10.0 THEN emit_cost_alert()

// Regla 2: Si tokens/req > 1000, switch a FP8
RULE: IF tokens_per_request > 1000 THEN switch_precision("FP8")
```

### 7.3 Reglas de Salud

```rust
// Regla 1: Si sidecar unhealthy, resurrect
RULE: IF sidecar_health = "unhealthy" THEN pm2_resurrect()

// Regla 2: Si error_rate > 20%, auto-repair
RULE: IF agent_error_rate > 20.0 THEN trigger_auto_repair()
```

---

## 8. Plan de Implementación

### Fase 1: Metrics Engine (1 semana)
- Implementar Metrics Engine en :8080
- API de emit/query
- Time series store en Redis

### Fase 2: Middleware Automático (1 semana)
- Middleware para sidecars
- Emisión automática de métricas
- Etiquetas (labels) por contexto

### Fase 3: Ecuaciones Derivadas (1 semana)
- Implementar ecuaciones universales
- Cálculo de métricas derivadas
- Reglas de acción automática

### Fase 4: Dashboard de Métricas (1 semana)
- Dashboard en `/ide/metrics`
- Gráficos en tiempo real
- Alertas visuales

### Fase 5: Integración con Componentes (2 semanas)
- Planning Agent → emitir métricas
- 41 subagentes → emitir métricas
- 9 sidecars → emitir métricas
- GPU/CPU → emitir métricas

### Fase 6: Reglas de Acción (1 semana)
- Implementar rule engine
- Acciones automáticas (resurrect, switch precision, etc.)
- Alertas en dashboard

**Total:** 7 semanas

---

## 9. Resultados Esperados

Al final, tendremos:

1. **Métricas en tiempo real de absolutamente todo**
   - Planning Agent, subagentes, sidecars
   - GPU, CPU, storage, red
   - UX, costo, valor

2. **Ecuaciones universales aplicadas**
   - Eficiencia general
   - Costo operativo
   - Salud del sistema
   - Valor generado

3. **Reglas de acción automática**
   - Alertas en tiempo real
   - Ajustes automáticos (precision, recursos)
   - Auto-reparación de componentes

4. **Dashboard completo**
   - Visualización de todas las métricas
   - Gráficos de time series
   - Alertas y reglas

5. **NO comparaciones externas**
   - Solo medición absoluta interna
   - Focus en tiempo, eficiencia, valor
   - Sin Geekbench, sin benchmarks de negocio

---

## 10. Ejemplo de Uso

**Usuario:** "¿Qué tan eficiente es mi Planning Agent?"

**Sistema responde:**
```
Planning Agent Efficiency Score: 72.5/100

Desglose:
- Throughput: 8.2 plans/min
- Latencia p95: 2.3s
- Accuracy: 89%
- Tokens/plan: 125
- Costo/plan: $0.012

Ecuación:
Eficiencia = (planes_correctos) / (tokens_usados × tiempo_segundos)
         = (0.89 × 8.2) / (125 × 138) ≈ 0.725

Regla activa:
- Accuracy < 90% → Considerar upgrade a FP16 para goals críticos
```

---

**Estado de implementación:** parcial. Esta especificación sigue siendo el contrato de requisitos; el estado implementado y los pendientes verificables están en `docs/STATE.md`. No interpretar las capacidades descritas aquí como entregadas hasta que tengan wiring y pruebas.

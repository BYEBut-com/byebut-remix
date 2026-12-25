> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# SPARK — Smart Performance & Auto-Recovery Kit

## Documento de Arquitectura y Patentes (2026-10-26)

**Innovación #2**: SPARK — Segunda Prioridad Estratégica
**Estado**: LIVE Alpha en `rust-shared-modules/src/spark/` y `rust-prediction-sidecar` (puerto 8087)
**Clasificación**: CONFIDENTIAL — BYEBUT TRADE SECRET & PATENT PENDING

---

## 1. Visión Ejecutiva

SPARK resuelve los cuellos de botella de latencia, consumo excesivo de memoria y caídas no planificadas de sidecars en ByeBut. Integra monitoreo en tiempo real de heap/RSS, pronóstico predictivo de agotamiento de memoria (OOM), optimización basada en patrones y autorecuperación mediante un autómata de estados de disyuntor (Circuit Breaker).

---

## 2. Componentes del Motor (`rust-shared-modules/src/spark/`)

````┌────────────────────────────────────────────────────────┐
│                   SPARK Core Engine                    │
├────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────────────────┐  │
│  │  LeakDetector   │  │    PredictiveAllocation     │  │
│  │  (Heap/RSS Δ)   │  │   (OOM Time-to-Exhaustion)  │  │
│  └─────────────────┘  └─────────────────────────────┘  │
│           │                          │                 │
│  ┌────────▼────────┐  ┌──────────────▼──────────────┐  │
│  │ PatternOptimizer│  │        AutoRecovery         │  │
│  │ (Sync I/O, Clone│  │   (Circuit Breaker 3-State) │  │
│  └─────────────────┘  └─────────────────────────────┘  │
└────────────────────────────────────────────────────────┘

```text
### 2.1 `leak_detector.rs` (Detección de Fugas en Tiempo Real)

- Monitorea RSS, memoria virtual y conteo de threads mediante `sysinfo`.
- Calcula la velocidad de crecimiento en MB/min (`growth_rate_mb_per_min`).
- Clasifica el nivel de fuga: `Normal`, `Warning` (> 5 MB/min), `Critical` (> 25 MB/min).

### 2.2 `predictive_allocation.rs` (Pronóstico Predictivo de OOM)

- Proyecta el tiempo restante hasta el límite operativo (`time_to_exhaustion_sec`).
- Asigna un nivel de riesgo: `Low`, `Medium`, `High`, `Critical`.
- Recomienda y ejecuta acciones automáticas de mitigación:
  - `TriggerGarbageCollection`
  - `DropCacheTiers`
  - `ThrottleNonCriticalTasks`
  - `GracefulWorkerDrain`

### 2.3 `pattern_optimizer.rs` (Optimizador Basado en Patrones)

- Analiza código fuente detectando patrones de rendimiento ineficientes:
  - Operaciones de I/O síncrono en contextos asíncronos (`fs::read`, `std::fs`, `readFileSync`).
  - Clones redundantes de estructuras pesadas (`.clone()`, `Arc::clone`).
  - Iteraciones ineficientes y asignaciones en loops críticos.

### 2.4 `auto_recovery.rs` (Sistema de Autorecuperación)

- Implementa una máquina de estados finitos `CircuitBreaker` (`Closed`, `HalfOpen`, `Open`).
- Registra fallas y latencias por servicio.
- Si la tasa de fallas excede el umbral, abre el circuito e inicia degradación elegante o reinicio suave.

---

## 3. Endpoints REST Activos

### Prediction Sidecar (Puerto 8087)

- `POST /api/v1/predictions/spark/analyze`: Ejecuta análisis de rendimiento y heap de los procesos activos.
- `GET /api/v1/predictions/spark/health`: Retorna el estado del Circuit Breaker y la salud global.

### Express Backend Proxy (Puerto 3002)

- Rutas mapeadas en `server/routes/prediction-learning.ts`:
  - `POST /api/v1/predictions/spark/analyze`
  - `GET /api/v1/predictions/spark/health`

---

## 4. Reclamaciones de Patente (4 Claims)

1. **Claim 1 (Predictive OOM Forecasting)**: Método en tiempo real para predecir agotamiento de memoria en arquitecturas micro-sidecar mediante extrapolación ponderada de delta RSS.
2. **Claim 2 (Dynamic Mitigation Dispatch)**: Sistema autónomo de despacho jerárquico de mitigaciones de memoria sin detención del proceso principal.
3. **Claim 3 (Syntactic Performance Pattern Optimization)**: Analizador estático y heurístico para la detección de contención de I/O y clones superfluos en Rust y TypeScript.
4. **Claim 4 (Self-Healing Multi-Service Circuit Breaker)**: Autómata de autorecuperación distribuido con mitigación de cascada de fallas en microservicios Rust.
````

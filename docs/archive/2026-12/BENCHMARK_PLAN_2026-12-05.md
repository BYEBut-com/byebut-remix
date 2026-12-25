> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Plan de Benchmarks Empíricos - Subagentes ByeBut

**Fecha:** 2026-12-05
**Objetivo:** Obtener métricas reales de throughput/latencia/costo antes de implementar optimizaciones GPU-inspired
**Contexto:** El predictor invalidó supuestos teóricos sobre precision scaling, pipeline parallelism, etc.

---

## 1. Metodología

### 1.1 Métricas a Medir

| Métrica          | Descripción                   | Cómo medir                          |
| ---------------- | ----------------------------- | ----------------------------------- |
| **Throughput**   | Requests por segundo (req/s)  | Count requests completados / tiempo |
| **Latencia p50** | Tiempo medio de respuesta     | Percentil 50 de latencias           |
| **Latencia p95** | Percentil 95 de latencias     | Percentil 95 de latencias           |
| **Latencia p99** | Percentil 99 de latencias     | Percentil 99 de latencias           |
| **Accuracy**     | Precisión del plan generado   | Evaluación humana o automática      |
| **Costo**        | Tokens LLM usados por request | Contador de tokens Ollama           |
| **CPU Usage**    | % CPU utilizada               | psutil/htop                         |
| **Memory Usage** | RAM utilizada                 | psutil/htop                         |
| **GPU Usage**    | % GPU utilizada (si aplica)   | nvidia-smi                          |
| **Disk I/O**     | Bytes leídos/escritos         | iostat                              |

### 1.2 Hardware a Benchmarkear

| Hardware           | Especificaciones          | Ubicación                  |
| ------------------ | ------------------------- | -------------------------- |
| **Local (actual)** | CPU (specs de tu máquina) | localhost                  |
| **A100**           | 80GB HBM3, 3.35 TB/s      | Gradient/Lambda (cloud)    |
| **RTX 4090**       | 24GB GDDR6X, 1 TB/s       | Local (si tenés) o Vast.ai |
| **RTX 3090**       | 24GB GDDR6X, 936 GB/s     | Vast.ai (barato)           |

### 1.3 Escenarios de Test

**Escenario 1: Planning Agent (Baseline)**

- Input: 100 goals variados (critical, standard, trivial)
- Output: Planes generados
- Métricas: latencia, accuracy, tokens usados

**Escenario 2: Audio → Transcribe → Plan → Execute (Full Pipeline)**

- Input: 50 audios reales
- Output: Planes ejecutados
- Métricas: latencia end-to-end, throughput

**Escenario 3: Batch Processing (32 requests simultáneos)**

- Input: 32 goals en batch
- Output: 32 planes
- Métricas: throughput, CPU/GPU usage

---

## 2. Benchmark de Precision Scaling

### 2.1 Objetivo

Validar si FP16 (FullLLM), FP8 (Template), FP4 (Heuristic) realmente dan 10x throughput y 90% costo reducido.

### 2.2 Metodología

**Setup:**

1. Crear dataset de 100 goals clasificados por criticality
2. Ejecutar cada goal con los 3 modos de precision
3. Medir latencia, accuracy, tokens usados

**Categorías de Goals:**

- **Critical (FP16)**: 20 goals (security, deploy, auth)
- **Standard (FP8)**: 60 goals (refactor, features, performance)
- **Trivial (FP4)**: 20 goals (docs, formatting, rename)

**Métricas Esperadas vs Reales:**

| Precision       | Latencia Esperada | Latencia Real | Accuracy Esperada | Accuracy Real | Tokens Esperados | Tokens Reales |
| --------------- | ----------------- | ------------- | ----------------- | ------------- | ---------------- | ------------- |
| FP16 (FullLLM)  | 1x (baseline)     | ?             | 100%              | ?             | 1000/req         | ?             |
| FP8 (Template)  | 10x faster        | ?             | 90%               | ?             | 100/req          | ?             |
| FP4 (Heuristic) | 100x faster       | ?             | 70%               | ?             | 0/req            | ?             |

### 2.3 Script de Benchmark

```rust
// rust-autonomous-sidecar/benches/precision_scaling.rs
use criterion::{black_box, criterion_group, criterion_main, Criterion, BenchmarkId};
use crate::subagents::planning_agent::{PlanningAgent, PlanningPrecision, PlanningRequest};

fn bench_fullllm(c: &mut Criterion) {
    let agent = PlanningAgent::new();
    let goal = "Fix security vulnerability in auth";

    c.bench_function("fullllm", |b| {
        b.iter(|| {
            let precision = PlanningPrecision::FullLLM;
            // Forzar modo FullLLM
            black_box(agent.decompose_goal_fullllm(black_box(goal)));
        });
    });
}

fn bench_template(c: &mut Criterion) {
    let agent = PlanningAgent::new();
    let goal = "Implement new feature for dashboard";

    c.bench_function("template", |b| {
        b.iter(|| {
            black_box(agent.decompose_goal_fast(black_box(goal)));
        });
    });
}

fn bench_heuristic(c: &mut Criterion) {
    let agent = PlanningAgent::new();
    let goal = "Update README documentation";

    c.bench_function("heuristic", |b| {
        b.iter(|| {
            black_box(agent.decompose_goal_heuristic(black_box(goal), "general"));
        });
    });
}

criterion_group!(benches, bench_fullllm, bench_template, bench_heuristic);
criterion_main!(benches);
```

### 2.4 Métricas de Éxito

**Si Precision Scaling vale la pena:**

- FP8 debe ser ≥5x más rápido que FP16
- FP8 accuracy debe ser ≥85%
- FP4 debe ser ≥20x más rápido que FP16
- FP4 accuracy debe ser ≥60%

**Si Precision Scaling NO vale la pena:**

- FP8 <2x más rápido
- FP8 accuracy <80%
- Solo usar FP16 para todo

---

## 3. Benchmark de Pipeline Parallelism

### 3.1 Objetivo

Validar si dividir en 5 stages (Transcribe → Plan → Execute → Validate → Response) realmente da 5x latencia reduction sin overhead significativo.

### 3.2 Metodología

**Setup:**

1. Crear 50 requests reales de audio → transcribe → plan → ejecuta
2. Ejecutar en modo serial (baseline)
3. Ejecutar en modo pipeline (5 stages en paralelo)
4. Medir latencia end-to-end, throughput, overhead

**Baseline Serial:**

```
Request 1: Audio → Transcribe → Plan → Execute → Validate → Response
Request 2: espera a Request 1
Request 3: espera a Request 2
...
```

**Pipeline Parallel:**

```
Stage 1 (Transcribe):  procesa Request 1, 2, 3, 4, 5 en batch
Stage 2 (Plan):     procesa Request 1, 2, 3, 4, 5 en batch
Stage 3 (Execute):   procesa Request 1, 2, 3, 4, 5 en batch
Stage 4 (Validate):  procesa Request 1, 2, 3, 4, 5 en batch
Stage 5 (Response):  procesa Request 1, 2, 3, 4, 5 en batch
```

### 3.3 Métricas Esperadas vs Reales

| Modo     | Latencia p95 Esperada | Latencia p95 Real | Throughput Esperado | Throughput Real | Overhead |
| -------- | --------------------- | ----------------- | ------------------- | --------------- | -------- |
| Serial   | 10s                   | ?                 | 0.1 req/s           | ?               | 0%       |
| Pipeline | 2s                    | ?                 | 0.5 req/s           | ?               | ?        |

### 3.4 Métricas de Éxito

**Si Pipeline Parallelism vale la pena:**

- Latencia pipeline ≤3x serial
- Throughput pipeline ≥2x serial
- Overhead ≤20% del tiempo total

**Si Pipeline Parallelism NO vale la pena:**

- Latencia pipeline >3x serial
- Overhead >30% del tiempo total
- Serial más simple y suficiente

---

## 4. Benchmark de Warp Execution

### 4.1 Objetivo

Validar si procesar 32 goals en paralelo (warp) realmente da 32x throughput.

### 4.2 Metodología

**Setup:**

1. Crear 32 goals similares (misma categoría, ej: refactor)
2. Ejecutar serial (baseline)
3. Ejecutar en warp (32 goals en paralelo)
4. Medir throughput, CPU usage, branch divergence

**Clustering de Goals:**

- Goals similares: misma categoría (refactor, feature, etc.)
- Goals diferentes: categorías mixtas (refactor + security + docs)

### 4.3 Métricas Esperadas vs Reales

| Modo           | Throughput Esperado | Throughput Real | CPU Usage | Branch Divergence |
| -------------- | ------------------- | --------------- | --------- | ----------------- |
| Serial         | 1 req/s             | ?               | 10%       | 0%                |
| Warp (similar) | 32 req/s            | ?               | 80%       | <10%              |
| Warp (mixto)   | 16 req/s            | ?               | 90%       | >30%              |

### 4.4 Métricas de Éxito

**Si Warp Execution vale la pena:**

- Throughput warp ≥10x serial
- Branch divergence <20%
- CPU usage ≤90%

**Si Warp Execution NO vale la pena:**

- Throughput warp <5x serial
- Branch divergence >40%
- Serial más eficiente

---

## 5. Benchmark de Memory Coalescing

### 5.1 Objetivo

Validar si batching por file_path realmente reduce disk I/O 32x.

### 5.2 Metodología

**Setup:**

1. Crear 32 requests que acceden el mismo archivo
2. Ejecutar sin coalescing (cada request hace su propio read)
3. Ejecutar con coalescing (cache compartido)
4. Medir disk I/O, cache hit rate, latencia

### 5.3 Métricas Esperadas vs Reales

| Modo           | Disk I/O Esperado     | Disk I/O Real | Cache Hit Rate | Latencia |
| -------------- | --------------------- | ------------- | -------------- | -------- |
| Sin coalescing | 32 reads × 1MB = 32MB | ?             | 0%             | 10s      |
| Con coalescing | 1 read × 1MB = 1MB    | ?             | 95%+           | 2s       |

### 5.4 Métricas de Éxito

**Si Memory Coalescing vale la pena:**

- Disk I/O reducido ≥10x
- Cache hit rate ≥90%
- Latencia reducida ≥3x

**Si Memory Coalescing NO vale la pena:**

- Disk I/O reducido <2x
- Cache hit rate <70%
- Overhead de gestión >ganancia

---

## 6. Benchmark de Chiplet Architecture

### 6.1 Objetivo

Validar si 2 sidecars (:8084 + :8085) realmente dan 2x throughput con overhead manejable.

### 6.2 Metodología

**Setup:**

1. Deployar segundo sidecar :8085
2. Configurar load balancer (Redis pub/sub)
3. Ejecutar 100 requests en 1 sidecar (baseline)
4. Ejecutar 100 requests en 2 sidecars (chiplet)
5. Medir throughput, latencia, state sync overhead

### 6.3 Métricas Esperadas vs Reales

| Configuración | Throughput Esperado | Throughput Real | Latencia p95 | State Sync Overhead |
| ------------- | ------------------- | --------------- | ------------ | ------------------- |
| 1 sidecar     | 1 req/s             | ?               | 10s          | 0%                  |
| 2 sidecars    | 2 req/s             | ?               | 10s          | ?                   |

### 6.4 Métricas de Éxito

**Si Chiplet Architecture vale la pena:**

- Throughput ≥1.8x (casi 2x)
- Latencia sin cambio o mejor
- State sync overhead <10%

**Si Chiplet Architecture NO vale la pena:**

- Throughput <1.5x
- State sync overhead >20%
- Overhead >ganancia

---

## 7. Hardware Comparison: A100 vs RTX 4090

### 7.1 Objetivo

Validar si 2×RTX 4090 realmente supera a 1×A100 para workload de ByeBut.

### 7.2 Metodología

**Setup:**

1. Crear benchmark que ejecute workflow completo (audio → transcribe → plan → ejecuta)
2. Ejecutar en A100 (Gradient/Lambda)
3. Ejecutar en RTX 4090 (local o Vast.ai)
4. Medir throughput, latencia, costo

### 7.3 Métricas Esperadas vs Reales

| Hardware  | TFLOPs Teóricos  | Throughput Real | Latencia Real | Costo/hora |
| --------- | ---------------- | --------------- | ------------- | ---------- |
| A100 80GB | 67 TFLOPS (FP32) | ?               | ?             | $3.99      |
| RTX 4090  | 83 TFLOPS (FP32) | ?               | ?             | $0.50      |

### 7.4 Métricas de Éxito

**Si RTX 4090 vale la pena:**

- Throughput ≥0.8x A100
- Costo <20% A100
- Mejor ROI (throughput/costo)

**Si A100 vale la pena:**

- Throughput >1.5x RTX 4090
- Justifica costo 8x más alto

---

## 8. Plan de Ejecución

### Fase 1: Setup (1 semana)

- Crear dataset de benchmarks (100 goals, 50 audios)
- Setup de infrastructure (Gradient/Lambda/Vast.ai accounts)
- Scripts de benchmark (Criterion en Rust)

### Fase 2: Baseline (1 semana)

- Benchmark baseline actual (sin optimizaciones)
- Métricas de throughput, latencia, costo

### Fase 3: Precision Scaling (1 semana)

- Benchmark FP16 vs FP8 vs FP4
- Validar si realmente da 10x throughput

### Fase 4: Pipeline Parallelism (1 semana)

- Benchmark serial vs pipeline
- Validar overhead de sincronización

### Fase 5: Warp Execution (1 semana)

- Benchmark serial vs warp
- Validar branch divergence

### Fase 6: Memory Coalescing (1 semana)

- Benchmark sin vs con coalescing
- Validar cache hit rate

### Fase 7: Chiplet Architecture (1 semana)

- Deploy segundo sidecar
- Validar throughput vs overhead

### Fase 8: Hardware Comparison (1 semana)

- Benchmark A100 vs RTX 4090
- Validar ROI

### Fase 9: Análisis y Decisión (1 semana)

- Sintetizar resultados
- Decidir qué optimizaciones implementar
- Redefinir arquitectura basada en evidencia

**Total:** 9 semanas

---

## 9. Presupuesto de Costos

| Fase                 | Cloud Cost (A100) | Cloud Cost (RTX 4090) | Total    |
| -------------------- | ----------------- | --------------------- | -------- |
| Setup                | $0                | $0                    | $0       |
| Baseline             | $50               | $10                   | $60      |
| Precision Scaling    | $50               | $10                   | $60      |
| Pipeline Parallelism | $50               | $10                   | $60      |
| Warp Execution       | $50               | $10                   | $60      |
| Memory Coalescing    | $50               | $10                   | $60      |
| Chiplet Architecture | $100              | $20                   | $120     |
| Hardware Comparison  | $50               | $10                   | $60      |
| Análisis             | $0                | $0                    | $0       |
| **Total**            | **$400**          | **$80**               | **$480** |

**Recomendación:** Usar RTX 4090 (Vast.ai) para ahorro de costos, A100 solo para comparación final.

---

## 10. Resultados Esperados

Al final de los benchmarks, tendremos:

1. **Tabla de Precision Scaling**
   - Latencia real de FP16/FP8/FP4
   - Accuracy real de cada precision level
   - Decisión: ¿Vale la pena implementar?

2. **Tabla de Pipeline Parallelism**
   - Overhead real de sincronización
   - Throughput real vs serial
   - Decisión: ¿Vale la pena implementar?

3. **Tabla de Warp Execution**
   - Branch divergence real
   - Throughput real vs serial
   - Decisión: ¿Vale la pena implementar?

4. **Tabla de Memory Coalescing**
   - Cache hit rate real
   - Disk I/O reducción real
   - Decisión: ¿Vale la pena implementar?

5. **Tabla de Chiplet Architecture**
   - State sync overhead real
   - Throughput real vs 1 sidecar
   - Decisión: ¿Vale la pena implementar?

6. **Tabla de Hardware Comparison**
   - Throughput/costo de A100 vs RTX 4090
   - Decisión: ¿Qué hardware usar?

7. **Arquitectura Redefinida**
   - Basada en evidencia empírica
   - No en supuestos teóricos
   - Con ROI claro y medible

---

## 11. Próximos Pasos

**Decisión del usuario:**

1. Aprobar plan de benchmarks ($480 costo cloud)
2. Aprobar Fase 1 (Setup, $0 costo)
3. Rechazar y hacer benchmarks solo local ($0 costo)

Si apruebas, empezamos Fase 1 inmediatamente.

---

**Estado:** Plan de benchmarks listo, esperando aprobación

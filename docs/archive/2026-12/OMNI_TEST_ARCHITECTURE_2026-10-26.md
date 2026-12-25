> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# OMNI-TEST — Unified Intelligent Testing Framework

## Documento de Arquitectura y Patentes (2026-10-26)

**Innovación #3**: OMNI-TEST — Tercera Prioridad Estratégica
**Estado**: LIVE Alpha en `rust-shared-modules/src/omni_test/` y `rust-prediction-sidecar` (puerto 8087)
**Clasificación**: CONFIDENTIAL — BYEBUT TRADE SECRET & PATENT PENDING

---

## 1. Visión Ejecutiva

El ecosistema ByeBut cuenta con más de 405 archivos de pruebas distribuidos entre tests unitarios, de integración y benchmarks en Rust, TypeScript y Python. OMNI-TEST resuelve la fragmentación y lentitud de suites ejecutando exclusivamente las pruebas impactadas por modificaciones, detectando tests flaky mediante análisis de jitter y generando casos de prueba automáticos para rutas críticas.

---

## 2. Componentes del Motor (`rust-shared-modules/src/omni_test/`)

````┌────────────────────────────────────────────────────────┐
│                 OMNI-TEST Core Engine                  │
├────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────────────────┐  │
│  │  TestGenerator  │  │      ImpactPrioritizer      │  │
│  │ (AST Synthesis) │  │  (Critical/Domain Weight)   │  │
│  └─────────────────┘  └─────────────────────────────┘  │
│           │                          │                 │
│  ┌────────▼────────┐  ┌──────────────▼──────────────┐  │
│  │  FlakyDetector  │  │       ParallelRunner        │  │
│  │ (Jitter/Variance│  │ (Greedy Load-Balance & Cov) │  │
│  └─────────────────┘  └─────────────────────────────┘  │
└────────────────────────────────────────────────────────┘

```text
### 2.1 `test_generator.rs` (Síntesis Automática de Pruebas)

- Analiza declaraciones de funciones públicas en Rust (`pub fn`), TypeScript (`export function`) y Python (`def`).
- Sintetiza scaffolding de pruebas unitarias cubriendo caminos felices y condiciones de borde.

### 2.2 `impact_prioritizer.rs` (Priorización por Impacto)

- Mapea archivos modificados hacia sus suites correspondientes.
- Pondera según dominio de riesgo: `Billing` y `Crypto/Auth` (Critical), `Core/Sidecar` (High), `API` (Medium), `UI` (Low).
- Reduce hasta un 80–95% del tiempo de suite al omitir pruebas en código intacto.

### 2.3 `flaky_detector.rs` (Detección de Tests Flaky)

- Registra el historial de ejecuciones con timestamps, duraciones y resultados.
- Calcula el índice de flakiness ($S = \text{flip\_rate} \times 0.70 + \text{failure\_rate} \times 0.30$).
- Aplica cuarentena automática a pruebas con $S \ge 0.40$.

### 2.4 `parallel_runner.rs` (Planificador Concurrente y Cobertura)

- Distribuye lotes de pruebas mediante algoritmo ávido (greedy) entre workers concurrentes.
- Proyecta aceleración temporal y estimación heurística de cobertura.

---

## 3. Endpoints REST Activos

### Prediction Sidecar (Puerto 8087)

- `POST /api/v1/predictions/omni-test/evaluate`: Evalúa cambios, genera tests y planifica lotes concurrentes.
- `GET /api/v1/predictions/omni-test/flaky`: Lista pruebas inestables bajo cuarentena.

### Express Backend Proxy (Puerto 3002)

- Mapeado en `server/routes/prediction-learning.ts`:
  - `POST /api/v1/predictions/omni-test/evaluate`
  - `GET /api/v1/predictions/omni-test/flaky`

---

## 4. Reclamaciones de Patente (3 Claims)

1. **Claim 1 (Impact-Driven Multi-Language Test Filtering)**: Método para reducir el tiempo de pipeline mediante el mapeo semántico de diferencias en repositorios híbridos Rust/TypeScript hacia suites críticas.
2. **Claim 2 (Variance & Flip-Rate Flaky Test Quarantine)**: Sistema autónomo de identificación y cuarentena de pruebas con ejecuciones no deterministas sin intervención humana.
3. **Claim 3 (Syntactic Scaffold Synthesis for Safety Domains)**: Generador estático de aserciones de borde para interfaces financieras y criptográficas.
````

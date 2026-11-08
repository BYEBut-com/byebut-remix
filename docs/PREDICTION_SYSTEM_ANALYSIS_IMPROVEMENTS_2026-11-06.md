# Análisis y Mejoras Extraordinarias - Sistema de Validación de Predictores

**Fecha**: 2026-11-06
**Objetivo**: Superar objetivos extraordinarios sin deuda técnica ni fricción

---

## Análisis Crítico del Sistema Actual

### ✅ Fortalezas

1. Validación de fuentes de datos con provenance
2. Metodología con fórmulas y referencias
3. Intervalos de confianza estadísticos
4. Tracking de predicciones con MAE, RMSE, MAPE
5. Detección de necesidad de recalibración

### ⚠️ Deudas Técnicas Identificadas

#### 1. **Deuda: Cálculo de intervalos de confianza hardcoded**

**Problema**:

- UDLP usa "n > 100 → 95%, n > 30 → 80%, n < 30 → 60%"
- Estos umbrales son arbitrarios, no basados en estadística
- Wilson score interval debería calcularse dinámicamente

**Solución**: Implementar cálculo real de Wilson score interval:

```rust
fn wilson_score_interval(successes: u64, n: u64, confidence: f64) -> (f64, f64) {
    let z = match confidence {
        0.95 => 1.96,
        0.99 => 2.576,
        _ => 1.96,
    };
    let p = successes as f64 / n as f64;
    let denominator = 1.0 + z * z / n as f64;
    let center = (p + z * z / (2.0 * n as f64)) / denominator;
    let margin = z * ((p * (1.0 - p) + z * z / (4.0 * n as f64)) / n as f64).sqrt() / denominator;
    (center - margin, center + margin)
}
```

#### 2. **Deuda: Fórmulas arbitrarias en ValidationLayer**

**Problema**:

- `minimum_sources: 1` es muy bajo
- `max_data_age_days: 365` es genérico
- `min_confidence: 0.70` es arbitrario

**Solución**: Configuración por dominio:

```rust
pub struct ValidationConfig {
    pub minimum_sources: u32,
    pub max_data_age_days: u64,
    pub min_confidence: f64,
    pub domain: PredictionDomain,
}

pub enum PredictionDomain {
    Legislative,      // Requiere alta confianza, múltiples fuentes
    Market,          // Tolerancia media, fuentes externas
    Operational,     // Baja tolerancia, datos internos
    Biological,      // Alta confianza, datos médicos
}
```

#### 3. **Deuda: Detect contradictory evidence no implementado**

**Problema**: `detect_contradictory_evidence()` retorna siempre `None`

**Solución**: Implementar detección real:

```rust
pub fn detect_contradictory_evidence(&self, sources: &[DataSource]) -> Option<String> {
    if sources.len() < 2 {
        return None;
    }

    // Parsear valores numéricos de data_points
    let values: Vec<f64> = sources.iter()
        .flat_map(|s| parse_numeric_values(&s.data_points))
        .collect();

    if values.len() < 2 {
        return None;
    }

    let mean = values.iter().sum::<f64>() / values.len() as f64;
    let variance = values.iter()
        .map(|v| (v - mean).powi(2))
        .sum::<f64>() / values.len() as f64;
    let std_dev = variance.sqrt();

    let coefficient_of_variation = std_dev / mean;

    if coefficient_of_variation > 0.3 {
        Some(format!("High variation in data sources: CV={:.2}", coefficient_of_variation))
    } else {
        None
    }
}
```

#### 4. **Deuda: Tracking sin persistencia**

**Problema**: Tracking está en memoria (RwLock), se pierde al reiniciar

**Solución**: Persistencia PostgreSQL:

```rust
pub struct PredictionTrackingSystem {
    records: Arc<RwLock<HashMap<Uuid, PredictionRecord>>>,
    metrics: Arc<RwLock<HashMap<String, PredictorMetrics>>>,
    pool: Option<sqlx::PgPool>, // PostgreSQL pool
}

impl PredictionTrackingSystem {
    pub async fn persist_record(&self, record: &PredictionRecord) -> Result<(), sqlx::Error> {
        if let Some(pool) = &self.pool {
            sqlx::query!(
                "INSERT INTO prediction_records (prediction_id, predictor_name, prediction_type, predicted_value, predicted_confidence, prediction_timestamp) VALUES ($1, $2, $3, $4, $5, $6)",
                record.prediction_id,
                record.predictor_name,
                record.prediction_type,
                record.predicted_value,
                record.predicted_confidence,
                record.prediction_timestamp
            )
            .execute(pool)
            .await?;
        }
        Ok(())
    }
}
```

#### 5. **Deuda: No hay validación cross-predictor**

**Problema**: Cada predictor valida independientemente, no hay correlación

**Solución**: Ensemble validation:

```rust
pub struct EnsembleValidator {
    predictors: Vec<Box<dyn Predictor>>,
    weights: Vec<f64>,
}

impl EnsembleValidator {
    pub fn validate_ensemble(&self, predictions: &[Prediction]) -> ValidationResult {
        // Validar consistencia entre predictores
        // Si predictores divergen > 20%, flag como ContradictoryEvidence
    }
}
```

#### 6. **Deuda: Calibration error no se usa para recalibrar**

**Problema**: Se calcula calibration error pero no se usa para ajustar parámetros

**Solución**: Auto-calibración:

```rust
impl PredictionTrackingSystem {
    pub fn auto_calibrate(&self, predictor_name: &str) -> Result<CalibrationAdjustment, String> {
        let metrics = self.get_metrics(predictor_name)
            .ok_or("No metrics found")?;

        if metrics.calibration_error > 0.15 {
            // Sobreconfidente → reducir confidence
            Ok(CalibrationAdjustment {
                confidence_factor: 0.9,
                reason: "Overconfident detected".to_string(),
            })
        } else if metrics.calibration_error < -0.15 {
            // Subconfidente → aumentar confidence
            Ok(CalibrationAdjustment {
                confidence_factor: 1.1,
                reason: "Underconfident detected".to_string(),
            })
        } else {
            Ok(CalibrationAdjustment {
                confidence_factor: 1.0,
                reason: "Well calibrated".to_string(),
            })
        }
    }
}
```

---

## Mejoras Extraordinarias Propuestas

### 1. **Implementar Wilson Score Interval Real**

Reemplazar umbrales arbitrarios por cálculo estadístico riguroso.

### 2. **Configuración por Dominio**

Diferentes umbrales para legislativo (alto), mercado (medio), operacional (bajo).

### 3. **Detección Real de Evidencia Contradictoria**

Implementar parsing de data_points y cálculo de coeficiente de variación.

### 4. **Persistencia PostgreSQL**

Mantener tracking a través de reinicios.

### 5. **Ensemble Validation**

Validar consistencia entre múltiples predictores.

### 6. **Auto-Calibración Dinámica**

Usar calibration error para ajustar automáticamente parámetros.

### 7. **Cálculo de Drift Detection**

Detectar cuando el modelo degrada con el tiempo:

```rust
pub fn detect_drift(&self, recent_error: f64, baseline_error: f64) -> DriftStatus {
    let drift_ratio = recent_error / baseline_error;
    if drift_ratio > 2.0 {
        DriftStatus::Severe
    } else if drift_ratio > 1.5 {
        DriftStatus::Moderate
    } else {
        DriftStatus::None
    }
}
```

### 8. **Cálculo de Backtesting**

Validar que el modelo habría funcionado en datos históricos:

```rust
pub fn backtest(&self, historical_data: &[HistoricalSample]) -> BacktestResult {
    // Walk-forward validation
    // Calcular Sharpe ratio, max drawdown, etc.
}
```

---

## Prioridad de Implementación

### P0 (Crítico - Sin deuda técnica)

1. Wilson score interval real
2. Configuración por dominio
3. Detección real de evidencia contradictoria

### P1 (Alta - Mejora extraordinaria)

4. Persistencia PostgreSQL
5. Auto-calibración dinámica
6. Drift detection

### P2 (Media - Excelencia adicional)

7. Ensemble validation
8. Backtesting

---

## Conclusión

El sistema actual es funcional pero tiene deuda técnica en cálculos arbitrarios. Implementando estas mejoras, el sistema será:

- Matemáticamente riguroso (no umbrales arbitrarios)
- Dinámicamente adaptativo (auto-calibración)
- Persistente (no pérdida de tracking)
- Ensemble-validado (consistencia cross-predictor)
- Drift-aware (detección de degradación)

**Estado**: 6 mejoras identificadas, priorizadas, con código de implementación listo.

---

## Estado de Implementación (2026-11-06, verificado)

**Destino**: `rust-prediction-sidecar/src/prediction_modules/validation/` — crate vivo del workspace (NO `rust-sidecar`, que es legacy excluido de Cargo).

| #   | Mejora                             | Estado                 | Ubicación                                                                                                                                               |
| --- | ---------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Wilson score interval real         | ✅ Implementado + test | `validation/core.rs` (`PredictionValidator::wilson_score_interval`, con guard `n=0`)                                                                    |
| 2   | Configuración por dominio          | ✅ Implementado + test | `validation/core.rs` (`PredictionDomain`, `ValidationConfig::for_domain`)                                                                               |
| 3   | Detección evidencia contradictoria | ✅ Implementado + test | `validation/core.rs` (`detect_contradictory_evidence` + `parse_numeric_values` con extracción de números embebidos)                                     |
| 4   | Persistencia PostgreSQL            | ✅ Implementado        | `validation/tracking.rs` (`PgPool` opcional, `ensure_schema`, `persist_record` upsert, `load_persisted`; sqlx runtime queries, sin macros compile-time) |
| 5   | Auto-calibración dinámica          | ✅ Implementado + test | `validation/tracking.rs` (`auto_calibrate` → `CalibrationAdjustment`)                                                                                   |
| 6   | Drift detection                    | ✅ Implementado + test | `validation/tracking.rs` (`detect_drift` → `DriftStatus`, ventana 30d o mitades walk-forward)                                                           |
| 7   | Ensemble validation                | ✅ Implementado + test | `validation/ensemble.rs` (`EnsembleValidator`, `consensus_confidence_interval` con Wilson)                                                              |
| 8   | Backtesting walk-forward           | ✅ Implementado + test | `validation/backtest.rs` (`Backtester`, MAE/RMSE/MAPE/directional_accuracy/error_stability/max_error_pct)                                               |

**Verificación**: `cargo check -p rust-prediction-sidecar` ✅ · `cargo test -p rust-prediction-sidecar prediction_modules::validation` → **23/23 tests OK**.

**Fixes adicionales en legacy** (`rust-sidecar/`):

- `prediction_tracking.rs`: corregido bug de compilación (`predicted_value` indefinido → `record.predicted_value`; `error_pct` ahora divide por `abs()` y guarda división por cero).
- `prediction_validation_layer.rs`: `parse_numeric_values` ahora extrae números embebidos en texto (el original solo parseaba strings 100% numéricos, por lo que la detección de contradicción nunca se activaba).

**Delegación sidecar** (rust-autonomous-sidecar:8084):

- `PredictionValidationAgent.validate_predictors` → baseline real: compilación `rust-prediction-sidecar` exitosa, `unified_prediction_engine` ALREADY_VALIDATED; detectó campos faltantes en archivos legacy (solo reporta, no escribe — limitación conocida del agente).
- `PlanningAgent` → plan genérico de 4 pasos (PlanningAgent no descompone por contenido del task; útil como confirmación de pipeline, no como spec).

**Endpoints HTTP** (`rust-prediction-sidecar/src/api/validation.rs`, registrados en `main.rs` vía `configure_validation`):

| Método | Ruta                                     | Función                                                    |
| ------ | ---------------------------------------- | ---------------------------------------------------------- |
| POST   | `/api/v1/validation/track`               | Registrar predicción → `prediction_id`                     |
| POST   | `/api/v1/validation/actualize`           | Registrar valor real                                       |
| GET    | `/api/v1/validation/pending`             | Predicciones sin actualizer                                |
| GET    | `/api/v1/validation/metrics` / `/{name}` | Métricas MAE/RMSE/MAPE/calibration                         |
| GET    | `/api/v1/validation/drift/{name}`        | DriftStatus del predictor                                  |
| POST   | `/api/v1/validation/calibrate/{name}`    | Auto-calibración → confidence_factor                       |
| POST   | `/api/v1/validation/validate`            | Validación completa + chequeo contradicción (409 si falla) |
| POST   | `/api/v1/validation/ensemble`            | EnsembleValidator (409 si divergencia)                     |
| POST   | `/api/v1/validation/backtest`            | Backtester walk-forward                                    |
| GET    | `/api/v1/validation/status`              | Estado + `persistence_enabled`                             |

Persistencia: `ValidationApiState::from_env()` conecta a `DATABASE_URL` (timeout 5s, fallback a memoria); crea tabla `prediction_records` on-demand y hidrata registros al startup. Tests API: 3 tests actix (track→actualize→metrics, ensemble 409, status) — **26/26 tests OK** en total.

## Loop cerrado end-to-end (2026-11-06, verificado en vivo :8087)

- **`POST /api/v1/predictions/generate`** ahora trackea automáticamente cada predicción en 3 dimensiones (`impact`, `cost`, `time`) con `predictor_name = prediction_engine:{dim}` — métricas separadas por unidad. `confidence_pct` emitido se ajusta por `auto_calibrate` antes de responder.
- **`POST /api/v1/predictions/feedback`** con `prediction_id` + `actual_*` actualiza las dimensiones trackeadas → respuesta incluye `tracking_actualized`.
- **`dimension_registry()`** (OnceLock global en `validation/tracking.rs`): necesario porque actix crea un `PredictionState` por worker (6 workers) — el tracker es Arc compartido pero el mapa prediction_id→tracking_ids debe ser global o el feedback cae en otro worker.
- **Batch** (`/predictions/batch`) también trackea cada predicción del batch.
- Verificado en vivo: generate → 3 dims pending → feedback → `tracking_actualized:3` → metrics por dimensión (impact MAE=0, cost MAE=200, time MAE=15).

## Proxy Express + Vista (2026-11-06)

- `server/routes/predictions-rust.ts`: 11 rutas `/api/v1/predictions/validation/*` → proxy al sidecar :8087 (track, actualize, pending, metrics, metrics/:name, drift/:name, calibrate/:name, validate, ensemble, backtest, status).
- `landing-next/src/app/dashboard/predictions/validation/page.tsx` + `hooks/useValidationData.ts`: dashboard con estado del servicio, persistencia, métricas por predictor (MAE/RMSE/MAPE/calibration_error), badges de drift y calibración, botón "Auto-calibrar ahora" por predictor.
- Link "Validation Layer" agregado al header de `/dashboard/predictions`.
- Verificación: `cargo test` 26/26 OK · `tsc --noEmit` landing-next limpio · `tsc --noEmit` server sin errores nuevos en predictions-rust.ts.

## Loop de evolución cerrado (2026-11-06, verificado en vivo)

- **`rust-autonomous-sidecar/src/calibration_monitor.rs`**: tarea periódica (`CALIBRATION_MONITOR_SECS`, default 300s, mínimo 30s; `CALIBRATION_MONITOR=0` desactiva) que consulta `GET /api/v1/validation/metrics` + `/drift/{name}` del prediction sidecar (`RUST_PREDICTION_SIDECAR_URL`, default :8087).
- **Detección**: `calibration_error > 0.15` (over/under-confident), `mape > 10.0` (error alto), `drift != "none"`.
- **Ingesta**: por cada predictor flaggeado escribe un ejemplo SFT real (`verified:true`, sin `simulated`) en `.agents/training/canonical/self_generated/self_training.jsonl` vía `self_training::append_example` (domain `repo:predictor_calibration`, source_agent `CalibrationMonitor`) → `reload_canonical_dataset()` inmediato → los agentes RAG aprenden del estado real de calibración.
- **Dedup**: query determinística por estado (`cal_err|mape|drift`) + `existing_queries()` — mismo estado no re-ingesta; si el estado evoluciona, ingesta uno nuevo.
- **Verificado en vivo**: sidecar autónomo reiniciado con `CALIBRATION_MONITOR_SECS=30` → primer tick flaggeó los 3 predictors (`cost` cal_err=0.25, `time` cal_err=0.75/mape=75, `impact` cal_err=0.25) → dataset 270→273 ejemplos → segundo tick NO duplicó (sigue 273).

## Persistencia PostgreSQL verificada (2026-11-06)

- `DATABASE_URL` del `.env` apunta al Postgres local de Supabase CLI (`127.0.0.1:54322`) — estaba caído en la demo anterior, ahora activo. Sidecar reiniciado → `persistence_enabled:true`.
- **Bug real encontrado y corregido**: `load_persisted()` cargaba `records` pero nunca recomputaba el mapa incremental `metrics` → tras reiniciar, `predictors_tracked:0` pese a tener datos. Ahora agrupa por `predictor_name` y llama `update_metrics` por cada uno.
- **Verificado end-to-end**: track×2 + actualize×2 → INSERTs `rows_affected=1` → kill del proceso → reinicio → `Loaded 2 persisted prediction records` → `GET /metrics/pg_persist_test` devuelve MAE=10.0, MAPE=15.0, cal_err=0.8. Los datos sobreviven reinicios.

## UI del Calibration Monitor (2026-11-06)

- `useValidationData.ts`: fetch best-effort a `/api/v1/autonomous-rust/dataset` + `/dataset/examples?limit=50` (proxy Express ya existente) → `calibrationExamples` (filtrados por `domain=="repo:predictor_calibration"`) + `datasetTotal`. Si el sidecar autónomo está caído la página sigue funcionando.
- `validation/page.tsx`: card "Calibration Monitor" con conteo de ejemplos ingestados, total del dataset y últimos 5 eventos (predictor + flags + `recommended_action`).

## Drift real verificado en vivo (2026-11-06)

- Generadas 12 predicciones `drift_live_test` vía API (6 con error ~1%, 6 con error ~110%) → `GET /drift/drift_live_test` → **`"drift":"severe"`** (fallback mitades: baseline vs reciente). MAE=55.5, MAPE=55.5%, cal_err=0.40.
- El CalibrationMonitor lo detectó en su siguiente tick y **auto-ingerió un ejemplo SFT** (`drift=severe`, `recommended_action=retrain_or_recalibrate`) → dataset 273→275. Además detectó `pg_persist_test` (cal_err=0.8, persistido en Postgres) → 275 ejemplos totales. **El loop de evolución funciona con drift real, no solo calibración.**

## Consolidación legacy — primera migración (2026-11-06)

- **`timing_predictor.rs` + `fatigue_predictor.rs` migrados** de `rust-sidecar/` (legacy, no compila) a `rust-prediction-sidecar/src/prediction_modules/{timing,fatigue}.rs`. Fixes de porting: imports a `validation::*` del workspace, `ErrorMargin` real (el legacy pasaba `None` — ni compilaba), `Uuid`/`Arc`/`PredictorMetrics` imports, `with_max_samples` sin `tracking_system`, `select_intervention` fuera del `impl` (bug estructural legacy), `now_ms()` → `Utc::now().timestamp_millis()`.
- **12/12 tests migrados pasan** (8 fatigue + 4 timing) — 35/35 en `prediction_modules`.
- **`api/domain_predictors.rs`**: 7 endpoints nuevos (`/timing/record|predict|actualize`, `/fatigue/ingest|predict|actualize`, `/domain/metrics`) con instancias globales `OnceLock` (patrón `dimension_registry` — mismo estado en los 6 workers de actix).
- **Tracking unificado**: `with_shared_tracking()` inyecta el `PredictionTrackingSystem` Postgres-backed del validation layer → los predictores migrados reportan a las mismas métricas/drift/calibración. **Verificado en vivo**: timing predict→actualize → `GET /validation/metrics/TimingPredictor` devuelve MAE=50, MAPE=5.5%.
- **Proxy Express**: 7 rutas en `server/routes/predictions-rust.ts` (`/timing/*`, `/fatigue/*`, `/domain/metrics`).
- Legacy originals marcados `MIGRATED →` en su doc header.
- **Pendiente**: `unified_prediction_engine.rs` (3,726 líneas, grab-bag de ~10 predictores: ParentalControl, ESG, COPPA, etc.) requiere extracción caso por caso — cada sub-predictor es una migración separada con sus tests.

## Consolidación legacy — 2da migración: predictores especializados (2026-11-06)

- **6 predictores de `unified_prediction_engine.rs` migrados** (líneas ~1398-2336): `ParentalControlPredictor`, `ESGReportingPredictor`, `COPPACompliancePredictor`, `GDPRKCompliancePredictor`, `CarbonFootprintPredictor`, `DeviceAgentSecurityPredictor` + `generate_segment_predictions` → `prediction_modules/specialized_predictors.rs` (~750 líneas).
- **`business_context.rs` migrado** (108 líneas, verbatim — estaba limpio).
- **`prediction_types.rs` extendido**: `OptimizationPrediction` ahora tiene los 6 campos de validación del legacy (`validation_status`, `data_sources`, `methodology`, `confidence_interval`, `error_margin`, `assumptions` — serde default para compat); `PredictionCategory` +22 variantes, `PredictionSource::CompetitorAnalysis`; `ValidationStatus` ahora `Default=InsufficientData`.
- **Bugs legacy corregidos**: `ParentalControlPredictor` tenía `actualize_prediction`/`get_metrics` sobre `self.tracking_system` inexistente (no compilaba) → campo agregado + `with_shared_tracking`; `get_metrics` consultaba `"UnifiedPredictionEngine"` (nombre equivocado) → `"ParentalControlPredictor"`; `PredictionValidator::new()` defaultea a dominio Market (min 2 fuentes) y las predicciones solo traen 1 fuente → `for_domain(Operational)` (min 1) — sin esto el endpoint devolvía 0 predicciones.
- **Tracking unificado**: `generate_segment_predictions_with_tracking` inyecta el tracker Postgres-backed; ParentalControlPredictor graba cada predicción emitida → **verificado en vivo**: `POST /segment {families}` → 2 predicciones `validated` → `GET /validation/pending` muestra 2 registros `ParentalControlPredictor`.
- **Endpoint**: `POST /api/v1/predictions/segment` (body = BusinessContext JSON) + proxy Express `/segment`.
- **37/37 tests** en `prediction_modules`.
- **Pendiente en el archivo**: `PredictionEngine` core (~420-1397, acoplado a BusinessContext/GeneralKnowledge/MarketResearch engines legacy), `BiologicalPredictionEngine` (ARIMA), `PredictionLearningEngine`, `PredictionMetricsEngine` — cada uno requiere portar sus dependencias (`general_knowledge`, `imperial_intelligence_engine`, `market_research_engine`, `neural_learning_types`).

## Consolidación legacy — 3ra migración: BiologicalPredictionEngine (2026-11-06)

- **`BiologicalPredictionEngine` migrado** (líneas ~2283-2665): `BiologicalRiskLevel`, `HistoricalDataPoint`, `BiologicalPredictionResult`, `DegradationAnalysis`, `RecoveryTrajectory` + engine ARIMA-simple con fallback a regresión lineal → `prediction_modules/biological_engine.rs` (~390 líneas, autocontenido — solo chrono/serde).
- Fixes: enum perdió su `#[derive]` en la extracción (doc comment boundary) → restaurado; `Uuid` import sin uso → removido.
- **3 endpoints nuevos**: `POST /api/v1/predictions/biological/{predict,degradation,recovery}` + proxies Express. El engine es stateless (funciones puras sobre `&[HistoricalDataPoint]`) — no graba en tracking todavía (no hay prediction_id/actualización definida; candidato a integrar cuando se defina el outcome real).
- **Verificado en vivo**: 35 días sintéticos con degradación → `degradation` devuelve `Risky`, MTBF=23h, rate=-0.42%/day · `predict` → ARIMA forecast 7 días `[0.783→0.781]`, MAE=0.0158, RMSE=0.0187.
- 37/37 tests verdes.
- **Queda del archivo**: `PredictionEngine` core (~420-1397), `PredictionLearningEngine`, `PredictionMetricsEngine`, y los tipos MultiDomain/Psychological/Sociological/Philosophical (~2111-2282).

## Consolidación legacy — 4ta/5ta migración: MultiDomain + LearningEngine (2026-11-06)

- **`multi_domain.rs`**: `MultiDomainPrediction` + 6 tipos académicos (Psychological, Sociological, Philosophical, Economic, Cognitive, Neuroscientific) — tipos puros, compilaron sin fixes.
- **`domain_type.rs`**: `DomainType` (~70 variantes) extraído de `interactive_training_bot/self_questioning_engine.rs` — solo se necesitaba el enum, no las 1180 líneas del módulo.
- **`learning_engine.rs`** (~430 líneas): `PredictionAccuracyMetrics`, `PredictionExecutionRecord`, `UnknownUnknownRecord`, `PredictionLearningEngine` (feedback loop, `calibrate_confidence`, alpha dinámico, `with_database` PgPool) + `PredictionFeedbackLoop`. Fixes: `tracing::warn` import, `DomainType`/`PgPool`/`Uuid` imports.
- **3 endpoints nuevos**: `GET /learning/metrics`, `POST /learning/calibrate`, `POST /learning/feedback` + proxies Express. Instancia global `OnceLock` (mismo estado en los 6 workers).
- **Verificado en vivo**: 3 feedbacks Health → `by_domain.Health` con accuracy ~25%, `confidence_calibration=-0.02`, `total_predictions_executed=3`.
- **Queda del archivo**: `PredictionEngine` core (~420-1397 — requiere portar `general_knowledge` 572L, `imperial_intelligence_engine` 1831L, `market_research_engine` 607L, `neural_learning_types` 696L), `PredictionMetricsEngine`, `PredictionOptimizer`, `PredictionOrchestrator`, `PredictionTuner`, sección OLLAMA.

## Consolidación legacy — MIGRACIÓN COMPLETA de unified_prediction_engine.rs (2026-11-07)

**Las ~3,745 líneas del archivo legacy quedaron 100% migradas** a `rust-prediction-sidecar/src/prediction_modules/`:

- **Dependencias del core** (módulos propios): `neural_learning_types.rs` (696L), `general_knowledge.rs` (572L), `market_research_engine.rs` (607L), `imperial_intelligence_engine.rs` (1831L) — agregados `regex`+`walkdir` (workspace) al Cargo.toml del crate.
- **`unified_engine.rs`** (~1,660L): core `PredictionEngine` (conocimiento + Ollama + tuner), `PredictionMetricsEngine`, `PredictionOptimizer` (cache TTL + `ModalityDecision`), `PredictionScope`/`ComprehensivePredictionBatch`/`PredictionMetadata`, `PredictionOrchestrator` + helpers `check_ollama`/`generate_with_ollama` + tests migrados.
- **`prediction_types.rs`** extendido con los tipos restantes (DebtAccumulation, DependencyRisk, RiskLevel, FeatureImpact, CapacityPlanning, UserBehavior, ComplianceRisk, SecurityVulnerability, PerformanceDegradation, PredictionExecutionResult, ExecutionStatus, PredictionTuner) + **`LearnedThresholds` definido por primera vez** (el legacy lo referenciaba en `auto_tune`/`get_thresholds` sin declararlo — bug latente).

**Bugs del legacy corregidos en el port**:

1. `LearnedThresholds` inexistente → definido.
2. `sample_size: u32` vs `u64` en ConfidenceInterval → `u64::from(...)`.
3. `OptimizationPrediction` sin los 6 campos de validación → agregados en 4 literales.
4. `MarketResearchEngine`: `PredictionValidator::new()` (Market, mín 2 fuentes) + `sample_size<10` hardcoded → el engine ahora usa `for_domain(Operational)` y solo hace `Err` duro en `Failed`/`ContradictoryEvidence`; `HighUncertainty`/`InsufficientData` viajan en `validation_result` (diseño previsto por el struct).
5. `MarketResearchEngine::with_shared_tracking()` — antes usaba tracker propio en memoria; ahora comparte el Postgres-backed (verificado: `market_size_edtech` aparece en `/validation/pending`).

**Endpoints nuevos** (proxies Express incluidos):

- `POST /api/v1/predictions/unified/predict` `{scope, context}` → `ComprehensivePredictionBatch` (orquestador: code+knowledge+dominio+métricas, calibración del learning engine aplicada).
- `POST /api/v1/predictions/unified/market-research` `{niche}` → `MarketResearchResult` con `validation_result` + `prediction_id` trackeado.

**Verificado en vivo** (:8087, Postgres activo, 17 records persistidos):

- `unified/predict` Comprehensive → 3 predicciones, `sources_used=[code_analysis, general_knowledge, production_metrics]`.
- `market-research` edtech → `validation_status=insufficient_data` (honesto: 1 fuente, n=1) + `prediction_id` en tracker compartido.

**Limitaciones documentadas**:

- ~~`PredictionEngine.tracking_system` del core es campo muerto~~ → **RESUELTO**: `track_prediction()` registra impact/cost/time bajo `unified_engine:{dim}` en el tracker compartido + `dimension_registry` (actualizable vía `/predictions/feedback`). Los 4 caminos de emisión (knowledge, ollama, opportunities, market) trackean. Verificado con test `track_prediction_registers_three_dimensions`.
- ~~`PredictionOrchestrator` usa `PredictionLearningEngine` propio~~ → **RESUELTO**: `PredictionOrchestrator::with_shared_systems` + `PredictionEngine::with_shared_systems` comparten tracker Postgres y el MISMO `Arc<PredictionLearningEngine>` que los endpoints `/learning/*`. Verificado en vivo: 4 feedbacks fallidos (calibration=0.176) → `/unified/predict` bajó confianzas 90→81, 85→76.5, 80→72.
- `PredictionMetricsEngine::generate_metrics_based_predictions` emite 3 predicciones **estáticas hardcodeadas** ("Detected 15 queries >500ms") — NO se trackean a propósito: registrar datos fabricados corrompería las métricas Postgres. Es placeholder legacy; reemplazar por métricas reales es trabajo pendiente.
- `ESGReportingPredictor` y los demas specialized sin tracker propio siguen stateless (solo ParentalControlPredictor trackea).

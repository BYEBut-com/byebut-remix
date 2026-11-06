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

| # | Mejora | Estado | Ubicación |
|---|--------|--------|-----------|
| 1 | Wilson score interval real | ✅ Implementado + test | `validation/core.rs` (`PredictionValidator::wilson_score_interval`, con guard `n=0`) |
| 2 | Configuración por dominio | ✅ Implementado + test | `validation/core.rs` (`PredictionDomain`, `ValidationConfig::for_domain`) |
| 3 | Detección evidencia contradictoria | ✅ Implementado + test | `validation/core.rs` (`detect_contradictory_evidence` + `parse_numeric_values` con extracción de números embebidos) |
| 4 | Persistencia PostgreSQL | ✅ Implementado | `validation/tracking.rs` (`PgPool` opcional, `ensure_schema`, `persist_record` upsert, `load_persisted`; sqlx runtime queries, sin macros compile-time) |
| 5 | Auto-calibración dinámica | ✅ Implementado + test | `validation/tracking.rs` (`auto_calibrate` → `CalibrationAdjustment`) |
| 6 | Drift detection | ✅ Implementado + test | `validation/tracking.rs` (`detect_drift` → `DriftStatus`, ventana 30d o mitades walk-forward) |
| 7 | Ensemble validation | ✅ Implementado + test | `validation/ensemble.rs` (`EnsembleValidator`, `consensus_confidence_interval` con Wilson) |
| 8 | Backtesting walk-forward | ✅ Implementado + test | `validation/backtest.rs` (`Backtester`, MAE/RMSE/MAPE/directional_accuracy/error_stability/max_error_pct) |

**Verificación**: `cargo check -p rust-prediction-sidecar` ✅ · `cargo test -p rust-prediction-sidecar prediction_modules::validation` → **23/23 tests OK**.

**Fixes adicionales en legacy** (`rust-sidecar/`):
- `prediction_tracking.rs`: corregido bug de compilación (`predicted_value` indefinido → `record.predicted_value`; `error_pct` ahora divide por `abs()` y guarda división por cero).
- `prediction_validation_layer.rs`: `parse_numeric_values` ahora extrae números embebidos en texto (el original solo parseaba strings 100% numéricos, por lo que la detección de contradicción nunca se activaba).

**Delegación sidecar** (rust-autonomous-sidecar:8084):
- `PredictionValidationAgent.validate_predictors` → baseline real: compilación `rust-prediction-sidecar` exitosa, `unified_prediction_engine` ALREADY_VALIDATED; detectó campos faltantes en archivos legacy (solo reporta, no escribe — limitación conocida del agente).
- `PlanningAgent` → plan genérico de 4 pasos (PlanningAgent no descompone por contenido del task; útil como confirmación de pipeline, no como spec).

**Endpoints HTTP** (`rust-prediction-sidecar/src/api/validation.rs`, registrados en `main.rs` vía `configure_validation`):

| Método | Ruta | Función |
|--------|------|---------|
| POST | `/api/v1/validation/track` | Registrar predicción → `prediction_id` |
| POST | `/api/v1/validation/actualize` | Registrar valor real |
| GET | `/api/v1/validation/pending` | Predicciones sin actualizer |
| GET | `/api/v1/validation/metrics` / `/{name}` | Métricas MAE/RMSE/MAPE/calibration |
| GET | `/api/v1/validation/drift/{name}` | DriftStatus del predictor |
| POST | `/api/v1/validation/calibrate/{name}` | Auto-calibración → confidence_factor |
| POST | `/api/v1/validation/validate` | Validación completa + chequeo contradicción (409 si falla) |
| POST | `/api/v1/validation/ensemble` | EnsembleValidator (409 si divergencia) |
| POST | `/api/v1/validation/backtest` | Backtester walk-forward |
| GET | `/api/v1/validation/status` | Estado + `persistence_enabled` |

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

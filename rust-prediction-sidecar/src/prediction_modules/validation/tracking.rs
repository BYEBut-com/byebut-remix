//! Prediction Tracking System - Sistema de Tracking de Predicciones
//!
//! Port del módulo legacy `rust-sidecar/src/modules/prediction_tracking.rs`
//! al crate vivo `rust-prediction-sidecar`, extendido con:
//! - Persistencia opcional en PostgreSQL (sqlx, runtime queries — sin macros
//!   compile-time para no requerir DATABASE_URL en build)
//! - Auto-calibración dinámica basada en calibration_error
//! - Drift detection (degradación del modelo en el tiempo)

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Cap de registros en memoria: al superarlo se purga por cantidad
/// (quedan los más recientes). Evita el crecimiento ilimitado que
/// degradaba update_metrics/get_pending_actualizations a O(N) por request.
const MAX_RECORDS: usize = 10_000;
/// Registros con más de 180 días se eliminan (aportar drift/metrics ya no
/// tiene sentido; la persistencia histórica vive en Postgres si está on).
const RECORD_TTL_DAYS: i64 = 180;
/// Predicciones sin actualize por más de 30 días se descartan: en la
/// práctica nunca se reporta el valor real y solo inflan `pending`.
const PENDING_TTL_DAYS: i64 = 30;
/// La limpieza corre cada N inserts de record_prediction (amortizada:
/// retain es O(N) pero solo 1 de cada 256 writes la dispara).
const CLEANUP_EVERY_N_RECORDS: usize = 256;

/// Registro de predicción individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionRecord {
    pub prediction_id: Uuid,
    pub predictor_name: String,
    pub prediction_type: String,
    pub predicted_value: f64,
    pub predicted_confidence: f64,
    pub prediction_timestamp: DateTime<Utc>,
    pub actual_value: Option<f64>,
    pub actual_timestamp: Option<DateTime<Utc>>,
    pub error: Option<f64>,
    pub error_pct: Option<f64>,
    pub is_calibrated: bool,
}

/// Métricas de error por predictor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictorMetrics {
    pub predictor_name: String,
    pub total_predictions: u64,
    pub total_actualized: u64,
    pub mae: f64,
    pub rmse: f64,
    pub mape: f64,
    pub calibration_error: f64,
    pub last_updated: DateTime<Utc>,
}

/// Ajuste de calibración producido por auto_calibrate
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalibrationAdjustment {
    /// Factor multiplicativo a aplicar a la confianza emitida (0.9 = reducir 10%)
    pub confidence_factor: f64,
    pub reason: String,
}

/// Estado de drift de un predictor
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DriftStatus {
    None,
    Moderate,
    Severe,
}

/// Sistema de tracking de predicciones
pub struct PredictionTrackingSystem {
    records: Arc<RwLock<HashMap<Uuid, PredictionRecord>>>,
    metrics: Arc<RwLock<HashMap<String, PredictorMetrics>>>,
    recalibration_threshold: f64,
    pool: Option<PgPool>,
    cleanup_counter: Arc<AtomicUsize>,
}

impl PredictionTrackingSystem {
    pub fn new() -> Self {
        // Umbral de recalibración como hiperparámetro (mismo env var que
        // rust-sidecar para comportamiento consistente entre sidecars).
        let recalibration_threshold = std::env::var("BYEBUT_RECALIBRATION_THRESHOLD")
            .ok()
            .and_then(|v| v.trim().parse::<f64>().ok())
            .filter(|v| *v > 0.0 && *v <= 1.0)
            .unwrap_or(0.10);
        Self {
            records: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(HashMap::new())),
            recalibration_threshold,
            pool: None,
            cleanup_counter: Arc::new(AtomicUsize::new(0)),
        }
    }

    /// Crear con pool PostgreSQL opcional para persistencia cross-restart.
    /// La tabla se crea on-demand con `ensure_schema`.
    pub fn with_pool(pool: PgPool) -> Self {
        Self {
            pool: Some(pool),
            ..Self::new()
        }
    }

    /// Crear la tabla de persistencia si no existe. Idempotente.
    pub async fn ensure_schema(&self) -> Result<(), sqlx::Error> {
        let Some(pool) = &self.pool else {
            return Ok(());
        };
        sqlx::query(
            r#"CREATE TABLE IF NOT EXISTS prediction_records (
                prediction_id UUID PRIMARY KEY,
                predictor_name TEXT NOT NULL,
                prediction_type TEXT NOT NULL,
                predicted_value DOUBLE PRECISION NOT NULL,
                predicted_confidence DOUBLE PRECISION NOT NULL,
                prediction_timestamp TIMESTAMPTZ NOT NULL,
                actual_value DOUBLE PRECISION,
                actual_timestamp TIMESTAMPTZ,
                error DOUBLE PRECISION,
                error_pct DOUBLE PRECISION,
                is_calibrated BOOLEAN NOT NULL DEFAULT FALSE
            )"#,
        )
        .execute(pool)
        .await?;
        Ok(())
    }

    /// Cargar registros persistidos desde PostgreSQL a memoria.
    pub async fn load_persisted(&self) -> Result<usize, sqlx::Error> {
        let Some(pool) = &self.pool else {
            return Ok(0);
        };
        let rows = sqlx::query_as::<_, PersistedRow>(
            r#"SELECT prediction_id, predictor_name, prediction_type,
                      predicted_value, predicted_confidence, prediction_timestamp,
                      actual_value, actual_timestamp, error, error_pct, is_calibrated
               FROM prediction_records"#,
        )
        .fetch_all(pool)
        .await?;

        let mut records = self.records.write().unwrap_or_else(|e| e.into_inner());
        let mut loaded = 0usize;
        let mut predictor_names = std::collections::HashSet::new();
        for row in rows {
            let record = PredictionRecord {
                prediction_id: row.prediction_id,
                predictor_name: row.predictor_name.clone(),
                prediction_type: row.prediction_type,
                predicted_value: row.predicted_value,
                predicted_confidence: row.predicted_confidence,
                prediction_timestamp: row.prediction_timestamp,
                actual_value: row.actual_value,
                actual_timestamp: row.actual_timestamp,
                error: row.error,
                error_pct: row.error_pct,
                is_calibrated: row.is_calibrated,
            };
            predictor_names.insert(row.predictor_name);
            records.insert(record.prediction_id, record);
            loaded += 1;
        }
        drop(records);

        // Los métricas viven en un mapa incremental — hay que recomputarlas
        // desde los registros cargados o los endpoints devuelven vacío.
        for name in predictor_names {
            self.update_metrics(&name);
        }
        Ok(loaded)
    }

    /// Persistir un registro individual (upsert).
    pub async fn persist_record(&self, record: &PredictionRecord) -> Result<(), sqlx::Error> {
        let Some(pool) = &self.pool else {
            return Ok(());
        };
        sqlx::query(
            r#"INSERT INTO prediction_records
               (prediction_id, predictor_name, prediction_type, predicted_value,
                predicted_confidence, prediction_timestamp, actual_value,
                actual_timestamp, error, error_pct, is_calibrated)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
               ON CONFLICT (prediction_id) DO UPDATE SET
                actual_value = EXCLUDED.actual_value,
                actual_timestamp = EXCLUDED.actual_timestamp,
                error = EXCLUDED.error,
                error_pct = EXCLUDED.error_pct,
                is_calibrated = EXCLUDED.is_calibrated"#,
        )
        .bind(record.prediction_id)
        .bind(&record.predictor_name)
        .bind(&record.prediction_type)
        .bind(record.predicted_value)
        .bind(record.predicted_confidence)
        .bind(record.prediction_timestamp)
        .bind(record.actual_value)
        .bind(record.actual_timestamp)
        .bind(record.error)
        .bind(record.error_pct)
        .bind(record.is_calibrated)
        .execute(pool)
        .await?;
        Ok(())
    }

    /// Registrar una nueva predicción
    pub fn record_prediction(
        &self,
        predictor_name: String,
        prediction_type: String,
        predicted_value: f64,
        predicted_confidence: f64,
    ) -> Uuid {
        // Purga amortizada: cada CLEANUP_EVERY_N_RECORDS inserts corre la
        // limpieza (edad + pending TTL + cap). Sin esto los registros
        // crecían sin límite y update_metrics era O(N) por actualize.
        if self
            .cleanup_counter
            .fetch_add(1, Ordering::Relaxed)
            .is_multiple_of(CLEANUP_EVERY_N_RECORDS)
        {
            self.cleanup_old_records();
        }

        let prediction_id = Uuid::new_v4();
        let record = PredictionRecord {
            prediction_id,
            predictor_name: predictor_name.clone(),
            prediction_type,
            predicted_value,
            predicted_confidence,
            prediction_timestamp: Utc::now(),
            actual_value: None,
            actual_timestamp: None,
            error: None,
            error_pct: None,
            is_calibrated: false,
        };

        if let Ok(mut records) = self.records.write() {
            records.insert(prediction_id, record.clone());
        }

        // Persistencia best-effort: no bloquea el path síncrono.
        if self.pool.is_some() {
            let sys = Self {
                records: Arc::new(RwLock::new(HashMap::new())),
                metrics: Arc::new(RwLock::new(HashMap::new())),
                recalibration_threshold: self.recalibration_threshold,
                pool: self.pool.clone(),
                cleanup_counter: self.cleanup_counter.clone(),
            };
            let record_clone = record.clone();
            tokio::spawn(async move {
                if let Err(e) = sys.persist_record(&record_clone).await {
                    tracing::warn!("[PredictionTracking] persist_record failed: {}", e);
                }
            });
        }

        tracing::info!(
            "[PredictionTracking] Recorded prediction {} from {}",
            prediction_id,
            predictor_name
        );

        prediction_id
    }

    /// Actualizar con valor actual (cuando se conozca el resultado)
    pub fn actualize_prediction(
        &self,
        prediction_id: Uuid,
        actual_value: f64,
    ) -> Result<(), String> {
        let mut records = self
            .records
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;

        let record = records
            .get_mut(&prediction_id)
            .ok_or_else(|| format!("Prediction {} not found", prediction_id))?;

        let predicted_value = record.predicted_value;
        let predictor_name = record.predictor_name.clone();

        record.actual_value = Some(actual_value);
        record.actual_timestamp = Some(Utc::now());

        let error = (predicted_value - actual_value).abs();
        let error_pct = if predicted_value != 0.0 {
            error / predicted_value.abs() * 100.0
        } else {
            0.0
        };

        record.error = Some(error);
        record.error_pct = Some(error_pct);
        record.is_calibrated = error_pct < self.recalibration_threshold * 100.0;

        let updated = record.clone();
        drop(records);

        self.update_metrics(&predictor_name);

        if self.pool.is_some() {
            let sys = Self {
                records: Arc::new(RwLock::new(HashMap::new())),
                metrics: Arc::new(RwLock::new(HashMap::new())),
                recalibration_threshold: self.recalibration_threshold,
                pool: self.pool.clone(),
                cleanup_counter: self.cleanup_counter.clone(),
            };
            let updated_clone = updated.clone();
            tokio::spawn(async move {
                if let Err(e) = sys.persist_record(&updated_clone).await {
                    tracing::warn!("[PredictionTracking] persist_record failed: {}", e);
                }
            });
        }

        tracing::info!(
            "[PredictionTracking] Actualized prediction {}: error={:.2}%, calibrated={}",
            prediction_id,
            error_pct,
            updated.is_calibrated
        );

        Ok(())
    }

    /// Calcular métricas de error para un predictor
    fn update_metrics(&self, predictor_name: &str) {
        let records = match self.records.read() {
            Ok(r) => r,
            Err(_) => return,
        };

        let total_predictions = records
            .values()
            .filter(|r| r.predictor_name == predictor_name)
            .count() as u64;

        if total_predictions == 0 {
            return;
        }

        let predictor_records: Vec<_> = records
            .values()
            .filter(|r| r.predictor_name == predictor_name && r.actual_value.is_some())
            .collect();

        let total_actualized = predictor_records.len() as u64;

        if predictor_records.is_empty() {
            let metrics = PredictorMetrics {
                predictor_name: predictor_name.to_string(),
                total_predictions,
                total_actualized,
                mae: 0.0,
                rmse: 0.0,
                mape: 0.0,
                calibration_error: 0.0,
                last_updated: Utc::now(),
            };
            if let Ok(mut all_metrics) = self.metrics.write() {
                all_metrics.insert(predictor_name.to_string(), metrics);
            }
            return;
        }

        let errors: Vec<f64> = predictor_records
            .iter()
            .map(|r| r.error.unwrap_or(0.0))
            .collect();

        let mae = errors.iter().sum::<f64>() / errors.len() as f64;

        let squared_errors: Vec<f64> = errors.iter().map(|e| e * e).collect();
        let rmse = (squared_errors.iter().sum::<f64>() / squared_errors.len() as f64).sqrt();

        let error_pcts: Vec<f64> = predictor_records
            .iter()
            .map(|r| r.error_pct.unwrap_or(0.0))
            .collect();

        let mape = error_pcts.iter().sum::<f64>() / error_pcts.len() as f64;

        let avg_confidence = predictor_records
            .iter()
            .map(|r| r.predicted_confidence)
            .sum::<f64>()
            / predictor_records.len() as f64;

        let avg_accuracy = predictor_records
            .iter()
            .map(|r| if r.is_calibrated { 1.0 } else { 0.0 })
            .sum::<f64>()
            / predictor_records.len() as f64;

        let calibration_error = avg_confidence - avg_accuracy;

        let metrics = PredictorMetrics {
            predictor_name: predictor_name.to_string(),
            total_predictions,
            total_actualized,
            mae,
            rmse,
            mape,
            calibration_error,
            last_updated: Utc::now(),
        };

        if let Ok(mut all_metrics) = self.metrics.write() {
            all_metrics.insert(predictor_name.to_string(), metrics);
        }

        tracing::info!(
            "[PredictionTracking] Updated metrics for {}: MAE={:.2}, RMSE={:.2}, MAPE={:.2}%, CalibrationError={:.2}",
            predictor_name, mae, rmse, mape, calibration_error
        );
    }

    /// Obtener métricas de un predictor
    pub fn get_metrics(&self, predictor_name: &str) -> Option<PredictorMetrics> {
        self.metrics.read().ok()?.get(predictor_name).cloned()
    }

    /// Cantidad de registros en memoria (observabilidad en /validation/status).
    pub fn records_len(&self) -> usize {
        self.records.read().map(|r| r.len()).unwrap_or(0)
    }

    /// Obtener todas las métricas
    pub fn get_all_metrics(&self) -> HashMap<String, PredictorMetrics> {
        self.metrics.read().map(|m| m.clone()).unwrap_or_default()
    }

    /// Verificar si un predictor necesita recalibración
    pub fn needs_recalibration(&self, predictor_name: &str) -> bool {
        if let Some(metrics) = self.get_metrics(predictor_name) {
            metrics.mape > self.recalibration_threshold * 100.0
                || metrics.calibration_error.abs() > 0.15
        } else {
            false
        }
    }

    /// Auto-calibración: usa calibration_error para ajustar la confianza emitida.
    pub fn auto_calibrate(&self, predictor_name: &str) -> Result<CalibrationAdjustment, String> {
        let metrics = self
            .get_metrics(predictor_name)
            .ok_or_else(|| format!("No metrics found for {}", predictor_name))?;

        if metrics.calibration_error > 0.15 {
            Ok(CalibrationAdjustment {
                confidence_factor: 0.9,
                reason: format!(
                    "Overconfident detected: calibration_error={:.3}",
                    metrics.calibration_error
                ),
            })
        } else if metrics.calibration_error < -0.15 {
            Ok(CalibrationAdjustment {
                confidence_factor: 1.1,
                reason: format!(
                    "Underconfident detected: calibration_error={:.3}",
                    metrics.calibration_error
                ),
            })
        } else {
            Ok(CalibrationAdjustment {
                confidence_factor: 1.0,
                reason: "Well calibrated".to_string(),
            })
        }
    }

    /// Drift detection: compara el error reciente (ventana de 30 días o últimos
    /// 50 registros actualizados) contra el baseline histórico del predictor.
    pub fn detect_drift(&self, predictor_name: &str) -> DriftStatus {
        let records = match self.records.read() {
            Ok(r) => r,
            Err(_) => return DriftStatus::None,
        };

        let mut predictor_records: Vec<&PredictionRecord> = records
            .values()
            .filter(|r| r.predictor_name == predictor_name && r.actual_value.is_some())
            .collect();

        if predictor_records.len() < 10 {
            return DriftStatus::None;
        }

        predictor_records.sort_by_key(|a| a.prediction_timestamp);

        let cutoff = Utc::now() - Duration::days(30);
        let (recent, baseline): (Vec<&PredictionRecord>, Vec<&PredictionRecord>) =
            predictor_records
                .iter()
                .copied()
                .partition(|r| r.prediction_timestamp >= cutoff);

        // Si hay suficientes datos recientes, comparar ventana reciente vs baseline;
        // si no, comparar la última mitad vs la primera mitad (walk-forward style).
        let (recent_errors, baseline_errors): (Vec<f64>, Vec<f64>) =
            if recent.len() >= 5 && baseline.len() >= 5 {
                (
                    recent.iter().filter_map(|r| r.error).collect::<Vec<f64>>(),
                    baseline
                        .iter()
                        .filter_map(|r| r.error)
                        .collect::<Vec<f64>>(),
                )
            } else {
                let mid = predictor_records.len() / 2;
                (
                    predictor_records[mid..]
                        .iter()
                        .filter_map(|r| r.error)
                        .collect::<Vec<f64>>(),
                    predictor_records[..mid]
                        .iter()
                        .filter_map(|r| r.error)
                        .collect::<Vec<f64>>(),
                )
            };

        if recent_errors.is_empty() || baseline_errors.is_empty() {
            return DriftStatus::None;
        }

        let recent_mean = recent_errors.iter().sum::<f64>() / recent_errors.len() as f64;
        let baseline_mean = baseline_errors.iter().sum::<f64>() / baseline_errors.len() as f64;

        if baseline_mean <= f64::EPSILON {
            return DriftStatus::None;
        }

        let drift_ratio = recent_mean / baseline_mean;
        if drift_ratio > 2.0 {
            DriftStatus::Severe
        } else if drift_ratio > 1.5 {
            DriftStatus::Moderate
        } else {
            DriftStatus::None
        }
    }

    /// Obtener predicciones pendientes de actualización.
    /// Excluye pendientes más viejas que PENDING_TTL_DAYS: en la práctica
    /// nunca se reporta el valor real y solo inflan la respuesta.
    pub fn get_pending_actualizations(&self) -> Vec<PredictionRecord> {
        let pending_cutoff = Utc::now() - Duration::days(PENDING_TTL_DAYS);
        self.records
            .read()
            .map(|records| {
                records
                    .values()
                    .filter(|r| {
                        r.actual_value.is_none() && r.prediction_timestamp >= pending_cutoff
                    })
                    .cloned()
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Purgar registros: (1) edad — todo registro > RECORD_TTL_DAYS y toda
    /// predicción pendiente > PENDING_TTL_DAYS se elimina; (2) cap — si sigue
    /// excedido MAX_RECORDS quedan los más recientes. Con pool PostgreSQL
    /// borra también las filas equivalentes (best-effort, no bloquea).
    ///
    /// Ojo: `PredictorMetrics` se recomputa desde los records en memoria en
    /// cada actualize — tras purgar, total_predictions/métricas reflejan la
    /// ventana retenida (más reciente), no el histórico completo.
    pub fn cleanup_old_records(&self) {
        let now = Utc::now();
        let record_cutoff = now - Duration::days(RECORD_TTL_DAYS);
        let pending_cutoff = now - Duration::days(PENDING_TTL_DAYS);
        let mut removed_by_age = 0usize;
        let mut removed_by_cap = 0usize;

        if let Ok(mut records) = self.records.write() {
            records.retain(|_, r| {
                let keep = r.prediction_timestamp >= record_cutoff
                    && (r.actual_value.is_some() || r.prediction_timestamp >= pending_cutoff);
                if !keep {
                    removed_by_age += 1;
                }
                keep
            });

            if records.len() > MAX_RECORDS {
                let mut sorted: Vec<_> = records.iter().collect();
                sorted.sort_by(|a, b| b.1.prediction_timestamp.cmp(&a.1.prediction_timestamp));

                let to_remove: Vec<Uuid> = sorted
                    .iter()
                    .skip(MAX_RECORDS)
                    .map(|(id, _)| **id)
                    .collect();
                removed_by_cap = to_remove.len();

                for id in to_remove {
                    records.remove(&id);
                }
            }

            if removed_by_age > 0 || removed_by_cap > 0 {
                tracing::info!(
                    "[PredictionTracking] Purged {} by age, {} by cap, remaining: {}",
                    removed_by_age,
                    removed_by_cap,
                    records.len()
                );
            }
        }

        // Persistencia: borrar en Postgres las filas que ya no están en
        // memoria (misma regla de edad). Best-effort async — no frena el
        // request que disparó la limpieza.
        if self.pool.is_some() && removed_by_age > 0 {
            if let Some(pool) = self.pool.clone() {
                tokio::spawn(async move {
                    let res = sqlx::query(
                        r#"DELETE FROM prediction_records
                           WHERE prediction_timestamp < $1
                              OR (actual_value IS NULL AND prediction_timestamp < $2)"#,
                    )
                    .bind(record_cutoff)
                    .bind(pending_cutoff)
                    .execute(&pool)
                    .await;
                    match res {
                        Ok(r) => {
                            if r.rows_affected() > 0 {
                                tracing::info!(
                                    "[PredictionTracking] Purged {} persisted records",
                                    r.rows_affected()
                                );
                            }
                        }
                        Err(e) => {
                            tracing::warn!("[PredictionTracking] DB purge failed: {}", e);
                        }
                    }
                });
            }
        }
    }
}

/// Registro global compartido: prediction_id → tracking_ids por dimensión
/// [impact, cost, time].
///
/// Necesario porque actix-web crea un `PredictionState` por worker thread:
/// el `PredictionTrackingSystem` es compartido (Arc), pero el mapa de ids
/// debe serlo también o el feedback caería en otro worker y no encontraría
/// las dimensiones a actualizar.
///
/// Persistencia: `.agents/state/dimension_registry.json` — sin esto, cada
/// restart borraba el mapa y `actualize_tracked` devolvía 0 silenciosamente
/// (causa raíz de las ~1.300 predicciones `prediction_engine:*` sin
/// actual_value en Postgres, diagnosticado 2026-11-19).
pub fn dimension_registry() -> &'static RwLock<HashMap<Uuid, Vec<Uuid>>> {
    static REGISTRY: std::sync::OnceLock<RwLock<HashMap<Uuid, Vec<Uuid>>>> =
        std::sync::OnceLock::new();
    REGISTRY.get_or_init(|| RwLock::new(HashMap::new()))
}

/// Path del store JSON del registry (mismo patrón que ensemble_weights).
fn registry_store_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("dimension_registry.json")
}

/// Carga el registry persistido a memoria. Idempotente — llama una vez al
/// boot. Devuelve cuántas predicciones restauró.
pub fn load_dimension_registry() -> usize {
    let path = registry_store_path();
    let Ok(content) = std::fs::read_to_string(&path) else {
        return 0;
    };
    let Ok(map) = serde_json::from_str::<HashMap<String, Vec<String>>>(&content) else {
        return 0;
    };
    let mut registry = match dimension_registry().write() {
        Ok(r) => r,
        Err(_) => return 0,
    };
    let mut loaded = 0usize;
    for (pid_str, tids) in map {
        let Ok(pid) = Uuid::parse_str(&pid_str) else {
            continue;
        };
        let ids: Vec<Uuid> = tids
            .iter()
            .filter_map(|t| Uuid::parse_str(t).ok())
            .collect();
        if !ids.is_empty() {
            registry.insert(pid, ids);
            loaded += 1;
        }
    }
    loaded
}

/// Persiste el registry completo a JSON. Llamar después de cada insert —
/// el volumen es bajo (3 UUIDs por predicción) y el write es atómico-ish
/// (write directo; un crash a mitad de write se recupera con el archivo
/// anterior o se ignora por parse error).
pub fn persist_dimension_registry() {
    let path = registry_store_path();
    let registry = match dimension_registry().read() {
        Ok(r) => r,
        Err(_) => return,
    };
    let map: HashMap<String, Vec<String>> = registry
        .iter()
        .map(|(k, v)| (k.to_string(), v.iter().map(|u| u.to_string()).collect()))
        .collect();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string(&map) {
        let _ = std::fs::write(&path, json);
    }
}

/// Registra los ids de tracking de una predicción y persiste el registry.
/// Wrapper conveniente para los dos call-sites (predictions.rs y
/// unified_engine.rs).
pub fn register_prediction_dimensions(prediction_id: Uuid, tracking_ids: Vec<Uuid>) {
    if let Ok(mut map) = dimension_registry().write() {
        map.insert(prediction_id, tracking_ids);
    }
    persist_dimension_registry();
}

/// Fila persistida para sqlx::query_as (decode por nombre de columna)
#[derive(sqlx::FromRow)]
struct PersistedRow {
    prediction_id: Uuid,
    predictor_name: String,
    prediction_type: String,
    predicted_value: f64,
    predicted_confidence: f64,
    prediction_timestamp: DateTime<Utc>,
    actual_value: Option<f64>,
    actual_timestamp: Option<DateTime<Utc>>,
    error: Option<f64>,
    error_pct: Option<f64>,
    is_calibrated: bool,
}

impl Default for PredictionTrackingSystem {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_record_prediction() {
        let tracker = PredictionTrackingSystem::new();
        let id = tracker.record_prediction(
            "test_predictor".to_string(),
            "test_type".to_string(),
            100.0,
            0.95,
        );
        assert!(tracker
            .records
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .contains_key(&id));
    }

    #[test]
    fn test_actualize_prediction() {
        let tracker = PredictionTrackingSystem::new();
        let id = tracker.record_prediction(
            "test_predictor".to_string(),
            "test_type".to_string(),
            100.0,
            0.95,
        );

        let result = tracker.actualize_prediction(id, 105.0);
        assert!(result.is_ok());

        let records = tracker
            .records
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let record = records
            .get(&id)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(record.actual_value, Some(105.0));
        assert_eq!(record.error, Some(5.0));
        assert_eq!(record.error_pct, Some(5.0));
    }

    #[test]
    fn test_metrics_calculation() {
        let tracker = PredictionTrackingSystem::new();
        let id1 = tracker.record_prediction("test".to_string(), "type".to_string(), 100.0, 0.95);
        let id2 = tracker.record_prediction("test".to_string(), "type".to_string(), 200.0, 0.90);

        tracker.actualize_prediction(id1, 105.0).unwrap();
        tracker
            .actualize_prediction(id2, 190.0)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let metrics = tracker.get_metrics("test");
        assert!(metrics.is_some());
        let metrics = metrics
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(metrics.total_predictions, 2);
        assert_eq!(metrics.total_actualized, 2);
        assert!(metrics.mae > 0.0);
    }

    #[test]
    fn test_metrics_count_pending_predictions() {
        let tracker = PredictionTrackingSystem::new();
        let id1 =
            tracker.record_prediction("pending_mix".to_string(), "type".to_string(), 100.0, 0.9);
        let id2 =
            tracker.record_prediction("pending_mix".to_string(), "type".to_string(), 200.0, 0.9);
        tracker.record_prediction("pending_mix".to_string(), "type".to_string(), 300.0, 0.9);

        tracker.actualize_prediction(id1, 105.0).unwrap();
        tracker
            .actualize_prediction(id2, 195.0)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let metrics = tracker
            .get_metrics("pending_mix")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(metrics.total_predictions, 3);
        assert_eq!(metrics.total_actualized, 2);
    }

    #[test]
    fn test_recalibration_threshold() {
        let tracker = PredictionTrackingSystem::new();
        let id = tracker.record_prediction("test".to_string(), "type".to_string(), 100.0, 0.95);
        tracker
            .actualize_prediction(id, 115.0)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(tracker.needs_recalibration("test"));
    }

    #[test]
    fn test_auto_calibrate_overconfident() {
        let tracker = PredictionTrackingSystem::new();
        // Confianza alta (0.99) pero accuracy baja (muchos errores) → overconfident
        for i in 0..12 {
            let id =
                tracker.record_prediction("overconf".to_string(), "t".to_string(), 100.0, 0.99);
            // 50% error → is_calibrated = false → avg_accuracy = 0
            tracker.actualize_prediction(id, 150.0 + i as f64).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
        }
        let adj = tracker
            .auto_calibrate("overconf")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(adj.confidence_factor < 1.0);
        assert!(adj.reason.contains("Overconfident"));
    }

    #[test]
    fn test_auto_calibrate_underconfident() {
        let tracker = PredictionTrackingSystem::new();
        // Confianza baja (0.50) con accuracy perfecta → underconfident → factor > 1
        for _ in 0..12 {
            let id =
                tracker.record_prediction("underconf".to_string(), "t".to_string(), 100.0, 0.50);
            tracker.actualize_prediction(id, 100.0).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
        }
        let adj = tracker
            .auto_calibrate("underconf")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(adj.confidence_factor > 1.0);
        assert!(adj.reason.contains("Underconfident"));
    }

    #[test]
    fn test_drift_detection_severe() {
        let tracker = PredictionTrackingSystem::new();
        // Baseline: errores pequeños; recientes: errores grandes.
        // Como prediction_timestamp es Utc::now() para todos, el fallback
        // mitades aplica: primera mitad baseline, segunda mitad reciente.
        for i in 0..10 {
            let id = tracker.record_prediction("drifty".to_string(), "t".to_string(), 100.0, 0.9);
            let actual = if i < 5 { 101.0 } else { 200.0 }; // 1% vs 100% error
            tracker.actualize_prediction(id, actual).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
        }
        assert_eq!(tracker.detect_drift("drifty"), DriftStatus::Severe);
    }

    #[test]
    fn test_drift_detection_none_when_stable() {
        let tracker = PredictionTrackingSystem::new();
        for _ in 0..10 {
            let id = tracker.record_prediction("stable".to_string(), "t".to_string(), 100.0, 0.9);
            tracker.actualize_prediction(id, 101.0).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
        }
        assert_eq!(tracker.detect_drift("stable"), DriftStatus::None);
    }

    #[test]
    fn test_persistence_no_pool_is_noop() {
        // Sin pool: persist/load son no-ops, no panickean.
        let tracker = PredictionTrackingSystem::new();
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        rt.block_on(async {
            tracker.ensure_schema().await.expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            assert_eq!(tracker.load_persisted().await.unwrap(), 0);
        });
    }
}

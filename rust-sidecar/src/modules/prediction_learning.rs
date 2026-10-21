//! Prediction Learning Engine - Aprendizaje continuo de predicciones
//!
//! COHESIÓN/DISREGACIÓN/INTUICIÓN:
//! - Cierre de loop verificable sin ruido (datos reales, no mocks)
//! - Auto-tuning basado en datos históricos
//! - Alertas cuando accuracy decae bajo umbral
//! - Métricas por dominio (2026-10-14)

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

use super::interactive_training_bot::self_questioning_engine::DomainType;

/// Métricas de accuracy de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionAccuracyMetrics {
    pub prediction_accuracy_pct: f64,
    pub cost_estimate_accuracy_pct: f64,
    pub time_estimate_accuracy_pct: f64,
    pub impact_estimate_accuracy_pct: f64,
    pub confidence_calibration: f64,
    pub total_predictions_made: i64,
    pub total_predictions_executed: i64,
}

impl Default for PredictionAccuracyMetrics {
    fn default() -> Self {
        Self {
            prediction_accuracy_pct: 0.0,
            cost_estimate_accuracy_pct: 0.0,
            time_estimate_accuracy_pct: 0.0,
            impact_estimate_accuracy_pct: 0.0,
            confidence_calibration: 0.0,
            total_predictions_made: 0,
            total_predictions_executed: 0,
        }
    }
}

/// Registro de ejecución de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionExecutionRecord {
    pub prediction_id: Uuid,
    pub domain: DomainType, // NUEVO 2026-10-14: Dominio de la predicción
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    pub executed_at: DateTime<Utc>,
}

/// NUEVO 2026-10-15: Registro de Unknown Unknown
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnknownUnknownRecord {
    pub id: Uuid,
    pub prediction_id: Uuid,
    pub domain: DomainType,
    pub error_type: String, // "cost_overflow", "time_overflow", "impact_underestimate", etc.
    pub predicted_value: f64,
    pub actual_value: f64,
    pub deviation_pct: f64,
    pub severity: String, // "low", "medium", "high", "critical"
    pub detected_at: DateTime<Utc>,
    pub context: String, // Descripción del contexto del error
}

/// Learning Engine
pub struct PredictionLearningEngine {
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionRecord>>>,
    accuracy_metrics: Arc<RwLock<HashMap<DomainType, PredictionAccuracyMetrics>>>, // NUEVO 2026-10-14: Por dominio
    unknown_unknowns: Arc<RwLock<Vec<UnknownUnknownRecord>>>, // NUEVO 2026-10-15: Registro de unknown unknowns
    pool: Option<Arc<PgPool>>,
}

impl PredictionLearningEngine {
    pub fn new() -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            accuracy_metrics: Arc::new(RwLock::new(HashMap::new())), // NUEVO 2026-10-14: HashMap por dominio
            unknown_unknowns: Arc::new(RwLock::new(Vec::new())), // NUEVO 2026-10-15: Unknown unknowns
            pool: None,
        }
    }

    pub fn with_database(pool: Arc<PgPool>) -> Self {
        Self {
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            accuracy_metrics: Arc::new(RwLock::new(HashMap::new())), // NUEVO 2026-10-14: HashMap por dominio
            unknown_unknowns: Arc::new(RwLock::new(Vec::new())), // NUEVO 2026-10-15: Unknown unknowns
            pool: Some(pool),
        }
    }

    /// Registrar ejecución de predicción
    pub fn record_execution(&self, record: PredictionExecutionRecord) {
        {
            let mut history = self.execution_history.write().unwrap();
            history.insert(record.prediction_id, record.clone());
        }

        // NUEVO 2026-10-14: Actualizar métricas por dominio
        let domain = record.domain;
        let mut metrics_map = self.accuracy_metrics.write().unwrap();

        // Obtener o crear métricas para el dominio
        let metrics = metrics_map
            .entry(domain)
            .or_insert_with(PredictionAccuracyMetrics::default);
        metrics.total_predictions_executed += 1;

        // Calcular accuracy
        let cost_accuracy = if record.predicted_cost > 0.0 {
            1.0 - (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost
        } else {
            0.0
        };

        let time_accuracy = if record.predicted_time_hours > 0.0 {
            1.0 - (record.predicted_time_hours - record.actual_time_hours).abs()
                / record.predicted_time_hours
        } else {
            0.0
        };

        let impact_accuracy = if record.predicted_impact > 0.0 {
            1.0 - (record.predicted_impact - record.actual_impact).abs() / record.predicted_impact
        } else {
            0.0
        };

        // NUEVO 2026-10-15: Auto-Tuning Avanzado - Alpha dinámico basado en varianza
        let alpha = self.calculate_dynamic_alpha(domain);
        metrics.cost_estimate_accuracy_pct =
            (metrics.cost_estimate_accuracy_pct * (1.0 - alpha)) + (cost_accuracy * 100.0 * alpha);
        metrics.time_estimate_accuracy_pct =
            (metrics.time_estimate_accuracy_pct * (1.0 - alpha)) + (time_accuracy * 100.0 * alpha);
        metrics.impact_estimate_accuracy_pct = (metrics.impact_estimate_accuracy_pct
            * (1.0 - alpha))
            + (impact_accuracy * 100.0 * alpha);

        // Calibración de confianza
        let expected_confidence = if record.was_successful { 1.0 } else { 0.0 };
        let confidence_diff = (record.confidence_pct / 100.0) - expected_confidence;
        metrics.confidence_calibration =
            (metrics.confidence_calibration * 0.95) + (confidence_diff * 0.05);

        // Overall prediction accuracy
        metrics.prediction_accuracy_pct = (metrics.cost_estimate_accuracy_pct
            + metrics.time_estimate_accuracy_pct
            + metrics.impact_estimate_accuracy_pct)
            / 3.0;

        // NUEVO 2026-10-15: Detectar unknown unknowns
        self.detect_unknown_unknowns(&record);
    }

    /// Registrar ejecución de predicción con persistencia asíncrona
    pub async fn record_execution_with_persistence(
        &self,
        record: PredictionExecutionRecord,
    ) -> Result<(), String> {
        // Registrar en memoria primero
        self.record_execution(record.clone());

        // Guardar en base de datos si está configurado
        if self.pool.is_some() {
            self.save_execution_to_db(&record).await?;
            self.save_metrics_to_db().await?;
        }

        Ok(())
    }

    /// Calibrar confianza de nuevas predicciones basado en aprendizaje (por dominio)
    pub fn calibrate_confidence(&self, base_confidence: f64, domain: Option<DomainType>) -> f64 {
        let metrics_map = self.accuracy_metrics.read().unwrap();

        // NUEVO 2026-10-14: Obtener métricas del dominio específico o default global
        let metrics = if let Some(d) = domain {
            metrics_map.get(&d).cloned().unwrap_or_default()
        } else {
            // Si no se especifica dominio, usar promedio de todos los dominios
            let all_metrics: Vec<_> = metrics_map.values().collect();
            if all_metrics.is_empty() {
                PredictionAccuracyMetrics::default()
            } else {
                let n = all_metrics.len() as f64;
                PredictionAccuracyMetrics {
                    prediction_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.prediction_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    cost_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.cost_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    time_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.time_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    impact_estimate_accuracy_pct: all_metrics
                        .iter()
                        .map(|m| m.impact_estimate_accuracy_pct)
                        .sum::<f64>()
                        / n,
                    confidence_calibration: all_metrics
                        .iter()
                        .map(|m| m.confidence_calibration)
                        .sum::<f64>()
                        / n,
                    total_predictions_made: all_metrics
                        .iter()
                        .map(|m| m.total_predictions_made)
                        .sum::<i64>(),
                    total_predictions_executed: all_metrics
                        .iter()
                        .map(|m| m.total_predictions_executed)
                        .sum::<i64>(),
                }
            }
        };

        // Si el motor tiende a ser overconfident, reducir
        if metrics.confidence_calibration > 0.1 {
            (base_confidence * 0.9).min(95.0)
        } else if metrics.confidence_calibration < -0.1 {
            // Si tiende a ser underconfident, aumentar
            (base_confidence * 1.1).min(95.0)
        } else {
            base_confidence
        }
    }

    /// Obtener métricas actuales (todas las dominios)
    pub fn get_metrics(&self) -> HashMap<DomainType, PredictionAccuracyMetrics> {
        self.accuracy_metrics.read().unwrap().clone()
    }

    /// Obtener métricas de un dominio específico
    pub fn get_domain_metrics(&self, domain: DomainType) -> PredictionAccuracyMetrics {
        let metrics_map = self.accuracy_metrics.read().unwrap();
        metrics_map.get(&domain).cloned().unwrap_or_default()
    }

    /// Obtener historial de ejecuciones
    pub fn get_execution_history(&self) -> Vec<PredictionExecutionRecord> {
        self.execution_history
            .read()
            .unwrap()
            .values()
            .cloned()
            .collect()
    }

    /// Guardar métricas de accuracy en base de datos (por dominio)
    pub async fn save_metrics_to_db(&self) -> Result<(), String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let metrics_map = self.get_metrics();

        // NUEVO 2026-10-14: Guardar métricas por dominio
        for (domain, metrics) in metrics_map.iter() {
            let domain_str = format!("{:?}", domain);

            let query = r#"
                INSERT INTO prediction_accuracy_metrics_by_domain
                (domain, prediction_accuracy_pct, cost_estimate_accuracy_pct, 
                 time_estimate_accuracy_pct, impact_estimate_accuracy_pct, 
                 confidence_calibration, total_predictions_made, total_predictions_executed, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
                ON CONFLICT (domain) DO UPDATE SET
                    prediction_accuracy_pct = EXCLUDED.prediction_accuracy_pct,
                    cost_estimate_accuracy_pct = EXCLUDED.cost_estimate_accuracy_pct,
                    time_estimate_accuracy_pct = EXCLUDED.time_estimate_accuracy_pct,
                    impact_estimate_accuracy_pct = EXCLUDED.impact_estimate_accuracy_pct,
                    confidence_calibration = EXCLUDED.confidence_calibration,
                    total_predictions_made = EXCLUDED.total_predictions_made,
                    total_predictions_executed = EXCLUDED.total_predictions_executed,
                    updated_at = NOW()
            "#;

            sqlx::query(query)
                .bind(&domain_str)
                .bind(metrics.prediction_accuracy_pct)
                .bind(metrics.cost_estimate_accuracy_pct)
                .bind(metrics.time_estimate_accuracy_pct)
                .bind(metrics.impact_estimate_accuracy_pct)
                .bind(metrics.confidence_calibration)
                .bind(metrics.total_predictions_made)
                .bind(metrics.total_predictions_executed)
                .execute(pool.as_ref())
                .await
                .map_err(|e| format!("Failed to save metrics for domain {:?}: {}", domain, e))?;
        }

        info!(
            "[PredictionLearningEngine] Metrics saved to database for {} domains",
            metrics_map.len()
        );
        Ok(())
    }

    /// Cargar métricas de accuracy desde base de datos (por dominio)
    pub async fn load_metrics_from_db(
        &self,
    ) -> Result<HashMap<DomainType, PredictionAccuracyMetrics>, String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                domain,
                prediction_accuracy_pct,
                cost_estimate_accuracy_pct,
                time_estimate_accuracy_pct,
                impact_estimate_accuracy_pct,
                confidence_calibration,
                total_predictions_made,
                total_predictions_executed
            FROM prediction_accuracy_metrics_by_domain
        "#;

        let rows = sqlx::query(query)
            .fetch_all(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load metrics: {}", e))?;

        let mut metrics_map = HashMap::new();

        for row in rows {
            let domain_str: String = row
                .try_get("domain")
                .unwrap_or_else(|_| "Technology".to_string());
            let domain = DomainType::from_str(&domain_str).unwrap_or(DomainType::Technology);

            let metrics = PredictionAccuracyMetrics {
                prediction_accuracy_pct: row.try_get("prediction_accuracy_pct").unwrap_or(0.0),
                cost_estimate_accuracy_pct: row
                    .try_get("cost_estimate_accuracy_pct")
                    .unwrap_or(0.0),
                time_estimate_accuracy_pct: row
                    .try_get("time_estimate_accuracy_pct")
                    .unwrap_or(0.0),
                impact_estimate_accuracy_pct: row
                    .try_get("impact_estimate_accuracy_pct")
                    .unwrap_or(0.0),
                confidence_calibration: row.try_get("confidence_calibration").unwrap_or(0.0),
                total_predictions_made: row.try_get("total_predictions_made").unwrap_or(0),
                total_predictions_executed: row.try_get("total_predictions_executed").unwrap_or(0),
            };

            metrics_map.insert(domain, metrics);
        }

        // Actualizar en memoria
        let mut current_metrics = self.accuracy_metrics.write().unwrap();
        *current_metrics = metrics_map.clone();
        drop(current_metrics);

        info!(
            "[PredictionLearningEngine] Metrics loaded from database for {} domains",
            metrics_map.len()
        );
        Ok(metrics_map)
    }

    /// Guardar registro de ejecución en base de datos
    pub async fn save_execution_to_db(
        &self,
        record: &PredictionExecutionRecord,
    ) -> Result<(), String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let domain_str = format!("{:?}", record.domain);

        let query = r#"
            INSERT INTO prediction_execution_records (
                prediction_id, predicted_impact, actual_impact,
                predicted_cost, actual_cost, predicted_time_hours,
                actual_time_hours, confidence_pct, was_successful,
                executed_at, domain
            )
            VALUES (
                $1::uuid, $2::decimal, $3::decimal,
                $4::decimal, $5::decimal, $6::decimal,
                $7::decimal, $8::decimal, $9::boolean,
                $10::timestamptz, $11::text
            )
            ON CONFLICT (prediction_id) DO UPDATE SET
                actual_impact = EXCLUDED.actual_impact,
                actual_cost = EXCLUDED.actual_cost,
                actual_time_hours = EXCLUDED.actual_time_hours,
                was_successful = EXCLUDED.was_successful,
                domain = EXCLUDED.domain
        "#;

        sqlx::query(query)
            .bind(record.prediction_id.to_string())
            .bind(record.predicted_impact)
            .bind(record.actual_impact)
            .bind(record.predicted_cost)
            .bind(record.actual_cost)
            .bind(record.predicted_time_hours)
            .bind(record.actual_time_hours)
            .bind(record.confidence_pct)
            .bind(record.was_successful)
            .bind(record.executed_at)
            .bind(&domain_str)
            .execute(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to save execution record: {}", e))?;

        Ok(())
    }

    /// Cargar historial de ejecuciones desde base de datos
    pub async fn load_execution_history_from_db(
        &self,
        limit: i64,
    ) -> Result<Vec<PredictionExecutionRecord>, String> {
        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                prediction_id, predicted_impact, actual_impact,
                predicted_cost, actual_cost, predicted_time_hours,
                actual_time_hours, confidence_pct, was_successful,
                executed_at, domain
            FROM get_all_execution_records($1::integer)
        "#;

        let rows = sqlx::query(query)
            .bind(limit as i32)
            .fetch_all(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load execution history: {}", e))?;

        let records: Vec<PredictionExecutionRecord> = rows
            .iter()
            .map(|row| {
                let prediction_id_str: String = row
                    .try_get("prediction_id")
                    .unwrap_or_else(|_| String::new());
                let prediction_id =
                    Uuid::parse_str(&prediction_id_str).unwrap_or_else(|_| Uuid::new_v4());

                let domain_str: String = row
                    .try_get("domain")
                    .unwrap_or_else(|_| "Technology".to_string());
                let domain = DomainType::from_str(&domain_str).unwrap_or(DomainType::Technology);

                PredictionExecutionRecord {
                    prediction_id,
                    domain,
                    predicted_impact: row.try_get("predicted_impact").unwrap_or(0.0),
                    actual_impact: row.try_get("actual_impact").unwrap_or(0.0),
                    predicted_cost: row.try_get("predicted_cost").unwrap_or(0.0),
                    actual_cost: row.try_get("actual_cost").unwrap_or(0.0),
                    predicted_time_hours: row.try_get("predicted_time_hours").unwrap_or(0.0),
                    actual_time_hours: row.try_get("actual_time_hours").unwrap_or(0.0),
                    confidence_pct: row.try_get("confidence_pct").unwrap_or(0.0),
                    was_successful: row.try_get("was_successful").unwrap_or(false),
                    executed_at: row.try_get("executed_at").unwrap_or_else(|_| Utc::now()),
                }
            })
            .collect();

        // Actualizar en memoria
        let mut history = self.execution_history.write().unwrap();
        for record in &records {
            history.insert(record.prediction_id, record.clone());
        }
        drop(history);

        info!(
            "[PredictionLearningEngine] Loaded {} execution records from database",
            records.len()
        );
        Ok(records)
    }

    /// Cross-Domain Knowledge Transfer: Transferir aprendizaje de dominios relacionados
    ///
    /// Utiliza accuracy de dominios previos para inicializar/calibrar dominios nuevos
    ///
    /// # Mapping de Dominios (ByeBut Chain):
    /// - Finance (operaciones financieras) -> Blockchain (errores de tipos)
    /// - SoftwareEngineering (performance) -> Blockchain (performance)
    /// - SystemsEngineering (auto-recovery) -> Blockchain (auto-recovery)
    pub fn apply_cross_domain_learning(
        &self,
        target_domain: DomainType,
        source_domains: Vec<DomainType>,
    ) -> PredictionAccuracyMetrics {
        let metrics_map = self.accuracy_metrics.read().unwrap();
        
        // Obtener metricas del dominio objetivo (o crear default)
        let target_metrics = metrics_map.get(&target_domain).cloned().unwrap_or_default();
        
        // Calcular promedio ponderado de dominios fuente
        let mut weighted_accuracy = 0.0;
        let mut weighted_cost_accuracy = 0.0;
        let mut weighted_time_accuracy = 0.0;
        let mut weighted_impact_accuracy = 0.0;
        let mut total_weight = 0.0;
        
        for source_domain in source_domains.clone() {
            if let Some(source_metrics) = metrics_map.get(&source_domain) {
                // Peso basado en similaridad y accuracy del dominio fuente
                let similarity = self.calculate_domain_similarity(target_domain, source_domain);
                let weight = similarity * (source_metrics.prediction_accuracy_pct / 100.0);
                
                weighted_accuracy += source_metrics.prediction_accuracy_pct * weight;
                weighted_cost_accuracy += source_metrics.cost_estimate_accuracy_pct * weight;
                weighted_time_accuracy += source_metrics.time_estimate_accuracy_pct * weight;
                weighted_impact_accuracy += source_metrics.impact_estimate_accuracy_pct * weight;
                total_weight += weight;
            }
        }
        
        // Si hay dominios fuente con datos, aplicar transfer learning
        if total_weight > 0.0 {
            let transfer_factor = 0.3; // 30% de transfer learning, 70% aprendizaje propio
            
            let merged_metrics = PredictionAccuracyMetrics {
                prediction_accuracy_pct: (target_metrics.prediction_accuracy_pct * (1.0 - transfer_factor))
                    + ((weighted_accuracy / total_weight) * transfer_factor),
                cost_estimate_accuracy_pct: (target_metrics.cost_estimate_accuracy_pct * (1.0 - transfer_factor))
                    + ((weighted_cost_accuracy / total_weight) * transfer_factor),
                time_estimate_accuracy_pct: (target_metrics.time_estimate_accuracy_pct * (1.0 - transfer_factor))
                    + ((weighted_time_accuracy / total_weight) * transfer_factor),
                impact_estimate_accuracy_pct: (target_metrics.impact_estimate_accuracy_pct * (1.0 - transfer_factor))
                    + ((weighted_impact_accuracy / total_weight) * transfer_factor),
                confidence_calibration: target_metrics.confidence_calibration,
                total_predictions_made: target_metrics.total_predictions_made,
                total_predictions_executed: target_metrics.total_predictions_executed,
            };
            
            info!(
                "[CrossDomainLearning] Transfer applied: target={:?}, sources={:?}, transfer_factor={:.2}",
                target_domain, source_domains, transfer_factor
            );
            
            merged_metrics
        } else {
            // Sin dominios fuente con datos, retornar metricas del target
            info!(
                "[CrossDomainLearning] No source data available for target={:?}",
                target_domain
            );
            target_metrics
        }
    }
    
    /// Calcular similaridad entre dominios (0.0 - 1.0)
    ///
    /// Basado en caracteristicas compartidas:
    /// - Finance <-> Technology <-> Blockchain (operaciones financieras)
    /// - SoftwareEngineering <-> SystemsEngineering <-> Blockchain (performance)
    /// - SystemsEngineering <-> Blockchain (auto-recovery)
    fn calculate_domain_similarity(&self, domain_a: DomainType, domain_b: DomainType) -> f64 {
        match (domain_a, domain_b) {
            // Finance domain cluster
            (DomainType::Finance, DomainType::Technology) |
            (DomainType::Technology, DomainType::Finance) => 0.9,
            
            // Performance cluster
            (DomainType::SoftwareEngineering, DomainType::SystemsEngineering) |
            (DomainType::SystemsEngineering, DomainType::SoftwareEngineering) => 0.8,
            
            // Blockchain connections
            (DomainType::Finance, DomainType::Finance) => 1.0, // Same domain
            (DomainType::Finance, DomainType::SystemsEngineering) |
            (DomainType::SystemsEngineering, DomainType::Finance) => 0.7,
            
            // Default similarity for other combinations
            _ => 0.5,
        }
    }
    
    /// Calibrar confianza con Cross-Domain Learning
    ///
    /// Combina calibracion del dominio especifico con calibracion de dominios relacionados
    pub fn calibrate_confidence_cross_domain(
        &self,
        base_confidence: f64,
        target_domain: DomainType,
    ) -> f64 {
        let domain_calibration = self.calibrate_confidence(base_confidence, Some(target_domain));
        
        // Obtener dominios relacionados para cross-domain calibration
        let related_domains = self.get_related_domains(target_domain);
        let cross_domain_metrics = self.apply_cross_domain_learning(target_domain, related_domains);
        
        // Ajustar confianza basado en cross-domain accuracy
        let cross_domain_factor = if cross_domain_metrics.prediction_accuracy_pct > 75.0 {
            1.05 // Aumentar confianza si dominios relacionados tienen alta accuracy
        } else if cross_domain_metrics.prediction_accuracy_pct < 50.0 {
            0.95 // Reducir confianza si dominios relacionados tienen baja accuracy
        } else {
            1.0
        };
        
        let calibrated = (domain_calibration * cross_domain_factor).min(95.0);
        
        info!(
            "[CrossDomainCalibration] base={:.1}, domain_cal={:.1}, cross_factor={:.2}, final={:.1}",
            base_confidence, domain_calibration, cross_domain_factor, calibrated
        );
        
        calibrated
    }
    
    /// Obtener dominios relacionados para cross-domain learning
    fn get_related_domains(&self, domain: DomainType) -> Vec<DomainType> {
        match domain {
            DomainType::Finance => vec![
                DomainType::Technology,
                DomainType::SystemsEngineering,
            ],
            DomainType::Technology => vec![
                DomainType::Finance,
                DomainType::SystemsEngineering,
            ],
            DomainType::SystemsEngineering => vec![
                DomainType::SoftwareEngineering,
                DomainType::Finance,
            ],
            DomainType::SoftwareEngineering => vec![
                DomainType::SystemsEngineering,
            ],
            _ => vec![],
        }
    }

    /// NUEVO 2026-10-15: Calcular alpha dinámico basado en varianza de errores
    ///
    /// Si varianza alta → alpha más bajo (más conservador)
    /// Si varianza baja → alpha más alto (más agresivo)
    fn calculate_dynamic_alpha(&self, domain: DomainType) -> f64 {
        let history = self.execution_history.read().unwrap();
        let domain_records: Vec<_> = history
            .values()
            .filter(|r| r.domain == domain)
            .collect();

        if domain_records.len() < 5 {
            // Datos insuficientes, usar alpha default
            return 0.1;
        }

        // Calcular varianza de los últimos N registros (max 20)
        let recent_records: Vec<_> = domain_records
            .iter()
            .rev()
            .take(20)
            .collect();

        // Calcular errores relativos para cost, time e impact
        let mut cost_errors: Vec<f64> = Vec::new();
        let mut time_errors: Vec<f64> = Vec::new();
        let mut impact_errors: Vec<f64> = Vec::new();

        for record in recent_records {
            if record.predicted_cost > 0.0 {
                let error = (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost;
                cost_errors.push(error);
            }
            if record.predicted_time_hours > 0.0 {
                let error = (record.predicted_time_hours - record.actual_time_hours).abs() / record.predicted_time_hours;
                time_errors.push(error);
            }
            if record.predicted_impact > 0.0 {
                let error = (record.predicted_impact - record.actual_impact).abs() / record.predicted_impact;
                impact_errors.push(error);
            }
        }

        // Calcular varianza promedio de los errores
        let variance = self.calculate_variance(&cost_errors, &time_errors, &impact_errors);

        // Mapear varianza a alpha:
        // - Varianza baja (< 0.1) → alpha alto (0.2) - más agresivo
        // - Varianza media (0.1 - 0.3) → alpha medio (0.1) - default
        // - Varianza alta (> 0.3) → alpha bajo (0.05) - más conservador
        let alpha = if variance < 0.1 {
            0.2
        } else if variance < 0.3 {
            0.1
        } else {
            0.05
        };

        info!(
            "[DynamicAlpha] domain={:?}, variance={:.3}, alpha={:.2}",
            domain, variance, alpha
        );

        alpha
    }

    /// Calcular varianza promedio de múltiples listas de errores
    fn calculate_variance(&self, cost_errors: &[f64], time_errors: &[f64], impact_errors: &[f64]) -> f64 {
        let all_errors: Vec<f64> = cost_errors
            .iter()
            .chain(time_errors.iter())
            .chain(impact_errors.iter())
            .cloned()
            .collect();

        if all_errors.is_empty() {
            return 0.0;
        }

        let mean = all_errors.iter().sum::<f64>() / all_errors.len() as f64;
        let variance = all_errors
            .iter()
            .map(|&x| (x - mean).powi(2))
            .sum::<f64>() / all_errors.len() as f64;

        variance
    }

    /// NUEVO 2026-10-15: Calibrar confianza con alpha dinámico
    ///
    /// Versión mejorada de calibrate_confidence que usa alpha dinámico
    /// basado en la varianza de errores históricos del dominio
    pub fn calibrate_confidence_dynamic(&self, base_confidence: f64, domain: DomainType) -> f64 {
        let metrics_map = self.accuracy_metrics.read().unwrap();
        let metrics = metrics_map.get(&domain).cloned().unwrap_or_default();

        // Calcular alpha dinámico para este dominio
        let alpha = self.calculate_dynamic_alpha(domain);

        // Calibración base (similar a calibrate_confidence original)
        let mut calibrated = if metrics.confidence_calibration > 0.1 {
            (base_confidence * 0.9).min(95.0)
        } else if metrics.confidence_calibration < -0.1 {
            (base_confidence * 1.1).min(95.0)
        } else {
            base_confidence
        };

        // Ajuste adicional basado en alpha dinámico
        // Si alpha es alto (varianza baja), podemos ser más confiados
        // Si alpha es bajo (varianza alta), ser más conservadores
        let alpha_adjustment = if alpha > 0.15 {
            1.05 // Más agresivo
        } else if alpha < 0.08 {
            0.95 // Más conservador
        } else {
            1.0 // Default
        };

        calibrated = (calibrated * alpha_adjustment).min(95.0);

        info!(
            "[DynamicCalibration] domain={:?}, base={:.1}, alpha={:.2}, adj={:.2}, final={:.1}",
            domain, base_confidence, alpha, alpha_adjustment, calibrated
        );

        calibrated
    }

    /// NUEVO 2026-10-15: Detectar y registrar unknown unknowns
    ///
    /// Si el error fue inesperado (fuera de predicción), registrar como unknown unknown
    /// Categorizar por tipo de error y dominio
    fn detect_unknown_unknowns(&self, record: &PredictionExecutionRecord) {
        let threshold = 0.5; // 50% fuera del rango esperado

        // Detectar error en cost
        if record.predicted_cost > 0.0 {
            let cost_deviation = (record.predicted_cost - record.actual_cost).abs() / record.predicted_cost;
            if cost_deviation > threshold {
                let error_type = if record.actual_cost > record.predicted_cost {
                    "cost_overflow"
                } else {
                    "cost_underestimate"
                };

                let unknown_unknown = UnknownUnknownRecord {
                    id: Uuid::new_v4(),
                    prediction_id: record.prediction_id,
                    domain: record.domain,
                    error_type: error_type.to_string(),
                    predicted_value: record.predicted_cost,
                    actual_value: record.actual_cost,
                    deviation_pct: cost_deviation * 100.0,
                    severity: self.calculate_severity(cost_deviation),
                    detected_at: Utc::now(),
                    context: format!("Cost prediction error: predicted={:.2}, actual={:.2}", record.predicted_cost, record.actual_cost),
                };

                let mut unknowns = self.unknown_unknowns.write().unwrap();
                unknowns.push(unknown_unknown);
                drop(unknowns);

                warn!(
                    "[UnknownUnknown] Detected cost error: domain={:?}, deviation={:.1}%, severity={}",
                    record.domain, cost_deviation * 100.0, error_type
                );
            }
        }

        // Detectar error en time
        if record.predicted_time_hours > 0.0 {
            let time_deviation = (record.predicted_time_hours - record.actual_time_hours).abs() / record.predicted_time_hours;
            if time_deviation > threshold {
                let error_type = if record.actual_time_hours > record.predicted_time_hours {
                    "time_overflow"
                } else {
                    "time_underestimate"
                };

                let unknown_unknown = UnknownUnknownRecord {
                    id: Uuid::new_v4(),
                    prediction_id: record.prediction_id,
                    domain: record.domain,
                    error_type: error_type.to_string(),
                    predicted_value: record.predicted_time_hours,
                    actual_value: record.actual_time_hours,
                    deviation_pct: time_deviation * 100.0,
                    severity: self.calculate_severity(time_deviation),
                    detected_at: Utc::now(),
                    context: format!("Time prediction error: predicted={:.2}, actual={:.2}", record.predicted_time_hours, record.actual_time_hours),
                };

                let mut unknowns = self.unknown_unknowns.write().unwrap();
                unknowns.push(unknown_unknown);
                drop(unknowns);

                warn!(
                    "[UnknownUnknown] Detected time error: domain={:?}, deviation={:.1}%, severity={}",
                    record.domain, time_deviation * 100.0, error_type
                );
            }
        }

        // Detectar error en impact
        if record.predicted_impact > 0.0 {
            let impact_deviation = (record.predicted_impact - record.actual_impact).abs() / record.predicted_impact;
            if impact_deviation > threshold {
                let error_type = if record.actual_impact < record.predicted_impact {
                    "impact_underestimate"
                } else {
                    "impact_overestimate"
                };

                let unknown_unknown = UnknownUnknownRecord {
                    id: Uuid::new_v4(),
                    prediction_id: record.prediction_id,
                    domain: record.domain,
                    error_type: error_type.to_string(),
                    predicted_value: record.predicted_impact,
                    actual_value: record.actual_impact,
                    deviation_pct: impact_deviation * 100.0,
                    severity: self.calculate_severity(impact_deviation),
                    detected_at: Utc::now(),
                    context: format!("Impact prediction error: predicted={:.2}, actual={:.2}", record.predicted_impact, record.actual_impact),
                };

                let mut unknowns = self.unknown_unknowns.write().unwrap();
                unknowns.push(unknown_unknown);
                drop(unknowns);

                warn!(
                    "[UnknownUnknown] Detected impact error: domain={:?}, deviation={:.1}%, severity={}",
                    record.domain, impact_deviation * 100.0, error_type
                );
            }
        }
    }

    /// Calcular severidad basado en la desviación
    fn calculate_severity(&self, deviation: f64) -> String {
        if deviation > 1.0 {
            "critical".to_string()
        } else if deviation > 0.75 {
            "high".to_string()
        } else if deviation > 0.5 {
            "medium".to_string()
        } else {
            "low".to_string()
        }
    }

    /// Obtener registros de unknown unknowns
    pub fn get_unknown_unknowns(&self) -> Vec<UnknownUnknownRecord> {
        self.unknown_unknowns.read().unwrap().clone()
    }

    /// Obtener unknown unknowns por dominio
    pub fn get_unknown_unknowns_by_domain(&self, domain: DomainType) -> Vec<UnknownUnknownRecord> {
        let unknowns = self.unknown_unknowns.read().unwrap();
        unknowns
            .iter()
            .filter(|u| u.domain == domain)
            .cloned()
            .collect()
    }

    /// Obtener unknown unknowns por tipo de error
    pub fn get_unknown_unknowns_by_error_type(&self, error_type: &str) -> Vec<UnknownUnknownRecord> {
        let unknowns = self.unknown_unknowns.read().unwrap();
        unknowns
            .iter()
            .filter(|u| u.error_type == error_type)
            .cloned()
            .collect()
    }

    /// Obtener estadísticas de unknown unknowns por dominio
    pub fn get_unknown_unknowns_stats(&self) -> HashMap<DomainType, usize> {
        let unknowns = self.unknown_unknowns.read().unwrap();
        let mut stats = HashMap::new();

        for unknown in unknowns.iter() {
            *stats.entry(unknown.domain).or_insert(0) += 1;
        }

        stats
    }

}

impl Default for PredictionLearningEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Feedback Loop para ajustar el motor de predicciones basado en datos reales
///
/// COHESIÓN: Solo acepta datos reales de ejecución, no mocks ni datos sintéticos
pub struct PredictionFeedbackLoop {
    learning_engine: Arc<PredictionLearningEngine>,
    accuracy_threshold: f64, // Umbral mínimo de accuracy aceptable (default: 70%)
    cost_accuracy_threshold: f64, // Umbral mínimo para cost estimates (default: 60%)
    min_samples_for_tuning: i64, // Mínimo de muestras antes de auto-tuning (default: 10)
}

impl PredictionFeedbackLoop {
    pub fn new(learning_engine: Arc<PredictionLearningEngine>) -> Self {
        Self {
            learning_engine,
            accuracy_threshold: 70.0,
            cost_accuracy_threshold: 60.0,
            min_samples_for_tuning: 10,
        }
    }

    /// Configurar thresholds personalizados
    pub fn with_thresholds(
        learning_engine: Arc<PredictionLearningEngine>,
        accuracy_threshold: f64,
        cost_accuracy_threshold: f64,
        min_samples_for_tuning: i64,
    ) -> Self {
        Self {
            learning_engine,
            accuracy_threshold,
            cost_accuracy_threshold,
            min_samples_for_tuning,
        }
    }

    /// Procesa una ejecución real y genera feedback para auto-tuning
    ///
    /// COHESIÓN: Solo registra datos reales de ejecución verificados
    pub fn process_feedback(&self, record: PredictionExecutionRecord) {
        self.learning_engine.record_execution(record.clone());

        let metrics_map = self.learning_engine.get_metrics();

        // Calcular promedio global de todos los dominios para alertas
        let all_metrics: Vec<_> = metrics_map.values().collect();
        let global_metrics = if all_metrics.is_empty() {
            PredictionAccuracyMetrics::default()
        } else {
            let n = all_metrics.len() as f64;
            PredictionAccuracyMetrics {
                prediction_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.prediction_accuracy_pct)
                    .sum::<f64>()
                    / n,
                cost_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.cost_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                time_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.time_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                impact_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.impact_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                confidence_calibration: all_metrics
                    .iter()
                    .map(|m| m.confidence_calibration)
                    .sum::<f64>()
                    / n,
                total_predictions_made: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_made)
                    .sum::<i64>(),
                total_predictions_executed: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_executed)
                    .sum::<i64>(),
            }
        };

        // Alertas si el accuracy decae bajo el umbral aceptable
        if global_metrics.total_predictions_executed >= self.min_samples_for_tuning {
            if global_metrics.prediction_accuracy_pct < self.accuracy_threshold {
                warn!(
                    "[PredictionFeedbackLoop] COHESIÓN ALERTA: Accuracy general {:.1}% < umbral {:.1}%",
                    global_metrics.prediction_accuracy_pct, self.accuracy_threshold
                );
            }

            if global_metrics.cost_estimate_accuracy_pct < self.cost_accuracy_threshold {
                warn!(
                    "[PredictionFeedbackLoop] COHESIÓN ALERTA: Accuracy de costos {:.1}% < umbral {:.1}%",
                    global_metrics.cost_estimate_accuracy_pct, self.cost_accuracy_threshold
                );
            }

            info!(
                "[PredictionFeedbackLoop] Learning: predictions={}, accuracy={:.1}%, cost_acc={:.1}%, calibración={:.3}",
                global_metrics.total_predictions_executed,
                global_metrics.prediction_accuracy_pct,
                global_metrics.cost_estimate_accuracy_pct,
                global_metrics.confidence_calibration
            );
        }
    }

    /// Obtener métricas actuales para dashboard (promedio global de todos los dominios)
    pub fn get_metrics(&self) -> PredictionAccuracyMetrics {
        let metrics_map = self.learning_engine.get_metrics();
        let all_metrics: Vec<_> = metrics_map.values().collect();

        if all_metrics.is_empty() {
            PredictionAccuracyMetrics::default()
        } else {
            let n = all_metrics.len() as f64;
            PredictionAccuracyMetrics {
                prediction_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.prediction_accuracy_pct)
                    .sum::<f64>()
                    / n,
                cost_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.cost_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                time_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.time_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                impact_estimate_accuracy_pct: all_metrics
                    .iter()
                    .map(|m| m.impact_estimate_accuracy_pct)
                    .sum::<f64>()
                    / n,
                confidence_calibration: all_metrics
                    .iter()
                    .map(|m| m.confidence_calibration)
                    .sum::<f64>()
                    / n,
                total_predictions_made: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_made)
                    .sum::<i64>(),
                total_predictions_executed: all_metrics
                    .iter()
                    .map(|m| m.total_predictions_executed)
                    .sum::<i64>(),
            }
        }
    }

    /// Verificar si hay suficientes datos para auto-tuning (usando promedio global)
    pub fn has_sufficient_data_for_tuning(&self) -> bool {
        let metrics = self.get_metrics();
        metrics.total_predictions_executed >= self.min_samples_for_tuning
    }

    /// Obtener referencia al learning engine (para acceso a métricas por dominio)
    pub fn get_learning_engine(&self) -> Arc<PredictionLearningEngine> {
        Arc::clone(&self.learning_engine)
    }
}

/// Learned thresholds para auto-tuning del PredictionEngine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearnedThresholds {
    pub confidence_adjustment_factor: f64, // Factor de ajuste de confianza
    pub impact_weight_adjustment: f64,     // Ajuste de peso de impacto
    pub risk_weight_adjustment: f64,       // Ajuste de peso de riesgo
    pub effort_weight_adjustment: f64,     // Ajuste de peso de esfuerzo
    pub last_updated: DateTime<Utc>,
}

impl Default for LearnedThresholds {
    fn default() -> Self {
        Self {
            confidence_adjustment_factor: 1.0,
            impact_weight_adjustment: 1.0,
            risk_weight_adjustment: 1.0,
            effort_weight_adjustment: 1.0,
            last_updated: Utc::now(),
        }
    }
}

/// PredictionTuner - Auto-tuning del PredictionEngine basado en datos reales
///
/// COHESIÓN: Solo ajusta thresholds cuando hay datos reales suficientes
/// INTUICIÓN: Learning continuo mejora la precisión de predicciones
pub struct PredictionTuner {
    feedback_loop: Arc<PredictionFeedbackLoop>,
    learned_thresholds: Arc<RwLock<LearnedThresholds>>,
    persistence_enabled: bool,
    pool: Option<Arc<PgPool>>,
}

impl PredictionTuner {
    pub fn new(feedback_loop: Arc<PredictionFeedbackLoop>) -> Self {
        Self {
            feedback_loop,
            learned_thresholds: Arc::new(RwLock::new(LearnedThresholds::default())),
            persistence_enabled: false,
            pool: None,
        }
    }

    pub fn with_database(feedback_loop: Arc<PredictionFeedbackLoop>, pool: Arc<PgPool>) -> Self {
        Self {
            feedback_loop,
            learned_thresholds: Arc::new(RwLock::new(LearnedThresholds::default())),
            persistence_enabled: true,
            pool: Some(pool),
        }
    }

    /// Habilitar persistencia de learned thresholds
    pub fn with_persistence(mut self, enabled: bool) -> Self {
        self.persistence_enabled = enabled;
        self
    }

    /// Auto-tune thresholds basado en métricas actuales
    ///
    /// INTUICIÓN: El sistema aprende de sus propias predicciones
    pub fn auto_tune(&self) -> Result<LearnedThresholds, String> {
        if !self.feedback_loop.has_sufficient_data_for_tuning() {
            return Err("Insufficient data for auto-tuning".to_string());
        }

        let metrics = self.feedback_loop.get_metrics(); // Ya devuelve promedio global
        let mut thresholds = self.learned_thresholds.write().unwrap();

        // Ajustar factor de confianza basado en calibración
        if metrics.confidence_calibration > 0.1 {
            // Overconfident - reducir confianza
            thresholds.confidence_adjustment_factor = 0.9;
        } else if metrics.confidence_calibration < -0.1 {
            // Underconfident - aumentar confianza
            thresholds.confidence_adjustment_factor = 1.1;
        } else {
            // Well calibrated
            thresholds.confidence_adjustment_factor = 1.0;
        }

        // Ajustar pesos basado en accuracy
        if metrics.impact_estimate_accuracy_pct < 70.0 {
            thresholds.impact_weight_adjustment = 0.8; // Reducir peso de impacto si no es preciso
        } else if metrics.impact_estimate_accuracy_pct > 85.0 {
            thresholds.impact_weight_adjustment = 1.2; // Aumentar peso si es muy preciso
        }

        if metrics.cost_estimate_accuracy_pct < 60.0 {
            thresholds.risk_weight_adjustment = 1.3; // Aumentar peso de riesgo si costos no son precisos
        }

        if metrics.time_estimate_accuracy_pct < 60.0 {
            thresholds.effort_weight_adjustment = 1.2; // Aumentar peso de esfuerzo si tiempo no es preciso
        }

        thresholds.last_updated = Utc::now();

        info!(
            "[PredictionTuner] Auto-tuned: conf_adj={:.2}, impact_adj={:.2}, risk_adj={:.2}, effort_adj={:.2}",
            thresholds.confidence_adjustment_factor,
            thresholds.impact_weight_adjustment,
            thresholds.risk_weight_adjustment,
            thresholds.effort_weight_adjustment
        );

        Ok(thresholds.clone())
    }

    /// Obtener thresholds actuales
    pub fn get_thresholds(&self) -> LearnedThresholds {
        self.learned_thresholds.read().unwrap().clone()
    }

    /// Aplicar thresholds aprendidos a una predicción base
    pub fn apply_thresholds(
        &self,
        base_confidence: f64,
        base_impact: f64,
        base_risk: f64,
        base_effort: f64,
    ) -> (f64, f64, f64, f64) {
        let thresholds = self.get_thresholds();

        let tuned_confidence =
            (base_confidence * thresholds.confidence_adjustment_factor).min(95.0);
        let tuned_impact = base_impact * thresholds.impact_weight_adjustment;
        let tuned_risk = base_risk * thresholds.risk_weight_adjustment;
        let tuned_effort = base_effort * thresholds.effort_weight_adjustment;

        (tuned_confidence, tuned_impact, tuned_risk, tuned_effort)
    }

    /// Guardar learned thresholds en base de datos
    pub async fn save_thresholds_to_db(&self) -> Result<(), String> {
        if !self.persistence_enabled {
            return Err("Persistence not enabled".to_string());
        }

        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let thresholds = self.get_thresholds();

        let query = r#"
            SELECT upsert_learned_thresholds(
                $1::decimal, $2::decimal, $3::decimal, $4::decimal
            )
        "#;

        sqlx::query(query)
            .bind(thresholds.confidence_adjustment_factor)
            .bind(thresholds.impact_weight_adjustment)
            .bind(thresholds.risk_weight_adjustment)
            .bind(thresholds.effort_weight_adjustment)
            .execute(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to save thresholds: {}", e))?;

        info!("[PredictionTuner] Learned thresholds saved to database");
        Ok(())
    }

    /// Cargar learned thresholds desde base de datos
    pub async fn load_thresholds_from_db(&self) -> Result<LearnedThresholds, String> {
        if !self.persistence_enabled {
            return Err("Persistence not enabled".to_string());
        }

        let pool = match &self.pool {
            Some(p) => p.clone(),
            None => return Err("Database pool not configured".to_string()),
        };

        let query = r#"
            SELECT
                confidence_adjustment_factor,
                impact_weight_adjustment,
                risk_weight_adjustment,
                effort_weight_adjustment,
                last_updated
            FROM get_latest_learned_thresholds()
        "#;

        let row = sqlx::query(query)
            .fetch_one(pool.as_ref())
            .await
            .map_err(|e| format!("Failed to load thresholds: {}", e))?;

        let thresholds = LearnedThresholds {
            confidence_adjustment_factor: row
                .try_get("confidence_adjustment_factor")
                .unwrap_or(1.0),
            impact_weight_adjustment: row.try_get("impact_weight_adjustment").unwrap_or(1.0),
            risk_weight_adjustment: row.try_get("risk_weight_adjustment").unwrap_or(1.0),
            effort_weight_adjustment: row.try_get("effort_weight_adjustment").unwrap_or(1.0),
            last_updated: row.try_get("last_updated").unwrap_or_else(|_| Utc::now()),
        };

        // Actualizar en memoria
        let mut current_thresholds = self.learned_thresholds.write().unwrap();
        *current_thresholds = thresholds.clone();
        drop(current_thresholds);

        info!("[PredictionTuner] Learned thresholds loaded from database");
        Ok(thresholds)
    }

    /// Auto-tune thresholds basado en métricas actuales con persistencia
    ///
    /// INTUICIÓN: El sistema aprende de sus propias predicciones
    pub async fn auto_tune_with_persistence(&self) -> Result<LearnedThresholds, String> {
        let thresholds = self.auto_tune()?;

        if self.persistence_enabled {
            self.save_thresholds_to_db().await?;
        }

        Ok(thresholds)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_learning_engine_creation() {
        let engine = PredictionLearningEngine::new();
        let metrics_map = engine.get_metrics();
        assert_eq!(metrics_map.len(), 0); // HashMap vacío al inicio
    }

    #[test]
    fn test_record_execution() {
        let engine = PredictionLearningEngine::new();

        let record = PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 80.0,
            actual_impact: 75.0,
            predicted_cost: 1000.0,
            actual_cost: 1100.0,
            predicted_time_hours: 10.0,
            actual_time_hours: 12.0,
            confidence_pct: 85.0,
            was_successful: true,
            executed_at: Utc::now(),
        };

        engine.record_execution(record);

        let metrics_map = engine.get_metrics();
        let tech_metrics = metrics_map.get(&DomainType::Technology).unwrap();
        assert_eq!(tech_metrics.total_predictions_executed, 1);
    }

    #[test]
    fn test_calibrate_confidence() {
        let engine = PredictionLearningEngine::new();

        // Sin datos históricos, debería devolver el mismo valor
        let calibrated = engine.calibrate_confidence(80.0, None);
        assert_eq!(calibrated, 80.0);
    }

    #[test]
    fn test_calibrate_confidence_overconfident() {
        let engine = PredictionLearningEngine::new();

        // Simular overconfidence en el dominio Technology
        let record = PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 80.0,
            actual_impact: 40.0, // Mucho menos que predicho
            predicted_cost: 1000.0,
            actual_cost: 1000.0,
            predicted_time_hours: 10.0,
            actual_time_hours: 10.0,
            confidence_pct: 90.0,
            was_successful: false, // Falló pero tenía alta confianza
            executed_at: Utc::now(),
        };
        engine.record_execution(record);

        let calibrated = engine.calibrate_confidence(90.0, Some(DomainType::Technology));
        assert!(calibrated < 90.0);
    }

    #[test]
    fn test_calibrate_confidence_underconfident() {
        let engine = PredictionLearningEngine::new();

        // Simular underconfidence en el dominio Technology
        let record = PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Technology,
            predicted_impact: 80.0,
            actual_impact: 80.0,
            predicted_cost: 1000.0,
            actual_cost: 1000.0,
            predicted_time_hours: 10.0,
            actual_time_hours: 10.0,
            confidence_pct: 50.0,
            was_successful: true, // Éxito pero con baja confianza
            executed_at: Utc::now(),
        };
        engine.record_execution(record);

        let calibrated = engine.calibrate_confidence(70.0, Some(DomainType::Technology));
        assert!(calibrated > 70.0);
    }

    #[test]
    fn test_prediction_tuner_persistence_disabled() {
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let feedback_loop = Arc::new(PredictionFeedbackLoop::new(learning_engine));
        let tuner = PredictionTuner::new(feedback_loop);

        assert_eq!(tuner.persistence_enabled, false);
        assert!(tuner.pool.is_none());
    }
}

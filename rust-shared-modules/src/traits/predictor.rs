//! Trait Predictor - Contrato compartido para sistemas de predicción
//!
//! Define la interfaz que todos los predictores deben implementar
//! para permitir polimorfismo y cambio de implementación sin touching callers.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Contexto de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionContext {
    pub domain: String,
    pub input: serde_json::Value,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Resultado de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Prediction {
    pub id: Uuid,
    pub prediction: serde_json::Value,
    pub confidence: f64,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Feedback de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Feedback {
    pub prediction_id: Uuid,
    pub actual_outcome: serde_json::Value,
    pub accepted: bool,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Métricas de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionMetrics {
    pub total_predictions: u64,
    pub accepted: u64,
    pub rejected: u64,
    pub accuracy: f64,
}

/// Error de predicción
#[derive(Debug, thiserror::Error)]
pub enum PredictionError {
    #[error("Invalid context: {0}")]
    InvalidContext(String),
    #[error("Prediction failed: {0}")]
    PredictionFailed(String),
    #[error("Learning failed: {0}")]
    LearningFailed(String),
}

/// Trait Predictor - Contrato para todos los sistemas de predicción
#[async_trait::async_trait]
pub trait Predictor {
    /// Realizar una predicción basada en el contexto
    async fn predict(&self, context: &PredictionContext) -> Result<Prediction, PredictionError>;

    /// Aprender del feedback de una predicción anterior
    async fn learn(&self, feedback: &Feedback) -> Result<(), PredictionError>;

    /// Obtener métricas de predicción
    async fn get_metrics(&self) -> Result<PredictionMetrics, PredictionError>;
}

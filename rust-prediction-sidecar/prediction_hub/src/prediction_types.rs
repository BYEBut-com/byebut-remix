//! Prediction Types - Tipos canónicos del Prediction Hub
//! Migrado desde rust-prediction-sidecar/src/prediction_modules/prediction_types.rs

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Categoría de predicción
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionCategory {
    Performance,
    Security,
    Cost,
    UserExperience,
    Scalability,
    RevenueGrowth,
    CustomerRetention,
    CarbonFootprint,
}

/// Fuente de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionSource {
    CodeAnalysis,
    MarketResearch,
    UserFeedback,
    TrendAnalysis,
    Manual,
}

/// Horizonte temporal
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimeHorizon {
    ShortTerm,  // 1-3 meses
    MediumTerm, // 3-12 meses
    LongTerm,   // 1-3 años
}

/// Predicción de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub category: PredictionCategory,
    pub impact_score: f64,   // 0-100
    pub risk_score: f64,     // 0-100
    pub effort_score: f64,   // 0-100
    pub priority_score: f64, // 0-100
    pub estimated_cost_usd: f64,
    pub estimated_time_hours: f64,
    pub roi_months: f64,
    pub confidence_pct: f64, // 0-100
    pub source: PredictionSource,
    pub implementation_steps: Vec<String>,
}

/// Predicción de escalabilidad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScalabilityForecast {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub current_users: u64,
    pub projected_users: u64,
    pub growth_rate_pct: f64,
    pub bottleneck: String,
    pub recommended_scaling: String,
    pub estimated_cost_usd: f64,
    pub confidence_pct: f64,
}

/// Predicción de costos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostProjection {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub cost_category: String,
    pub current_monthly_cost_usd: f64,
    pub projected_monthly_cost_usd: f64,
    pub cost_drivers: Vec<String>,
    pub optimization_opportunities: Vec<String>,
    pub estimated_savings_usd: f64,
    pub confidence_pct: f64,
}

/// Tipo unificado de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "prediction_type", rename_all = "snake_case")]
pub enum UnifiedPrediction {
    Optimization(OptimizationPrediction),
    Scalability(ScalabilityForecast),
    Cost(CostProjection),
}

/// Request para generar predicción
#[derive(Debug, Deserialize)]
pub struct GeneratePredictionRequest {
    pub category: PredictionCategory,
    pub description: String,
    pub source: PredictionSource,
}

/// Batch de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionBatch {
    pub batch_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub predictions: Vec<OptimizationPrediction>,
    pub total_estimated_cost_usd: f64,
    pub total_estimated_time_hours: f64,
    pub average_confidence_pct: f64,
}

/// Entrada del cache LRU de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedPrediction {
    pub prediction: OptimizationPrediction,
    pub cached_at: DateTime<Utc>,
    /// TTL en segundos
    pub ttl_secs: u64,
    pub hit_count: u64,
}

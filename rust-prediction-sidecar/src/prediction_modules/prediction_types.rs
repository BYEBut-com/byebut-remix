//! Prediction Types - Tipos de predicción simplificados para MVP

use crate::prediction_modules::imperial_intelligence_engine::ImpactEstimate;
use crate::prediction_modules::learning_engine::PredictionAccuracyMetrics;
use crate::prediction_modules::validation::{
    ConfidenceInterval, DataSource, ErrorMargin, Methodology, ValidationStatus,
};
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
    // Variantes migradas del legacy unified_prediction_engine
    MarketExpansion,
    TechnologyUpgrade,
    RegulatoryCompliance,
    Innovation,
    MarketPenetration,
    CompetitiveAdvantage,
    Reliability,
    Observability,
    TestCoverage,
    Documentation,
    COPPACompliance,
    GDPRKCompliance,
    ESGReporting,
    ParentalControlSafety,
    DigitalWellnessImpact,
    DeviceAgentSecurity,
    CloudCostOptimization,
    DatabasePerformance,
    CDNOptimization,
    EdgeComputing,
    RoadmapExecution,
}

/// Fuente de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionSource {
    CodeAnalysis,
    MarketResearch,
    UserFeedback,
    CompetitorAnalysis,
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
    // Campos de validación (migrados del legacy; serde default para compat)
    #[serde(default)]
    pub validation_status: ValidationStatus,
    #[serde(default)]
    pub data_sources: Vec<DataSource>,
    #[serde(default)]
    pub methodology: Option<Methodology>,
    #[serde(default)]
    pub confidence_interval: Option<ConfidenceInterval>,
    #[serde(default)]
    pub error_margin: Option<ErrorMargin>,
    #[serde(default)]
    pub assumptions: Vec<String>,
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
/// Acumulación de deuda técnica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtAccumulation {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub current_debt_score: f64, // 0-100
    pub projected_debt_score: f64,
    pub debt_categories: Vec<String>,
    pub impact_on_velocity: f64, // % de reducción en velocidad
    pub recommended_actions: Vec<String>,
    pub estimated_cost_to_fix_usd: f64,
    pub confidence_pct: f64,
}

/// Riesgo de dependencias
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyRisk {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub dependency_name: String,
    pub current_version: String,
    pub risk_level: RiskLevel,
    pub maintenance_status: String,
    pub security_vulnerabilities: u32,
    pub recommended_action: String,
    pub migration_cost_usd: f64,
    pub confidence_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Critical,
    High,
    Medium,
    Low,
}

/// Impacto de feature
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureImpact {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub feature_name: String,
    pub estimated_adoption_rate: f64, // % de usuarios
    pub impact_on_revenue_usd: f64,
    pub impact_on_user_retention: f64, // % de mejora
    pub technical_risk: f64,           // 0-100
    pub implementation_cost_usd: f64,
    pub time_to_market_months: f64,
    pub confidence_pct: f64,
    pub assumptions: Vec<String>,
}

/// Planificación de capacidad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CapacityPlanning {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub resource_type: String, // "cpu", "memory", "storage", "bandwidth"
    pub current_capacity: f64,
    pub projected_demand: f64,
    pub buffer_capacity_pct: f64,
    pub recommended_upgrade: String,
    pub estimated_cost_usd: f64,
    pub confidence_pct: f64,
}

/// Comportamiento de usuario
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserBehavior {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub behavior_type: String, // "engagement", "churn", "feature_usage"
    pub current_metric: f64,
    pub projected_metric: f64,
    pub influencing_factors: Vec<String>,
    pub recommended_interventions: Vec<String>,
    pub confidence_pct: f64,
}

/// Proyección de costos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceRisk {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub regulatory_framework: String,  // "COPPA", "GDPR-K", "HIPAA"
    pub current_compliance_score: f64, // 0-100
    pub risk_factors: Vec<String>,
    pub potential_fines_usd: f64,
    pub required_actions: Vec<String>,
    pub estimated_cost_to_comply_usd: f64,
    pub confidence_pct: f64,
}

/// Vulnerabilidad de seguridad predictiva
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityVulnerability {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub vulnerability_type: String,
    pub likelihood: f64,       // 0-100
    pub potential_impact: f64, // 0-100
    pub attack_vector: String,
    pub recommended_mitigation: String,
    pub estimated_cost_to_mitigate_usd: f64,
    pub confidence_pct: f64,
}

/// Degradación de performance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceDegradation {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub metric_name: String, // "latency", "throughput", "error_rate"
    pub current_value: f64,
    pub projected_value: f64,
    pub degradation_rate_pct: f64,
    pub root_causes: Vec<String>,
    pub recommended_optimizations: Vec<String>,
    pub estimated_cost_to_optimize_usd: f64,
    pub confidence_pct: f64,
}

/// Tipo unificado de predicción (reactiva o predictiva)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "prediction_type", rename_all = "snake_case")]
pub struct PredictionExecutionResult {
    pub prediction_id: Uuid,
    pub status: ExecutionStatus,
    pub actual_cost_usd: f64,
    pub actual_time_hours: f64,
    pub actual_impact: ImpactEstimate,
    pub errors: Vec<String>,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExecutionStatus {
    Pending,
    InProgress,
    Completed,
    Failed,
    Cancelled,
}

/// Auto-Tuner de hyperparámetros para el motor de predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionTuner {
    pub base_confidence_threshold: f64,
    pub priority_weight: f64,
    pub risk_tolerance: f64,
}

impl Default for PredictionTuner {
    fn default() -> Self {
        Self {
            base_confidence_threshold: 70.0,
            priority_weight: 1.0,
            risk_tolerance: 50.0,
        }
    }
}

impl PredictionTuner {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_database(_pool: Option<sqlx::PgPool>) -> Self {
        // Por ahora ignoramos el pool, pero mantenemos la firma para compatibilidad
        Self::default()
    }

    pub fn tune_hyperparameters(&mut self, metrics: &PredictionAccuracyMetrics) {
        if metrics.total_predictions_executed < 5 {
            return; // Not enough data yet
        }

        // Si el motor falla mucho en confianza (overconfident), ser más estrictos
        if metrics.confidence_calibration > 0.1 {
            self.base_confidence_threshold = (self.base_confidence_threshold + 5.0).min(90.0);
        } else if metrics.confidence_calibration < -0.1 {
            self.base_confidence_threshold = (self.base_confidence_threshold - 5.0).max(50.0);
        }

        // Ajustar pesos de prioridad según si los impactos se subestiman o sobrestiman
        if metrics.impact_estimate_accuracy_pct < 60.0 {
            self.priority_weight = 0.8; // Menos peso al impacto si no es preciso
        } else {
            self.priority_weight = 1.0;
        }
    }

    pub fn auto_tune(&self) -> Result<LearnedThresholds, String> {
        Ok(LearnedThresholds {
            confidence_adjustment_factor: self.base_confidence_threshold / 100.0,
            impact_weight_adjustment: self.priority_weight,
            risk_weight_adjustment: self.risk_tolerance / 100.0,
            effort_weight_adjustment: 1.0,
            last_updated: Utc::now(),
        })
    }

    pub fn get_thresholds(&self) -> LearnedThresholds {
        LearnedThresholds {
            confidence_adjustment_factor: self.base_confidence_threshold / 100.0,
            impact_weight_adjustment: self.priority_weight,
            risk_weight_adjustment: self.risk_tolerance / 100.0,
            effort_weight_adjustment: 1.0,
            last_updated: Utc::now(),
        }
    }
}


/// Umbrales aprendidos por el PredictionTuner (no existía en el legacy —
/// `auto_tune`/`get_thresholds` lo referenciaban sin definirlo)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearnedThresholds {
    pub confidence_adjustment_factor: f64,
    pub impact_weight_adjustment: f64,
    pub risk_weight_adjustment: f64,
    pub effort_weight_adjustment: f64,
    pub last_updated: DateTime<Utc>,
}

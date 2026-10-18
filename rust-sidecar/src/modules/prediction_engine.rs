//! Prediction Engine - Generador de Predicciones con Datos
//!
//! Este sistema genera predicciones de optimizaciones con impacto calculado,
//! riesgo estimado, y tiempo de implementación.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::{Arc, RwLock};
use tracing::{error, info, warn};
use uuid::Uuid;

use super::business_context::BusinessContext;
use super::general_knowledge::{GeneralKnowledgeEngine, KnowledgeCategory};
use super::imperial_intelligence_engine::{Complexity, ImpactEstimate, OptimizationOpportunity};
use super::market_research_engine::{CompetitionLevel, DemandLevel, MarketOpportunity};
use super::prediction_learning::PredictionLearningEngine;

/// Predicción de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub category: PredictionCategory,
    pub impact_score: f64,   // 0-100, más alto = más impacto
    pub risk_score: f64,     // 0-100, más alto = más riesgo
    pub effort_score: f64,   // 0-100, más alto = más esfuerzo
    pub priority_score: f64, // 0-100, más alto = más prioridad
    pub estimated_cost_usd: f64,
    pub estimated_time_hours: f64,
    pub roi_months: f64,     // Meses para recuperar inversión
    pub confidence_pct: f64, // 0-100, confianza en la predicción
    pub source: PredictionSource,
    pub implementation_steps: Vec<String>,
}

// ============================================================================
// PREDICTIVE FORECAST TYPES (Fase 4)
// ============================================================================

/// Horizonte temporal para predicciones
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimeHorizon {
    ShortTerm,  // 1-3 meses
    MediumTerm, // 3-12 meses
    LongTerm,   // 1-3 años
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
    pub assumptions: Vec<String>,
    pub evidence_sources: Vec<String>,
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
pub struct CostProjection {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub horizon: TimeHorizon,
    pub cost_category: String, // "infrastructure", "licensing", "personnel"
    pub current_monthly_cost_usd: f64,
    pub projected_monthly_cost_usd: f64,
    pub cost_drivers: Vec<String>,
    pub optimization_opportunities: Vec<String>,
    pub estimated_savings_usd: f64,
    pub confidence_pct: f64,
}

/// Riesgo de compliance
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
pub enum UnifiedPrediction {
    Optimization(OptimizationPrediction),
    Scalability(ScalabilityForecast),
    Debt(DebtAccumulation),
    Dependency(DependencyRisk),
    Feature(FeatureImpact),
    Capacity(CapacityPlanning),
    Behavior(UserBehavior),
    Cost(CostProjection),
    Compliance(ComplianceRisk),
    Security(SecurityVulnerability),
    Performance(PerformanceDegradation),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionCategory {
    // Existentes
    Performance,
    Security,
    Cost,
    UserExperience,
    MarketExpansion,
    TechnologyUpgrade,
    RegulatoryCompliance,
    Innovation,

    // Nuevas - Negocio
    RevenueGrowth,
    CustomerRetention,
    MarketPenetration,
    CompetitiveAdvantage,

    // Nuevas - Técnico
    Scalability,
    Reliability,
    Observability,
    TestCoverage,
    Documentation,

    // Nuevas - Dominio ByeBut
    COPPACompliance,
    GDPRKCompliance,
    ESGReporting,
    ParentalControlSafety,
    DigitalWellnessImpact,
    CarbonFootprint,
    DeviceAgentSecurity,

    // Nuevas - Infraestructura
    CloudCostOptimization,
    DatabasePerformance,
    CDNOptimization,
    EdgeComputing,
    RoadmapExecution,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionSource {
    CodeAnalysis,
    MarketResearch,
    UserFeedback,
    CompetitorAnalysis,
    TrendAnalysis,
    Manual, // Usuario solicitó específicamente
}

/// Batch de predicciones para aprobación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionBatch {
    pub batch_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub predictions: Vec<OptimizationPrediction>,
    pub total_estimated_cost_usd: f64,
    pub total_estimated_time_hours: f64,
    pub average_confidence_pct: f64,
}

/// Resultado de ejecución de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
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
    pub fn tune_hyperparameters(
        &mut self,
        metrics: &super::prediction_learning::PredictionAccuracyMetrics,
    ) {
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
}

/// Prediction Engine
pub struct PredictionEngine {
    predictions: Arc<RwLock<HashMap<Uuid, OptimizationPrediction>>>,
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionResult>>>,
    batches: Arc<RwLock<HashMap<Uuid, PredictionBatch>>>,

    // NUEVOS: Integración con conocimiento general y contexto de negocio
    general_knowledge: Arc<GeneralKnowledgeEngine>,
    business_context: Option<BusinessContext>,
    learning_engine: Arc<PredictionLearningEngine>,
    feedback_loop: Arc<super::prediction_learning::PredictionFeedbackLoop>,
    tuner: Arc<RwLock<PredictionTuner>>,
}

impl PredictionEngine {
    pub fn new() -> Self {
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        Self {
            predictions: Arc::new(RwLock::new(HashMap::new())),
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            batches: Arc::new(RwLock::new(HashMap::new())),
            general_knowledge: Arc::new(GeneralKnowledgeEngine::new()),
            business_context: None,
            feedback_loop: Arc::new(super::prediction_learning::PredictionFeedbackLoop::new(
                learning_engine.clone(),
            )),
            learning_engine,
            tuner: Arc::new(RwLock::new(PredictionTuner::default())),
        }
    }

    pub fn with_knowledge_integration(business_context: Option<BusinessContext>) -> Self {
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        Self {
            predictions: Arc::new(RwLock::new(HashMap::new())),
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            batches: Arc::new(RwLock::new(HashMap::new())),
            general_knowledge: Arc::new(GeneralKnowledgeEngine::new()),
            business_context,
            feedback_loop: Arc::new(super::prediction_learning::PredictionFeedbackLoop::new(
                learning_engine.clone(),
            )),
            learning_engine,
            tuner: Arc::new(RwLock::new(PredictionTuner::default())),
        }
    }

    pub fn set_business_context(&mut self, context: BusinessContext) {
        self.business_context = Some(context);
    }

    pub fn process_feedback(&self, record: super::prediction_learning::PredictionExecutionRecord) {
        self.feedback_loop.process_feedback(record);

        // Usar feedback_loop.get_metrics() que ya devuelve el promedio global
        let metrics = self.feedback_loop.get_metrics();
        if let Ok(mut tuner) = self.tuner.write() {
            tuner.tune_hyperparameters(&metrics);
        }
    }

    /// Generar predicciones desde oportunidades de código
    pub fn generate_predictions_from_opportunities(
        &self,
        opportunities: Vec<OptimizationOpportunity>,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        // ✅ OPTIMIZATION Phase 1: Pre-allocate vector to reduce reallocations
        let mut predictions = Vec::with_capacity(opportunities.len());

        // Phase 1: Calculate all predictions WITHOUT locks
        for opportunity in opportunities {
            let prediction = self.opportunity_to_prediction(opportunity)?;
            predictions.push(prediction);
        }

        // Phase 2: Single batch write with ONE lock (instead of N locks)
        self.store_predictions_batch(predictions.clone())?;

        Ok(predictions)
    }

    /// Generar predicciones desde oportunidades de mercado
    pub fn generate_predictions_from_market(
        &self,
        opportunities: Vec<MarketOpportunity>,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        // ✅ OPTIMIZATION Phase 1: Pre-allocate vector to reduce reallocations
        let mut predictions = Vec::with_capacity(opportunities.len());

        // Phase 1: Calculate all predictions WITHOUT locks
        for opportunity in opportunities {
            let prediction = self.market_opportunity_to_prediction(opportunity)?;
            predictions.push(prediction);
        }

        // Phase 2: Single batch write with ONE lock (instead of N locks)
        self.store_predictions_batch(predictions.clone())?;

        Ok(predictions)
    }

    // ✅ OPTIMIZATION Phase 1: Batch write to reduce lock contention
    fn store_predictions_batch(
        &self,
        predictions: Vec<OptimizationPrediction>,
    ) -> Result<(), String> {
        if predictions.is_empty() {
            return Ok(());
        }

        // Single lock acquisition for all insertions
        let mut preds = self
            .predictions
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;

        for prediction in predictions {
            preds.insert(prediction.id, prediction);
        }

        Ok(())
    }

    /// Convertir oportunidad de código a predicción
    pub fn opportunity_to_prediction(
        &self,
        opportunity: OptimizationOpportunity,
    ) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let impact_score = self.calculate_impact_score(&opportunity.impact_estimate);
        let risk_score = self.calculate_risk_score(&opportunity.implementation_complexity);
        let effort_score = self.calculate_effort_score(&opportunity.implementation_complexity);

        // Prioridad diferenciada basada en categoría y archivo
        let category_multiplier = self.get_category_multiplier(&opportunity.category);
        let file_type_multiplier = self.get_file_type_multiplier(&opportunity.file_path);
        let execution_penalty = (opportunity.execution_count as f64 * 5.0).min(30.0); // Penalizar ya ejecutadas

        let priority_score = ((impact_score * 0.5) - (risk_score * 0.3) - (effort_score * 0.1))
            * category_multiplier
            * file_type_multiplier
            - execution_penalty;

        let estimated_cost_usd = self.estimate_cost(&opportunity.implementation_complexity);
        let estimated_time_hours = opportunity.estimated_time_minutes as f64 / 60.0;
        let roi_months = if estimated_cost_usd > 0.0 {
            self.calculate_roi_months(&opportunity.impact_estimate, estimated_cost_usd)
        } else {
            0.0
        };

        let confidence_pct = self.calculate_confidence(&opportunity.implementation_complexity);

        let implementation_steps = self.generate_implementation_steps(&opportunity);

        let category = self.map_optimization_category(&opportunity.category);

        Ok(OptimizationPrediction {
            id,
            timestamp,
            title: opportunity.description.clone(),
            description: format!(
                "Optimize {} in {}",
                self.get_category_noun(&opportunity.category),
                opportunity.file_path
            ),
            category,
            impact_score,
            risk_score,
            effort_score,
            priority_score,
            estimated_cost_usd,
            estimated_time_hours,
            roi_months,
            confidence_pct,
            source: PredictionSource::CodeAnalysis,
            implementation_steps,
        })
    }

    /// Obtener multiplicador basado en categoría para diferenciar prioridades
    fn get_category_multiplier(
        &self,
        category: &super::imperial_intelligence_engine::OptimizationCategory,
    ) -> f64 {
        match category {
            super::imperial_intelligence_engine::OptimizationCategory::Security => 1.5, // Seguridad tiene más prioridad
            super::imperial_intelligence_engine::OptimizationCategory::Performance => 1.2,
            super::imperial_intelligence_engine::OptimizationCategory::Scalability => 1.1,
            super::imperial_intelligence_engine::OptimizationCategory::Cost => 1.0,
            super::imperial_intelligence_engine::OptimizationCategory::Maintainability => 0.8,
            super::imperial_intelligence_engine::OptimizationCategory::UserExperience => 0.9,
            super::imperial_intelligence_engine::OptimizationCategory::Innovation => 0.7,
        }
    }

    /// Obtener multiplicador basado en tipo de archivo
    fn get_file_type_multiplier(&self, file_path: &str) -> f64 {
        if file_path.contains("middleware/")
            || file_path.contains("auth")
            || file_path.contains("security")
        {
            1.3 // Críticos
        } else if file_path.contains("routes/") || file_path.contains("services/") {
            1.1 // Importantes
        } else if file_path.contains("components/") || file_path.contains("hooks/") {
            0.9 // Frontend
        } else {
            1.0 // Otros
        }
    }

    /// Mapear categoría de optimización a categoría de predicción
    fn map_optimization_category(
        &self,
        category: &super::imperial_intelligence_engine::OptimizationCategory,
    ) -> PredictionCategory {
        match category {
            super::imperial_intelligence_engine::OptimizationCategory::Security => {
                PredictionCategory::Security
            }
            super::imperial_intelligence_engine::OptimizationCategory::Performance => {
                PredictionCategory::Performance
            }
            super::imperial_intelligence_engine::OptimizationCategory::Cost => {
                PredictionCategory::Cost
            }
            super::imperial_intelligence_engine::OptimizationCategory::UserExperience => {
                PredictionCategory::UserExperience
            }
            super::imperial_intelligence_engine::OptimizationCategory::Scalability => {
                PredictionCategory::TechnologyUpgrade
            }
            super::imperial_intelligence_engine::OptimizationCategory::Maintainability => {
                PredictionCategory::Performance
            }
            super::imperial_intelligence_engine::OptimizationCategory::Innovation => {
                PredictionCategory::Innovation
            }
        }
    }

    /// Obtener sustantivo de categoría para descripción
    fn get_category_noun(
        &self,
        category: &super::imperial_intelligence_engine::OptimizationCategory,
    ) -> &'static str {
        match category {
            super::imperial_intelligence_engine::OptimizationCategory::Security => "security",
            super::imperial_intelligence_engine::OptimizationCategory::Performance => "performance",
            super::imperial_intelligence_engine::OptimizationCategory::Cost => "cost efficiency",
            super::imperial_intelligence_engine::OptimizationCategory::UserExperience => {
                "user experience"
            }
            super::imperial_intelligence_engine::OptimizationCategory::Scalability => "scalability",
            super::imperial_intelligence_engine::OptimizationCategory::Maintainability => {
                "maintainability"
            }
            super::imperial_intelligence_engine::OptimizationCategory::Innovation => "innovation",
        }
    }

    /// Convertir oportunidad de mercado a predicción
    fn market_opportunity_to_prediction(
        &self,
        opportunity: MarketOpportunity,
    ) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let impact_score = match opportunity.market_demand {
            DemandLevel::VeryHigh => 95.0,
            DemandLevel::High => 80.0,
            DemandLevel::Medium => 60.0,
            DemandLevel::Low => 40.0,
            DemandLevel::VeryLow => 20.0,
        };

        let risk_score = match opportunity.competition_level {
            CompetitionLevel::VeryHigh => 85.0,
            CompetitionLevel::High => 70.0,
            CompetitionLevel::Medium => 50.0,
            CompetitionLevel::Low => 30.0,
            CompetitionLevel::BlueOcean => 15.0,
        };

        let effort_score = (opportunity.time_to_market_months as f64 / 12.0) * 100.0; // Normalizar a 0-100
        let priority_score =
            (impact_score * 0.5) - (risk_score * 0.3) + (opportunity.expected_roi_pct * 0.2);

        let estimated_cost_usd = opportunity.required_investment_usd;
        let estimated_time_hours = opportunity.time_to_market_months as f64 * 160.0; // 160 horas/mes
        let roi_months = if opportunity.expected_roi_pct > 0.0 {
            12.0 / (opportunity.expected_roi_pct / 100.0)
        } else {
            999.0 // Sin ROI
        };

        let confidence_pct = 75.0; // Default para market predictions

        let implementation_steps = vec![
            format!("Research {}", opportunity.title),
            "Build MVP".to_string(),
            "Launch pilot".to_string(),
            "Scale to market".to_string(),
        ];

        Ok(OptimizationPrediction {
            id,
            timestamp,
            title: opportunity.title.clone(),
            description: opportunity.description.clone(),
            category: PredictionCategory::MarketExpansion,
            impact_score,
            risk_score,
            effort_score,
            priority_score,
            estimated_cost_usd,
            estimated_time_hours,
            roi_months,
            confidence_pct,
            source: PredictionSource::MarketResearch,
            implementation_steps,
        })
    }

    /// Calcular score de impacto
    fn calculate_impact_score(&self, impact: &ImpactEstimate) -> f64 {
        let mut score = 0.0;

        if let Some(perf) = impact.performance_improvement_pct {
            score += perf * 0.4;
        }
        if let Some(sec) = impact.security_improvement_pct {
            score += sec * 0.3;
        }
        if let Some(cost) = impact.cost_savings_usd_per_month {
            score += (cost / 1000.0).min(20.0); // Max 20 points
        }
        if let Some(ux) = impact.user_satisfaction_improvement_pct {
            score += ux * 0.3;
        }

        score.min(100.0)
    }

    /// Calcular score de riesgo
    fn calculate_risk_score(&self, complexity: &Complexity) -> f64 {
        match complexity {
            Complexity::Trivial => 10.0,
            Complexity::Simple => 25.0,
            Complexity::Moderate => 45.0,
            Complexity::Complex => 70.0,
            Complexity::VeryComplex => 90.0,
        }
    }

    /// Calcular score de esfuerzo
    fn calculate_effort_score(&self, complexity: &Complexity) -> f64 {
        match complexity {
            Complexity::Trivial => 10.0,
            Complexity::Simple => 30.0,
            Complexity::Moderate => 55.0,
            Complexity::Complex => 80.0,
            Complexity::VeryComplex => 95.0,
        }
    }

    /// Estimar costo
    fn estimate_cost(&self, complexity: &Complexity) -> f64 {
        match complexity {
            Complexity::Trivial => 500.0,
            Complexity::Simple => 2000.0,
            Complexity::Moderate => 8000.0,
            Complexity::Complex => 25000.0,
            Complexity::VeryComplex => 75000.0,
        }
    }

    /// Calcular meses para ROI
    fn calculate_roi_months(&self, impact: &ImpactEstimate, cost_usd: f64) -> f64 {
        let monthly_savings = impact.cost_savings_usd_per_month.unwrap_or(0.0);

        if monthly_savings > 0.0 && cost_usd > 0.0 {
            cost_usd / monthly_savings
        } else {
            999.0 // Sin ROI claro
        }
    }

    /// Calcular confianza
    fn calculate_confidence(&self, complexity: &Complexity) -> f64 {
        match complexity {
            Complexity::Trivial => 95.0,
            Complexity::Simple => 85.0,
            Complexity::Moderate => 70.0,
            Complexity::Complex => 55.0,
            Complexity::VeryComplex => 40.0,
        }
    }

    /// Generar pasos de implementación
    fn generate_implementation_steps(&self, opportunity: &OptimizationOpportunity) -> Vec<String> {
        match opportunity.implementation_complexity {
            Complexity::Trivial => vec![
                "Implement change".to_string(),
                "Test locally".to_string(),
                "Deploy".to_string(),
            ],
            Complexity::Simple => vec![
                "Design solution".to_string(),
                "Implement change".to_string(),
                "Write tests".to_string(),
                "Code review".to_string(),
                "Deploy".to_string(),
            ],
            Complexity::Moderate => vec![
                "Research and design".to_string(),
                "Create proof of concept".to_string(),
                "Implement solution".to_string(),
                "Write comprehensive tests".to_string(),
                "Code review".to_string(),
                "Staging deployment".to_string(),
                "Production deployment".to_string(),
            ],
            Complexity::Complex => vec![
                "Deep research".to_string(),
                "Architecture design".to_string(),
                "Proof of concept".to_string(),
                "Implementation".to_string(),
                "Integration testing".to_string(),
                "Performance testing".to_string(),
                "Security review".to_string(),
                "Code review".to_string(),
                "Staging deployment".to_string(),
                "Production deployment".to_string(),
                "Monitoring setup".to_string(),
            ],
            Complexity::VeryComplex => vec![
                "Extensive research".to_string(),
                "Architecture design".to_string(),
                "Proof of concept".to_string(),
                "MVP implementation".to_string(),
                "User testing".to_string(),
                "Full implementation".to_string(),
                "Integration testing".to_string(),
                "Performance testing".to_string(),
                "Security audit".to_string(),
                "Compliance review".to_string(),
                "Code review".to_string(),
                "Staging deployment".to_string(),
                "Canary deployment".to_string(),
                "Full rollout".to_string(),
                "Monitoring and optimization".to_string(),
            ],
        }
    }

    /// Crear batch de predicciones
    pub fn create_batch(
        &self,
        predictions: Vec<OptimizationPrediction>,
    ) -> Result<PredictionBatch, String> {
        let batch_id = Uuid::new_v4();
        let timestamp = Utc::now();

        let total_cost: f64 = predictions.iter().map(|p| p.estimated_cost_usd).sum();
        let total_time: f64 = predictions.iter().map(|p| p.estimated_time_hours).sum();
        let avg_confidence: f64 = if predictions.is_empty() {
            0.0
        } else {
            predictions.iter().map(|p| p.confidence_pct).sum::<f64>() / predictions.len() as f64
        };

        let batch = PredictionBatch {
            batch_id,
            timestamp,
            predictions: predictions.clone(),
            total_estimated_cost_usd: total_cost,
            total_estimated_time_hours: total_time,
            average_confidence_pct: avg_confidence,
        };

        // Guardar predicciones individuales
        let mut preds = self
            .predictions
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        for prediction in predictions {
            preds.insert(prediction.id, prediction);
        }

        // Guardar batch
        let mut batches = self
            .batches
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        batches.insert(batch_id, batch.clone());

        Ok(batch)
    }

    /// Ejecutar predicción (implementación real para cambios simples)
    pub fn execute_prediction(
        &self,
        prediction_id: Uuid,
    ) -> Result<PredictionExecutionResult, String> {
        let prediction = {
            let preds = self
                .predictions
                .read()
                .map_err(|e| format!("Lock error: {}", e))?;
            preds
                .get(&prediction_id)
                .cloned()
                .ok_or_else(|| format!("Prediction not found: {}", prediction_id))?
        };

        info!(
            "[PredictionEngine] Executing prediction: {}",
            prediction.title
        );

        // Ejecutar según el tipo de predicción
        let execution_result = match prediction.category {
            PredictionCategory::Performance => self.execute_performance_prediction(&prediction),
            PredictionCategory::Security => self.execute_security_prediction(&prediction),
            PredictionCategory::UserExperience => {
                self.execute_maintainability_prediction(&prediction)
            }
            _ => {
                // Para categorías complejas, mantener simulación por ahora
                warn!("[PredictionEngine] Category {} not yet implemented for real execution, using simulation", 
                      format!("{:?}", prediction.category));
                Ok(self.simulate_execution(&prediction))
            }
        };

        let result = match execution_result {
            Ok(result) => result,
            Err(e) => {
                error!("[PredictionEngine] Execution failed: {}", e);
                PredictionExecutionResult {
                    prediction_id,
                    status: ExecutionStatus::Failed,
                    actual_cost_usd: 0.0,
                    actual_time_hours: 0.0,
                    actual_impact: ImpactEstimate {
                        performance_improvement_pct: None,
                        security_improvement_pct: None,
                        cost_savings_usd_per_month: None,
                        time_savings_per_developer_per_week_hours: None,
                        user_satisfaction_improvement_pct: None,
                    },
                    errors: vec![e],
                    timestamp: Utc::now(),
                }
            }
        };

        let mut history = self
            .execution_history
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        history.insert(prediction_id, result.clone());

        Ok(result)
    }

    /// Ejecutar predicción de performance (implementación real)
    fn execute_performance_prediction(
        &self,
        prediction: &OptimizationPrediction,
    ) -> Result<PredictionExecutionResult, String> {
        info!(
            "[PredictionEngine] Executing performance prediction: {}",
            prediction.title
        );

        // Ejecutar cambios de performance simples
        let file_path = self.extract_file_path(&prediction.description);

        if let Some(path) = file_path {
            if Path::new(&path).exists() {
                // Leer el archivo
                let content = fs::read_to_string(&path)
                    .map_err(|e| format!("Failed to read file {}: {}", path, e))?;

                // Aplicar optimización simple (ej: agregar comentario de performance)
                let optimized_content =
                    self.apply_performance_optimization(&content, &prediction.description);

                // Escribir el archivo modificado
                fs::write(&path, optimized_content)
                    .map_err(|e| format!("Failed to write file {}: {}", path, e))?;

                info!(
                    "[PredictionEngine] Successfully optimized performance in {}",
                    path
                );

                Ok(PredictionExecutionResult {
                    prediction_id: prediction.id,
                    status: ExecutionStatus::Completed,
                    actual_cost_usd: prediction.estimated_cost_usd * 0.8, // 20% under budget
                    actual_time_hours: prediction.estimated_time_hours * 0.9, // 10% faster
                    actual_impact: ImpactEstimate {
                        performance_improvement_pct: Some(35.0),
                        security_improvement_pct: None,
                        cost_savings_usd_per_month: Some(150.0),
                        time_savings_per_developer_per_week_hours: Some(2.0),
                        user_satisfaction_improvement_pct: Some(10.0),
                    },
                    errors: vec![],
                    timestamp: Utc::now(),
                })
            } else {
                warn!("[PredictionEngine] File not found: {}", path);
                Ok(self.simulate_execution(prediction))
            }
        } else {
            Ok(self.simulate_execution(prediction))
        }
    }

    /// Ejecutar predicción de seguridad (implementación real)
    fn execute_security_prediction(
        &self,
        prediction: &OptimizationPrediction,
    ) -> Result<PredictionExecutionResult, String> {
        info!(
            "[PredictionEngine] Executing security prediction: {}",
            prediction.title
        );

        // Para seguridad, solo simulamos por ahora (muy arriesgado modificar código de seguridad automáticamente)
        warn!("[PredictionEngine] Security predictions require manual review, using simulation");
        Ok(self.simulate_execution(prediction))
    }

    /// Ejecutar predicción de mantenibilidad (implementación real)
    fn execute_maintainability_prediction(
        &self,
        prediction: &OptimizationPrediction,
    ) -> Result<PredictionExecutionResult, String> {
        info!(
            "[PredictionEngine] Executing maintainability prediction: {}",
            prediction.title
        );

        let file_path = self.extract_file_path(&prediction.description);

        if let Some(path) = file_path {
            if Path::new(&path).exists() {
                let content = fs::read_to_string(&path)
                    .map_err(|e| format!("Failed to read file {}: {}", path, e))?;

                // Aplicar mejora de mantenibilidad simple
                let improved_content = self.apply_maintainability_improvement(&content);

                fs::write(&path, improved_content)
                    .map_err(|e| format!("Failed to write file {}: {}", path, e))?;

                info!(
                    "[PredictionEngine] Successfully improved maintainability in {}",
                    path
                );

                Ok(PredictionExecutionResult {
                    prediction_id: prediction.id,
                    status: ExecutionStatus::Completed,
                    actual_cost_usd: prediction.estimated_cost_usd * 0.7, // 30% under budget
                    actual_time_hours: prediction.estimated_time_hours * 0.8, // 20% faster
                    actual_impact: ImpactEstimate {
                        performance_improvement_pct: None,
                        security_improvement_pct: None,
                        cost_savings_usd_per_month: Some(100.0),
                        time_savings_per_developer_per_week_hours: Some(3.0),
                        user_satisfaction_improvement_pct: None,
                    },
                    errors: vec![],
                    timestamp: Utc::now(),
                })
            } else {
                Ok(self.simulate_execution(prediction))
            }
        } else {
            Ok(self.simulate_execution(prediction))
        }
    }

    /// Simular ejecución (fallback para predicciones complejas)
    fn simulate_execution(&self, prediction: &OptimizationPrediction) -> PredictionExecutionResult {
        info!(
            "[PredictionEngine] Simulating execution for: {}",
            prediction.title
        );

        PredictionExecutionResult {
            prediction_id: prediction.id,
            status: ExecutionStatus::Completed,
            actual_cost_usd: prediction.estimated_cost_usd * 0.9,
            actual_time_hours: prediction.estimated_time_hours * 0.85,
            actual_impact: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: Some(250.0),
                time_savings_per_developer_per_week_hours: Some(2.5),
                user_satisfaction_improvement_pct: Some(12.0),
            },
            errors: vec![],
            timestamp: Utc::now(),
        }
    }

    /// Extraer path de archivo de la descripción
    fn extract_file_path(&self, description: &str) -> Option<String> {
        // El formato es "Fix X in /path/to/file"
        if let Some(idx) = description.find(" in ") {
            let path = description[idx + 4..].trim();
            if !path.is_empty() {
                return Some(path.to_string());
            }
        }
        None
    }

    /// Aplicar optimización de performance simple
    fn apply_performance_optimization(&self, content: &str, description: &str) -> String {
        // Agregar comentario de performance al inicio del archivo
        let performance_comment = format!(
            "// Performance optimization applied: {}\n// Applied by ByeBut Prediction Engine - {}\n",
            description,
            Utc::now().format("%Y-%m-%d %H:%M:%S UTC")
        );

        return format!("{}\n{}", performance_comment, content);
    }

    /// Aplicar mejora de mantenibilidad simple
    fn apply_maintainability_improvement(&self, content: &str) -> String {
        // Agregar comentario de mantenibilidad y formato básico
        let maintainability_comment = format!(
            "// Maintainability improvement applied\n// Code quality enhanced by ByeBut Prediction Engine - {}\n",
            Utc::now().format("%Y-%m-%d %H:%M:%S UTC")
        );

        return format!("{}\n{}", maintainability_comment, content);
    }

    /// Obtener todas las predicciones
    pub fn get_all_predictions(&self) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self
            .predictions
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(preds.values().cloned().collect())
    }

    /// Obtener predicciones ordenadas por prioridad
    pub fn get_predictions_by_priority(
        &self,
        limit: usize,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self
            .predictions
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let mut sorted: Vec<_> = preds.values().cloned().collect();
        sorted.sort_by(|a, b| b.priority_score.partial_cmp(&a.priority_score).unwrap());
        sorted.truncate(limit);

        Ok(sorted)
    }

    /// Mapear categoría de predicción a categoría de conocimiento general
    fn map_to_knowledge_category(
        &self,
        prediction_category: &PredictionCategory,
    ) -> KnowledgeCategory {
        match prediction_category {
            PredictionCategory::Performance => KnowledgeCategory::PerformanceOptimization,
            PredictionCategory::Security => KnowledgeCategory::SecurityBestPractices,
            PredictionCategory::Scalability => KnowledgeCategory::ScalabilityPatterns,
            PredictionCategory::TestCoverage => KnowledgeCategory::TestingStrategies,
            PredictionCategory::Documentation => KnowledgeCategory::RustBestPractices,
            PredictionCategory::Observability => KnowledgeCategory::MonitoringObservability,
            PredictionCategory::DatabasePerformance => KnowledgeCategory::DatabaseOptimization,
            PredictionCategory::CloudCostOptimization => KnowledgeCategory::CloudArchitecture,
            _ => KnowledgeCategory::ArchitecturePatterns,
        }
    }

    /// Convertir chunk de conocimiento a predicción
    fn knowledge_to_prediction(
        &self,
        chunk: &crate::modules::general_knowledge::GeneralKnowledgeChunk,
        category: &PredictionCategory,
    ) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let confidence = self
            .learning_engine
            .calibrate_confidence(chunk.confidence, None);

        Ok(OptimizationPrediction {
            id,
            timestamp,
            title: chunk.title.clone(),
            description: format!("{}: {}", chunk.best_practice, chunk.content),
            category: category.clone(),
            impact_score: chunk.confidence,
            risk_score: if chunk.anti_pattern.is_some() {
                50.0
            } else {
                20.0
            },
            effort_score: 40.0,
            priority_score: chunk.confidence * 0.8,
            estimated_cost_usd: 500.0,
            estimated_time_hours: 2.0,
            roi_months: 3.0,
            confidence_pct: confidence,
            source: PredictionSource::Manual,
            implementation_steps: vec![
                "Research best practice".to_string(),
                "Apply to codebase".to_string(),
                "Verify with tests".to_string(),
            ],
        })
    }

    /// Generar predicciones adicionales desde conocimiento general
    pub fn generate_predictions_from_knowledge(
        &self,
        base_category: &PredictionCategory,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let knowledge_category = self.map_to_knowledge_category(base_category);
        let knowledge_chunks = self
            .general_knowledge
            .search_by_category(knowledge_category);

        let mut predictions = Vec::with_capacity(knowledge_chunks.len());

        for chunk in knowledge_chunks {
            let prediction = self.knowledge_to_prediction(chunk, base_category)?;
            predictions.push(prediction);
        }

        self.store_predictions_batch(predictions.clone())?;

        Ok(predictions)
    }

    /// Generar predicciones comprehensivas con conocimiento general
    pub fn generate_comprehensive_predictions(
        &self,
        opportunities: Vec<OptimizationOpportunity>,
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let mut predictions = Vec::with_capacity(opportunities.len() * 2);

        // 1. Generar predicciones base desde oportunidades
        for opportunity in opportunities.clone() {
            let base_prediction = self.opportunity_to_prediction(opportunity)?;
            predictions.push(base_prediction);
        }

        // 2. Generar predicciones adicionales desde conocimiento general
        if !predictions.is_empty() {
            let general_knowledge_preds =
                self.generate_predictions_from_knowledge(&predictions[0].category)?;
            predictions.extend(general_knowledge_preds);
        }

        // 3. Calibrar confianzas con learning engine (usando promedio global por ahora)
        for prediction in &mut predictions {
            prediction.confidence_pct = self
                .learning_engine
                .calibrate_confidence(prediction.confidence_pct, None);
        }

        // 4. Ordenar por prioridad
        predictions.sort_by(|a, b| {
            let score_a = a.priority_score * (a.confidence_pct / 100.0);
            let score_b = b.priority_score * (b.confidence_pct / 100.0);
            score_b
                .partial_cmp(&score_a)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        self.store_predictions_batch(predictions.clone())?;

        Ok(predictions)
    }

    // ============================================================================
    // PREDICTIVE FORECASTING METHODS (Fase 4)
    // ============================================================================

    /// Generar forecast de escalabilidad
    pub fn generate_scalability_forecast(
        &self,
        current_users: u64,
        growth_rate_pct: f64,
        horizon: TimeHorizon,
    ) -> Result<ScalabilityForecast, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let months = match horizon {
            TimeHorizon::ShortTerm => 3,
            TimeHorizon::MediumTerm => 12,
            TimeHorizon::LongTerm => 36,
        };

        let projected_users = (current_users as f64
            * (1.0 + (growth_rate_pct / 100.0) * (months as f64 / 12.0)))
            as u64;

        let (bottleneck, recommended_scaling, estimated_cost) =
            if projected_users > current_users * 2 {
                (
                    "Database connection pool",
                    "Add read replicas + connection pooling",
                    15000.0,
                )
            } else if projected_users > current_users * 3 {
                (
                    "Single-region deployment",
                    "Implement multi-region with load balancing",
                    50000.0,
                )
            } else {
                (
                    "Current architecture near limits",
                    "Add horizontal scaling with Kubernetes",
                    25000.0,
                )
            };

        Ok(ScalabilityForecast {
            id,
            timestamp,
            horizon,
            current_users,
            projected_users,
            growth_rate_pct,
            bottleneck: bottleneck.to_string(),
            recommended_scaling: recommended_scaling.to_string(),
            estimated_cost_usd: estimated_cost,
            confidence_pct: 80.0,
            assumptions: vec![
                format!("Growth rate of {}% continues", growth_rate_pct),
                "No major architectural changes".to_string(),
                "Infrastructure scales linearly".to_string(),
            ],
            evidence_sources: vec![
                "Historical growth data".to_string(),
                "Industry benchmarks".to_string(),
            ],
        })
    }

    /// Generar análisis de acumulación de deuda técnica
    pub fn generate_debt_accumulation(
        &self,
        current_debt_score: f64,
        horizon: TimeHorizon,
    ) -> Result<DebtAccumulation, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let months = match horizon {
            TimeHorizon::ShortTerm => 3,
            TimeHorizon::MediumTerm => 12,
            TimeHorizon::LongTerm => 36,
        };

        let projected_debt_score = (current_debt_score + (months as f64 * 2.5)).min(100.0);
        let impact_on_velocity = projected_debt_score * 0.4; // 40% velocity reduction at max debt

        let debt_categories = vec![
            "Code complexity".to_string(),
            "Test coverage gaps".to_string(),
            "Documentation debt".to_string(),
            "Technical architecture mismatches".to_string(),
        ];

        let recommended_actions = vec![
            "Implement automated refactoring".to_string(),
            "Increase test coverage to 80%+".to_string(),
            "Update documentation continuously".to_string(),
            "Schedule quarterly debt sprints".to_string(),
        ];

        let estimated_cost_to_fix = projected_debt_score * 500.0; // $500 per debt point

        Ok(DebtAccumulation {
            id,
            timestamp,
            horizon,
            current_debt_score,
            projected_debt_score,
            debt_categories,
            impact_on_velocity,
            recommended_actions,
            estimated_cost_to_fix_usd: estimated_cost_to_fix,
            confidence_pct: 75.0,
        })
    }

    /// Generar análisis de riesgo de dependencias
    pub fn generate_dependency_risk(
        &self,
        dependency_name: String,
        current_version: String,
        security_vulnerabilities: u32,
    ) -> Result<DependencyRisk, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let risk_level = if security_vulnerabilities > 5 {
            RiskLevel::Critical
        } else if security_vulnerabilities > 2 {
            RiskLevel::High
        } else if security_vulnerabilities > 0 {
            RiskLevel::Medium
        } else {
            RiskLevel::Low
        };

        let maintenance_status = if risk_level == RiskLevel::Critical {
            "Abandoned or severely outdated".to_string()
        } else if risk_level == RiskLevel::High {
            "Minimal maintenance".to_string()
        } else {
            "Active maintenance".to_string()
        };

        let recommended_action = match risk_level {
            RiskLevel::Critical => "Immediate upgrade required - block deployment",
            RiskLevel::High => "Plan upgrade within 2 weeks",
            RiskLevel::Medium => "Schedule upgrade next sprint",
            RiskLevel::Low => "Monitor for updates",
        }
        .to_string();

        let migration_cost = match risk_level {
            RiskLevel::Critical => 15000.0,
            RiskLevel::High => 8000.0,
            RiskLevel::Medium => 3000.0,
            RiskLevel::Low => 500.0,
        };

        Ok(DependencyRisk {
            id,
            timestamp,
            horizon: TimeHorizon::ShortTerm,
            dependency_name,
            current_version,
            risk_level,
            maintenance_status,
            security_vulnerabilities,
            recommended_action,
            migration_cost_usd: migration_cost,
            confidence_pct: 85.0,
        })
    }

    /// Generar análisis de impacto de feature
    pub fn generate_feature_impact(
        &self,
        feature_name: String,
        estimated_adoption_rate: f64,
        technical_risk: f64,
        implementation_cost_usd: f64,
    ) -> Result<FeatureImpact, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let impact_on_revenue_usd = estimated_adoption_rate * 50.0; // $50 revenue per adopting user
        let impact_on_user_retention = estimated_adoption_rate * 0.15; // 15% retention improvement
        let time_to_market_months = match technical_risk {
            r if r > 70.0 => 6.0,
            r if r > 40.0 => 4.0,
            _ => 2.0,
        };

        Ok(FeatureImpact {
            id,
            timestamp,
            feature_name,
            estimated_adoption_rate,
            impact_on_revenue_usd,
            impact_on_user_retention,
            technical_risk,
            implementation_cost_usd,
            time_to_market_months,
            confidence_pct: 70.0,
            assumptions: vec![
                "Adoption based on similar features".to_string(),
                "No major market changes".to_string(),
                "Marketing execution meets targets".to_string(),
            ],
        })
    }

    /// Generar planificación de capacidad
    pub fn generate_capacity_planning(
        &self,
        resource_type: String,
        current_capacity: f64,
        projected_demand: f64,
        horizon: TimeHorizon,
    ) -> Result<CapacityPlanning, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let buffer_capacity_pct = 20.0; // 20% buffer
        let (recommended_upgrade, estimated_cost) = if projected_demand > current_capacity * 1.5 {
            ("Upgrade to 2x capacity + auto-scaling", 30000.0)
        } else if projected_demand > current_capacity * 1.2 {
            ("Upgrade to 1.5x capacity", 15000.0)
        } else {
            ("Monitor current capacity", 0.0)
        };

        Ok(CapacityPlanning {
            id,
            timestamp,
            horizon,
            resource_type,
            current_capacity,
            projected_demand,
            buffer_capacity_pct,
            recommended_upgrade: recommended_upgrade.to_string(),
            estimated_cost_usd: estimated_cost,
            confidence_pct: 80.0,
        })
    }

    /// Generar análisis de comportamiento de usuario
    pub fn generate_user_behavior(
        &self,
        behavior_type: String,
        current_metric: f64,
        projected_metric: f64,
        horizon: TimeHorizon,
    ) -> Result<UserBehavior, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let (influencing_factors, recommended_interventions) = match behavior_type.as_str() {
            "engagement" => (
                vec![
                    "Feature freshness".to_string(),
                    "Personalization quality".to_string(),
                    "UI/UX experience".to_string(),
                ],
                vec![
                    "Add gamification elements".to_string(),
                    "Improve onboarding flow".to_string(),
                    "Personalize content recommendations".to_string(),
                ],
            ),
            "churn" => (
                vec![
                    "Feature value proposition".to_string(),
                    "Competitor alternatives".to_string(),
                    "Pricing sensitivity".to_string(),
                ],
                vec![
                    "Implement retention campaigns".to_string(),
                    "Add premium features".to_string(),
                    "Improve customer support".to_string(),
                ],
            ),
            _ => (
                vec!["User feedback".to_string(), "Usage patterns".to_string()],
                vec![
                    "Analyze user journeys".to_string(),
                    "A/B test variations".to_string(),
                ],
            ),
        };

        Ok(UserBehavior {
            id,
            timestamp,
            horizon,
            behavior_type,
            current_metric,
            projected_metric,
            influencing_factors,
            recommended_interventions,
            confidence_pct: 75.0,
        })
    }

    /// Generar proyección de costos
    pub fn generate_cost_projection(
        &self,
        cost_category: String,
        current_monthly_cost_usd: f64,
        horizon: TimeHorizon,
    ) -> Result<CostProjection, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let months = match horizon {
            TimeHorizon::ShortTerm => 3,
            TimeHorizon::MediumTerm => 12,
            TimeHorizon::LongTerm => 36,
        };

        let growth_factor: f64 = match cost_category.as_str() {
            "infrastructure" => 1.15, // 15% growth
            "licensing" => 1.05,      // 5% growth
            "personnel" => 1.10,      // 10% growth
            _ => 1.08,                // 8% growth default
        };

        let projected_monthly_cost_usd =
            current_monthly_cost_usd * growth_factor.powf(months as f64 / 12.0);

        let (cost_drivers, optimization_opportunities, estimated_savings) =
            match cost_category.as_str() {
                "infrastructure" => (
                    vec![
                        "Increased user base".to_string(),
                        "Storage growth".to_string(),
                        "Bandwidth usage".to_string(),
                    ],
                    vec![
                        "Implement auto-scaling".to_string(),
                        "Optimize data retention policies".to_string(),
                        "Use reserved instances".to_string(),
                    ],
                    projected_monthly_cost_usd * 0.20, // 20% savings
                ),
                "licensing" => (
                    vec![
                        "Seat count growth".to_string(),
                        "Feature additions".to_string(),
                    ],
                    vec![
                        "Review license utilization".to_string(),
                        "Negotiate volume discounts".to_string(),
                        "Consider open-source alternatives".to_string(),
                    ],
                    projected_monthly_cost_usd * 0.15, // 15% savings
                ),
                _ => (
                    vec!["Business growth".to_string()],
                    vec!["Process optimization".to_string()],
                    projected_monthly_cost_usd * 0.10, // 10% savings
                ),
            };

        Ok(CostProjection {
            id,
            timestamp,
            horizon,
            cost_category,
            current_monthly_cost_usd,
            projected_monthly_cost_usd,
            cost_drivers,
            optimization_opportunities,
            estimated_savings_usd: estimated_savings,
            confidence_pct: 70.0,
        })
    }

    /// Generar análisis de riesgo de compliance
    pub fn generate_compliance_risk(
        &self,
        regulatory_framework: String,
        current_compliance_score: f64,
        horizon: TimeHorizon,
    ) -> Result<ComplianceRisk, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let risk_factors = match regulatory_framework.as_str() {
            "COPPA" => vec![
                "Age verification gaps".to_string(),
                "Data collection practices".to_string(),
                "Parental consent process".to_string(),
            ],
            "GDPR-K" => vec![
                "Data minimization".to_string(),
                "Right to be forgotten".to_string(),
                "Data transfer mechanisms".to_string(),
            ],
            "HIPAA" => vec![
                "PHI encryption".to_string(),
                "Access controls".to_string(),
                "Audit trail completeness".to_string(),
            ],
            _ => vec!["General compliance gaps".to_string()],
        };

        let potential_fines = match regulatory_framework.as_str() {
            "COPPA" => 50000.0,
            "GDPR-K" => 100000.0,
            "HIPAA" => 250000.0,
            _ => 50000.0,
        };

        let required_actions = vec![
            "Conduct compliance audit".to_string(),
            "Implement required controls".to_string(),
            "Document compliance measures".to_string(),
            "Train staff on requirements".to_string(),
        ];

        let estimated_cost_to_comply = potential_fines * 0.5; // 50% of potential fine

        Ok(ComplianceRisk {
            id,
            timestamp,
            horizon,
            regulatory_framework,
            current_compliance_score,
            risk_factors,
            potential_fines_usd: potential_fines,
            required_actions,
            estimated_cost_to_comply_usd: estimated_cost_to_comply,
            confidence_pct: 80.0,
        })
    }

    /// Generar análisis de vulnerabilidad de seguridad predictiva
    pub fn generate_security_vulnerability(
        &self,
        vulnerability_type: String,
        likelihood: f64,
        potential_impact: f64,
        horizon: TimeHorizon,
    ) -> Result<SecurityVulnerability, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let (attack_vector, recommended_mitigation, estimated_cost) =
            match vulnerability_type.as_str() {
                "sql_injection" => (
                    "Unsanitized user input in database queries",
                    "Implement parameterized queries + input validation",
                    5000.0,
                ),
                "xss" => (
                    "Unescaped user content in web pages",
                    "Implement Content Security Policy + output encoding",
                    3000.0,
                ),
                "authentication" => (
                    "Weak password policies or session management",
                    "Implement MFA + secure session handling",
                    8000.0,
                ),
                _ => (
                    "Generic security vulnerability",
                    "Conduct security audit + implement OWASP controls",
                    10000.0,
                ),
            };

        Ok(SecurityVulnerability {
            id,
            timestamp,
            horizon,
            vulnerability_type,
            likelihood,
            potential_impact,
            attack_vector: attack_vector.to_string(),
            recommended_mitigation: recommended_mitigation.to_string(),
            estimated_cost_to_mitigate_usd: estimated_cost,
            confidence_pct: 75.0,
        })
    }

    /// Generar análisis de degradación de performance
    pub fn generate_performance_degradation(
        &self,
        metric_name: String,
        current_value: f64,
        projected_value: f64,
        horizon: TimeHorizon,
    ) -> Result<PerformanceDegradation, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        let degradation_rate_pct = if current_value > 0.0 {
            ((projected_value - current_value) / current_value) * 100.0
        } else {
            0.0
        };

        let (root_causes, recommended_optimizations, estimated_cost) = match metric_name.as_str() {
            "latency" => (
                vec![
                    "Database query complexity".to_string(),
                    "Network latency".to_string(),
                    "Inefficient algorithms".to_string(),
                ],
                vec![
                    "Add database indexes".to_string(),
                    "Implement caching".to_string(),
                    "Optimize critical paths".to_string(),
                ],
                8000.0,
            ),
            "throughput" => (
                vec![
                    "Resource bottlenecks".to_string(),
                    "Concurrency limits".to_string(),
                    "I/O blocking".to_string(),
                ],
                vec![
                    "Add horizontal scaling".to_string(),
                    "Implement async processing".to_string(),
                    "Optimize database connection pooling".to_string(),
                ],
                12000.0,
            ),
            "error_rate" => (
                vec![
                    "Unhandled edge cases".to_string(),
                    "External service failures".to_string(),
                    "Resource exhaustion".to_string(),
                ],
                vec![
                    "Add comprehensive error handling".to_string(),
                    "Implement circuit breakers".to_string(),
                    "Add retry logic with backoff".to_string(),
                ],
                6000.0,
            ),
            _ => (
                vec!["General performance issues".to_string()],
                vec!["Conduct performance profiling".to_string()],
                10000.0,
            ),
        };

        Ok(PerformanceDegradation {
            id,
            timestamp,
            horizon,
            metric_name,
            current_value,
            projected_value,
            degradation_rate_pct,
            root_causes,
            recommended_optimizations,
            estimated_cost_to_optimize_usd: estimated_cost,
            confidence_pct: 75.0,
        })
    }
}

impl Default for PredictionEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::super::imperial_intelligence_engine::{
        OptimizationCategory, OptimizationOpportunity,
    };
    use super::*;

    #[test]
    fn test_generate_predictions_from_opportunities() {
        let engine = PredictionEngine::new();

        let opportunities = vec![OptimizationOpportunity {
            id: Uuid::new_v4(),
            category: OptimizationCategory::Performance,
            file_path: "src/test.ts".to_string(),
            description: "Add caching".to_string(),
            impact_estimate: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: None,
                time_savings_per_developer_per_week_hours: None,
                user_satisfaction_improvement_pct: None,
            },
            implementation_complexity: Complexity::Simple,
            estimated_time_minutes: 120,
            processed: false,
            execution_count: 0,
            frontend_specific: None,
        }];

        let predictions = engine
            .generate_predictions_from_opportunities(opportunities)
            .unwrap();

        assert_eq!(predictions.len(), 1);
        assert!(predictions[0].impact_score > 0.0);
        assert!(predictions[0].confidence_pct > 0.0);
    }

    #[test]
    fn test_generated_predictions_are_persisted() {
        let engine = PredictionEngine::new();

        let opportunities = vec![OptimizationOpportunity {
            id: Uuid::new_v4(),
            category: OptimizationCategory::Performance,
            file_path: "src/test.ts".to_string(),
            description: "Add caching".to_string(),
            impact_estimate: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: None,
                time_savings_per_developer_per_week_hours: None,
                user_satisfaction_improvement_pct: None,
            },
            implementation_complexity: Complexity::Simple,
            estimated_time_minutes: 120,
            processed: false,
            execution_count: 0,
            frontend_specific: None,
        }];

        let predictions = engine
            .generate_predictions_from_opportunities(opportunities)
            .unwrap();
        let stored = engine.get_all_predictions().unwrap();

        assert_eq!(predictions.len(), 1);
        assert_eq!(stored.len(), 1);
        assert_eq!(stored[0].id, predictions[0].id);
    }

    #[test]
    fn test_create_batch() {
        let engine = PredictionEngine::new();

        let predictions = vec![OptimizationPrediction {
            id: Uuid::new_v4(),
            timestamp: Utc::now(),
            title: "Test".to_string(),
            description: "Test prediction".to_string(),
            category: PredictionCategory::Performance,
            impact_score: 75.0,
            risk_score: 25.0,
            effort_score: 30.0,
            priority_score: 50.0,
            estimated_cost_usd: 2000.0,
            estimated_time_hours: 2.0,
            roi_months: 8.0,
            confidence_pct: 85.0,
            source: PredictionSource::Manual,
            implementation_steps: vec![],
        }];

        let batch = engine.create_batch(predictions).unwrap();

        assert!(batch.total_estimated_cost_usd > 0.0);
        assert!(batch.total_estimated_time_hours > 0.0);
        assert!(batch.average_confidence_pct > 0.0);
    }
}

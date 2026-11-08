//! Multi-Domain Prediction Types — migrado desde
//! `rust-sidecar/src/modules/unified_prediction_engine.rs`.
//!
//! Tipos de predicción académica multi-dominio: Psychological,
//! Sociological, Philosophical, Economic, Cognitive, Neuroscientific
//! + el enum unificador `MultiDomainPrediction`.
//! Solo tipos — sin lógica de predicción todavía.

use crate::prediction_modules::prediction_types::OptimizationPrediction;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// MULTI-DOMAIN PREDICTION ENGINE (Academic Domains)
// ============================================================================

/// Tipo de predicción multi-dominio
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "prediction_type", rename_all = "snake_case")]
pub enum MultiDomainPrediction {
    Technical(OptimizationPrediction),
    Psychological(PsychologicalPrediction),
    Sociological(SociologicalPrediction),
    Philosophical(PhilosophicalPrediction),
    Economic(EconomicPrediction),
    Cognitive(CognitivePrediction),
    Neuroscientific(NeuroscientificPrediction),
}

/// Predicción psicológica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PsychologicalPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: PsychologicalPredictionType,
    pub confidence_pct: f64,
    pub risk_level: f64,
    pub time_horizon_days: f64,
    pub expected_outcome: String,
    pub intervention_recommendations: Vec<String>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PsychologicalPredictionType {
    StressPattern,
    BehavioralChange,
    EmotionalState,
    CognitivePerformance,
    MentalHealthRisk,
}

/// Predicción sociológica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SociologicalPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: SociologicalPredictionType,
    pub confidence_pct: f64,
    pub population_size_estimate: u64,
    pub social_impact_score: f64,
    pub time_horizon_months: f64,
    pub factors: Vec<String>,
    pub mitigation_strategies: Vec<String>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SociologicalPredictionType {
    SocialCohesion,
    GroupBehavior,
    CulturalTrend,
    DemographicShift,
    InstitutionalChange,
}

/// Predicción filosófica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhilosophicalPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: PhilosophicalPredictionType,
    pub confidence_pct: f64,
    pub philosophical_framework: String,
    pub reasoning_chain: Vec<String>,
    pub counterarguments: Vec<String>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PhilosophicalPredictionType {
    EthicalDecision,
    MoralImplication,
    ExistentialAnalysis,
    EpistemologicalAssessment,
    OntologicalQuestion,
}

/// Predicción económica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EconomicPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: EconomicPredictionType,
    pub confidence_pct: f64,
    pub economic_indicator: String,
    pub projected_value: f64,
    pub current_value: f64,
    pub change_pct: f64,
    pub time_horizon_months: f64,
    pub assumptions: Vec<String>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EconomicPredictionType {
    MarketTrend,
    PriceProjection,
    DemandForecast,
    EmploymentShift,
    InflationPrediction,
}

/// Predicción cognitiva
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CognitivePrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: CognitivePredictionType,
    pub confidence_pct: f64,
    pub cognitive_metric: String,
    pub projected_score: f64,
    pub baseline_score: f64,
    pub factors: Vec<String>,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CognitivePredictionType {
    LearningCurve,
    MemoryRetention,
    AttentionSpan,
    ProblemSolving,
    DecisionMaking,
}

/// Predicción neurocientífica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NeuroscientificPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub prediction_type: NeuroscientificPredictionType,
    pub confidence_pct: f64,
    pub brain_region: String,
    pub neural_activity_change: f64,
    pub time_horizon_days: f64,
    pub disclaimer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NeuroscientificPredictionType {
    PlasticityPrediction,
    ActivationPattern,
    FunctionalConnectivity,
    NeurotransmitterLevel,
}

// ============================================================================
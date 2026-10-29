//! Prediction Orchestrator - Orquestador central de todos los motores de predicción

use crate::modules::business_context::BusinessContext;
use crate::modules::unified_prediction_engine::{
    generate_segment_predictions, ESGReportingPredictor, ParentalControlPredictor,
};
use crate::modules::unified_prediction_engine::{OptimizationPrediction, PredictionEngine};
use crate::modules::unified_prediction_engine::PredictionLearningEngine;
use crate::modules::unified_prediction_engine::PredictionMetricsEngine;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// Scope de predicción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PredictionScope {
    CodeOnly,
    CodeWithKnowledge,
    DomainSpecific,
    Comprehensive,
}

/// Batch de predicciones comprehensivo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComprehensivePredictionBatch {
    pub predictions: Vec<OptimizationPrediction>,
    pub metadata: PredictionMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionMetadata {
    pub sources_used: Vec<String>,
    pub confidence_score: f64,
    pub business_alignment_score: f64,
    pub total_predictions: usize,
    pub generated_at: chrono::DateTime<chrono::Utc>,
}

/// Domain Prediction Engines
struct DomainPredictionEngines {
    #[allow(dead_code)]
    parental_control: Arc<ParentalControlPredictor>,
    esg_reporting: Arc<ESGReportingPredictor>,
}

/// Prediction Orchestrator
pub struct PredictionOrchestrator {
    base_engine: Arc<PredictionEngine>,
    learning_engine: Arc<PredictionLearningEngine>,
    domain_engines: DomainPredictionEngines,
    metrics_engine: Arc<PredictionMetricsEngine>,
}

impl PredictionOrchestrator {
    pub fn new(business_context: Option<BusinessContext>) -> Self {
        let base_engine = Arc::new(PredictionEngine::with_knowledge_integration(
            business_context.clone(),
        ));

        Self {
            base_engine,
            learning_engine: Arc::new(PredictionLearningEngine::new()),
            domain_engines: DomainPredictionEngines {
                parental_control: Arc::new(ParentalControlPredictor::new()),
                esg_reporting: Arc::new(ESGReportingPredictor::new()),
            },
            metrics_engine: Arc::new(PredictionMetricsEngine::new()),
        }
    }

    /// Generar predicciones comprehensivas
    pub async fn generate_comprehensive_predictions(
        &self,
        scope: PredictionScope,
        context: Option<BusinessContext>,
    ) -> Result<ComprehensivePredictionBatch, String> {
        let mut all_predictions = Vec::new();
        let mut sources_used = Vec::new();

        // 1. Predicciones de código (siempre)
        sources_used.push("code_analysis".to_string());
        let code_predictions = self.base_engine.get_all_predictions().unwrap_or_default();
        all_predictions.extend(code_predictions);

        // 2. Predicciones de conocimiento general
        if matches!(
            scope,
            PredictionScope::CodeWithKnowledge | PredictionScope::Comprehensive
        ) {
            sources_used.push("general_knowledge".to_string());
            // Generar predicciones desde conocimiento general para Performance
            let knowledge_preds = self.base_engine.generate_predictions_from_knowledge(
                &crate::modules::unified_prediction_engine::PredictionCategory::Performance,
            )?;
            all_predictions.extend(knowledge_preds);
        }

        // 3. Predicciones de dominio
        if matches!(
            scope,
            PredictionScope::DomainSpecific | PredictionScope::Comprehensive
        ) {
            if let Some(ctx) = &context {
                sources_used.push("domain_prediction".to_string());
                let domain_preds = generate_segment_predictions(ctx);
                all_predictions.extend(domain_preds);

                // Agregar predicciones ESG
                let esg_preds = self.domain_engines.esg_reporting.generate_predictions(ctx);
                all_predictions.extend(esg_preds);
            }
        }

        // 4. Predicciones de métricas
        if matches!(scope, PredictionScope::Comprehensive) {
            sources_used.push("production_metrics".to_string());
            let metrics_preds = self.metrics_engine.generate_metrics_based_predictions();
            all_predictions.extend(metrics_preds);
        }

        // 5. Calibrar con learning engine (usando promedio global por ahora)
        for prediction in &mut all_predictions {
            prediction.confidence_pct = self
                .learning_engine
                .calibrate_confidence(prediction.confidence_pct, None);
        }

        // 6. Ordenar por prioridad
        all_predictions.sort_by(|a, b| {
            let score_a = a.priority_score * (a.confidence_pct / 100.0);
            let score_b = b.priority_score * (b.confidence_pct / 100.0);
            score_b
                .partial_cmp(&score_a)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        // 7. Calcular scores de metadata
        let confidence_score = if all_predictions.is_empty() {
            0.0
        } else {
            all_predictions
                .iter()
                .map(|p| p.confidence_pct)
                .sum::<f64>()
                / all_predictions.len() as f64
        };

        let business_alignment_score = if let Some(ctx) = &context {
            self.calculate_business_alignment(&all_predictions, ctx)
        } else {
            50.0
        };

        let total_predictions = all_predictions.len();

        Ok(ComprehensivePredictionBatch {
            predictions: all_predictions,
            metadata: PredictionMetadata {
                sources_used,
                confidence_score,
                business_alignment_score,
                total_predictions,
                generated_at: Utc::now(),
            },
        })
    }

    fn calculate_business_alignment(
        &self,
        predictions: &[OptimizationPrediction],
        context: &BusinessContext,
    ) -> f64 {
        let segment_relevant = predictions
            .iter()
            .filter(|p| self.is_segment_relevant(p, context))
            .count();

        if predictions.is_empty() {
            0.0
        } else {
            (segment_relevant as f64 / predictions.len() as f64) * 100.0
        }
    }

    fn is_segment_relevant(
        &self,
        prediction: &OptimizationPrediction,
        context: &BusinessContext,
    ) -> bool {
        match context.segment {
            crate::modules::business_context::BusinessSegment::Families => {
                matches!(prediction.category,
                    crate::modules::unified_prediction_engine::PredictionCategory::ParentalControlSafety |
                    crate::modules::unified_prediction_engine::PredictionCategory::DigitalWellnessImpact
                )
            }
            crate::modules::business_context::BusinessSegment::Schools => {
                matches!(
                    prediction.category,
                    crate::modules::unified_prediction_engine::PredictionCategory::COPPACompliance
                        | crate::modules::unified_prediction_engine::PredictionCategory::UserExperience
                )
            }
            crate::modules::business_context::BusinessSegment::Healthcare => {
                matches!(
                    prediction.category,
                    crate::modules::unified_prediction_engine::PredictionCategory::GDPRKCompliance
                        | crate::modules::unified_prediction_engine::PredictionCategory::Security
                )
            }
            crate::modules::business_context::BusinessSegment::Government => {
                matches!(
                    prediction.category,
                    crate::modules::unified_prediction_engine::PredictionCategory::Security
                        | crate::modules::unified_prediction_engine::PredictionCategory::ESGReporting
                )
            }
            _ => true, // Default: todas son relevantes
        }
    }
}

impl Default for PredictionOrchestrator {
    fn default() -> Self {
        Self::new(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn test_orchestrator_creation() {
        let orchestrator = PredictionOrchestrator::new(None);
        assert_eq!(
            orchestrator
                .base_engine
                .get_all_predictions()
                .unwrap()
                .len(),
            0
        );
    }

    #[tokio::test]
    async fn test_generate_comprehensive_predictions() {
        let orchestrator = PredictionOrchestrator::new(None);

        let result = orchestrator
            .generate_comprehensive_predictions(PredictionScope::CodeOnly, None)
            .await;

        // Should complete without errors
        assert!(result.is_ok());
    }

    #[test]
    fn test_business_alignment_calculation() {
        let orchestrator = PredictionOrchestrator::new(None);

        let context = BusinessContext {
            segment: crate::modules::business_context::BusinessSegment::Families,
            ..Default::default()
        };

        let predictions = vec![OptimizationPrediction {
            id: Uuid::new_v4(),
            timestamp: Utc::now(),
            title: "Test".to_string(),
            description: "Test".to_string(),
            category: crate::modules::unified_prediction_engine::PredictionCategory::ParentalControlSafety,
            impact_score: 80.0,
            risk_score: 20.0,
            effort_score: 30.0,
            priority_score: 70.0,
            estimated_cost_usd: 1000.0,
            estimated_time_hours: 2.0,
            roi_months: 3.0,
            confidence_pct: 85.0,
            source: crate::modules::unified_prediction_engine::PredictionSource::CodeAnalysis,
            implementation_steps: vec![],
        }];

        let alignment = orchestrator.calculate_business_alignment(&predictions, &context);
        assert!(alignment > 0.0);
    }
}

//! Prediction Engine - Generador de Predicciones con Datos
//!
//! Este sistema genera predicciones de optimizaciones con impacto calculado,
//! riesgo estimado, y tiempo de implementación.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

use super::imperial_intelligence_engine::{OptimizationOpportunity, Complexity, ImpactEstimate};
use super::market_research_engine::{MarketOpportunity, DemandLevel, CompetitionLevel};

/// Predicción de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationPrediction {
    pub id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub title: String,
    pub description: String,
    pub category: PredictionCategory,
    pub impact_score: f64, // 0-100, más alto = más impacto
    pub risk_score: f64, // 0-100, más alto = más riesgo
    pub effort_score: f64, // 0-100, más alto = más esfuerzo
    pub priority_score: f64, // 0-100, más alto = más prioridad
    pub estimated_cost_usd: f64,
    pub estimated_time_hours: f64,
    pub roi_months: f64, // Meses para recuperar inversión
    pub confidence_pct: f64, // 0-100, confianza en la predicción
    pub source: PredictionSource,
    pub implementation_steps: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PredictionCategory {
    Performance,
    Security,
    Cost,
    UserExperience,
    MarketExpansion,
    TechnologyUpgrade,
    RegulatoryCompliance,
    Innovation,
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

/// Prediction Engine
pub struct PredictionEngine {
    predictions: Arc<RwLock<HashMap<Uuid, OptimizationPrediction>>>,
    execution_history: Arc<RwLock<HashMap<Uuid, PredictionExecutionResult>>>,
    batches: Arc<RwLock<HashMap<Uuid, PredictionBatch>>>,
}

impl PredictionEngine {
    pub fn new() -> Self {
        Self {
            predictions: Arc::new(RwLock::new(HashMap::new())),
            execution_history: Arc::new(RwLock::new(HashMap::new())),
            batches: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Generar predicciones desde oportunidades de código
    pub fn generate_predictions_from_opportunities(
        &self,
        opportunities: Vec<OptimizationOpportunity>
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let mut predictions = Vec::new();

        for opportunity in opportunities {
            let prediction = self.opportunity_to_prediction(opportunity)?;
            predictions.push(prediction);
        }

        Ok(predictions)
    }

    /// Generar predicciones desde oportunidades de mercado
    pub fn generate_predictions_from_market(
        &self,
        opportunities: Vec<MarketOpportunity>
    ) -> Result<Vec<OptimizationPrediction>, String> {
        let mut predictions = Vec::new();

        for opportunity in opportunities {
            let prediction = self.market_opportunity_to_prediction(opportunity)?;
            predictions.push(prediction);
        }

        Ok(predictions)
    }

    /// Convertir oportunidad de código a predicción
    fn opportunity_to_prediction(&self, opportunity: OptimizationOpportunity) -> Result<OptimizationPrediction, String> {
        let id = Uuid::new_v4();
        let timestamp = Utc::now();

        // Calcular scores basados en impacto y complejidad
        let impact_score = self.calculate_impact_score(&opportunity.impact_estimate);
        let risk_score = self.calculate_risk_score(&opportunity.implementation_complexity);
        let effort_score = self.calculate_effort_score(&opportunity.implementation_complexity);
        let priority_score = (impact_score * 0.6) - (risk_score * 0.3) - (effort_score * 0.1);

        let estimated_cost_usd = self.estimate_cost(&opportunity.implementation_complexity);
        let estimated_time_hours = opportunity.estimated_time_minutes as f64 / 60.0;
        let roi_months = if estimated_cost_usd > 0.0 {
            self.calculate_roi_months(&opportunity.impact_estimate, estimated_cost_usd)
        } else {
            0.0
        };

        let confidence_pct = self.calculate_confidence(&opportunity.implementation_complexity);

        let implementation_steps = self.generate_implementation_steps(&opportunity);

        Ok(OptimizationPrediction {
            id,
            timestamp,
            title: opportunity.description.clone(),
            description: format!("Optimize {} in {}", 
                match opportunity.category {
                    super::imperial_intelligence_engine::OptimizationCategory::Performance => "performance",
                    super::imperial_intelligence_engine::OptimizationCategory::Security => "security",
                    super::imperial_intelligence_engine::OptimizationCategory::Maintainability => "maintainability",
                    super::imperial_intelligence_engine::OptimizationCategory::Scalability => "scalability",
                    super::imperial_intelligence_engine::OptimizationCategory::Cost => "cost",
                    super::imperial_intelligence_engine::OptimizationCategory::UserExperience => "user experience",
                    super::imperial_intelligence_engine::OptimizationCategory::Innovation => "innovation",
                },
                opportunity.file_path
            ),
            category: PredictionCategory::Performance, // Default, puede ser ajustado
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

    /// Convertir oportunidad de mercado a predicción
    fn market_opportunity_to_prediction(&self, opportunity: MarketOpportunity) -> Result<OptimizationPrediction, String> {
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
        let priority_score = (impact_score * 0.5) - (risk_score * 0.3) + (opportunity.expected_roi_pct * 0.2);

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
    pub fn create_batch(&self, predictions: Vec<OptimizationPrediction>) -> Result<PredictionBatch, String> {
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
        let mut preds = self.predictions.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        for prediction in predictions {
            preds.insert(prediction.id, prediction);
        }

        // Guardar batch
        let mut batches = self.batches.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        batches.insert(batch_id, batch.clone());

        Ok(batch)
    }

    /// Ejecutar predicción (simulado por ahora)
    pub fn execute_prediction(&self, prediction_id: Uuid) -> Result<PredictionExecutionResult, String> {
        let prediction = {
            let preds = self.predictions.read()
                .map_err(|e| format!("Lock error: {}", e))?;
            preds.get(&prediction_id).cloned()
                .ok_or_else(|| format!("Prediction not found: {}", prediction_id))?
        };

        // TODO: Implementar ejecución real
        // Por ahora, simulamos ejecución exitosa
        let result = PredictionExecutionResult {
            prediction_id,
            status: ExecutionStatus::Completed,
            actual_cost_usd: prediction.estimated_cost_usd * 0.9, // 10% under budget
            actual_time_hours: prediction.estimated_time_hours * 0.85, // 15% faster
            actual_impact: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: Some(250.0),
                time_savings_per_developer_per_week_hours: Some(2.5),
                user_satisfaction_improvement_pct: Some(12.0),
            },
            errors: vec![],
            timestamp: Utc::now(),
        };

        let mut history = self.execution_history.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        history.insert(prediction_id, result.clone());

        Ok(result)
    }

    /// Obtener todas las predicciones
    pub fn get_all_predictions(&self) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self.predictions.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(preds.values().cloned().collect())
    }

    /// Obtener predicciones ordenadas por prioridad
    pub fn get_predictions_by_priority(&self, limit: usize) -> Result<Vec<OptimizationPrediction>, String> {
        let preds = self.predictions.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut sorted: Vec<_> = preds.values().cloned().collect();
        sorted.sort_by(|a, b| b.priority_score.partial_cmp(&a.priority_score).unwrap());
        sorted.truncate(limit);
        
        Ok(sorted)
    }
}

impl Default for PredictionEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::imperial_intelligence_engine::{OptimizationCategory, OptimizationOpportunity};

    #[test]
    fn test_generate_predictions_from_opportunities() {
        let engine = PredictionEngine::new();
        
        let opportunities = vec![
            OptimizationOpportunity {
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
            },
        ];
        
        let predictions = engine.generate_predictions_from_opportunities(opportunities).unwrap();
        
        assert_eq!(predictions.len(), 1);
        assert!(predictions[0].impact_score > 0.0);
        assert!(predictions[0].confidence_pct > 0.0);
    }

    #[test]
    fn test_create_batch() {
        let engine = PredictionEngine::new();
        
        let predictions = vec![
            OptimizationPrediction {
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
            },
        ];
        
        let batch = engine.create_batch(predictions).unwrap();
        
        assert!(batch.total_estimated_cost_usd > 0.0);
        assert!(batch.total_estimated_time_hours > 0.0);
        assert!(batch.average_confidence_pct > 0.0);
    }
}
//! Imperial Intelligence API - Endpoints para el sistema de inteligencia de código

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::business_context::BusinessContext;
use crate::modules::imperial_intelligence_engine::{CodeScanResult, ImperialIntelligenceEngine};
use crate::modules::market_research_engine::{
    CompetitorAnalysis, MarketResearchEngine, MarketResearchResult,
};
use crate::modules::unified_prediction_engine::{
    OptimizationPrediction, PredictionBatch, PredictionEngine, PredictionExecutionResult,
};
use crate::modules::unified_prediction_engine::{
    ComprehensivePredictionBatch, PredictionOrchestrator, PredictionScope,
};
// use crate::modules::activation_report_generator::{
//     ActivationReportGenerator,
//     ReportType,
//     ReportConfig,
// };
use crate::autonomous::agent_runtime::{AgentPlan, AutonomousAgent, ExecutionResult};
use std::sync::Mutex;

/// Request para escanear codebase
#[derive(Debug, Deserialize)]
pub struct ScanRequest {
    pub force_rescan: Option<bool>,
}

/// Response con resultados de escaneo
#[derive(Debug, Serialize)]
pub struct ScanResponse {
    pub success: bool,
    pub scan_result: Option<CodeScanResult>,
    pub error: Option<String>,
}

/// Request para investigación de mercado
#[derive(Debug, Deserialize)]
pub struct MarketResearchRequest {
    pub niche: String,
}

/// Response con resultados de investigación
#[derive(Debug, Serialize)]
pub struct MarketResearchResponse {
    pub success: bool,
    pub research_result: Option<MarketResearchResult>,
    pub error: Option<String>,
}

/// Request para análisis de competidor
#[derive(Debug, Deserialize)]
pub struct CompetitorAnalysisRequest {
    pub competitor_name: String,
}

/// Response con análisis de competidor
#[derive(Debug, Serialize)]
pub struct CompetitorAnalysisResponse {
    pub success: bool,
    pub analysis: Option<CompetitorAnalysis>,
    pub error: Option<String>,
}

/// Request para generar predicciones
#[derive(Debug, Deserialize)]
pub struct GeneratePredictionsRequest {
    pub source: String, // "code" or "market"
    pub limit: Option<usize>,
}

/// Request para análisis frontend específico
#[derive(Debug, Deserialize)]
pub struct FrontendAnalysisRequest {
    pub frontend_path: String, // Path al proyecto frontend
    pub analysis_type: String, // "visual", "performance", "accessibility", "all"
}

/// Response con predicciones generadas
#[derive(Debug, Serialize)]
pub struct GeneratePredictionsResponse {
    pub success: bool,
    pub predictions: Vec<OptimizationPrediction>,
    pub error: Option<String>,
}

/// Response de análisis frontend
#[derive(Debug, Serialize)]
pub struct FrontendAnalysisResponse {
    pub success: bool,
    pub opportunities_count: usize,
    pub issues_found: Vec<String>,
    pub performance_summary: Option<String>,
    pub accessibility_summary: Option<String>,
    pub visual_consistency_score: Option<f64>,
    pub error: Option<String>,
}

/// Request para crear batch de predicciones
#[derive(Debug, Deserialize)]
pub struct CreateBatchRequest {
    pub prediction_ids: Vec<Uuid>,
}

/// Response con batch creado
#[derive(Debug, Serialize)]
pub struct CreateBatchResponse {
    pub success: bool,
    pub batch: Option<PredictionBatch>,
    pub error: Option<String>,
}

/// Request para ejecutar predicción
#[derive(Debug, Deserialize)]
pub struct ExecutePredictionRequest {
    pub prediction_id: Uuid,
}

/// Response con resultado de ejecución
#[derive(Debug, Serialize)]
pub struct ExecutePredictionResponse {
    pub success: bool,
    pub execution_result: Option<PredictionExecutionResult>,
    pub error: Option<String>,
}

/// Request para entregar una predicción al agente autónomo
#[derive(Debug, Deserialize)]
pub struct AgentHandoffRequest {
    pub source: String,
    pub limit: Option<usize>,
    pub objective: Option<String>,
}

/// Resultado combinado del predictor y el agente operativo
#[derive(Debug, Serialize)]
pub struct AgentHandoffResponse {
    pub success: bool,
    pub prediction: Option<OptimizationPrediction>,
    pub agent_prompt: Option<String>,
    pub plan: Option<AgentPlan>,
    pub error: Option<String>,
}

/// Request para iniciar loop iterativo predictivo
#[derive(Debug, Deserialize)]
pub struct IterativeLoopRequest {
    pub source: String, // "code" or "market"
    pub max_iterations: Option<usize>,
    pub objective: Option<String>,
    pub auto_execute: Option<bool>, // Si true, ejecuta automáticamente cada acción
}

/// Resultado de una iteración del loop
#[derive(Debug, Serialize)]
pub struct IterationResult {
    pub iteration_number: usize,
    pub prediction: Option<OptimizationPrediction>,
    pub execution_result: Option<ExecutionResult>,
    pub agent_prompt: Option<String>,
    pub plan: Option<AgentPlan>,
    pub next_step_suggestion: Option<String>,
    pub should_continue: bool,
    pub error: Option<String>,
}

/// Response del loop iterativo completo
#[derive(Debug, Serialize)]
pub struct IterativeLoopResponse {
    pub success: bool,
    pub iterations: Vec<IterationResult>,
    pub total_iterations: usize,
    pub final_state: String,
    pub summary: String,
    pub error: Option<String>,
}

/// Request para predicciones comprehensivas
#[derive(Debug, Deserialize)]
pub struct ComprehensivePredictionsRequest {
    pub scope: String,           // "code", "code_knowledge", "domain", "comprehensive"
    pub segment: Option<String>, // "families", "schools", etc.
    pub limit: Option<usize>,
}

/// Response con predicciones comprehensivas
#[derive(Debug, Serialize)]
pub struct ComprehensivePredictionsResponse {
    pub success: bool,
    pub batch: Option<ComprehensivePredictionBatch>,
    pub error: Option<String>,
}

/// Escanear codebase
pub async fn scan_codebase(
    engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    _request: web::Json<ScanRequest>,
) -> impl Responder {
    let result = engine.scan_codebase();

    match result {
        Ok(scan_result) => HttpResponse::Ok().json(ScanResponse {
            success: true,
            scan_result: Some(scan_result),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(ScanResponse {
            success: false,
            scan_result: None,
            error: Some(e),
        }),
    }
}

/// Obtener historial de escaneos
pub async fn get_scan_history(
    engine: web::Data<Arc<ImperialIntelligenceEngine>>,
) -> impl Responder {
    let result = engine.get_scan_history();

    match result {
        Ok(history) => HttpResponse::Ok().json(history),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener vulnerabilidades recientes
pub async fn get_recent_vulnerabilities(
    engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let limit: usize = query
        .get("limit")
        .and_then(|s| s.parse().ok())
        .unwrap_or(10);

    let result = engine.get_recent_vulnerabilities(limit);

    match result {
        Ok(vulnerabilities) => HttpResponse::Ok().json(vulnerabilities),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener oportunidades recientes
pub async fn get_recent_opportunities(
    engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let limit: usize = query
        .get("limit")
        .and_then(|s| s.parse().ok())
        .unwrap_or(10);

    let result = engine.get_recent_opportunities(limit);

    match result {
        Ok(opportunities) => HttpResponse::Ok().json(opportunities),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Investigar nicho de mercado
pub async fn research_niche(
    engine: web::Data<Arc<MarketResearchEngine>>,
    request: web::Json<MarketResearchRequest>,
) -> impl Responder {
    let result = engine.research_niche(request.niche.clone());

    match result {
        Ok(research_result) => HttpResponse::Ok().json(MarketResearchResponse {
            success: true,
            research_result: Some(research_result),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(MarketResearchResponse {
            success: false,
            research_result: None,
            error: Some(e),
        }),
    }
}

/// Analizar competidor
pub async fn analyze_competitor(
    engine: web::Data<Arc<MarketResearchEngine>>,
    request: web::Json<CompetitorAnalysisRequest>,
) -> impl Responder {
    let result = engine.analyze_competitor(request.competitor_name.clone());

    match result {
        Ok(analysis) => HttpResponse::Ok().json(CompetitorAnalysisResponse {
            success: true,
            analysis: Some(analysis),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(CompetitorAnalysisResponse {
            success: false,
            analysis: None,
            error: Some(e),
        }),
    }
}

/// Analizar frontend específico
pub async fn analyze_frontend(
    intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    request: web::Json<FrontendAnalysisRequest>,
) -> impl Responder {
    let result = intelligence_engine.generate_frontend_opportunities(&request.frontend_path);

    match result {
        Ok(_) => {
            // Obtener las oportunidades generadas para el resumen
            let opportunities = intelligence_engine.get_unprocessed_opportunities(100);

            match opportunities {
                Ok(ops) => {
                    let frontend_ops: Vec<_> = ops
                        .iter()
                        .filter(|op| op.frontend_specific.is_some())
                        .collect();

                    let issues_found: Vec<String> = frontend_ops
                        .iter()
                        .flat_map(|op| {
                            op.frontend_specific
                                .as_ref()
                                .map(|fs| {
                                    fs.issues
                                        .iter()
                                        .map(|issue| {
                                            format!(
                                                "{:?}: {} in {}",
                                                issue.issue_type,
                                                issue.description,
                                                issue.affected_component
                                            )
                                        })
                                        .collect::<Vec<_>>()
                                })
                                .unwrap_or_default()
                                .into_iter()
                        })
                        .collect();

                    let visual_consistency_score = if frontend_ops.is_empty() {
                        None
                    } else {
                        let avg_score: f64 = frontend_ops
                            .iter()
                            .filter_map(|op| op.frontend_specific.as_ref())
                            .filter_map(|fs| fs.accessibility_score)
                            .sum::<f64>()
                            / frontend_ops.len() as f64;
                        Some(avg_score)
                    };

                    HttpResponse::Ok().json(FrontendAnalysisResponse {
                        success: true,
                        opportunities_count: frontend_ops.len(),
                        issues_found,
                        performance_summary: Some(
                            "Performance metrics generated for all frontend components".to_string(),
                        ),
                        accessibility_summary: Some(format!(
                            "Average accessibility score: {:.1}",
                            visual_consistency_score.unwrap_or(0.0)
                        )),
                        visual_consistency_score,
                        error: None,
                    })
                }
                Err(e) => HttpResponse::InternalServerError().json(FrontendAnalysisResponse {
                    success: false,
                    opportunities_count: 0,
                    issues_found: vec![],
                    performance_summary: None,
                    accessibility_summary: None,
                    visual_consistency_score: None,
                    error: Some(e),
                }),
            }
        }
        Err(e) => HttpResponse::InternalServerError().json(FrontendAnalysisResponse {
            success: false,
            opportunities_count: 0,
            issues_found: vec![],
            performance_summary: None,
            accessibility_summary: None,
            visual_consistency_score: None,
            error: Some(e),
        }),
    }
}

/// Generar predicciones
pub async fn generate_predictions(
    prediction_engine: web::Data<Arc<PredictionEngine>>,
    intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    market_engine: web::Data<Arc<MarketResearchEngine>>,
    request: web::Json<GeneratePredictionsRequest>,
) -> impl Responder {
    let predictions = match request.source.as_str() {
        "code" => {
            let opportunities =
                intelligence_engine.get_recent_opportunities(request.limit.unwrap_or(10));
            match opportunities {
                Ok(ops) => prediction_engine.generate_predictions_from_opportunities(ops),
                Err(e) => {
                    return HttpResponse::InternalServerError().json(GeneratePredictionsResponse {
                        success: false,
                        predictions: vec![],
                        error: Some(e),
                    })
                }
            }
        }
        "market" => {
            let opportunities = market_engine.get_all_opportunities();
            match opportunities {
                Ok(ops) => prediction_engine.generate_predictions_from_market(
                    ops.into_iter().take(request.limit.unwrap_or(10)).collect(),
                ),
                Err(e) => {
                    return HttpResponse::InternalServerError().json(GeneratePredictionsResponse {
                        success: false,
                        predictions: vec![],
                        error: Some(e),
                    })
                }
            }
        }
        _ => {
            return HttpResponse::BadRequest().json(GeneratePredictionsResponse {
                success: false,
                predictions: vec![],
                error: Some("Invalid source. Use 'code' or 'market'".to_string()),
            });
        }
    };

    match predictions {
        Ok(preds) => HttpResponse::Ok().json(GeneratePredictionsResponse {
            success: true,
            predictions: preds,
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(GeneratePredictionsResponse {
            success: false,
            predictions: vec![],
            error: Some(e),
        }),
    }
}

/// Crear batch de predicciones
pub async fn create_batch(
    engine: web::Data<Arc<PredictionEngine>>,
    request: web::Json<CreateBatchRequest>,
) -> impl Responder {
    // Obtener predicciones por ID
    let all_predictions = match engine.get_all_predictions() {
        Ok(preds) => preds,
        Err(e) => {
            return HttpResponse::InternalServerError().json(CreateBatchResponse {
                success: false,
                batch: None,
                error: Some(e),
            })
        }
    };

    let selected_predictions: Vec<_> = all_predictions
        .into_iter()
        .filter(|p| request.prediction_ids.contains(&p.id))
        .collect();

    let result = engine.create_batch(selected_predictions);

    match result {
        Ok(batch) => HttpResponse::Ok().json(CreateBatchResponse {
            success: true,
            batch: Some(batch),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(CreateBatchResponse {
            success: false,
            batch: None,
            error: Some(e),
        }),
    }
}

/// Ejecutar predicción
pub async fn execute_prediction(
    engine: web::Data<Arc<PredictionEngine>>,
    request: web::Json<ExecutePredictionRequest>,
) -> impl Responder {
    let result = engine.execute_prediction(request.prediction_id);

    match result {
        Ok(execution_result) => HttpResponse::Ok().json(ExecutePredictionResponse {
            success: true,
            execution_result: Some(execution_result),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(ExecutePredictionResponse {
            success: false,
            execution_result: None,
            error: Some(e),
        }),
    }
}

/// Generar una predicción y entregarla al agente autónomo como contexto operativo.
pub async fn handoff_prediction_to_agent(
    prediction_engine: web::Data<Arc<PredictionEngine>>,
    intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    market_engine: web::Data<Arc<MarketResearchEngine>>,
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    request: web::Json<AgentHandoffRequest>,
) -> impl Responder {
    let generated = match request.source.as_str() {
        "code" => intelligence_engine
            .get_recent_opportunities(request.limit.unwrap_or(10))
            .and_then(|opportunities| {
                prediction_engine.generate_predictions_from_opportunities(opportunities)
            }),
        "market" => market_engine
            .get_all_opportunities()
            .and_then(|opportunities| {
                prediction_engine.generate_predictions_from_market(opportunities)
            }),
        _ => Err("Invalid source. Use 'code' or 'market'".to_string()),
    };

    let mut predictions = match generated {
        Ok(predictions) => predictions,
        Err(error) => {
            return HttpResponse::BadRequest().json(AgentHandoffResponse {
                success: false,
                prediction: None,
                agent_prompt: None,
                plan: None,
                error: Some(error),
            })
        }
    };

    let prediction = match predictions
        .drain(..)
        .max_by(|left, right| left.priority_score.total_cmp(&right.priority_score))
    {
        Some(prediction) => prediction,
        None => {
            return HttpResponse::NotFound().json(AgentHandoffResponse {
                success: false,
                prediction: None,
                agent_prompt: None,
                plan: None,
                error: Some("No predictions were generated".to_string()),
            })
        }
    };

    let agent_prompt = format!(
        "Actúa sobre la predicción priorizada. Objetivo: {}. Predicción: {}. Descripción: {}. Pasos sugeridos: {}. Valida la causa raíz y ejecuta la menor acción verificable.",
        request.objective.as_deref().unwrap_or("resolver el problema priorizado"),
        prediction.title,
        prediction.description,
        prediction.implementation_steps.join("; ")
    );
    let plan = match agent.lock() {
        Ok(agent) => agent.build_plan(&prediction.title, &agent_prompt),
        Err(error) => {
            return HttpResponse::InternalServerError().json(AgentHandoffResponse {
                success: false,
                prediction: Some(prediction),
                agent_prompt: Some(agent_prompt),
                plan: None,
                error: Some(format!("Agent lock error: {error}")),
            })
        }
    };

    HttpResponse::Ok().json(AgentHandoffResponse {
        success: true,
        prediction: Some(prediction),
        agent_prompt: Some(agent_prompt),
        plan: Some(plan),
        error: None,
    })
}

/// Obtener predicciones por prioridad
pub async fn get_predictions_by_priority(
    engine: web::Data<Arc<PredictionEngine>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let limit: usize = query
        .get("limit")
        .and_then(|s| s.parse().ok())
        .unwrap_or(20);

    let result = engine.get_predictions_by_priority(limit);

    match result {
        Ok(predictions) => HttpResponse::Ok().json(predictions),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Ejecutar loop iterativo predictivo
pub async fn run_iterative_loop(
    prediction_engine: web::Data<Arc<PredictionEngine>>,
    intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    _market_engine: web::Data<Arc<MarketResearchEngine>>,
    agent: web::Data<Arc<Mutex<AutonomousAgent>>>,
    request: web::Json<IterativeLoopRequest>,
) -> impl Responder {
    let max_iterations = request.max_iterations.unwrap_or(5);
    let auto_execute = request.auto_execute.unwrap_or(false);
    let objective = request
        .objective
        .as_deref()
        .unwrap_or("optimizar el producto");

    let mut iterations = Vec::new();
    let mut final_state = "completed".to_string();
    let mut summary = String::new();

    for iteration in 0..max_iterations {
        // 1. Obtener oportunidades no procesadas (solo modo code por ahora)
        let opportunities = if request.source.as_str() == "code" {
            intelligence_engine.get_unprocessed_opportunities(10)
        } else {
            Err("Currently only 'code' source is supported for iterative loop".to_string())
        };

        let opportunities = match opportunities {
            Ok(ops) => ops,
            Err(error) => {
                iterations.push(IterationResult {
                    iteration_number: iteration + 1,
                    prediction: None,
                    execution_result: None,
                    agent_prompt: None,
                    plan: None,
                    next_step_suggestion: None,
                    should_continue: false,
                    error: Some(format!("Failed to get opportunities: {}", error)),
                });
                final_state = "error".to_string();
                summary = format!(
                    "Loop stopped at iteration {} due to opportunity retrieval error",
                    iteration + 1
                );
                break;
            }
        };

        if opportunities.is_empty() {
            iterations.push(IterationResult {
                iteration_number: iteration + 1,
                prediction: None,
                execution_result: None,
                agent_prompt: None,
                plan: None,
                next_step_suggestion: None,
                should_continue: false,
                error: Some("No unprocessed opportunities available".to_string()),
            });
            final_state = "all_processed".to_string();
            summary = format!(
                "Loop stopped at iteration {} - all opportunities processed",
                iteration + 1
            );
            break;
        }

        // 2. Obtener la oportunidad de mayor prioridad directamente
        let selected_opportunity = match opportunities.iter().max_by(|a, b| {
            // Priorizar por impacto combinado (simplificado)
            let score_a = a.impact_estimate.performance_improvement_pct.unwrap_or(0.0)
                + a.impact_estimate.cost_savings_usd_per_month.unwrap_or(0.0) / 100.0;
            let score_b = b.impact_estimate.performance_improvement_pct.unwrap_or(0.0)
                + b.impact_estimate.cost_savings_usd_per_month.unwrap_or(0.0) / 100.0;
            score_a.partial_cmp(&score_b).unwrap()
        }) {
            Some(opp) => opp.clone(),
            None => {
                iterations.push(IterationResult {
                    iteration_number: iteration + 1,
                    prediction: None,
                    execution_result: None,
                    agent_prompt: None,
                    plan: None,
                    next_step_suggestion: None,
                    should_continue: false,
                    error: Some("No opportunities available".to_string()),
                });
                final_state = "no_opportunities".to_string();
                summary = format!(
                    "Loop stopped at iteration {} - no opportunities available",
                    iteration + 1
                );
                break;
            }
        };

        // Crear una predicción desde la oportunidad seleccionada
        let prediction = prediction_engine
            .opportunity_to_prediction(selected_opportunity.clone())
            .unwrap_or_else(|_| {
                // Fallback: crear predicción manual si falla
                crate::modules::unified_prediction_engine::OptimizationPrediction {
                    id: selected_opportunity.id,
                    timestamp: chrono::Utc::now(),
                    title: selected_opportunity.description.clone(),
                    description: format!(
                        "Optimize {:?} in {}",
                        selected_opportunity.category, selected_opportunity.file_path
                    ),
                    category: crate::modules::unified_prediction_engine::PredictionCategory::Performance,
                    impact_score: 50.0,
                    risk_score: 30.0,
                    effort_score: 40.0,
                    priority_score: 40.0,
                    estimated_cost_usd: 1000.0,
                    estimated_time_hours: 2.0,
                    roi_months: 6.0,
                    confidence_pct: 70.0,
                    source: crate::modules::unified_prediction_engine::PredictionSource::CodeAnalysis,
                    implementation_steps: vec![
                        "Analyze".to_string(),
                        "Implement".to_string(),
                        "Test".to_string(),
                    ],
                }
            });

        // 2. Generar prompt para el agente
        let agent_prompt = format!(
            "Iteración {} de {}. Objetivo: {}. Predicción: {}. Descripción: {}. Pasos sugeridos: {}. Valida la causa raíz y ejecuta la menor acción verificable.",
            iteration + 1,
            max_iterations,
            objective,
            prediction.title,
            prediction.description,
            prediction.implementation_steps.join("; ")
        );

        // 3. El agente construye un plan
        let plan = match agent.lock() {
            Ok(agent) => agent.build_plan(&prediction.title, &agent_prompt),
            Err(error) => {
                iterations.push(IterationResult {
                    iteration_number: iteration + 1,
                    prediction: Some(prediction.clone()),
                    execution_result: None,
                    agent_prompt: Some(agent_prompt),
                    plan: None,
                    next_step_suggestion: None,
                    should_continue: false,
                    error: Some(format!("Agent lock error: {}", error)),
                });
                final_state = "agent_error".to_string();
                summary = format!(
                    "Loop stopped at iteration {} due to agent error",
                    iteration + 1
                );
                break;
            }
        };

        // 4. Ejecutar acción si auto_execute está activado
        let execution_result = if auto_execute {
            // Tomar la primera acción del plan
            let first_action = plan
                .actions
                .first()
                .map(|a| a.title.as_str())
                .unwrap_or("analyze");

            match agent.lock() {
                Ok(mut agent) => {
                    let result = agent.execute_action(first_action, &prediction.description);
                    // Marcar la oportunidad original como procesada después de ejecución exitosa
                    if result.outcome.success {
                        let _ =
                            intelligence_engine.mark_opportunity_processed(selected_opportunity.id);
                    }
                    Some(result)
                }
                Err(_) => None,
            }
        } else {
            None
        };

        // 5. Generar sugerencia para el siguiente paso
        let next_step_suggestion = if execution_result.is_some() {
            Some("Acción ejecutada exitosamente. Generando nueva predicción basada en el resultado...".to_string())
        } else {
            Some(
                "Acción pendiente de ejecución manual. Continuar con siguiente predicción..."
                    .to_string(),
            )
        };

        // 6. Determinar si continuar
        let should_continue = iteration + 1 < max_iterations
            && prediction.confidence_pct > 50.0
            && (execution_result.is_none()
                || execution_result
                    .as_ref()
                    .map(|r| r.outcome.success)
                    .unwrap_or(false));

        iterations.push(IterationResult {
            iteration_number: iteration + 1,
            prediction: Some(prediction.clone()),
            execution_result,
            agent_prompt: Some(agent_prompt),
            plan: Some(plan),
            next_step_suggestion,
            should_continue,
            error: None,
        });

        if !should_continue {
            final_state = "stopped_by_criteria".to_string();
            summary = format!(
                "Loop stopped at iteration {} by completion criteria",
                iteration + 1
            );
            break;
        }
    }

    if final_state == "completed" {
        summary = format!(
            "Loop completado exitosamente después de {} iteraciones",
            iterations.len()
        );
    }

    let total_iterations = iterations.len();
    HttpResponse::Ok().json(IterativeLoopResponse {
        success: true,
        iterations,
        total_iterations,
        final_state,
        summary,
        error: None,
    })
}

// ============================================================================
// ACTIVATION REPORT GENERATOR API
// ============================================================================

/// Request para generar reporte de activación
#[derive(Debug, Deserialize)]
pub struct GenerateActivationReportRequest {
    pub report_type: Option<String>, // "activation", "status", "comparison", "audit"
    pub include_copyright: Option<bool>,
    pub format: Option<String>,    // "markdown", "json", "html"
    pub repo_root: Option<String>, // Path al repo (default: current dir)
}

/// Response con reporte generado
#[derive(Debug, Serialize)]
pub struct GenerateActivationReportResponse {
    pub success: bool,
    pub report: Option<String>,
    pub report_type: String,
    pub scan_duration_ms: u64,
    pub files_scanned: usize,
    pub generated_at: String,
    pub error: Option<String>,
}

/// GET /api/v1/imperial-intelligence/activation-report
/// Generar reporte de activación (inline) - TEMPORALMENTE DESACTIVADO
pub async fn generate_activation_report(
    _query: web::Query<GenerateActivationReportRequest>,
) -> impl Responder {
    tracing::info!("[Activation Report] Generation requested - TEMPORALMENTE DESACTIVADO");

    HttpResponse::ServiceUnavailable().json(serde_json::json!({
        "error": "Activation report generator temporarily disabled due to compilation errors",
        "message": "This endpoint will be re-enabled once activation_report_generator.rs is fixed"
    }))
}

/// Generar predicciones comprehensivas
pub async fn generate_comprehensive_predictions(
    orchestrator: web::Data<Arc<PredictionOrchestrator>>,
    request: web::Json<ComprehensivePredictionsRequest>,
) -> impl Responder {
    let scope =
        match request.scope.as_str() {
            "code" => PredictionScope::CodeOnly,
            "code_knowledge" => PredictionScope::CodeWithKnowledge,
            "domain" => PredictionScope::DomainSpecific,
            "comprehensive" => PredictionScope::Comprehensive,
            _ => return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "Invalid scope. Use 'code', 'code_knowledge', 'domain', or 'comprehensive'"
            })),
        };

    let context = request.segment.as_ref().map(|seg| BusinessContext {
        segment: match seg.as_str() {
            "families" => crate::modules::business_context::BusinessSegment::Families,
            "schools" => crate::modules::business_context::BusinessSegment::Schools,
            "government" => crate::modules::business_context::BusinessSegment::Government,
            "healthcare" => crate::modules::business_context::BusinessSegment::Healthcare,
            "casino" => crate::modules::business_context::BusinessSegment::Casino,
            "retail" => crate::modules::business_context::BusinessSegment::Retail,
            "office" => crate::modules::business_context::BusinessSegment::Office,
            "enterprise" => crate::modules::business_context::BusinessSegment::Enterprise,
            _ => crate::modules::business_context::BusinessSegment::Families,
        },
        market_tier: crate::modules::business_context::MarketTier::SMB,
        regulatory_requirements: vec![],
        user_base_metrics: crate::modules::business_context::UserBaseMetrics {
            total_users: 1000,
            active_users_30d: 500,
            churn_rate_pct: 5.0,
            ltv_usd: 120.0,
            cac_usd: 30.0,
        },
        revenue_model: crate::modules::business_context::RevenueModel::Subscription,
        current_mrr_usd: 10000.0,
        growth_target_pct: 10.0,
    });

    let result = orchestrator
        .generate_comprehensive_predictions(scope, context)
        .await;

    match result {
        Ok(batch) => HttpResponse::Ok().json(ComprehensivePredictionsResponse {
            success: true,
            batch: Some(batch),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(ComprehensivePredictionsResponse {
            success: false,
            batch: None,
            error: Some(e),
        }),
    }
}

/// Imperial Intelligence API routes
pub fn imperial_intelligence_routes() -> actix_web::Scope {
    web::scope("/imperial-intelligence")
        .route("/scan", web::post().to(scan_codebase))
        .route("/scan/history", web::get().to(get_scan_history))
        .route(
            "/vulnerabilities",
            web::get().to(get_recent_vulnerabilities),
        )
        .route("/opportunities", web::get().to(get_recent_opportunities))
        .route(
            "/activation-report",
            web::get().to(generate_activation_report),
        )
        .route("/market/research", web::post().to(research_niche))
        .route("/market/competitor", web::post().to(analyze_competitor))
        .route(
            "/predictions/generate",
            web::post().to(generate_predictions),
        )
        .route("/predictions/batch", web::post().to(create_batch))
        .route("/predictions/execute", web::post().to(execute_prediction))
        .route(
            "/predictions/handoff-agent",
            web::post().to(handoff_prediction_to_agent),
        )
        .route(
            "/predictions/priority",
            web::get().to(get_predictions_by_priority),
        )
        .route(
            "/predictions/iterative-loop",
            web::post().to(run_iterative_loop),
        )
        .route(
            "/predictions/comprehensive",
            web::post().to(generate_comprehensive_predictions),
        )
        .route("/frontend/analyze", web::post().to(analyze_frontend))
}

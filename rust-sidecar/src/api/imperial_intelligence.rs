//! Imperial Intelligence API - Endpoints para el sistema de inteligencia de código

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::imperial_intelligence_engine::{
    ImperialIntelligenceEngine, 
    CodeScanResult,
};
use crate::modules::market_research_engine::{
    MarketResearchEngine,
    MarketResearchResult,
    CompetitorAnalysis,
};
use crate::modules::prediction_engine::{
    PredictionEngine,
    OptimizationPrediction,
    PredictionBatch,
    PredictionExecutionResult,
};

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

/// Response con predicciones generadas
#[derive(Debug, Serialize)]
pub struct GeneratePredictionsResponse {
    pub success: bool,
    pub predictions: Vec<OptimizationPrediction>,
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
    let limit: usize = query.get("limit")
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
    let limit: usize = query.get("limit")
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

/// Generar predicciones
pub async fn generate_predictions(
    prediction_engine: web::Data<Arc<PredictionEngine>>,
    intelligence_engine: web::Data<Arc<ImperialIntelligenceEngine>>,
    market_engine: web::Data<Arc<MarketResearchEngine>>,
    request: web::Json<GeneratePredictionsRequest>,
) -> impl Responder {
    let predictions = match request.source.as_str() {
        "code" => {
            let opportunities = intelligence_engine.get_recent_opportunities(request.limit.unwrap_or(10));
            match opportunities {
                Ok(ops) => prediction_engine.generate_predictions_from_opportunities(ops),
                Err(e) => return HttpResponse::InternalServerError().json(GeneratePredictionsResponse {
                    success: false,
                    predictions: vec![],
                    error: Some(e),
                }),
            }
        },
        "market" => {
            let opportunities = market_engine.get_all_opportunities();
            match opportunities {
                Ok(ops) => prediction_engine.generate_predictions_from_market(ops),
                Err(e) => return HttpResponse::InternalServerError().json(GeneratePredictionsResponse {
                    success: false,
                    predictions: vec![],
                    error: Some(e),
                }),
            }
        },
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
        Err(e) => return HttpResponse::InternalServerError().json(CreateBatchResponse {
            success: false,
            batch: None,
            error: Some(e),
        }),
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

/// Obtener predicciones por prioridad
pub async fn get_predictions_by_priority(
    engine: web::Data<Arc<PredictionEngine>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let limit: usize = query.get("limit")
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

/// Imperial Intelligence API routes
pub fn imperial_intelligence_routes() -> actix_web::Scope {
    web::scope("/api/imperial-intelligence")
        // Code scanning endpoints
        .route("/scan", web::post().to(scan_codebase))
        .route("/scan/history", web::get().to(get_scan_history))
        .route("/vulnerabilities", web::get().to(get_recent_vulnerabilities))
        .route("/opportunities", web::get().to(get_recent_opportunities))
        
        // Market research endpoints
        .route("/market/research", web::post().to(research_niche))
        .route("/market/competitor", web::post().to(analyze_competitor))
        
        // Prediction endpoints
        .route("/predictions/generate", web::post().to(generate_predictions))
        .route("/predictions/batch", web::post().to(create_batch))
        .route("/predictions/execute", web::post().to(execute_prediction))
        .route("/predictions/priority", web::get().to(get_predictions_by_priority))
}
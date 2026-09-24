//! UI Optimization API - Endpoints para optimización de interfaz predictiva
//! 
//! Este módulo implementa:
//! - Endpoint para predicciones de UI/UX
//! - Endpoint para ejecución de cambios
//! - Endpoint para monitoreo de cambios aplicados
//! - Bridge entre Next.js y Rust para optimización en tiempo real

use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use crate::extraordinary::{IntelligenceCore, ui_prediction_engine::{UIPrediction, InterfaceContext}};
use crate::autonomous::{FrontendExecutor};
use crate::autonomous::frontend_executor::FrontendExecutionResult as UIExecutionResult;

/// Request para predicción de UI
#[derive(Debug, Deserialize)]
pub struct UIPredictionRequest {
    pub page_type: String,
    pub user_segment: String,
    pub current_colors: Option<std::collections::HashMap<String, String>>,
    pub current_fonts: Option<std::collections::HashMap<String, String>>,
}

/// Response para predicción de UI
#[derive(Debug, Serialize)]
pub struct UIPredictionResponse {
    pub success: bool,
    pub prediction: Option<UIPrediction>,
    pub message: String,
}

/// Request para ejecución de cambios
#[derive(Debug, Deserialize)]
pub struct UIExecutionRequest {
    pub prediction_id: String,
    pub auto_apply: bool,
    pub create_backup: bool,
}

/// Response para ejecución de cambios
#[derive(Debug, Serialize)]
pub struct UIExecutionResponse {
    pub success: bool,
    pub execution_result: Option<UIExecutionResult>,
    pub message: String,
}

/// Estado de cambios aplicados
#[derive(Debug, Serialize)]
pub struct UIOptimizationStatus {
    pub active_predictions: Vec<String>,
    pub recent_changes: Vec<ChangeHistory>,
    pub overall_score: f64,
    pub last_optimization: String,
}

#[derive(Debug, Serialize)]
pub struct ChangeHistory {
    pub timestamp: String,
    pub prediction_id: String,
    pub files_modified: Vec<String>,
    pub success: bool,
}

/// Handler para UI Optimization API
pub struct UIOptimizationHandler {
    intelligence_core: Arc<IntelligenceCore>,
    frontend_executor: Arc<FrontendExecutor>,
}

impl UIOptimizationHandler {
    pub fn new(intelligence_core: Arc<IntelligenceCore>, frontend_executor: Arc<FrontendExecutor>) -> Self {
        Self {
            intelligence_core,
            frontend_executor,
        }
    }

    /// Generar predicción de UI/UX
    pub async fn predict_ui(&self, req: web::Json<UIPredictionRequest>) -> Result<HttpResponse> {
        let request = req.into_inner();
        
        // Construir contexto de interfaz
        let mut context = InterfaceContext::default();
        context.page_type = request.page_type;
        context.user_segment = request.user_segment;
        
        if let Some(colors) = request.current_colors {
            context.current_colors = colors;
        }
        
        if let Some(fonts) = request.current_fonts {
            context.current_fonts = fonts;
        }

        // Generar predicción usando IntelligenceCore
        match self.intelligence_core.predict_ui_improvements(&context).await {
            Ok(prediction) => {
                Ok(HttpResponse::Ok().json(UIPredictionResponse {
                    success: true,
                    prediction: Some(prediction),
                    message: "Predicción de UI generada exitosamente".to_string(),
                }))
            }
            Err(e) => {
                Ok(HttpResponse::InternalServerError().json(UIPredictionResponse {
                    success: false,
                    prediction: None,
                    message: format!("Error generando predicción: {}", e),
                }))
            }
        }
    }

    /// Ejecutar cambios predichos
    pub async fn execute_ui(&self, req: web::Json<UIExecutionRequest>) -> Result<HttpResponse> {
        let request = req.into_inner();
        
        // Nota: En una implementación completa, recuperaría la predicción
        // del storage usando prediction_id. Por ahora, generamos una nueva.
        
        let context = InterfaceContext::default();
        
        match self.intelligence_core.predict_ui_improvements(&context).await {
            Ok(prediction) => {
                if request.auto_apply {
                    match self.frontend_executor.execute_ui_changes(&prediction) {
                        Ok(execution_result) => {
                            let success = execution_result.success;
                            Ok(HttpResponse::Ok().json(UIExecutionResponse {
                                success,
                                execution_result: Some(execution_result),
                                message: if success {
                                    "Cambios aplicados exitosamente".to_string()
                                } else {
                                    "Cambios aplicados con errores".to_string()
                                },
                            }))
                        }
                        Err(e) => {
                            Ok(HttpResponse::InternalServerError().json(UIExecutionResponse {
                                success: false,
                                execution_result: None,
                                message: format!("Error ejecutando cambios: {}", e),
                            }))
                        }
                    }
                } else {
                    Ok(HttpResponse::Ok().json(UIExecutionResponse {
                        success: true,
                        execution_result: None,
                        message: "Predicción generada. Auto-apply deshabilitado".to_string(),
                    }))
                }
            }
            Err(e) => {
                Ok(HttpResponse::InternalServerError().json(UIExecutionResponse {
                    success: false,
                    execution_result: None,
                    message: format!("Error generando predicción: {}", e),
                }))
            }
        }
    }

    /// Obtener estado de optimización UI
    pub async fn get_status(&self) -> Result<HttpResponse> {
        Ok(HttpResponse::Ok().json(UIOptimizationStatus {
            active_predictions: vec![],
            recent_changes: vec![],
            overall_score: 0.75, // Placeholder
            last_optimization: chrono::Utc::now().to_rfc3339(),
        }))
    }

    /// Health check para UI Optimization API
    pub async fn health_check(&self) -> Result<HttpResponse> {
        Ok(HttpResponse::Ok().json(serde_json::json!({
            "status": "healthy",
            "service": "ui-optimization",
            "timestamp": chrono::Utc::now().to_rfc3339()
        })))
    }
}

/// Configurar rutas de UI Optimization API
pub fn configure_ui_optimization_routes(cfg: &mut web::ServiceConfig, handler: Arc<UIOptimizationHandler>) {
    let handler_predict = handler.clone();
    let handler_execute = handler.clone();
    let handler_status = handler.clone();
    let handler_health = handler.clone();
    
    cfg.service(
        web::resource("/predict")
            .route(web::post().to(move |req| {
                let handler = handler_predict.clone();
                async move { handler.predict_ui(req).await }
            }))
    )
    .service(
        web::resource("/execute")
            .route(web::post().to(move |req| {
                let handler = handler_execute.clone();
                async move { handler.execute_ui(req).await }
            }))
    )
    .service(
        web::resource("/status")
            .route(web::get().to(move || {
                let handler = handler_status.clone();
                async move { handler.get_status().await }
            }))
    )
    .service(
        web::resource("/health")
            .route(web::get().to(move || {
                let handler = handler_health.clone();
                async move { handler.health_check().await }
            }))
    );
}
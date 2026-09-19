//! Legal Compliance API - Endpoints para consultas legales y compliance

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::modules::legal_compliance_engine::{
    LegalComplianceEngine,
    ComplianceCheckResult,
    LegalConsultation,
    LegalTopic,
    ContentType,
    Platform,
};

/// Request para verificar compliance
#[derive(Debug, Deserialize)]
pub struct ComplianceCheckRequest {
    pub content: String,
    pub content_type: ContentType,
    pub platform: Platform,
}

/// Response con resultado de compliance
#[derive(Debug, Serialize)]
pub struct ComplianceCheckResponse {
    pub success: bool,
    pub result: Option<ComplianceCheckResult>,
    pub error: Option<String>,
}

/// Request para consulta legal
#[derive(Debug, Deserialize)]
pub struct LegalConsultationRequest {
    pub question: String,
    pub topic: LegalTopic,
}

/// Response con consulta legal
#[derive(Debug, Serialize)]
pub struct LegalConsultationResponse {
    pub success: bool,
    pub consultation: Option<LegalConsultation>,
    pub error: Option<String>,
}

/// Verificar compliance de contenido
pub async fn check_compliance(
    engine: web::Data<Arc<LegalComplianceEngine>>,
    request: web::Json<ComplianceCheckRequest>,
) -> impl Responder {
    let result = engine.check_compliance(
        &request.content,
        request.content_type.clone(),
        request.platform.clone()
    );
    
    match result {
        Ok(check_result) => HttpResponse::Ok().json(ComplianceCheckResponse {
            success: true,
            result: Some(check_result),
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(ComplianceCheckResponse {
            success: false,
            result: None,
            error: Some(e),
        }),
    }
}

/// Consultar pregunta legal
pub async fn consult_legal(
    engine: web::Data<Arc<LegalComplianceEngine>>,
    request: web::Json<LegalConsultationRequest>,
) -> impl Responder {
    let result = engine.consult_legal_question(
        request.question.clone(),
        request.topic.clone()
    );
    
    match result {
        Ok(consultation) => HttpResponse::Ok().json(LegalConsultationResponse {
        success: true,
        consultation: Some(consultation),
        error: None,
    }),
        Err(e) => HttpResponse::InternalServerError().json(LegalConsultationResponse {
            success: false,
            consultation: None,
            error: Some(e),
        }),
    }
}

/// Consultar framework legal específico
pub async fn consult_framework(
    engine: web::Data<Arc<LegalComplianceEngine>>,
    framework_name: web::Path<String>,
) -> impl Responder {
    let name = framework_name.into_inner();
    
    let result = engine.consult_framework(name);
    
    match result {
        Ok(framework) => HttpResponse::Ok().json(framework),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener todas las consultas
pub async fn get_consultations(
    engine: web::Data<Arc<LegalComplianceEngine>>,
) -> impl Responder {
    let result = engine.get_consultations();
    
    match result {
        Ok(consultations) => HttpResponse::Ok().json(consultations),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Obtener frameworks por región
pub async fn get_frameworks_by_region(
    engine: web::Data<Arc<LegalComplianceEngine>>,
    region: web::Path<String>,
) -> impl Responder {
    let region_name = region.into_inner();
    
    let result = engine.get_frameworks_by_region(&region_name);
    
    match result {
        Ok(frameworks) => HttpResponse::Ok().json(frameworks),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({
            "error": e
        })),
    }
}

/// Legal Compliance API routes
pub fn legal_compliance_routes() -> actix_web::Scope {
    web::scope("/api/legal-compliance")
        // Compliance check endpoints
        .route("/check", web::post().to(check_compliance))
        
        // Legal consultation endpoints
        .route("/consult", web::post().to(consult_legal))
        .route("/framework/{framework_name}", web::get().to(consult_framework))
        
        // History and reference endpoints
        .route("/consultations", web::get().to(get_consultations))
        .route("/frameworks/region/{region}", web::get().to(get_frameworks_by_region))
}
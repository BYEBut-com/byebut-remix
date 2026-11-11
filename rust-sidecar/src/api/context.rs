//! Context Detection API
//!
//! Endpoints for:
//! - Detecting user context during registration
//! - Getting dashboard configuration based on context
//! - Calculating pricing for enterprises
//! - Context-specific feature configuration
//! - RAG queries for AI insights

use crate::modules::context_detection::{
    BillingCycle, ContextDetectionEngine, ContextType, DashboardConfig, RegistrationInfo,
};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

/// Context detection request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextDetectionRequest {
    pub description: String,
    pub metadata: serde_json::Value,
}

/// Context detection response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextDetectionResponse {
    pub context_type: String,
    pub context_name: String,
    pub requires_b2b_contact: bool,
    pub dashboard_config: DashboardConfig,
}

/// Pricing request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingRequest {
    pub context_type: String,
    pub device_count: u32,
    pub organization_size: Option<String>,
}

/// Pricing response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingResponse {
    pub context_type: String,
    pub device_count: u32,
    pub setup_fee: f64,
    pub monthly_device_cost: f64,
    pub monthly_total_cost: f64,
    pub annual_total_cost: f64,
    pub billing_cycle: String,
    pub summary: String,
}

/// RAG query request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGQueryRequest {
    pub query: String,
    pub context_type: Option<String>,
    pub max_results: Option<usize>,
}

/// RAG query response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGQueryResponse {
    pub query: String,
    pub context: String,
    pub documents: Vec<RAGDocumentResult>,
    pub insights: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGDocumentResult {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: String,
    pub relevance_score: f32,
}

/// Detect context from registration information
pub async fn detect_context(req: web::Json<ContextDetectionRequest>) -> impl Responder {
    let engine = ContextDetectionEngine::new();

    let registration_info = RegistrationInfo {
        description: req.description.clone(),
        metadata: req.metadata.clone(),
    };

    match engine.detect_context(&registration_info) {
        Ok(context_type) => {
            let dashboard_config = engine.get_dashboard_config(context_type);
            let requires_b2b = matches!(
                context_type,
                ContextType::EnterpriseSoftware
                    | ContextType::EnterpriseRemote
                    | ContextType::EnterpriseOffice
                    | ContextType::EnterpriseCallCenter
                    | ContextType::EnterpriseFinancial
                    | ContextType::School
                    | ContextType::Government
            );

            let context_name = match context_type {
                ContextType::Family => "Familia",
                ContextType::EnterpriseSoftware => "Empresa de Software",
                ContextType::EnterpriseRemote => "Trabajo Remoto",
                ContextType::EnterpriseOffice => "Oficina Corporativa",
                ContextType::EnterpriseCallCenter => "Call Center",
                ContextType::EnterpriseFinancial => "Financiera/Aseguradora",
                ContextType::School => "Escuela",
                ContextType::Government => "Gobierno",
            };

            HttpResponse::Ok().json(ContextDetectionResponse {
                context_type: format!("{:?}", context_type),
                context_name: context_name.to_string(),
                requires_b2b_contact: requires_b2b,
                dashboard_config,
            })
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": format!("Failed to detect context: {}", e)
        })),
    }
}

/// Get pricing for enterprise context
pub async fn get_pricing(req: web::Json<PricingRequest>) -> impl Responder {
    let engine = ContextDetectionEngine::new();

    let context_type = match req.context_type.as_str() {
        "Family" => ContextType::Family,
        "EnterpriseSoftware" => ContextType::EnterpriseSoftware,
        "EnterpriseRemote" => ContextType::EnterpriseRemote,
        "EnterpriseOffice" => ContextType::EnterpriseOffice,
        "EnterpriseCallCenter" => ContextType::EnterpriseCallCenter,
        "EnterpriseFinancial" => ContextType::EnterpriseFinancial,
        "School" => ContextType::School,
        "Government" => ContextType::Government,
        _ => ContextType::Family, // Default to Family
    };

    let quote = engine.calculate_pricing(context_type, req.device_count);

    let billing_cycle = match quote.billing_cycle {
        BillingCycle::Monthly => "Mensual",
        BillingCycle::Annual => "Anual",
        BillingCycle::Custom => "Personalizado",
    };

    let summary = format!(
        "Setup Fee: ${:.2}, Costo Mensual por Dispositivo: ${:.2}, Costo Mensual Total: ${:.2}, Costo Anual Total: ${:.2}",
        quote.setup_fee,
        quote.monthly_device_cost / req.device_count as f64,
        quote.monthly_total_cost,
        quote.annual_total_cost
    );

    HttpResponse::Ok().json(PricingResponse {
        context_type: format!("{:?}", quote.context_type),
        device_count: quote.device_count,
        setup_fee: quote.setup_fee,
        monthly_device_cost: quote.monthly_device_cost,
        monthly_total_cost: quote.monthly_total_cost,
        annual_total_cost: quote.annual_total_cost,
        billing_cycle: billing_cycle.to_string(),
        summary,
    })
}

/// Get dashboard configuration for specific context
pub async fn get_dashboard_config(context_type: web::Path<String>) -> impl Responder {
    let engine = ContextDetectionEngine::new();

    let context_type = match context_type.as_str() {
        "Family" => ContextType::Family,
        "EnterpriseSoftware" => ContextType::EnterpriseSoftware,
        "EnterpriseRemote" => ContextType::EnterpriseRemote,
        "EnterpriseOffice" => ContextType::EnterpriseOffice,
        "EnterpriseCallCenter" => ContextType::EnterpriseCallCenter,
        "EnterpriseFinancial" => ContextType::EnterpriseFinancial,
        "School" => ContextType::School,
        "Government" => ContextType::Government,
        _ => ContextType::Family,
    };

    let config = engine.get_dashboard_config(context_type);

    HttpResponse::Ok().json(config)
}

/// Query RAG system for insights
pub async fn rag_query(req: web::Json<RAGQueryRequest>) -> impl Responder {
    use crate::llm_integration::rag_system::RAGConfig;
    use crate::llm_integration::rag_system::RAGSystem;
    use std::sync::Arc;

    let config = RAGConfig::default();
    let rag_system = Arc::new(RAGSystem::new(config));

    // Cargar knowledge base (en producción esto debería estar precargado)
    let kb_path = "src/llm_integration/knowledge_base.json";
    if let Err(e) = rag_system.load_knowledge_base(kb_path).await {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": format!("Failed to load knowledge base: {}", e)
        }));
    }

    if let Err(e) = rag_system.index_documents().await {
        return HttpResponse::InternalServerError().json(serde_json::json!({
            "error": format!("Failed to index documents: {}", e)
        }));
    }

    // Construir contexto para la query
    let max_context = req.max_results.unwrap_or(2000);
    let context = match rag_system
        .build_context_for_query(&req.query, max_context)
        .await
    {
        Ok(ctx) => ctx,
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("Failed to build context: {}", e)
            }));
        }
    };

    // Recuperar documentos relevantes
    let retrieval_results = match rag_system.retrieve(&req.query).await {
        Ok(results) => results,
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": format!("Failed to retrieve documents: {}", e)
            }));
        }
    };

    // Convertir a formato de respuesta
    let documents: Vec<RAGDocumentResult> = retrieval_results
        .iter()
        .take(req.max_results.unwrap_or(3))
        .map(|r| {
            RAGDocumentResult {
                id: r.doc_id.clone(),
                title: r.content.chars().take(50).collect(), // Primeros 50 chars como título
                content: r.content.clone(),
                category: r.metadata.doc_category.clone(),
                relevance_score: r.relevance_score,
            }
        })
        .collect();

    // Generar insights básicos (en producción esto usaría OpenAI)
    let insights = format!(
        "Basado en {} documentos relevantes para '{}', aquí hay recomendaciones contextuales. {}",
        documents.len(),
        req.query,
        context
    );

    HttpResponse::Ok().json(RAGQueryResponse {
        query: req.query.clone(),
        context,
        documents,
        insights,
    })
}

/// Context routes
pub fn context_routes() -> actix_web::Scope {
    web::scope("/context")
        .route("/detect", web::post().to(detect_context))
        .route("/pricing", web::post().to(get_pricing))
        .route(
            "/dashboard/{context_type}",
            web::get().to(get_dashboard_config),
        )
        .route("/rag-query", web::post().to(rag_query))
}

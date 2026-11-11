//! Strategic Risk API v1 - Endpoints para gestión de riesgos estratégicos
//!
//! Proporciona API REST para:
//! - Monitoreo de expertos raros (key-man risk)
//! - Tracking de runway y burn rate
//! - Dashboard de riesgos activos
//! - Inteligencia de mercado en tiempo real
//! - Gestión de milestones financieros

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::strategic_risk_orchestrator::{
    ExpertRiskAlert, ExpertRiskType, FundingMilestone, KnowledgeDelegationLevel,
    MarketSignal as StrategicMarketSignal, MarketSignalType, MilestoneStatus, ProjectContext, ProjectPhase,
    RareExpert, StrategicDashboard, StrategicRiskConfig, StrategicRiskOrchestrator,
    StrategicRiskSignal, StrategicRiskSeverity, TechnicalMVP, VestingSchedule,
    ExpertPerformanceMetrics,
};

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

/// Request para crear proyecto
#[derive(Debug, Deserialize)]
pub struct CreateProjectRequest {
    pub project_name: String,
    pub industry: String,
    pub total_budget_usd: f64,
    pub total_duration_months: u32,
    pub rare_experts_count: u32,
}

/// Request para registrar experto
#[derive(Debug, Deserialize)]
pub struct RegisterExpertRequest {
    pub name: String,
    pub specialization: String,
    pub role: String,
    pub total_equity_pct: f64,
    pub vesting_months: u32,
    pub key_dependency_areas: Vec<String>,
}

/// Request para actualizar burn rate
#[derive(Debug, Deserialize)]
pub struct UpdateBurnRateRequest {
    pub actual_burn_usd: f64,
    pub reasons: Vec<String>,
}

/// Request para agregar señal de mercado
#[derive(Debug, Deserialize)]
pub struct AddMarketSignalRequest {
    pub signal_type: MarketSignalType,
    pub severity: String, // "Critical", "High", "Medium", "Low"
    pub description: String,
    pub source: String,
    pub impact_assessment: String,
    pub recommended_response: String,
}

/// Request para crear MVP técnico
#[derive(Debug, Deserialize)]
pub struct CreateMVPRequest {
    pub name: String,
    pub phase: ProjectPhase,
    pub target_completion: String, // ISO 8601
    pub value_proposition: String,
    pub monetization_potential: f64,
}

/// Response estándar
#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
}

impl<T> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        ApiResponse {
            success: true,
            data: Some(data),
            error: None,
        }
    }
    
    pub fn error(message: String) -> Self {
        ApiResponse {
            success: false,
            data: None,
            error: Some(message),
        }
    }
}

// ============================================================================
// STATE
// ============================================================================

pub struct StrategicRiskState {
    pub orchestrator: Arc<StrategicRiskOrchestrator>,
}

impl StrategicRiskState {
    pub fn new(orchestrator: StrategicRiskOrchestrator) -> Self {
        StrategicRiskState {
            orchestrator: Arc::new(orchestrator),
        }
    }
}

// ============================================================================
// ENDPOINTS
// ============================================================================

/// POST /api/v1/strategic-risk/project
/// Crear nuevo proyecto de deep tech
pub async fn create_project(
    _state: web::Data<StrategicRiskState>,
    req: web::Json<CreateProjectRequest>,
) -> impl Responder {
    let context = ProjectContext {
        project_id: Uuid::new_v4(),
        project_name: req.project_name.clone(),
        industry: req.industry.clone(),
        total_budget_usd: req.total_budget_usd,
        total_duration_months: req.total_duration_months,
        start_date: chrono::Utc::now(),
        current_phase: ProjectPhase::Year1Foundations,
        rare_experts_count: req.rare_experts_count,
    };
    
    let config = StrategicRiskConfig {
        key_man_risk_threshold: 0.7,
        runway_warning_months: 6.0,
        market_scan_interval_hours: 24,
        knowledge_delegation_target: KnowledgeDelegationLevel::Delegated,
        enable_real_time_monitoring: true,
    };
    
    let _orchestrator = StrategicRiskOrchestrator::new(context, config);
    
    // Note: In production, this would update the orchestrator in state
    // For now, we return success message
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Project created successfully",
        "project_name": req.project_name,
        "budget_usd": req.total_budget_usd,
        "duration_months": req.total_duration_months,
    })))
}

/// POST /api/v1/strategic-risk/experts
/// Registrar experto raro
pub async fn register_expert(
    state: web::Data<StrategicRiskState>,
    req: web::Json<RegisterExpertRequest>,
) -> impl Responder {
    let vesting_schedule = VestingSchedule {
        total_equity_pct: req.total_equity_pct,
        cliff_date: chrono::Utc::now() + chrono::Duration::days(365),
        vesting_months: req.vesting_months,
        monthly_vest_pct: req.total_equity_pct / req.vesting_months as f64,
        vested_so_far_pct: 0.0,
        start_date: chrono::Utc::now(),
    };
    
    let expert = RareExpert {
        id: Uuid::new_v4(),
        name: req.name.clone(),
        specialization: req.specialization.clone(),
        role: req.role.clone(),
        vesting_schedule,
        knowledge_delegation: KnowledgeDelegationLevel::None,
        key_dependency_areas: req.key_dependency_areas.clone(),
        risk_level: StrategicRiskSeverity::High,
        last_risk_assessment: chrono::Utc::now(),
        performance_metrics: ExpertPerformanceMetrics {
            projects_delivered: 0,
            patents_filed: 0,
            knowledge_docs_created: 0,
            mentees_count: 0,
            last_activity: chrono::Utc::now(),
        },
    };
    
    match state.orchestrator.register_expert(expert) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "message": "Expert registered successfully",
            "expert_name": req.name,
        }))),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<serde_json::Value>::error(e)),
    }
}

/// GET /api/v1/strategic-risk/experts/risks
/// Evaluar riesgos de key-man dependency
pub async fn evaluate_key_man_risks(
    state: web::Data<StrategicRiskState>,
) -> impl Responder {
    let alerts = state.orchestrator.evaluate_key_man_risk();
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "alerts": alerts,
        "count": alerts.len(),
    })))
}

/// GET /api/v1/strategic-risk/runway
/// Obtener proyección de runway
pub async fn get_runway_projection(
    state: web::Data<StrategicRiskState>,
) -> impl Responder {
    let projection = state.orchestrator.project_runway();
    
    HttpResponse::Ok().json(ApiResponse::success(projection))
}

/// POST /api/v1/strategic-risk/financial/burn-rate
/// Actualizar burn rate mensual
pub async fn update_burn_rate(
    state: web::Data<StrategicRiskState>,
    req: web::Json<UpdateBurnRateRequest>,
) -> impl Responder {
    state.orchestrator.update_monthly_burn(req.actual_burn_usd, req.reasons.clone());
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Burn rate updated successfully",
        "actual_burn_usd": req.actual_burn_usd,
    })))
}

/// GET /api/v1/strategic-risk/financial/milestones
/// Verificar milestones financieros
pub async fn check_funding_milestones(
    state: web::Data<StrategicRiskState>,
) -> impl Responder {
    let risk_signals = state.orchestrator.check_funding_milestones();
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "risk_signals": risk_signals,
        "count": risk_signals.len(),
    })))
}

/// POST /api/v1/strategic-risk/market/signals
/// Agregar señal de mercado/competencia
pub async fn add_market_signal(
    state: web::Data<StrategicRiskState>,
    req: web::Json<AddMarketSignalRequest>,
) -> impl Responder {
    let severity = match req.severity.as_str() {
        "Critical" => StrategicRiskSeverity::Critical,
        "High" => StrategicRiskSeverity::High,
        "Medium" => StrategicRiskSeverity::Medium,
        "Low" => StrategicRiskSeverity::Low,
        _ => StrategicRiskSeverity::Medium,
    };
    
    let signal = StrategicMarketSignal {
        id: Uuid::new_v4(),
        signal_type: req.signal_type.clone(),
        severity,
        description: req.description.clone(),
        source: req.source.clone(),
        detected_at: chrono::Utc::now(),
        impact_assessment: req.impact_assessment.clone(),
        recommended_response: req.recommended_response.clone(),
    };
    
    state.orchestrator.add_market_signal(signal);
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Market signal added successfully",
        "signal_type": req.signal_type,
    })))
}

/// POST /api/v1/strategic-risk/mvp
/// Crear MVP técnico para validación temprana
pub async fn create_mvp(
    state: web::Data<StrategicRiskState>,
    req: web::Json<CreateMVPRequest>,
) -> impl Responder {
    let target_completion = match chrono::DateTime::parse_from_rfc3339(&req.target_completion) {
        Ok(dt) => dt.with_timezone(&chrono::Utc),
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<serde_json::Value>::error(
                "Invalid target_completion format. Use ISO 8601 (RFC 3339)".to_string()
            ));
        }
    };
    
    let mvp = TechnicalMVP {
        id: Uuid::new_v4(),
        name: req.name.clone(),
        phase: req.phase.clone(),
        target_completion,
        value_proposition: req.value_proposition.clone(),
        monetization_potential: req.monetization_potential,
        market_validation: false,
        customer_beta_count: 0,
        status: crate::modules::strategic_risk_orchestrator::MVPStatus::Planning,
    };
    
    state.orchestrator.create_technical_mvp(mvp);
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Technical MVP created successfully",
        "mvp_name": req.name,
    })))
}

/// GET /api/v1/strategic-risk/risks/active
/// Obtener riesgos activos
pub async fn get_active_risks(
    state: web::Data<StrategicRiskState>,
) -> impl Responder {
    let risks = state.orchestrator.get_active_risks();
    
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "risks": risks,
        "count": risks.len(),
    })))
}

/// GET /api/v1/strategic-risk/dashboard
/// Obtener dashboard de estado estratégico
pub async fn get_dashboard(
    state: web::Data<StrategicRiskState>,
) -> impl Responder {
    let dashboard = state.orchestrator.get_dashboard();
    
    HttpResponse::Ok().json(ApiResponse::success(dashboard))
}

// ============================================================================
// ROUTER
// ============================================================================

pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/strategic-risk")
            .route("/project", web::post().to(create_project))
            .route("/experts", web::post().to(register_expert))
            .route("/experts/risks", web::get().to(evaluate_key_man_risks))
            .route("/runway", web::get().to(get_runway_projection))
            .route("/financial/burn-rate", web::post().to(update_burn_rate))
            .route("/financial/milestones", web::get().to(check_funding_milestones))
            .route("/market/signals", web::post().to(add_market_signal))
            .route("/mvp", web::post().to(create_mvp))
            .route("/risks/active", web::get().to(get_active_risks))
            .route("/dashboard", web::get().to(get_dashboard)),
    );
}

//! ESG & DRP API Endpoints
//!
//! ## ESG Endpoints:
//! - `POST /api/v1/esg/report`           → Reporte consolidado (GRI+SASB+TCFD)
//! - `POST /api/v1/esg/report/gri305`    → Solo GRI 305 (emisiones)
//! - `POST /api/v1/esg/report/sasb`      → Solo SASB TC-SI (seguridad de datos)
//! - `GET  /api/v1/esg/demo`             → Reporte demo con datos sintéticos
//!
//! ## DRP Endpoints:
//! - `GET  /api/v1/drp/status`           → Estado del orquestador de recuperación
//! - `POST /api/v1/drp/smoke-test`       → Ejecutar smoke tests manualmente

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use tracing::info;

use crate::modules::esg_reporting_engine::{
    EsgReportingEngine, ReportPeriod,
};
use crate::modules::drp_orchestrator::SandboxTestExecutor;
use chrono::Utc;

// ─────────────────────────────────────────────────────────────────────────────
// REQUEST / RESPONSE TYPES
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct EsgReportRequest {
    pub organization_id: String,
    pub standard: Option<String>,   // "gri305", "sasb", "tcfd", "consolidated"
    pub period: Option<String>,     // "current_quarter" | "current_year"
    pub events_count: Option<u32>,  // Para demo: número de eventos sintéticos
}

#[derive(Deserialize)]
pub struct SasbReportRequest {
    pub organization_id: String,
    pub uptime_percentage: Option<f64>,
    pub incidents_count: Option<u32>,
    pub mean_recovery_minutes: Option<f64>,
}

#[derive(Serialize)]
pub struct DrpStatusResponse {
    pub status: String,
    pub failure_count: u32,
    pub local_mode_active: bool,
    pub estimated_recovery_minutes: u8,
    pub timestamp: String,
}

// ─────────────────────────────────────────────────────────────────────────────
// ESG HANDLERS
// ─────────────────────────────────────────────────────────────────────────────

/// POST /api/v1/esg/report — Reporte ESG completo (consolidado)
pub async fn generate_esg_report(
    req: web::Json<EsgReportRequest>,
) -> impl Responder {
    info!("ESG API: generando reporte para org={}", req.organization_id);

    let engine = EsgReportingEngine::new();
    let period = match req.period.as_deref() {
        Some("current_year") => ReportPeriod::current_year(),
        _ => ReportPeriod::current_quarter(),
    };

    let event_count = req.events_count.unwrap_or(500);
    let events = EsgReportingEngine::generate_demo_events(
        event_count.min(10_000), // cap de seguridad
        30,
    );

    let standard = req.standard.as_deref().unwrap_or("consolidated");

    let mut response = match standard {
        "gri305" => {
            let report = engine.generate_gri_305(&req.organization_id, period, events);
            serde_json::json!({
                "standard": "GRI 305",
                "report": report
            })
        }
        "sasb" => {
            let report = engine.generate_sasb(
                &req.organization_id,
                period,
                99.9, 0, 12.0,
            );
            serde_json::json!({
                "standard": "SASB TC-SI",
                "report": report
            })
        }
        "tcfd" => {
            // Calcular CO2 del batch primero
            let gri = engine.generate_gri_305(&req.organization_id, period.clone(), events);
            let report = engine.generate_tcfd(
                &req.organization_id,
                period,
                gri.total_co2_saved_tonnes,
            );
            serde_json::json!({
                "standard": "TCFD",
                "report": report
            })
        }
        _ => {
            // Consolidated (default)
            let report = engine.generate_consolidated(
                &req.organization_id,
                period,
                events,
            );
            serde_json::json!({
                "standard": "Consolidated (GRI+SASB+TCFD)",
                "esg_score": report.esg_score,
                "esg_rating": report.esg_rating,
                "report": report
            })
        }
    };
    response["is_simulated"] = serde_json::json!(true);
    response["data_mode"] = serde_json::json!("simulated");
    response["is_auditable"] = serde_json::json!(false);
    response["report"]["is_auditable"] = serde_json::json!(false);
    HttpResponse::Ok().json(response)
}

/// POST /api/v1/esg/report/sasb — Reporte SASB con parámetros reales de uptime/incidentes
pub async fn generate_sasb_report(
    req: web::Json<SasbReportRequest>,
) -> impl Responder {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb(
        &req.organization_id,
        ReportPeriod::current_quarter(),
        req.uptime_percentage.unwrap_or(99.9),
        req.incidents_count.unwrap_or(0),
        req.mean_recovery_minutes.unwrap_or(12.0),
    );
    HttpResponse::Ok().json(serde_json::json!({
        "is_simulated": true,
        "data_mode": "simulated",
        "is_auditable": false,
        "report": report
    }))
}

/// GET /api/v1/esg/demo — Reporte demo público (para landing/inversores)
pub async fn get_esg_demo() -> impl Responder {
    let engine = EsgReportingEngine::new();
    let events = EsgReportingEngine::generate_demo_events(1000, 90); // 1k usuarios, 90 días
    let report = engine.generate_consolidated(
        "byebut-demo-org",
        ReportPeriod::current_year(),
        events,
    );

    HttpResponse::Ok().json(serde_json::json!({
        "message": "ByeBut ESG Demo Report — Datos sintéticos para demostración",
        "is_simulated": true,
        "data_mode": "simulated",
        "esg_score": report.esg_score,
        "esg_rating": report.esg_rating,
        "total_co2_saved_tonnes": report.gri_305.total_co2_saved_tonnes,
        "total_kwh_avoided": report.gri_305.total_kwh_avoided,
        "equivalent_trees": report.gri_305.equivalent_trees,
        "merkle_root": report.gri_305.merkle_root,
        "events_verified": report.gri_305.events_verified,
        "key_achievements": report.key_achievements,
        "is_auditable": report.is_auditable,
        "report_hash": report.report_hash,
        "generated_at": Utc::now().to_rfc3339()
    }))
}

// ─────────────────────────────────────────────────────────────────────────────
// DRP HANDLERS
// ─────────────────────────────────────────────────────────────────────────────

/// GET /api/v1/drp/status — Estado del sistema de recuperación
pub async fn get_drp_status() -> impl Responder {
    HttpResponse::ServiceUnavailable().json(serde_json::json!({
        "code": "NOT_IMPLEMENTED",
        "message": "El endpoint DRP todavía no está conectado al orquestador de recuperación activo; no puede confirmar salud ni pruebas."
    }))
}

/// POST /api/v1/drp/smoke-test — Ejecutar smoke tests del sandbox (no valida salud de producción)
pub async fn run_drp_smoke_tests() -> impl Responder {
    info!("DRP API: ejecutando smoke tests manualmente");
    let executor = SandboxTestExecutor::new();
    let result = executor.run_smoke_tests().await;

    let status_code = if result.passed { 200 } else { 503 };
    let response = serde_json::json!({
        "is_sandbox": true,
        "data_mode": "sandbox",
        "passed": result.passed,
        "tests_run": result.tests_run,
        "tests_failed": result.tests_failed,
        "duration_ms": result.duration_ms,
        "failures": result.failures,
        "phase": "Sandbox",
        "timestamp": result.timestamp.to_rfc3339(),
        "message": if result.passed {
            "Smoke tests de sandbox pasaron; no constituyen verificacion de salud en produccion"
        } else {
            "Smoke tests de sandbox fallaron; revisar failures"
        }
    });

    match status_code {
        200 => HttpResponse::Ok().json(response),
        _ => HttpResponse::ServiceUnavailable().json(response),
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTER CONFIGURATOR — para montar en main.rs
// ─────────────────────────────────────────────────────────────────────────────

/// Configura todas las rutas ESG y DRP en un scope /api/v1
pub fn configure_esg_drp_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/esg")
            .route("/report", web::post().to(generate_esg_report))
            .route("/report/sasb", web::post().to(generate_sasb_report))
            .route("/demo", web::get().to(get_esg_demo))
    )
    .service(
        web::scope("/drp")
            .route("/status", web::get().to(get_drp_status))
            .route("/smoke-test", web::post().to(run_drp_smoke_tests))
    );
}

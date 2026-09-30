//! SED Analysis endpoint for ByeBut Sidecar

use actix_web::{web, HttpResponse, Responder};
use crate::analysis::SedAnalysisEngine;

/// GET /api/analysis/sed
pub async fn get_sed_report() -> impl Responder {
    let engine = SedAnalysisEngine::new();
    let report = engine.analyze().await;
    HttpResponse::Ok().json(report)
}

pub fn analysis_routes() -> actix_web::Scope {
    web::scope("/analysis")
        .route("/sed", web::get().to(get_sed_report))
}

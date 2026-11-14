//! Financial Sovereignty API
//!
//! Expone modules/financial_sovereignty.rs (FinancialSovereigntyEngine):
//! evaluación de propuestas de inversión (cap table, dilución, predator risk,
//! contra-oferta) y piso de precio del token $BYE. Solo lectura del cap table
//! default — el motor no persiste estado.
//!
//! NOTA: el módulo NO implementa simulación Monte Carlo de capital/burn/runway
//! (la descripción del módulo lo menciona pero el código solo tiene
//! evaluate_proposal + calculate_bye_floor_price). Se exponen las funciones
//! reales, sin lógica nueva.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;

use crate::modules::financial_sovereignty::{
    FinancialSovereigntyEngine, InvestmentProposal,
};

type EngineState = Arc<FinancialSovereigntyEngine>;

/// GET /api/v1/financial/health
pub async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "module": "financial_sovereignty",
        "version": crate::VERSION,
    }))
}

/// GET /api/v1/financial/cap-table — estado actual del cap table
pub async fn cap_table(engine: web::Data<EngineState>) -> impl Responder {
    HttpResponse::Ok().json(engine.cap_table.clone())
}

/// POST /api/v1/financial/evaluate-proposal — analiza una propuesta de inversión
pub async fn evaluate_proposal(
    engine: web::Data<EngineState>,
    proposal: web::Json<InvestmentProposal>,
) -> impl Responder {
    let result = engine.evaluate_proposal(&proposal);
    HttpResponse::Ok().json(result)
}

#[derive(Deserialize)]
pub struct FloorPriceRequest {
    verified_co2_kg: f64,
    active_devices: u64,
}

/// POST /api/v1/financial/floor-price — piso de precio $BYE (backing ESG + hardware)
pub async fn floor_price(
    engine: web::Data<EngineState>,
    req: web::Json<FloorPriceRequest>,
) -> impl Responder {
    let floor = engine.calculate_bye_floor_price(req.verified_co2_kg, req.active_devices);
    HttpResponse::Ok().json(serde_json::json!({
        "floor_price_usd": floor,
        "verified_co2_kg": req.verified_co2_kg,
        "active_devices": req.active_devices,
    }))
}

pub fn financial_sovereignty_routes() -> actix_web::Scope {
    web::scope("/api/v1/financial")
        .route("/health", web::get().to(health))
        .route("/cap-table", web::get().to(cap_table))
        .route("/evaluate-proposal", web::post().to(evaluate_proposal))
        .route("/floor-price", web::post().to(floor_price))
}

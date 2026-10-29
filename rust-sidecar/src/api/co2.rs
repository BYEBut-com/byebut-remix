//! CO2 Tracker API endpoints

use crate::modules::co2_tracker::{CarbonCredit, Co2CalculationParams, Co2Tracker, EsgMetrics};
use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct CalculateSavingsRequest {
    screen_time_hours: f64,
    device_type: String,
    energy_efficiency: f64,
    carbon_intensity: f64,
}

#[derive(Deserialize)]
pub struct ValidateCreditRequest {
    project_id: String,
    amount_kg: f64,
    vintage_year: u32,
    certification: String,
}

#[derive(Serialize)]
struct EsgMetricsResponse {
    organization_id: String,
    data: EsgMetrics,
}

pub async fn calculate_savings(
    tracker: web::Data<Co2Tracker>,
    req: web::Json<CalculateSavingsRequest>,
) -> impl Responder {
    let device_type = match req.device_type.as_str() {
        "smartphone" => crate::modules::co2_tracker::DeviceType::Smartphone,
        "tablet" => crate::modules::co2_tracker::DeviceType::Tablet,
        "laptop" => crate::modules::co2_tracker::DeviceType::Laptop,
        "desktop" => crate::modules::co2_tracker::DeviceType::Desktop,
        "smart_tv" | "tv" => crate::modules::co2_tracker::DeviceType::SmartTv,
        "server" => crate::modules::co2_tracker::DeviceType::Server,
        _ => return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Invalid device type. Allowed: smartphone, tablet, laptop, desktop, smart_tv, tv, server"
        })),
    };

    let params = Co2CalculationParams {
        screen_time_hours: req.screen_time_hours,
        device_type,
        energy_efficiency: req.energy_efficiency,
        carbon_intensity: req.carbon_intensity,
    };

    match tracker.calculate_savings(&params) {
        Ok(savings) => HttpResponse::Ok().json(savings),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn validate_credit(
    tracker: web::Data<Co2Tracker>,
    req: web::Json<ValidateCreditRequest>,
) -> impl Responder {
    let certification = match req.certification.as_str() {
        "verra" => crate::modules::co2_tracker::CertificationStandard::Verra,
        "gold_standard" => crate::modules::co2_tracker::CertificationStandard::GoldStandard,
        "cdm" => crate::modules::co2_tracker::CertificationStandard::Cdm,
        custom => crate::modules::co2_tracker::CertificationStandard::Custom(custom.to_string()),
    };

    let credit = CarbonCredit {
        id: uuid::Uuid::new_v4().to_string(),
        project_id: req.project_id.clone(),
        amount_kg: req.amount_kg,
        vintage_year: req.vintage_year,
        certification,
        issued_at: Utc::now(),
    };

    match tracker.validate_credit(&credit) {
        Ok(is_valid) => HttpResponse::Ok().json(serde_json::json!({
            "is_valid": is_valid,
            "credit_id": credit.id
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn get_esg_metrics(
    tracker: web::Data<Co2Tracker>,
    path: web::Path<String>,
) -> impl Responder {
    let organization_id = path.into_inner();
    match tracker.calculate_esg_metrics(&organization_id) {
        Ok(metrics) => HttpResponse::Ok().json(EsgMetricsResponse {
            organization_id,
            data: metrics,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn generate_report(
    tracker: web::Data<Co2Tracker>,
    path: web::Path<String>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let organization_id = path.into_inner();

    let period_start = query
        .get("period_start")
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(Utc::now);

    let period_end = query
        .get("period_end")
        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(|| Utc::now() + chrono::Duration::days(30));

    match tracker.generate_report(&organization_id, period_start, period_end) {
        Ok(report) => HttpResponse::Ok().json(serde_json::json!({
            "organization_id": organization_id,
            "report": report
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

#[derive(Deserialize)]
pub struct BatchProcessRequest {
    pub organization_id: String,
    pub events: Vec<crate::modules::co2_tracker::BatchScreenTimeEvent>,
    pub region: Option<String>,
}

pub async fn batch_process(
    tracker: web::Data<Co2Tracker>,
    req: web::Json<BatchProcessRequest>,
) -> impl Responder {
    let region = match req.region.as_deref() {
        Some("north_america") | Some("us") => {
            crate::modules::co2_tracker::RegionalGridIntensity::NorthAmerica
        }
        Some("europe") | Some("eu") => crate::modules::co2_tracker::RegionalGridIntensity::Europe,
        Some("global") => crate::modules::co2_tracker::RegionalGridIntensity::GlobalAverage,
        _ => crate::modules::co2_tracker::RegionalGridIntensity::Latam,
    };

    match tracker.process_batch_events(&req.organization_id, &req.events, region) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub fn co2_routes() -> actix_web::Scope {
    web::scope("/co2")
        .route("/calculate-savings", web::post().to(calculate_savings))
        .route("/validate-credit", web::post().to(validate_credit))
        .route("/batch-process", web::post().to(batch_process))
        .route(
            "/{organization_id}/esg-metrics",
            web::get().to(get_esg_metrics),
        )
        .route("/{organization_id}/report", web::get().to(generate_report))
}

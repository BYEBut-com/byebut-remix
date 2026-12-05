use crate::modules::co2_tracker::{
    BatchScreenTimeEvent, CarbonCredit, CertificationStandard, Co2CalculationParams, Co2Tracker,
    DeviceType, RegionalGridIntensity,
};
use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Deserialize)]
pub struct CalculateSavingsRequest {
    pub screen_time_hours: f64,
    pub device_type: String,
    pub energy_efficiency: f64,
    pub carbon_intensity: f64,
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
    data: crate::modules::co2_tracker::EsgMetrics,
}

#[derive(Deserialize)]
pub struct BatchProcessRequest {
    pub organization_id: String,
    pub events: Vec<BatchScreenTimeEvent>,
    pub region: Option<String>,
}

pub async fn calculate_savings(
    tracker: web::Data<Arc<Co2Tracker>>,
    request: web::Json<CalculateSavingsRequest>,
) -> impl Responder {
    let device_type = match request.device_type.as_str() {
        "smartphone" => DeviceType::Smartphone,
        "tablet" => DeviceType::Tablet,
        "laptop" => DeviceType::Laptop,
        "desktop" => DeviceType::Desktop,
        "smart_tv" | "tv" => DeviceType::SmartTv,
        "server" => DeviceType::Server,
        _ => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "INVALID_DEVICE_TYPE",
                "allowed": ["smartphone", "tablet", "laptop", "desktop", "smart_tv", "tv", "server"]
            }));
        }
    };

    if !request.screen_time_hours.is_finite()
        || !(0.0..=24.0).contains(&request.screen_time_hours)
        || !request.energy_efficiency.is_finite()
        || request.energy_efficiency < 0.0
        || !request.carbon_intensity.is_finite()
        || request.carbon_intensity < 0.0
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_CALCULATION_INPUT",
            "constraints": {
                "screen_time_hours": "must be finite and between 0 and 24",
                "energy_efficiency": "must be finite and non-negative kWh per hour",
                "carbon_intensity": "must be finite and non-negative kg CO2 per kWh"
            }
        }));
    }

    let params = Co2CalculationParams {
        screen_time_hours: request.screen_time_hours,
        device_type,
        energy_efficiency: request.energy_efficiency,
        carbon_intensity: request.carbon_intensity,
    };

    match tracker.calculate_savings(&params) {
        Ok(savings) if savings.avoided_kg.is_finite() && savings.avoided_tons.is_finite() => {
            HttpResponse::Ok().json(savings)
        }
        Ok(_) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": "CALCULATION_OVERFLOW"
        })),
        Err(error) => {
            tracing::error!("CO2 savings calculation failed: {error}");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "CO2_CALCULATION_FAILED"
            }))
        }
    }
}

pub async fn validate_credit(
    tracker: web::Data<Arc<Co2Tracker>>,
    request: web::Json<ValidateCreditRequest>,
) -> impl Responder {
    if request.project_id.trim().is_empty()
        || !request.amount_kg.is_finite()
        || request.amount_kg <= 0.0
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_CREDIT",
            "constraints": {
                "project_id": "must not be empty",
                "amount_kg": "must be finite and greater than zero"
            }
        }));
    }

    let certification = match request.certification.as_str() {
        "verra" => CertificationStandard::Verra,
        "gold_standard" => CertificationStandard::GoldStandard,
        "cdm" => CertificationStandard::Cdm,
        custom => CertificationStandard::Custom(custom.to_string()),
    };
    let credit = CarbonCredit {
        id: uuid::Uuid::new_v4().to_string(),
        project_id: request.project_id.clone(),
        amount_kg: request.amount_kg,
        vintage_year: request.vintage_year,
        certification,
        issued_at: Utc::now(),
    };

    match tracker.validate_credit(&credit) {
        Ok(is_valid) => HttpResponse::Ok().json(serde_json::json!({
            "is_valid": is_valid,
            "credit_id": credit.id
        })),
        Err(error) => {
            tracing::error!("CO2 credit validation failed: {error}");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "CO2_CREDIT_VALIDATION_FAILED"
            }))
        }
    }
}

pub async fn batch_process(
    tracker: web::Data<Arc<Co2Tracker>>,
    request: web::Json<BatchProcessRequest>,
) -> impl Responder {
    if request.organization_id.trim().is_empty()
        || request.events.len() > 10_000
        || request.events.iter().any(|event| {
            !event.screen_time_reduced_minutes.is_finite()
                || event.screen_time_reduced_minutes < 0.0
        })
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_BATCH",
            "constraints": {
                "organization_id": "must not be empty",
                "events": "maximum 10000 events; screen_time_reduced_minutes must be finite and non-negative"
            }
        }));
    }

    let region = match request.region.as_deref() {
        Some("north_america") | Some("us") => RegionalGridIntensity::NorthAmerica,
        Some("europe") | Some("eu") => RegionalGridIntensity::Europe,
        Some("global") => RegionalGridIntensity::GlobalAverage,
        _ => RegionalGridIntensity::Latam,
    };

    match tracker.process_batch_events(&request.organization_id, &request.events, region) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(error) => {
            tracing::error!("CO2 batch processing failed: {error}");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "CO2_BATCH_PROCESSING_FAILED"
            }))
        }
    }
}

pub async fn get_esg_metrics(
    tracker: web::Data<Arc<Co2Tracker>>,
    path: web::Path<String>,
) -> impl Responder {
    let organization_id = path.into_inner();
    match tracker.calculate_esg_metrics(&organization_id) {
        Ok(metrics) => HttpResponse::Ok().json(EsgMetricsResponse {
            organization_id,
            data: metrics,
        }),
        Err(error) => {
            tracing::error!("CO2 ESG metrics calculation failed: {error}");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "CO2_ESG_METRICS_FAILED"
            }))
        }
    }
}

pub async fn generate_report(
    tracker: web::Data<Arc<Co2Tracker>>,
    path: web::Path<String>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let organization_id = path.into_inner();
    let now = Utc::now();
    let period_start = match query.get("period_start") {
        Some(value) => match DateTime::parse_from_rfc3339(value) {
            Ok(value) => value.with_timezone(&Utc),
            Err(_) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "INVALID_PERIOD_START"
                }));
            }
        },
        None => now,
    };
    let period_end = match query.get("period_end") {
        Some(value) => match DateTime::parse_from_rfc3339(value) {
            Ok(value) => value.with_timezone(&Utc),
            Err(_) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "INVALID_PERIOD_END"
                }));
            }
        },
        None => now + chrono::Duration::days(30),
    };
    if organization_id.trim().is_empty() || period_start > period_end {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_REPORT_PERIOD"
        }));
    }

    match tracker.generate_report(&organization_id, period_start, period_end) {
        Ok(report) => HttpResponse::Ok().json(serde_json::json!({
            "organization_id": organization_id,
            "report": report
        })),
        Err(error) => {
            tracing::error!("CO2 ESG report generation failed: {error}");
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "CO2_ESG_REPORT_FAILED"
            }))
        }
    }
}

#[derive(Deserialize)]
pub struct TrackCo2Request {
    pub screen_time_hours: Option<f64>,
    pub screen_time_reduced_minutes: Option<f64>,
    pub device_type: Option<String>,
    pub energy_efficiency: Option<f64>,
    pub carbon_intensity: Option<f64>,
    pub organization_id: Option<String>,
}

pub async fn track_co2(
    tracker: web::Data<Arc<Co2Tracker>>,
    request: web::Json<TrackCo2Request>,
) -> impl Responder {
    let hours = if let Some(h) = request.screen_time_hours {
        h
    } else if let Some(m) = request.screen_time_reduced_minutes {
        m / 60.0
    } else {
        1.0
    };

    let dev_str = request.device_type.as_deref().unwrap_or("smartphone");
    let dev_type = match dev_str {
        "smartphone" => DeviceType::Smartphone,
        "tablet" => DeviceType::Tablet,
        "laptop" => DeviceType::Laptop,
        "desktop" => DeviceType::Desktop,
        "smart_tv" | "tv" => DeviceType::SmartTv,
        "server" => DeviceType::Server,
        _ => DeviceType::Smartphone,
    };

    let efficiency = request
        .energy_efficiency
        .unwrap_or_else(|| dev_type.average_power_kwh_per_hour());
    let intensity = request
        .carbon_intensity
        .unwrap_or_else(|| RegionalGridIntensity::GlobalAverage.factor());

    let params = Co2CalculationParams {
        screen_time_hours: hours,
        device_type: dev_type,
        energy_efficiency: efficiency,
        carbon_intensity: intensity,
    };

    match tracker.calculate_savings(&params) {
        Ok(savings) => HttpResponse::Ok().json(serde_json::json!({
            "status": "tracked",
            "avoided_kg": savings.avoided_kg,
            "avoided_tons": savings.avoided_tons,
            "hours": hours,
            "device_type": dev_str,
            "timestamp": Utc::now().to_rfc3339()
        })),
        Err(error) => {
            tracing::error!("CO2 tracking calculation failed: {error}");
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "CALCULATION_FAILED",
                "details": error.to_string()
            }))
        }
    }
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/co2")
            .route("/calculate-savings", web::post().to(calculate_savings))
            .route("/track", web::post().to(track_co2))
            .route("/validate-credit", web::post().to(validate_credit))
            .route("/batch-process", web::post().to(batch_process))
            .route(
                "/{organization_id}/esg-metrics",
                web::get().to(get_esg_metrics),
            )
            .route("/{organization_id}/report", web::get().to(generate_report)),
    );
}

#[cfg(test)]
mod tests {
    use super::configure;
    use crate::modules::co2_tracker::Co2Tracker;
    use actix_web::{http::StatusCode, test, web, App};
    use serde_json::{json, Value};
    use std::sync::Arc;

    #[actix_web::test]
    async fn calculates_savings_with_the_core_tracker() {
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(Arc::new(Co2Tracker::new())))
                .configure(configure),
        )
        .await;
        let request = test::TestRequest::post()
            .uri("/api/v1/co2/calculate-savings")
            .set_json(json!({
                "screen_time_hours": 2.0,
                "device_type": "smartphone",
                "energy_efficiency": 0.005,
                "carbon_intensity": 0.28
            }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::OK);
        let body: Value = test::read_body_json(response).await;

        let avoided_kg = body["avoided_kg"]
            .as_f64()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let avoided_tons = body["avoided_tons"]
            .as_f64()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!((avoided_kg - 0.0028).abs() < 1e-12);
        assert!((avoided_tons - 0.0000028).abs() < 1e-15);
    }

    #[actix_web::test]
    async fn rejects_unknown_devices_and_out_of_range_inputs() {
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(Arc::new(Co2Tracker::new())))
                .configure(configure),
        )
        .await;
        let invalid_device = test::TestRequest::post()
            .uri("/api/v1/co2/calculate-savings")
            .set_json(json!({
                "screen_time_hours": 1.0,
                "device_type": "unknown",
                "energy_efficiency": 0.1,
                "carbon_intensity": 0.2
            }))
            .to_request();
        let invalid_range = test::TestRequest::post()
            .uri("/api/v1/co2/calculate-savings")
            .set_json(json!({
                "screen_time_hours": 25.0,
                "device_type": "laptop",
                "energy_efficiency": 0.1,
                "carbon_intensity": 0.2
            }))
            .to_request();
        let invalid_efficiency = test::TestRequest::post()
            .uri("/api/v1/co2/calculate-savings")
            .set_json(json!({
                "screen_time_hours": 1.0,
                "device_type": "laptop",
                "energy_efficiency": -0.1,
                "carbon_intensity": 0.2
            }))
            .to_request();
        let overflowing_calculation = test::TestRequest::post()
            .uri("/api/v1/co2/calculate-savings")
            .set_json(json!({
                "screen_time_hours": 24.0,
                "device_type": "server",
                "energy_efficiency": 1e308,
                "carbon_intensity": 1e308
            }))
            .to_request();
        let invalid_batch = test::TestRequest::post()
            .uri("/api/v1/co2/batch-process")
            .set_json(json!({
                "organization_id": "org-1",
                "events": [{
                    "event_id": "event-1",
                    "user_id": "user-1",
                    "device_id": "device-1",
                    "device_type": "Laptop",
                    "screen_time_reduced_minutes": -1.0,
                    "timestamp": "2026-10-22T12:00:00Z"
                }]
            }))
            .to_request();

        assert_eq!(
            test::call_service(&app, invalid_device).await.status(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            test::call_service(&app, invalid_range).await.status(),
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            test::call_service(&app, invalid_efficiency).await.status(),
            StatusCode::BAD_REQUEST
        );
        let overflow_response = test::call_service(&app, overflowing_calculation).await;
        assert_eq!(overflow_response.status(), StatusCode::BAD_REQUEST);
        assert_eq!(
            test::call_service(&app, invalid_batch).await.status(),
            StatusCode::BAD_REQUEST
        );
    }

    #[actix_web::test]
    async fn processes_batch_and_exposes_metrics_and_report_routes() {
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(Arc::new(Co2Tracker::new())))
                .configure(configure),
        )
        .await;
        let batch = test::TestRequest::post()
            .uri("/api/v1/co2/batch-process")
            .set_json(json!({
                "organization_id": "org-1",
                "events": [{
                    "event_id": "event-1",
                    "user_id": "user-1",
                    "device_id": "device-1",
                    "device_type": "Laptop",
                    "screen_time_reduced_minutes": 60.0,
                    "timestamp": "2026-10-22T12:00:00Z"
                }],
                "region": "latam"
            }))
            .to_request();
        let batch_response = test::call_service(&app, batch).await;
        assert_eq!(batch_response.status(), StatusCode::OK);
        let batch_body: Value = test::read_body_json(batch_response).await;
        assert_eq!(batch_body["events_processed"], json!(1));
        assert!(batch_body["certificate"]["cryptographic_seal"].is_string());

        for uri in ["/api/v1/co2/org-1/esg-metrics", "/api/v1/co2/org-1/report"] {
            let response =
                test::call_service(&app, test::TestRequest::get().uri(uri).to_request()).await;
            assert_eq!(response.status(), StatusCode::OK, "{uri}");
        }
    }
}

use crate::modules::drp_orchestrator::DrpOrchestrator;
use crate::modules::esg_reporting_engine::{EsgReportingEngine, ReportPeriod};
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::Deserialize;
use std::sync::Arc;

#[derive(Deserialize)]
pub struct EsgReportRequest {
    organization_id: String,
    standard: Option<String>,
    period: Option<String>,
    events_count: Option<u32>,
}

#[derive(Deserialize)]
pub struct SasbReportRequest {
    organization_id: String,
    uptime_percentage: Option<f64>,
    incidents_count: Option<u32>,
    mean_recovery_minutes: Option<f64>,
}

pub async fn generate_esg_report(
    engine: web::Data<Arc<EsgReportingEngine>>,
    request: web::Json<EsgReportRequest>,
) -> impl Responder {
    if request.organization_id.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_ORGANIZATION_ID"
        }));
    }
    if request.events_count.is_some_and(|count| count > 10_000) {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "EVENT_COUNT_EXCEEDS_LIMIT",
            "maximum": 10_000
        }));
    }

    let period = match request.period.as_deref() {
        Some("current_year") => ReportPeriod::current_year(),
        _ => ReportPeriod::current_quarter(),
    };
    let events = EsgReportingEngine::generate_demo_events(request.events_count.unwrap_or(500), 30);
    let standard = request.standard.as_deref().unwrap_or("consolidated");
    let mut response = match standard {
        "gri305" => {
            let report = engine.generate_gri_305(&request.organization_id, period, events);
            serde_json::json!({
                "standard": "GRI 305",
                "report": report
            })
        }
        "sasb" => {
            let report = engine.generate_sasb(&request.organization_id, period, 99.9, 0, 12.0);
            serde_json::json!({
                "standard": "SASB TC-SI",
                "report": report
            })
        }
        "tcfd" => {
            let gri = engine.generate_gri_305(&request.organization_id, period.clone(), events);
            let report =
                engine.generate_tcfd(&request.organization_id, period, gri.total_co2_saved_tonnes);
            serde_json::json!({
                "standard": "TCFD",
                "report": report
            })
        }
        _ => {
            let report =
                engine.generate_consolidated(&request.organization_id, period, events, false, None);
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

pub async fn generate_sasb_report(
    engine: web::Data<Arc<EsgReportingEngine>>,
    request: web::Json<SasbReportRequest>,
) -> impl Responder {
    let uptime = request.uptime_percentage.unwrap_or(99.9);
    let mean_recovery_minutes = request.mean_recovery_minutes.unwrap_or(12.0);
    if request.organization_id.trim().is_empty()
        || !uptime.is_finite()
        || !(0.0..=100.0).contains(&uptime)
        || !mean_recovery_minutes.is_finite()
        || mean_recovery_minutes < 0.0
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_SASB_REPORT_INPUT"
        }));
    }

    let report = engine.generate_sasb(
        &request.organization_id,
        ReportPeriod::current_quarter(),
        uptime,
        request.incidents_count.unwrap_or(0),
        mean_recovery_minutes,
    );
    HttpResponse::Ok().json(serde_json::json!({
        "is_simulated": true,
        "data_mode": "simulated",
        "is_auditable": false,
        "report": report
    }))
}

pub async fn get_esg_demo(engine: web::Data<Arc<EsgReportingEngine>>) -> impl Responder {
    let events = EsgReportingEngine::generate_demo_events(1000, 90);
    let report = engine.generate_consolidated(
        "byebut-demo-org",
        ReportPeriod::current_year(),
        events,
        false,
        None,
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

pub async fn get_drp_status(orchestrator: web::Data<Arc<DrpOrchestrator>>) -> impl Responder {
    HttpResponse::Ok().json(orchestrator.status())
}

pub async fn run_drp_smoke_test(orchestrator: web::Data<Arc<DrpOrchestrator>>) -> impl Responder {
    let result = orchestrator.get_ref().run_smoke_tests().await;
    HttpResponse::Ok().json(result)
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/esg")
            .route("/report", web::post().to(generate_esg_report))
            .route("/report/sasb", web::post().to(generate_sasb_report))
            .route("/demo", web::get().to(get_esg_demo)),
    )
    .route("/api/v1/drp/status", web::get().to(get_drp_status))
    .route("/api/v1/drp/smoke-test", web::post().to(run_drp_smoke_test));
}

#[cfg(test)]
mod tests {
    use super::configure;
    use crate::modules::drp_orchestrator::DrpOrchestrator;
    use crate::modules::esg_reporting_engine::EsgReportingEngine;
    use actix_web::{http::StatusCode, test, web, App};
    use serde_json::{json, Value};
    use std::sync::Arc;

    fn app() -> App<
        impl actix_web::dev::ServiceFactory<
            actix_web::dev::ServiceRequest,
            Config = (),
            Response = actix_web::dev::ServiceResponse,
            Error = actix_web::Error,
            InitError = (),
        >,
    > {
        App::new()
            .app_data(web::Data::new(Arc::new(EsgReportingEngine::new())))
            .app_data(web::Data::new(Arc::new(DrpOrchestrator::new())))
            .configure(configure)
    }

    #[actix_web::test]
    async fn esg_reports_are_explicitly_marked_as_simulated() {
        let app = test::init_service(app()).await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/report")
                .set_json(json!({
                    "organization_id": "test-org",
                    "standard": "gri305",
                    "events_count": 2
                }))
                .to_request(),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK);
        let body: Value = test::read_body_json(response).await;
        assert_eq!(body["is_simulated"], json!(true));
        assert_eq!(body["data_mode"], json!("simulated"));
        assert_eq!(body["is_auditable"], json!(false));
    }

    #[actix_web::test]
    async fn rejects_invalid_esg_request_and_reports_drp_status() {
        let app = test::init_service(app()).await;
        let invalid_report = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/report")
                .set_json(json!({
                    "organization_id": " ",
                    "events_count": 10_001
                }))
                .to_request(),
        )
        .await;
        let drp_status = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/drp/status")
                .to_request(),
        )
        .await;

        assert_eq!(invalid_report.status(), StatusCode::BAD_REQUEST);
        assert_eq!(drp_status.status(), StatusCode::OK);
    }
}

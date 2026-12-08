use actix_web::{web, HttpResponse, Responder};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[path = "../modules/esg_unified_platform.rs"]
#[allow(dead_code, non_camel_case_types)]
mod esg_unified_platform;

use esg_unified_platform::{ESGInputData, Framework, FrameworkOutput, UnifiedESGEngine};

const DATA_MODE: &str = "user_provided";

#[derive(Deserialize)]
struct EsgUnifiedRequest {
    organization_id: String,
    reporting_period_start: String,
    reporting_period_end: String,
    scope1_emissions_tonnes: Option<f64>,
    scope2_location_based_tonnes: Option<f64>,
    scope2_market_based_tonnes: Option<f64>,
    scope3_emissions_tonnes: Option<f64>,
    energy_consumption_kwh: Option<f64>,
    renewable_energy_kwh: Option<f64>,
    #[serde(default)]
    additional_metrics: HashMap<String, serde_json::Value>,
}

impl From<EsgUnifiedRequest> for ESGInputData {
    fn from(request: EsgUnifiedRequest) -> Self {
        Self {
            organization_id: request.organization_id,
            reporting_period_start: request.reporting_period_start,
            reporting_period_end: request.reporting_period_end,
            scope1_emissions_tonnes: request.scope1_emissions_tonnes,
            scope2_location_based_tonnes: request.scope2_location_based_tonnes,
            scope2_market_based_tonnes: request.scope2_market_based_tonnes,
            scope3_emissions_tonnes: request.scope3_emissions_tonnes,
            energy_consumption_kwh: request.energy_consumption_kwh,
            renewable_energy_kwh: request.renewable_energy_kwh,
            additional_metrics: request.additional_metrics,
        }
    }
}

#[derive(Serialize)]
struct ApiFrameworkOutput {
    #[serde(flatten)]
    output: FrameworkOutput,
    is_auditable: bool,
    data_mode: &'static str,
}

impl From<FrameworkOutput> for ApiFrameworkOutput {
    fn from(mut output: FrameworkOutput) -> Self {
        output.compliance_score = None;
        Self {
            output,
            is_auditable: false,
            data_mode: DATA_MODE,
        }
    }
}

#[derive(Serialize)]
struct IngestResponse {
    input_data: ESGInputData,
    outputs: HashMap<Framework, ApiFrameworkOutput>,
    generated_at: String,
    is_auditable: bool,
    data_mode: &'static str,
}

#[derive(Serialize)]
struct ReportResponse {
    input_data: ESGInputData,
    output: ApiFrameworkOutput,
    generated_at: String,
    is_auditable: bool,
    data_mode: &'static str,
}

fn parse_iso_date(value: &str) -> Option<NaiveDate> {
    let bytes = value.as_bytes();
    if bytes.len() != 10
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || bytes
            .iter()
            .enumerate()
            .any(|(index, byte)| index != 4 && index != 7 && !byte.is_ascii_digit())
    {
        return None;
    }

    NaiveDate::parse_from_str(value, "%Y-%m-%d").ok()
}

fn has_invalid_metric(value: &serde_json::Value) -> bool {
    match value {
        serde_json::Value::Number(number) => number
            .as_f64()
            .is_none_or(|number| !number.is_finite() || number < 0.0),
        serde_json::Value::Array(values) => values.iter().any(has_invalid_metric),
        serde_json::Value::Object(values) => values.values().any(has_invalid_metric),
        _ => false,
    }
}

fn validate_input(input: &ESGInputData) -> Result<(), &'static str> {
    if input.organization_id.trim().is_empty() {
        return Err("organization_id");
    }

    let period_start =
        parse_iso_date(&input.reporting_period_start).ok_or("reporting_period_start")?;
    let period_end = parse_iso_date(&input.reporting_period_end).ok_or("reporting_period_end")?;
    if period_start > period_end {
        return Err("reporting_period");
    }

    let metrics = [
        input.scope1_emissions_tonnes,
        input.scope2_location_based_tonnes,
        input.scope2_market_based_tonnes,
        input.scope3_emissions_tonnes,
        input.energy_consumption_kwh,
        input.renewable_energy_kwh,
    ];
    if metrics
        .iter()
        .flatten()
        .any(|metric| !metric.is_finite() || *metric < 0.0)
        || input.additional_metrics.values().any(has_invalid_metric)
    {
        return Err("metrics");
    }

    Ok(())
}

fn invalid_input_response(field: &'static str) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "INVALID_ESG_UNIFIED_INPUT",
        "field": field
    }))
}

fn parse_framework(value: &str) -> Option<Framework> {
    match value.to_ascii_lowercase().replace('-', "_").as_str() {
        "gri" => Some(Framework::GRI),
        "sasb" => Some(Framework::SASB),
        "issb" => Some(Framework::ISSB),
        "cdp" => Some(Framework::CDP),
        "eu_taxonomy" | "eutaxonomy" => Some(Framework::EU_Taxonomy),
        "csrd" => Some(Framework::CSRD),
        "sfdr" => Some(Framework::SFDR),
        _ => None,
    }
}

async fn ingest(request: web::Json<EsgUnifiedRequest>) -> impl Responder {
    let input = ESGInputData::from(request.into_inner());
    if let Err(field) = validate_input(&input) {
        return invalid_input_response(field);
    }

    let result = UnifiedESGEngine::new().ingest(input);
    let outputs = result
        .outputs
        .into_iter()
        .map(|(framework, output)| (framework, ApiFrameworkOutput::from(output)))
        .collect();

    HttpResponse::Ok().json(IngestResponse {
        input_data: result.input_data,
        outputs,
        generated_at: result.generated_at,
        is_auditable: false,
        data_mode: DATA_MODE,
    })
}

async fn report(
    framework: web::Path<String>,
    request: web::Json<EsgUnifiedRequest>,
) -> impl Responder {
    let framework_name = framework.into_inner();
    let Some(framework) = parse_framework(&framework_name) else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_ESG_FRAMEWORK",
            "allowed": ["GRI", "SASB", "ISSB", "CDP", "EU_Taxonomy", "CSRD", "SFDR"]
        }));
    };

    let input = ESGInputData::from(request.into_inner());
    if let Err(field) = validate_input(&input) {
        return invalid_input_response(field);
    }

    let output = UnifiedESGEngine::new().get_framework_report(&input, framework);
    HttpResponse::Ok().json(ReportResponse {
        input_data: input,
        output: ApiFrameworkOutput::from(output),
        generated_at: chrono::Utc::now().to_rfc3339(),
        is_auditable: false,
        data_mode: DATA_MODE,
    })
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/esg/unified")
            .route("/ingest", web::post().to(ingest))
            .route("/report/{framework}", web::post().to(report)),
    );
}

#[cfg(test)]
mod tests {
    use super::configure;
    use actix_web::{http::StatusCode, test, App};
    use serde_json::{json, Value};

    fn valid_input() -> Value {
        json!({
            "organization_id": "test-org",
            "reporting_period_start": "2024-01-01",
            "reporting_period_end": "2024-12-31",
            "scope1_emissions_tonnes": 12.5,
            "scope2_location_based_tonnes": 8.0,
            "scope2_market_based_tonnes": 7.5,
            "scope3_emissions_tonnes": 20.0,
            "energy_consumption_kwh": 1000.0,
            "renewable_energy_kwh": 250.0,
            "additional_metrics": {}
        })
    }

    #[actix_web::test]
    async fn ingest_returns_seven_unverified_user_provided_outputs() {
        let app = test::init_service(App::new().configure(configure)).await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/ingest")
                .set_json(valid_input())
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: Value = test::read_body_json(response).await;
        assert_eq!(body["outputs"].as_object().unwrap().len(), 7);
        assert_eq!(body["outputs"]["GRI"]["framework"], "GRI");
        assert_eq!(body["outputs"]["EU_Taxonomy"]["framework"], "EU_Taxonomy");
        assert_eq!(body["data_mode"], "user_provided");
        assert_eq!(body["is_auditable"], false);
        for output in body["outputs"].as_object().unwrap().values() {
            assert_eq!(output["compliance_score"], Value::Null);
            assert_eq!(output["is_auditable"], false);
            assert_eq!(output["data_mode"], "user_provided");
        }
    }

    #[actix_web::test]
    async fn report_returns_one_unverified_user_provided_output() {
        let app = test::init_service(App::new().configure(configure)).await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/report/gri")
                .set_json(valid_input())
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::OK);
        let body: Value = test::read_body_json(response).await;
        assert_eq!(body["output"]["framework"], "GRI");
        assert_eq!(body["output"]["compliance_score"], Value::Null);
        assert_eq!(body["output"]["data_mode"], "user_provided");
        assert_eq!(body["is_auditable"], false);
    }

    #[actix_web::test]
    async fn get_report_is_not_a_persisted_history_endpoint() {
        let app = test::init_service(App::new().configure(configure)).await;
        let response = test::call_service(
            &app,
            test::TestRequest::get()
                .uri("/api/v1/esg/unified/report/gri")
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
    }

    #[actix_web::test]
    async fn rejects_invalid_framework_date_and_negative_metrics() {
        let app = test::init_service(App::new().configure(configure)).await;

        let invalid_framework = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/report/unknown")
                .set_json(valid_input())
                .to_request(),
        )
        .await;
        assert_eq!(invalid_framework.status(), StatusCode::BAD_REQUEST);

        let mut invalid_date = valid_input();
        invalid_date["reporting_period_start"] = json!("2024-02-30");
        let invalid_date = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/ingest")
                .set_json(invalid_date)
                .to_request(),
        )
        .await;
        assert_eq!(invalid_date.status(), StatusCode::BAD_REQUEST);

        let mut negative_metric = valid_input();
        negative_metric["scope1_emissions_tonnes"] = json!(-0.1);
        let negative_metric = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/ingest")
                .set_json(negative_metric)
                .to_request(),
        )
        .await;
        assert_eq!(negative_metric.status(), StatusCode::BAD_REQUEST);
    }

    #[actix_web::test]
    async fn rejects_non_finite_metric_json() {
        let app = test::init_service(App::new().configure(configure)).await;
        let response = test::call_service(
            &app,
            test::TestRequest::post()
                .uri("/api/v1/esg/unified/ingest")
                .insert_header(("content-type", "application/json"))
                .set_payload(
                    r#"{"organization_id":"test-org","reporting_period_start":"2024-01-01","reporting_period_end":"2024-12-31","scope1_emissions_tonnes":NaN}"#,
                )
                .to_request(),
        )
        .await;

        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }
}

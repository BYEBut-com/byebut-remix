//! A/B Testing Engine API — expone `modules::ab_testing_engine` que
//! existía declarado pero sin consumidor (WIRE_IT, 2026-11-18).
//!
//! Tests A/B predictivos de conversión: creación manual de variantes,
//! registro de visitas/conversiones, análisis estadístico (intervalo de
//! confianza, significancia) y auto-deploy del ganador.
//!
//! Rutas bajo `/api/v1/ab-tests`:
//!   POST   /                      crear test (status Draft)
//!   GET    /                      listar activos + historial
//!   POST   /{id}/start            iniciar
//!   POST   /{id}/visit            {variant_id} registrar visita
//!   POST   /{id}/convert          {variant_id} registrar conversión
//!   GET    /{id}/analysis         análisis estadístico
//!   POST   /{id}/complete         completar
//!   POST   /{id}/deploy           auto-deploy del ganador
//!
//! Estado: `Arc<Mutex<ABTestingEngine>>` en app_data (engine in-memory,
//! secciones críticas de microsegundos — std Mutex suficiente).

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use crate::modules::ab_testing_engine::{
    ABTest, ABTestMetrics, ABTestStatus, ABTestVariant, ABTestingConfig, ABTestingEngine, UIChange,
};

pub type ABTestingState = Arc<Mutex<ABTestingEngine>>;

#[derive(Debug, Deserialize)]
pub struct CreateTestRequest {
    pub name: Option<String>,
    pub description: Option<String>,
    pub variants: Vec<VariantSpec>,
}

#[derive(Debug, Deserialize)]
pub struct VariantSpec {
    pub name: String,
    pub description: Option<String>,
    pub is_control: Option<bool>,
    pub traffic_allocation: Option<f64>,
    pub changes: Option<Vec<UIChangeSpec>>,
}

#[derive(Debug, Deserialize)]
pub struct UIChangeSpec {
    pub element: String,
    pub change_type: String,
    pub original_value: Option<String>,
    pub new_value: String,
}

#[derive(Debug, Deserialize)]
pub struct VariantEventRequest {
    pub variant_id: String,
}

fn engine_err(e: anyhow::Error) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "AB_TESTING_ERROR",
        "details": e.to_string(),
    }))
}

/// POST /api/v1/ab-tests — crear test manual con variantes explícitas.
pub async fn create_test(
    state: web::Data<ABTestingState>,
    req: web::Json<CreateTestRequest>,
) -> impl Responder {
    if req.variants.len() < 2 || req.variants.len() > 8 {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "INVALID_VARIANTS",
            "constraints": "se requieren entre 2 y 8 variantes"
        }));
    }
    let test_id = uuid::Uuid::new_v4().to_string();
    let mut variants = Vec::new();
    for (i, v) in req.variants.iter().enumerate() {
        let allocation = v
            .traffic_allocation
            .unwrap_or(1.0 / req.variants.len() as f64);
        if !(0.0..=1.0).contains(&allocation) {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "INVALID_TRAFFIC_ALLOCATION",
                "variant": v.name
            }));
        }
        variants.push(ABTestVariant {
            variant_id: format!("{}-v{}", test_id, i),
            name: v.name.clone(),
            description: v.description.clone().unwrap_or_default(),
            changes: v
                .changes
                .as_ref()
                .map(|cs| {
                    cs.iter()
                        .map(|c| UIChange {
                            element: c.element.clone(),
                            change_type: c.change_type.clone(),
                            original_value: c.original_value.clone().unwrap_or_default(),
                            new_value: c.new_value.clone(),
                        })
                        .collect()
                })
                .unwrap_or_default(),
            traffic_allocation: allocation,
            is_control: v.is_control.unwrap_or(i == 0),
        });
    }

    let test = ABTest {
        test_id: test_id.clone(),
        name: req
            .name
            .clone()
            .unwrap_or_else(|| format!("AB Test {}", &test_id[..8])),
        description: req.description.clone().unwrap_or_default(),
        variants,
        status: ABTestStatus::Draft,
        start_time: chrono::Utc::now().to_rfc3339(),
        end_time: None,
        metrics: ABTestMetrics {
            total_visitors: 0,
            total_conversions: 0,
            variant_metrics: HashMap::new(),
        },
        winner: None,
    };

    let mut engine = match state.lock() {
        Ok(g) => g,
        Err(_) => return HttpResponse::InternalServerError().finish(),
    };
    match engine.register_test(test) {
        Ok(t) => HttpResponse::Ok().json(serde_json::json!({
            "status": "created",
            "test": t,
        })),
        Err(e) => engine_err(e),
    }
}

/// GET /api/v1/ab-tests — tests activos + historial completados.
pub async fn list_tests(state: web::Data<ABTestingState>) -> impl Responder {
    let engine = match state.lock() {
        Ok(g) => g,
        Err(_) => return HttpResponse::InternalServerError().finish(),
    };
    let active: Vec<ABTest> = engine.get_active_tests_status().into_iter().cloned().collect();
    let completed: Vec<ABTest> = engine.get_completed_tests_history().into_iter().cloned().collect();
    HttpResponse::Ok().json(serde_json::json!({
        "active": active,
        "completed": completed,
    }))
}

macro_rules! test_action {
    ($name:ident, $method:ident, $ok:expr) => {
        pub async fn $name(
            state: web::Data<ABTestingState>,
            path: web::Path<String>,
        ) -> impl Responder {
            let test_id = path.into_inner();
            let mut engine = match state.lock() {
                Ok(g) => g,
                Err(_) => return HttpResponse::InternalServerError().finish(),
            };
            match engine.$method(&test_id) {
                Ok(v) => HttpResponse::Ok().json(serde_json::json!({
                    "status": $ok,
                    "test_id": test_id,
                    "result": v,
                })),
                Err(e) => engine_err(e),
            }
        }
    };
}

test_action!(start_test, start_test, "running");
test_action!(complete_test, complete_test, "completed");
test_action!(deploy_winner, auto_deploy_winner, "deployed");

/// GET /api/v1/ab-tests/{id}/analysis — análisis estadístico del test.
pub async fn analyze_test(
    state: web::Data<ABTestingState>,
    path: web::Path<String>,
) -> impl Responder {
    let test_id = path.into_inner();
    let engine = match state.lock() {
        Ok(g) => g,
        Err(_) => return HttpResponse::InternalServerError().finish(),
    };
    match engine.analyze_test(&test_id) {
        Ok(analysis) => HttpResponse::Ok().json(serde_json::json!({
            "test_id": test_id,
            "analysis": analysis,
        })),
        Err(e) => engine_err(e),
    }
}

/// POST /api/v1/ab-tests/{id}/visit — registrar visita de variante.
pub async fn record_visit(
    state: web::Data<ABTestingState>,
    path: web::Path<String>,
    req: web::Json<VariantEventRequest>,
) -> impl Responder {
    let test_id = path.into_inner();
    let mut engine = match state.lock() {
        Ok(g) => g,
        Err(_) => return HttpResponse::InternalServerError().finish(),
    };
    match engine.record_visit(&test_id, &req.variant_id) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "visit_recorded",
            "test_id": test_id,
            "variant_id": req.variant_id,
        })),
        Err(e) => engine_err(e),
    }
}

/// POST /api/v1/ab-tests/{id}/convert — registrar conversión de variante.
pub async fn record_conversion(
    state: web::Data<ABTestingState>,
    path: web::Path<String>,
    req: web::Json<VariantEventRequest>,
) -> impl Responder {
    let test_id = path.into_inner();
    let mut engine = match state.lock() {
        Ok(g) => g,
        Err(_) => return HttpResponse::InternalServerError().finish(),
    };
    match engine.record_conversion(&test_id, &req.variant_id) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "status": "conversion_recorded",
            "test_id": test_id,
            "variant_id": req.variant_id,
        })),
        Err(e) => engine_err(e),
    }
}

/// Registra las rutas en la raíz del scope donde se monta.
/// En `main.rs` se monta como `web::scope("/v1/ab-tests")` dentro de
/// `scope("/api")` → path canónico `/api/v1/ab-tests/*`.
pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.route("", web::post().to(create_test))
        .route("", web::get().to(list_tests))
        .route("/{test_id}/start", web::post().to(start_test))
        .route("/{test_id}/visit", web::post().to(record_visit))
        .route("/{test_id}/convert", web::post().to(record_conversion))
        .route("/{test_id}/analysis", web::get().to(analyze_test))
        .route("/{test_id}/complete", web::post().to(complete_test))
        .route("/{test_id}/deploy", web::post().to(deploy_winner));
}

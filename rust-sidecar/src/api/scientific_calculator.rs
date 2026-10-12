//! Scientific Calculator API endpoints
//!
//! REST API endpoints for the scientific calculator:
//! - Standard calculation
//! - Scientific calculation
//! - Programmer calculation
//! - Date calculation
//! - Graphing
//! - Unit conversion
//! - Performance metrics

use crate::modules::scientific_calculator::{
    CalculationMode, CalculatorInput, CalculatorOutput, ConversionOutput, ConverterType,
    GraphConfig, PerformanceMetrics, ScientificCalculator,
};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct StandardCalcRequest {
    pub expression: String,
    pub angle_mode: Option<String>,
}

#[derive(Deserialize)]
pub struct ScientificCalcRequest {
    pub expression: String,
    pub angle_mode: Option<String>,
}

#[derive(Deserialize)]
pub struct ProgrammerCalcRequest {
    pub expression: String,
}

#[derive(Deserialize)]
pub struct DateCalcRequest {
    pub expression: String,
}

#[derive(Deserialize)]
pub struct GraphingRequest {
    pub expression: String,
    pub x_min: Option<f64>,
    pub x_max: Option<f64>,
    pub y_min: Option<f64>,
    pub y_max: Option<f64>,
    pub resolution: Option<usize>,
}

#[derive(Deserialize)]
pub struct ConversionRequest {
    pub converter_type: ConverterType,
    pub value: f64,
    pub from_unit: String,
    pub to_unit: String,
}

#[derive(Serialize)]
struct CalculatorResponse {
    pub result: CalculatorOutput,
    pub success: bool,
}

#[derive(Serialize)]
struct ConversionResponse {
    pub result: ConversionOutput,
    pub success: bool,
}

#[derive(Serialize)]
struct PerformanceResponse {
    pub metrics: PerformanceMetrics,
    pub gpu_available: bool,
}

pub async fn calculate_standard(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<StandardCalcRequest>,
) -> impl Responder {
    let mut calc = ScientificCalculator::new();

    // Set angle mode if provided
    if let Some(mode) = &req.angle_mode {
        match mode.as_str() {
            "degrees" => {
                calc.set_angle_mode(crate::modules::scientific_calculator::AngleMode::Degrees)
            }
            "radians" => {
                calc.set_angle_mode(crate::modules::scientific_calculator::AngleMode::Radians)
            }
            _ => {}
        }
    }

    let input = CalculatorInput {
        mode: CalculationMode::Standard,
        expression: req.expression.clone(),
        angle_mode: req.angle_mode.clone(),
    };

    match calc.calculate_standard(&input) {
        Ok(result) => HttpResponse::Ok().json(CalculatorResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn calculate_scientific(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<ScientificCalcRequest>,
) -> impl Responder {
    let mut calc = ScientificCalculator::new();

    // Set angle mode if provided
    if let Some(mode) = &req.angle_mode {
        match mode.as_str() {
            "degrees" => {
                calc.set_angle_mode(crate::modules::scientific_calculator::AngleMode::Degrees)
            }
            "radians" => {
                calc.set_angle_mode(crate::modules::scientific_calculator::AngleMode::Radians)
            }
            _ => {}
        }
    }

    let input = CalculatorInput {
        mode: CalculationMode::Scientific,
        expression: req.expression.clone(),
        angle_mode: req.angle_mode.clone(),
    };

    match calc.calculate_scientific(&input) {
        Ok(result) => HttpResponse::Ok().json(CalculatorResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn calculate_programmer(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<ProgrammerCalcRequest>,
) -> impl Responder {
    let mut calc = ScientificCalculator::new();

    let input = CalculatorInput {
        mode: CalculationMode::Programmer,
        expression: req.expression.clone(),
        angle_mode: None,
    };

    match calc.calculate_programmer(&input) {
        Ok(result) => HttpResponse::Ok().json(CalculatorResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn calculate_date(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<DateCalcRequest>,
) -> impl Responder {
    let mut calc = ScientificCalculator::new();

    let input = CalculatorInput {
        mode: CalculationMode::Date,
        expression: req.expression.clone(),
        angle_mode: None,
    };

    match calc.calculate_date(&input) {
        Ok(result) => HttpResponse::Ok().json(CalculatorResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn calculate_graph(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<GraphingRequest>,
) -> impl Responder {
    let mut calc = ScientificCalculator::new();

    let _config = GraphConfig {
        x_min: req.x_min.unwrap_or(-10.0),
        x_max: req.x_max.unwrap_or(10.0),
        y_min: req.y_min.unwrap_or(-10.0),
        y_max: req.y_max.unwrap_or(10.0),
        resolution: req.resolution.unwrap_or(1000),
    };

    let input = CalculatorInput {
        mode: CalculationMode::Graphing,
        expression: req.expression.clone(),
        angle_mode: None,
    };

    match calc.calculate_graph(&input) {
        Ok(result) => HttpResponse::Ok().json(CalculatorResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn convert_units(
    _calculator: web::Data<ScientificCalculator>,
    req: web::Json<ConversionRequest>,
) -> impl Responder {
    let calc = ScientificCalculator::new();

    let input = crate::modules::scientific_calculator::ConversionInput {
        converter_type: req.converter_type,
        value: req.value,
        from_unit: req.from_unit.clone(),
        to_unit: req.to_unit.clone(),
    };

    match calc.convert(&input) {
        Ok(result) => HttpResponse::Ok().json(ConversionResponse {
            result,
            success: true,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string(),
            "success": false,
        })),
    }
}

pub async fn get_performance_metrics(
    _calculator: web::Data<ScientificCalculator>,
) -> impl Responder {
    // Get available performance metrics
    let profiler = crate::modules::scientific_calculator::PerformanceProfiler::new();
    let metrics = profiler.get_metrics();

    // Check GPU availability
    let gpu = crate::modules::scientific_calculator::GpuAccelerator::new();

    HttpResponse::Ok().json(PerformanceResponse {
        metrics,
        gpu_available: gpu.is_available(),
    })
}

pub fn scientific_calculator_routes() -> actix_web::Scope {
    web::scope("/scientific-calculator")
        .route("/standard", web::post().to(calculate_standard))
        .route("/scientific", web::post().to(calculate_scientific))
        .route("/programmer", web::post().to(calculate_programmer))
        .route("/date", web::post().to(calculate_date))
        .route("/graph", web::post().to(calculate_graph))
        .route("/convert", web::post().to(convert_units))
        .route("/performance", web::get().to(get_performance_metrics))
}

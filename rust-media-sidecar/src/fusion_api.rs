/// Fusion Engines API Routes
/// Exposes QSP, DQG, BNF engines as HTTP endpoints

use actix_web::{web, HttpResponse};
use rust_shared_modules::fusion::{
    QSPEngine, QSPRequest, DQGEngine, DQGRequest,
    BNFEngine, BNFRequest,
};
use serde_json::json;
use std::sync::Arc;

pub struct FusionEngineService {
    qsp_engine: Arc<QSPEngine>,
    dqg_engine: Arc<DQGEngine>,
    bnf_engine: Arc<BNFEngine>,
}

impl Default for FusionEngineService {
    fn default() -> Self {
        Self::new()
    }
}

impl FusionEngineService {
    pub fn new() -> Self {
        Self {
            qsp_engine: Arc::new(QSPEngine::new()),
            dqg_engine: Arc::new(DQGEngine::new()),
            bnf_engine: Arc::new(BNFEngine::new()),
        }
    }
}

pub async fn optimize_qsp(req: web::Json<QSPRequest>) -> HttpResponse {
    let engine = QSPEngine::new();
    match engine.optimize(req.into_inner()).await {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": e,
            "code": "QSP_OPTIMIZATION_ERROR"
        })),
    }
}

pub async fn generate_dqg(req: web::Json<DQGRequest>) -> HttpResponse {
    let engine = DQGEngine::new();
    match engine.generate(req.into_inner()).await {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": e,
            "code": "DQG_GENERATION_ERROR"
        })),
    }
}

pub async fn sample_bnf(req: web::Json<BNFRequest>) -> HttpResponse {
    let engine = BNFEngine::new();
    match engine.sample(req.into_inner()).await {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(json!({
            "error": e,
            "code": "BNF_SAMPLING_ERROR"
        })),
    }
}

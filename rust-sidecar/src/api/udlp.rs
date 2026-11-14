//! UDLP API — Uruguay Digital Legislative Protocol surface.
//!
//! Wires the previously orphaned `modules/uruguay_digital_legislative_protocol`
//! to HTTP under `/api/v1/udlp`.
//!
//! ## Honesty notes
//!
//! - Microsoft Graph, Google Workspace and Agesic PDI bridges return **mock**
//!   tokens/IDs — real OAuth/API calls are NOT implemented (see module docs).
//!   Endpoints under `/ms/*`, `/g/*`, `/pdi/*` carry `"simulated": true`.
//! - `BlockchainVoteIntegrity` produces a **real SHA-256 proof-of-impact**
//!   (`layer1_token_engine::ProofOfImpact`), but `register_vote_on_chain`
//!   does not submit an actual L1 transaction — the proof is generated and
//!   returned, persistence is pending chain wiring.
//! - `LegislativePredictionEngine` uses the real `PredictionValidator`
//!   (Wilson score interval, contradiction detection) + `PredictionTrackingSystem`,
//!   but `calculate_negative_probability` is a fixed 0.3 placeholder.

use crate::modules::uruguay_digital_legislative_protocol::{
    GovernmentDomain, LegislativeChamber, LegislativeVote, Legislator,
    UruguayDigitalLegislativeProtocol,
};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use uuid::Uuid;

/// Shared state for the UDLP surface.
pub struct UdlpState {
    pub protocol: Arc<UruguayDigitalLegislativeProtocol>,
}

fn err(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::InternalServerError().json(serde_json::json!({
        "error": "internal_error",
        "message": e.to_string(),
    }))
}

fn bad(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "bad_request",
        "message": e.to_string(),
    }))
}

// ─── Core protocol ──────────────────────────────────────────────────────

/// POST /initialize — authenticate ID Uruguay + publish/subscribe PDI services.
#[actix_web::post("/initialize")]
async fn initialize(state: web::Data<Arc<UdlpState>>) -> impl Responder {
    match state.protocol.initialize().await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "initialized": true,
            "simulated": true,
            "note": "ID Uruguay auth and PDI publish/subscribe return mock tokens (no real OAuth)",
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct SessionReq {
    bill_id: Uuid,
    chamber: LegislativeChamber,
    legislators: Vec<Legislator>,
}

/// POST /session — run a full legislative session (predict + docs + PDI event + meta-orchestrator).
#[actix_web::post("/session")]
async fn legislative_session(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<SessionReq>,
) -> impl Responder {
    match state
        .protocol
        .process_legislative_session(req.bill_id, req.chamber, req.legislators.clone())
        .await
    {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "result": result,
            "simulated": true,
            "note": "Office/Google/PDI calls inside the session return mock IDs",
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct MinisterialVoteReq {
    domain: GovernmentDomain,
    bill_id: Uuid,
    vote: LegislativeVote,
}

/// POST /vote/ministerial — register a ministerial vote (chain proof + PDI event).
#[actix_web::post("/vote/ministerial")]
async fn ministerial_vote(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<MinisterialVoteReq>,
) -> impl Responder {
    match state
        .protocol
        .process_ministerial_vote(req.domain, req.bill_id, req.vote.clone())
        .await
    {
        Ok(chain_tx) => HttpResponse::Ok().json(serde_json::json!({
            "chain_reference": chain_tx,
            "simulated": true,
            "note": "Proof-of-impact is a real SHA-256 hash; no actual L1 tx submitted yet",
        })),
        Err(e) => err(e),
    }
}

// ─── Legislative prediction engine ──────────────────────────────────────

/// POST /predict — predict vote outcome for a bill (validation + tracking).
#[actix_web::post("/predict")]
async fn predict(state: web::Data<Arc<UdlpState>>, req: web::Json<SessionReq>) -> impl Responder {
    match state
        .protocol
        .prediction_engine()
        .predict_vote_outcome(req.bill_id, req.chamber, req.legislators.clone())
        .await
    {
        Ok(prediction) => HttpResponse::Ok().json(prediction),
        Err(e) => bad(e),
    }
}

/// POST /votes — register a historical vote for the learning loop.
#[actix_web::post("/votes")]
async fn register_vote(
    state: web::Data<Arc<UdlpState>>,
    vote: web::Json<LegislativeVote>,
) -> impl Responder {
    state
        .protocol
        .prediction_engine()
        .register_vote(vote.into_inner());
    HttpResponse::Ok().json(serde_json::json!({ "registered": true }))
}

#[derive(Deserialize)]
struct ActualizeReq {
    actual_positive_prob: f64,
}

/// POST /predictions/{id}/actualize — feed the real outcome back to tracking.
#[actix_web::post("/predictions/{id}/actualize")]
async fn actualize(
    state: web::Data<Arc<UdlpState>>,
    path: web::Path<Uuid>,
    req: web::Json<ActualizeReq>,
) -> impl Responder {
    match state
        .protocol
        .prediction_engine()
        .actualize_prediction(path.into_inner(), req.actual_positive_prob)
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "actualized": true })),
        Err(e) => bad(e),
    }
}

/// GET /metrics — predictor metrics (MAPE, calibration error, etc.).
#[actix_web::get("/metrics")]
async fn metrics(state: web::Data<Arc<UdlpState>>) -> impl Responder {
    match state.protocol.prediction_engine().get_metrics() {
        Some(m) => HttpResponse::Ok().json(m),
        None => HttpResponse::Ok().json(serde_json::json!({
            "metrics": null,
            "note": "no predictions recorded yet for UDLP_LegislativePredictionEngine",
        })),
    }
}

/// POST /calibrate — auto-calibration adjustment from calibration error.
#[actix_web::post("/calibrate")]
async fn calibrate(state: web::Data<Arc<UdlpState>>) -> impl Responder {
    match state.protocol.prediction_engine().auto_calibrate() {
        Ok(adj) => HttpResponse::Ok().json(adj),
        Err(e) => bad(e),
    }
}

/// GET /drift — model drift status (none | moderate | severe).
#[actix_web::get("/drift")]
async fn drift(state: web::Data<Arc<UdlpState>>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "drift_status": format!("{:?}", state.protocol.prediction_engine().detect_drift()),
    }))
}

// ─── Agesic PDI gateway ─────────────────────────────────────────────────

/// POST /pdi/auth — authenticate with ID Uruguay (mock token).
#[actix_web::post("/pdi/auth")]
async fn pdi_auth(state: web::Data<Arc<UdlpState>>) -> impl Responder {
    match state
        .protocol
        .agesic_gateway()
        .authenticate_id_uruguay()
        .await
    {
        Ok(token) => HttpResponse::Ok().json(serde_json::json!({
            "token": token,
            "simulated": true,
            "note": "Mock token — real ID Uruguay OAuth 2.0/OIDC not implemented",
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct PdiServiceReq {
    service_name: String,
    protocol: String,
}

/// POST /pdi/services — publish a service in the PDI API Manager (mock).
#[actix_web::post("/pdi/services")]
async fn pdi_publish_service(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<PdiServiceReq>,
) -> impl Responder {
    match state
        .protocol
        .agesic_gateway()
        .publish_service(&req.service_name, &req.protocol)
        .await
    {
        Ok(id) => HttpResponse::Ok().json(serde_json::json!({
            "service_id": id,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct TopicReq {
    topic: String,
}

/// POST /pdi/subscribe — subscribe to a PDI pub/sub topic (mock).
#[actix_web::post("/pdi/subscribe")]
async fn pdi_subscribe(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<TopicReq>,
) -> impl Responder {
    match state
        .protocol
        .agesic_gateway()
        .subscribe_to_topic(&req.topic)
        .await
    {
        Ok(id) => HttpResponse::Ok().json(serde_json::json!({
            "subscription_id": id,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct PdiEventReq {
    topic: String,
    event: serde_json::Value,
}

/// POST /pdi/events — publish an event to a PDI topic (mock).
#[actix_web::post("/pdi/events")]
async fn pdi_publish_event(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<PdiEventReq>,
) -> impl Responder {
    match state
        .protocol
        .agesic_gateway()
        .publish_event(&req.topic, req.event.clone())
        .await
    {
        Ok(id) => HttpResponse::Ok().json(serde_json::json!({
            "event_id": id,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct PdiInvokeReq {
    service_name: String,
    payload: serde_json::Value,
}

/// POST /pdi/invoke — invoke a remote PDI service (mock result).
#[actix_web::post("/pdi/invoke")]
async fn pdi_invoke(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<PdiInvokeReq>,
) -> impl Responder {
    match state
        .protocol
        .agesic_gateway()
        .invoke_service(&req.service_name, req.payload.clone())
        .await
    {
        Ok(result) => HttpResponse::Ok().json(serde_json::json!({
            "result": result,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

// ─── Microsoft Office bridge ────────────────────────────────────────────

#[derive(Deserialize)]
struct ScopeReq {
    scope: String,
}

/// POST /ms/token — get a Microsoft Graph access token (mock).
#[actix_web::post("/ms/token")]
async fn ms_token(state: web::Data<Arc<UdlpState>>, req: web::Json<ScopeReq>) -> impl Responder {
    match state
        .protocol
        .microsoft_bridge()
        .get_access_token(&req.scope)
        .await
    {
        Ok(token) => HttpResponse::Ok().json(serde_json::json!({
            "access_token": token,
            "simulated": true,
            "note": "Mock token — real MS Graph OAuth not implemented",
        })),
        Err(e) => err(e),
    }
}

#[actix_web::get("/ms/excel/{file_id}")]
async fn ms_excel(state: web::Data<Arc<UdlpState>>, path: web::Path<String>) -> impl Responder {
    let file_id = path.into_inner();
    match state
        .protocol
        .microsoft_bridge()
        .get_excel_file(&file_id)
        .await
    {
        Ok(content) => HttpResponse::Ok().json(serde_json::json!({
            "file_id": file_id,
            "content": content,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

// ─── Google Workspace bridge ────────────────────────────────────────────

/// POST /g/token — get a Google Workspace access token (mock).
#[actix_web::post("/g/token")]
async fn g_token(state: web::Data<Arc<UdlpState>>, req: web::Json<ScopeReq>) -> impl Responder {
    match state
        .protocol
        .google_bridge()
        .get_access_token(&req.scope)
        .await
    {
        Ok(token) => HttpResponse::Ok().json(serde_json::json!({
            "access_token": token,
            "simulated": true,
            "note": "Mock token — real Google OAuth not implemented",
        })),
        Err(e) => err(e),
    }
}

#[derive(Deserialize)]
struct GSyncReq {
    office_file_id: String,
    drive_folder_id: String,
}

/// POST /g/sync — sync an Office file to Google Drive (mock).
#[actix_web::post("/g/sync")]
async fn g_sync(state: web::Data<Arc<UdlpState>>, req: web::Json<GSyncReq>) -> impl Responder {
    match state
        .protocol
        .google_bridge()
        .sync_office_to_drive(&req.office_file_id, &req.drive_folder_id)
        .await
    {
        Ok(id) => HttpResponse::Ok().json(serde_json::json!({
            "sync_id": id,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

// ─── Blockchain vote integrity ──────────────────────────────────────────

#[derive(Deserialize)]
struct ChainVoteReq {
    vote: LegislativeVote,
    chamber: LegislativeChamber,
}

/// POST /chain/vote — register a vote on-chain (real SHA-256 PoI proof).
#[actix_web::post("/chain/vote")]
async fn chain_register_vote(
    state: web::Data<Arc<UdlpState>>,
    req: web::Json<ChainVoteReq>,
) -> impl Responder {
    match state
        .protocol
        .blockchain_integrity()
        .register_vote_on_chain(req.vote.clone(), req.chamber)
        .await
    {
        Ok(reference) => HttpResponse::Ok().json(serde_json::json!({
            "chain_reference": reference,
            "proof": "sha256_proof_of_impact",
            "note": "Real SHA-256 proof generated; L1 transaction submission pending",
        })),
        Err(e) => err(e),
    }
}

/// GET /chain/verify/{vote_id} — verify vote integrity (stub returns true).
#[actix_web::get("/chain/verify/{vote_id}")]
async fn chain_verify(state: web::Data<Arc<UdlpState>>, path: web::Path<Uuid>) -> impl Responder {
    let vote_id = path.into_inner();
    match state
        .protocol
        .blockchain_integrity()
        .verify_vote_integrity(vote_id)
        .await
    {
        Ok(valid) => HttpResponse::Ok().json(serde_json::json!({
            "vote_id": vote_id,
            "valid": valid,
            "simulated": true,
            "note": "Verification is a stub pending real chain queries",
        })),
        Err(e) => err(e),
    }
}

/// GET /chain/merit/{legislator_id} — legislator impact merit (stub 75.0).
#[actix_web::get("/chain/merit/{legislator_id}")]
async fn chain_merit(state: web::Data<Arc<UdlpState>>, path: web::Path<Uuid>) -> impl Responder {
    let legislator_id = path.into_inner();
    match state
        .protocol
        .blockchain_integrity()
        .get_legislator_impact_merit(legislator_id)
        .await
    {
        Ok(merit) => HttpResponse::Ok().json(serde_json::json!({
            "legislator_id": legislator_id,
            "impact_merit": merit,
            "simulated": true,
        })),
        Err(e) => err(e),
    }
}

/// Register all UDLP routes under the scope they're mounted in.
pub fn configure_udlp_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(initialize)
        .service(legislative_session)
        .service(ministerial_vote)
        .service(predict)
        .service(register_vote)
        .service(actualize)
        .service(metrics)
        .service(calibrate)
        .service(drift)
        .service(pdi_auth)
        .service(pdi_publish_service)
        .service(pdi_subscribe)
        .service(pdi_publish_event)
        .service(pdi_invoke)
        .service(ms_token)
        .service(ms_excel)
        .service(g_token)
        .service(g_sync)
        .service(chain_register_vote)
        .service(chain_verify)
        .service(chain_merit);
}

//! Swarm Mesh API (P2P Zero-Trust Agent Swarm)
//!
//! Expone modules/swarm_mesh.rs (SwarmMeshManager): identidad Ed25519 local,
//! registro de peers, consensus envelopes firmados y dispatch de tasks.
//!
//! NOTA: el manager es estado en memoria del proceso — NO hay transporte P2P
//! real (sin libp2p/gossip). Los endpoints exponen la lógica criptográfica y
//! de coordinación del módulo tal cual está implementada; el "mesh" es el
//! registry local de peers conocidos.

use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;

use crate::modules::swarm_mesh::{
    ConsensusEnvelope, SwarmMeshManager, SwarmNodeRole,
};

type MeshState = Arc<SwarmMeshManager>;

/// GET /api/v1/swarm-mesh/health
pub async fn health(mesh: web::Data<MeshState>) -> impl Responder {
    let peers = mesh.get_peers();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "module": "swarm_mesh",
        "peer_id": mesh.local_peer_id(),
        "public_key": mesh.local_pubkey_hex(),
        "active_peers": mesh.active_peers_count(),
        "total_peers": peers.len(),
        "transport": "in-memory (no P2P transport)",
    }))
}

/// GET /api/v1/swarm-mesh/status — resumen del nodo local y peers
pub async fn status(mesh: web::Data<MeshState>) -> impl Responder {
    let peers = mesh.get_peers();
    HttpResponse::Ok().json(serde_json::json!({
        "peer_id": mesh.local_peer_id(),
        "public_key_hex": mesh.local_pubkey_hex(),
        "active_peers_count": mesh.active_peers_count(),
        "peers": peers,
    }))
}

/// GET /api/v1/swarm-mesh/peers — peers registrados en el mesh local
pub async fn list_peers(mesh: web::Data<MeshState>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "peers": mesh.get_peers(),
    }))
}

#[derive(Deserialize)]
pub struct RegisterPeerRequest {
    peer_id: String,
    public_key_hex: String,
    role: SwarmNodeRole,
    endpoint: String,
}

/// POST /api/v1/swarm-mesh/peers — registra un peer en el mesh local
pub async fn register_peer(
    mesh: web::Data<MeshState>,
    req: web::Json<RegisterPeerRequest>,
) -> impl Responder {
    match mesh.register_peer(
        &req.peer_id,
        &req.public_key_hex,
        req.role,
        &req.endpoint,
    ) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "registered": true,
            "peer_id": req.peer_id,
            "active_peers": mesh.active_peers_count(),
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e,
        })),
    }
}

#[derive(Deserialize)]
pub struct ProposeRequest {
    proposal_id: String,
    ballot: String,
}

/// POST /api/v1/swarm-mesh/consensus/propose — firma un ballot de consensus
pub async fn propose(mesh: web::Data<MeshState>, req: web::Json<ProposeRequest>) -> impl Responder {
    let envelope = mesh.create_consensus_proposal(&req.proposal_id, &req.ballot);
    HttpResponse::Ok().json(envelope)
}

#[derive(Deserialize)]
pub struct VerifyRequest {
    envelope: ConsensusEnvelope,
}

/// POST /api/v1/swarm-mesh/consensus/verify — verifica firma Ed25519 de un envelope
pub async fn verify(mesh: web::Data<MeshState>, req: web::Json<VerifyRequest>) -> impl Responder {
    let valid = mesh.verify_consensus_envelope(&req.envelope);
    HttpResponse::Ok().json(serde_json::json!({
        "valid": valid,
        "proposal_id": req.envelope.proposal_id,
    }))
}

#[derive(Deserialize)]
pub struct SubmitTaskRequest {
    task_type: String,
    payload: serde_json::Value,
}

/// POST /api/v1/swarm-mesh/tasks — dispatch de task distribuida (asignación local)
pub async fn submit_task(
    mesh: web::Data<MeshState>,
    req: web::Json<SubmitTaskRequest>,
) -> impl Responder {
    let task_id = mesh.submit_distributed_task(&req.task_type, req.payload.clone());
    HttpResponse::Ok().json(serde_json::json!({
        "task_id": task_id,
        "status": "Dispatched",
    }))
}

pub fn swarm_mesh_routes() -> actix_web::Scope {
    web::scope("/api/v1/swarm-mesh")
        .route("/health", web::get().to(health))
        .route("/status", web::get().to(status))
        .route("/peers", web::get().to(list_peers))
        .route("/peers", web::post().to(register_peer))
        .route("/consensus/propose", web::post().to(propose))
        .route("/consensus/verify", web::post().to(verify))
        .route("/tasks", web::post().to(submit_task))
}

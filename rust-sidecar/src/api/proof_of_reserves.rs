//! Proof of Reserves REST API endpoints
//!
//! Endpoints para consultar el Merkle Root, generar proofs para usuarios,
//! obtener el balance total y la distribución cold/hot.
//!
//! HONESTIDAD: el engine guarda balances en un HashMap en memoria. La única
//! forma de cargar datos es `POST /set-balance` (auto-reportado) o
//! `POST /init-demo` (datos de ejemplo). NO hay integración con custodia real
//! ni con el estado on-chain — todos los responses declaran `simulated: true`.

use crate::modules::proof_of_reserves::{MerkleProof, ProofOfReservesEngine};
use actix_web::{web, HttpResponse, Responder, Scope};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

const SIM_NOTE: &str = "Balances auto-reportados en memoria — sin custodia real ni fuente on-chain";

/// Estado compartido del API de Proof of Reserves
pub struct ProofOfReservesApiState {
    pub engine: Mutex<ProofOfReservesEngine>,
}

impl Default for ProofOfReservesApiState {
    fn default() -> Self {
        Self {
            engine: Mutex::new(ProofOfReservesEngine::new()),
        }
    }
}

/// Respuesta de error estándar
#[derive(Debug, Serialize)]
struct ErrorResponse {
    pub error: String,
    pub message: String,
}

/// GET /api/v1/proof-of-reserves/root
/// Retorna el Merkle Root actual
pub async fn get_merkle_root(state: web::Data<ProofOfReservesApiState>) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());

    match engine.get_merkle_root() {
        Some(root) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "merkle_root": root,
            "simulated": true,
            "note": SIM_NOTE,
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        None => HttpResponse::NotFound().json(ErrorResponse {
            error: "MERKLE_ROOT_NOT_FOUND".to_string(),
            message: "El Merkle Root no ha sido calculado. Inicialice el sistema con balances."
                .to_string(),
        }),
    }
}

/// GET /api/v1/proof-of-reserves/proof/:user_id
/// Retorna el Merkle Proof para un usuario específico
pub async fn get_user_proof(
    state: web::Data<ProofOfReservesApiState>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());

    match engine.generate_proof(&user_id) {
        Ok(proof) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "proof": proof,
            "simulated": true,
            "note": SIM_NOTE,
        })),
        Err(e) => HttpResponse::NotFound().json(ErrorResponse {
            error: "PROOF_GENERATION_FAILED".to_string(),
            message: e,
        }),
    }
}

/// GET /api/v1/proof-of-reserves/total
/// Retorna el total de $BYE en custodia
pub async fn get_total_balance(state: web::Data<ProofOfReservesApiState>) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let total = engine.get_total_balance();

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "total_balance": total,
        "currency": "BYE",
        "simulated": true,
        "note": SIM_NOTE,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/proof-of-reserves/cold-hot
/// Retorna la distribución cold/hot storage
pub async fn get_cold_hot_distribution(
    state: web::Data<ProofOfReservesApiState>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let distribution = engine.get_storage_distribution();

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "distribution": distribution,
        "simulated": true,
        "note": SIM_NOTE,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/proof-of-reserves/state
/// Retorna el estado completo del Proof of Reserves
pub async fn get_state(state: web::Data<ProofOfReservesApiState>) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());

    match engine.get_state() {
        Ok(state_data) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "state": state_data,
            "simulated": true,
            "note": SIM_NOTE,
        })),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: "STATE_ERROR".to_string(),
            message: e,
        }),
    }
}

/// POST /api/v1/proof-of-reserves/verify
/// Verifica un Merkle Proof (para uso del cliente)
#[derive(Debug, Deserialize)]
pub struct VerifyProofRequest {
    pub proof: MerkleProof,
}

pub async fn verify_proof(
    req: web::Json<VerifyProofRequest>,
    state: web::Data<ProofOfReservesApiState>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    let is_valid = engine.verify_proof(&req.proof);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "valid": is_valid,
        "user_id": req.proof.user_id,
        "balance": req.proof.balance,
        "simulated": true,
        "note": SIM_NOTE,
        "verified_at": chrono::Utc::now().to_rfc3339()
    }))
}

/// POST /api/v1/proof-of-reserves/init-demo
/// Inicializa el sistema con datos de demostración
pub async fn init_demo_data(state: web::Data<ProofOfReservesApiState>) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());

    match engine.init_demo_data() {
        Ok(root) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "message": "Datos de demostración inicializados correctamente",
            "merkle_root": root,
            "simulated": true,
            "note": "Datos de EJEMPLO — no corresponden a custodia real",
            "timestamp": chrono::Utc::now().to_rfc3339()
        })),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: "INIT_FAILED".to_string(),
            message: e,
        }),
    }
}

/// POST /api/v1/proof-of-reserves/set-balance
/// Establece el balance de un usuario (para pruebas)
#[derive(Debug, Deserialize)]
pub struct SetBalanceRequest {
    pub user_id: String,
    pub balance: u64,
}

pub async fn set_user_balance(
    state: web::Data<ProofOfReservesApiState>,
    req: web::Json<SetBalanceRequest>,
) -> impl Responder {
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());
    engine.set_user_balance(&req.user_id, req.balance);

    HttpResponse::Ok().json(serde_json::json!({
        "success": true,
        "message": format!("Balance del usuario {} actualizado a {} $BYE", req.user_id, req.balance),
        "simulated": true,
        "note": SIM_NOTE,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// GET /api/v1/proof-of-reserves/balance/:user_id
/// Obtiene el balance de un usuario específico
pub async fn get_user_balance(
    state: web::Data<ProofOfReservesApiState>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();
    let engine = state.engine.lock().unwrap_or_else(|e| e.into_inner());

    match engine.get_user_balance(&user_id) {
        Some(balance) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "user_id": user_id,
            "balance": balance,
            "currency": "BYE",
            "simulated": true,
            "note": SIM_NOTE,
        })),
        None => HttpResponse::NotFound().json(ErrorResponse {
            error: "USER_NOT_FOUND".to_string(),
            message: format!("Usuario {} no encontrado", user_id),
        }),
    }
}

/// Configura las rutas del API de Proof of Reserves
pub fn proof_of_reserves_routes() -> Scope {
    web::scope("/proof-of-reserves")
        .route("/root", web::get().to(get_merkle_root))
        .route("/proof/{user_id}", web::get().to(get_user_proof))
        .route("/total", web::get().to(get_total_balance))
        .route("/cold-hot", web::get().to(get_cold_hot_distribution))
        .route("/state", web::get().to(get_state))
        .route("/verify", web::post().to(verify_proof))
        .route("/init-demo", web::post().to(init_demo_data))
        .route("/set-balance", web::post().to(set_user_balance))
        .route("/balance/{user_id}", web::get().to(get_user_balance))
}

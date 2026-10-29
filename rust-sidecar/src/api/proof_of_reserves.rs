//! API endpoints para Proof of Reserves
//!
//! Endpoints para consultar Merkle root, generar proofs, y obtener
//! información sobre la custodia de $BYE.

use actix_web::{get, web, HttpResponse, Responder};
use serde::Serialize;
use std::sync::Arc;

use crate::modules::proof_of_reserves::{
    ColdHotDistribution, MerkleProof, ProofOfReservesEngine, ProofOfReservesError,
};

/// Estado compartido del engine Proof of Reserves
pub struct ProofOfReservesState {
    pub engine: Arc<ProofOfReservesEngine>,
}

impl ProofOfReservesState {
    pub fn new() -> Self {
        Self {
            engine: Arc::new(ProofOfReservesEngine::new()),
        }
    }
}

/// Respuesta de error estándar
#[derive(Debug, Serialize)]
struct ErrorResponse {
    error: String,
    mensaje: String,
}

impl From<ProofOfReservesError> for ErrorResponse {
    fn from(err: ProofOfReservesError) -> Self {
        ErrorResponse {
            error: "proof_of_reserves_error".to_string(),
            mensaje: err.to_string(),
        }
    }
}

/// Respuesta exitosa con Merkle root
#[derive(Debug, Serialize)]
struct MerkleRootResponse {
    exito: bool,
    merkle_root: String,
    timestamp: i64,
    mensaje: String,
}

/// Respuesta exitosa con Merkle proof
#[derive(Debug, Serialize)]
struct MerkleProofResponse {
    exito: bool,
    proof: MerkleProof,
    verificado: bool,
    mensaje: String,
}

/// Respuesta con total de $BYE en custodia
#[derive(Debug, Serialize)]
struct TotalBalanceResponse {
    exito: bool,
    total: u64,
    total_formateado: String,
    timestamp: i64,
    mensaje: String,
}

/// Respuesta con distribución cold/hot
#[derive(Debug, Serialize)]
struct ColdHotResponse {
    exito: bool,
    distribucion: ColdHotDistribution,
    timestamp: i64,
    mensaje: String,
}

/// GET /api/v1/proof-of-reserves/root
///
/// Retorna el Merkle root actual del árbol de custodia
#[get("/root")]
async fn get_merkle_root(state: web::Data<ProofOfReservesState>) -> impl Responder {
    let merkle_root = state.engine.get_merkle_root();
    let timestamp = chrono::Utc::now().timestamp();

    HttpResponse::Ok().json(MerkleRootResponse {
        exito: true,
        merkle_root,
        timestamp,
        mensaje: "Merkle root obtenido exitosamente".to_string(),
    })
}

/// GET /api/v1/proof-of-reserves/proof/{user_id}
///
/// Retorna el Merkle proof para un usuario específico
#[get("/proof/{user_id}")]
async fn get_user_proof(
    state: web::Data<ProofOfReservesState>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();

    match state.engine.generate_proof(&user_id) {
        Ok(proof) => {
            // Verificar el proof antes de retornarlo
            let verificado = state.engine.verify_proof(&proof).unwrap_or(false);

            HttpResponse::Ok().json(MerkleProofResponse {
                exito: true,
                proof,
                verificado,
                mensaje: if verificado {
                    "Proof generado y verificado exitosamente".to_string()
                } else {
                    "Proof generado pero falló verificación".to_string()
                },
            })
        }
        Err(err) => {
            let error_response: ErrorResponse = err.into();
            HttpResponse::NotFound().json(error_response)
        }
    }
}

/// GET /api/v1/proof-of-reserves/total
///
/// Retorna el total de $BYE en custodia
#[get("/total")]
async fn get_total_balance(state: web::Data<ProofOfReservesState>) -> impl Responder {
    let total = state.engine.get_total_balance();
    let timestamp = chrono::Utc::now().timestamp();

    // Formatear el total en $BYE (dividir por 10^18)
    let total_formateado = format!(
        "{:.6} $BYE",
        total as f64 / 1_000_000_000_000_000_000.0
    );

    HttpResponse::Ok().json(TotalBalanceResponse {
        exito: true,
        total,
        total_formateado,
        timestamp,
        mensaje: "Total de $BYE en custodia obtenido exitosamente".to_string(),
    })
}

/// GET /api/v1/proof-of-reserves/cold-hot
///
/// Retorna la distribución cold/hot storage
#[get("/cold-hot")]
async fn get_cold_hot_distribution(
    state: web::Data<ProofOfReservesState>,
) -> impl Responder {
    let distribucion = state.engine.get_cold_hot_distribution();
    let timestamp = chrono::Utc::now().timestamp();

    HttpResponse::Ok().json(ColdHotResponse {
        exito: true,
        distribucion,
        timestamp,
        mensaje: "Distribución cold/hot obtenida exitosamente".to_string(),
    })
}

/// Configura las rutas de Proof of Reserves
pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/proof-of-reserves")
            .service(get_merkle_root)
            .service(get_user_proof)
            .service(get_total_balance)
            .service(get_cold_hot_distribution),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{test, App};

    #[actix_web::test]
    async fn test_get_merkle_root() {
        let state = web::Data::new(ProofOfReservesState::new());
        let app = test::init_service(
            App::new()
                .app_data(state)
                .configure(configure_routes),
        )
        .await;
        let req = test::TestRequest::get()
            .uri("/api/v1/proof-of-reserves/root")
            .to_request();

        let resp = test::call_service(&app, req).await;

        assert!(resp.status().is_success());
    }

    #[actix_web::test]
    async fn test_get_user_proof() {
        let state = web::Data::new(ProofOfReservesState::new());
        let app = test::init_service(
            App::new()
                .app_data(state)
                .configure(configure_routes),
        )
        .await;
        let req = test::TestRequest::get()
            .uri("/api/v1/proof-of-reserves/proof/user_001")
            .to_request();

        let resp = test::call_service(&app, req).await;

        assert!(resp.status().is_success());
    }

    #[actix_web::test]
    async fn test_get_total_balance() {
        let state = web::Data::new(ProofOfReservesState::new());
        let app = test::init_service(
            App::new()
                .app_data(state)
                .configure(configure_routes),
        )
        .await;
        let req = test::TestRequest::get()
            .uri("/api/v1/proof-of-reserves/total")
            .to_request();

        let resp = test::call_service(&app, req).await;

        assert!(resp.status().is_success());
    }

    #[actix_web::test]
    async fn test_get_cold_hot_distribution() {
        let state = web::Data::new(ProofOfReservesState::new());
        let app = test::init_service(
            App::new()
                .app_data(state)
                .configure(configure_routes),
        )
        .await;
        let req = test::TestRequest::get()
            .uri("/api/v1/proof-of-reserves/cold-hot")
            .to_request();

        let resp = test::call_service(&app, req).await;

        assert!(resp.status().is_success());
    }
}

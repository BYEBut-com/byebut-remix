//! Verifiable Credentials API Endpoints
//!
//! REST API endpoints for W3C Verifiable Credentials
//! Integrates with VerifiableCredentialsEngine module

use actix_web::{web, HttpResponse, Responder};
use uuid::Uuid;
use crate::modules::verifiable_credentials::{
    VerifiableCredentialsEngine,
    VcError,
    VcIssuanceRequest,
    VcVerificationRequest,
    VcRevocationRequest,
};

/// Issue a new Verifiable Credential
#[actix_web::post("/issue")]
async fn issue_credential(
    engine: web::Data<VerifiableCredentialsEngine>,
    req: web::Json<VcIssuanceRequest>,
) -> impl Responder {
    match engine.issue_credential(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(VcError::Serialization(msg)) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "serialization_error",
                "message": msg
            }))
        }
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "issuance_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Verify a Verifiable Credential
#[actix_web::post("/verify")]
async fn verify_credential(
    engine: web::Data<VerifiableCredentialsEngine>,
    req: web::Json<VcVerificationRequest>,
) -> impl Responder {
    match engine.verify_credential(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(VcError::InvalidCredential) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid_credential",
                "message": "Invalid credential format"
            }))
        }
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "verification_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Get a specific Verifiable Credential by ID
#[actix_web::get("/{vc_id}")]
async fn get_credential(
    engine: web::Data<VerifiableCredentialsEngine>,
    path: web::Path<String>,
) -> impl Responder {
    let vc_id = path.into_inner();
    
    match engine.get_credential(vc_id) {
        Ok(credential) => HttpResponse::Ok().json(credential),
        Err(VcError::CredentialNotFound) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "credential_not_found",
                "message": "Verifiable Credential not found"
            }))
        }
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "get_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Revoke a Verifiable Credential
#[actix_web::post("/revoke")]
async fn revoke_credential(
    engine: web::Data<VerifiableCredentialsEngine>,
    req: web::Json<VcRevocationRequest>,
) -> impl Responder {
    match engine.revoke_credential(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(VcError::CredentialNotFound) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "credential_not_found",
                "message": "Verifiable Credential not found"
            }))
        }
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "revocation_error",
                "message": e.to_string()
            }))
        }
    }
}

/// List all Verifiable Credentials for a user
#[actix_web::get("/user/{user_id}")]
async fn list_user_credentials(
    engine: web::Data<VerifiableCredentialsEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    
    match engine.list_user_credentials(user_id) {
        Ok(credentials) => HttpResponse::Ok().json(serde_json::json!({
            "credentials": credentials,
            "count": credentials.len()
        })),
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "list_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Get DID document
#[actix_web::get("/did/document")]
async fn get_did_document(
    engine: web::Data<VerifiableCredentialsEngine>,
) -> impl Responder {
    let did_document = engine.get_did_document();
    HttpResponse::Ok().json(did_document)
}

/// Generate Carbon VC (integration with CO2 Tracker)
#[actix_web::post("/carbon")]
async fn generate_carbon_vc(
    engine: web::Data<VerifiableCredentialsEngine>,
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    // Parse request
    let user_id = match req.get("user_id").and_then(|v| v.as_str()) {
        Some(s) => match Uuid::parse_str(s) {
            Ok(uuid) => uuid,
            Err(_) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "invalid_user_id",
                    "message": "Invalid user ID format"
                }));
            }
        },
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "missing_user_id",
                "message": "user_id is required"
            }));
        }
    };
    
    let organization_id = match req.get("organization_id").and_then(|v| v.as_str()) {
        Some(s) if !s.is_empty() => Some(Uuid::parse_str(s).unwrap()),
        _ => None,
    };
    
    let co2_saved_kg = match req.get("co2_saved_kg").and_then(|v| v.as_f64()) {
        Some(f) => f,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "missing_co2_saved_kg",
                "message": "co2_saved_kg is required"
            }));
        }
    };
    
    let energy_saved_kwh = match req.get("energy_saved_kwh").and_then(|v| v.as_f64()) {
        Some(f) => f,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "missing_energy_saved_kwh",
                "message": "energy_saved_kwh is required"
            }));
        }
    };
    
    let merkle_root = match req.get("merkle_root").and_then(|v| v.as_str()) {
        Some(s) => s.to_string(),
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "missing_merkle_root",
                "message": "merkle_root is required"
            }));
        }
    };
    
    let certificate_id = match req.get("certificate_id").and_then(|v| v.as_str()) {
        Some(s) => s.to_string(),
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "missing_certificate_id",
                "message": "certificate_id is required"
            }));
        }
    };
    
    match engine.generate_carbon_vc(
        user_id,
        organization_id,
        co2_saved_kg,
        energy_saved_kwh,
        merkle_root,
        certificate_id,
    ) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(VcError::Serialization(msg)) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "serialization_error",
                "message": msg
            }))
        }
        Err(VcError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "generation_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Health check for VC service
#[actix_web::get("/health")]
async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "verifiable_credentials",
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// Configure VC routes
pub fn configure_vc_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .service(issue_credential)
        .service(verify_credential)
        .service(get_credential)
        .service(revoke_credential)
        .service(list_user_credentials)
        .service(get_did_document)
        .service(generate_carbon_vc)
        .service(health_check);
}

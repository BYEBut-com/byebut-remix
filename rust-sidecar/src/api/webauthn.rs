//! WebAuthn API Endpoints
//!
//! REST API endpoints for WebAuthn/Passkeys authentication
//! Integrates with WebAuthnEngine module

use actix_web::{web, HttpResponse, Responder};
use uuid::Uuid;
use crate::modules::webauthn_engine::{
    WebAuthnEngine, 
    WebAuthnError, 
    RegistrationStartRequest, 
    RegistrationFinishRequest,
    AuthenticationStartRequest,
    AuthenticationFinishRequest,
};

/// Start WebAuthn registration
#[actix_web::post("/register/start")]
async fn register_start(
    engine: web::Data<WebAuthnEngine>,
    req: web::Json<RegistrationStartRequest>,
) -> impl Responder {
    match engine.start_registration(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(WebAuthnError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "registration_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Complete WebAuthn registration
#[actix_web::post("/register/finish")]
async fn register_finish(
    engine: web::Data<WebAuthnEngine>,
    req: web::Json<RegistrationFinishRequest>,
) -> impl Responder {
    match engine.finish_registration(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(WebAuthnError::CredentialAlreadyExists) => {
            HttpResponse::Conflict().json(serde_json::json!({
                "error": "credential_already_exists",
                "message": "Passkey already registered"
            }))
        }
        Err(WebAuthnError::InvalidSignature) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid_signature",
                "message": "Invalid attestation signature"
            }))
        }
        Err(WebAuthnError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "registration_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Start WebAuthn authentication
#[actix_web::post("/authenticate/start")]
async fn authenticate_start(
    engine: web::Data<WebAuthnEngine>,
    req: web::Json<AuthenticationStartRequest>,
) -> impl Responder {
    match engine.start_authentication(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(WebAuthnError::UserNotFound) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "user_not_found",
                "message": "No passkeys registered for this user"
            }))
        }
        Err(WebAuthnError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "authentication_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Complete WebAuthn authentication
#[actix_web::post("/authenticate/finish")]
async fn authenticate_finish(
    engine: web::Data<WebAuthnEngine>,
    req: web::Json<AuthenticationFinishRequest>,
) -> impl Responder {
    match engine.finish_authentication(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(WebAuthnError::InvalidCredential) => {
            HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "invalid_credential",
                "message": "Invalid passkey or signature"
            }))
        }
        Err(WebAuthnError::InvalidSignature) => {
            HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "invalid_signature",
                "message": "Invalid assertion signature"
            }))
        }
        Err(WebAuthnError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "authentication_error",
                "message": e.to_string()
            }))
        }
    }
}

/// List user's passkeys
#[actix_web::get("/credentials/{user_id}")]
async fn list_credentials(
    engine: web::Data<WebAuthnEngine>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    
    match engine.list_credentials(user_id) {
        Ok(credentials) => HttpResponse::Ok().json(serde_json::json!({
            "credentials": credentials,
            "count": credentials.len()
        })),
        Err(WebAuthnError::Internal(msg)) => {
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

/// Delete a passkey
#[actix_web::delete("/credentials/{user_id}/{credential_id}")]
async fn delete_credential(
    engine: web::Data<WebAuthnEngine>,
    path: web::Path<(Uuid, String)>,
) -> impl Responder {
    let (user_id, credential_id) = path.into_inner();
    
    match engine.delete_credential(user_id, credential_id) {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({
            "success": true,
            "message": "Passkey deleted successfully"
        })),
        Err(WebAuthnError::InvalidCredential) => {
            HttpResponse::NotFound().json(serde_json::json!({
                "error": "credential_not_found",
                "message": "Passkey not found or unauthorized"
            }))
        }
        Err(WebAuthnError::Internal(msg)) => {
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "internal_error",
                "message": msg
            }))
        }
        Err(e) => {
            HttpResponse::BadRequest().json(serde_json::json!({
                "error": "delete_error",
                "message": e.to_string()
            }))
        }
    }
}

/// Health check for WebAuthn service
#[actix_web::get("/health")]
async fn health_check() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "webauthn",
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

/// Configure WebAuthn routes
pub fn configure_webauthn_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .service(register_start)
        .service(register_finish)
        .service(authenticate_start)
        .service(authenticate_finish)
        .service(list_credentials)
        .service(delete_credential)
        .service(health_check);
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{test, App};
    use crate::modules::webauthn_engine::WebAuthnEngine;
    
    #[actix_web::test]
    async fn test_health_check() {
        let engine = WebAuthnEngine::default();
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(engine))
                .configure(configure_webauthn_routes)
        ).await;
        
        let req = test::TestRequest::get()
            .uri("/webauthn/health")
            .to_request();
        
        let resp = test::call_service(&app, req).await;
        assert!(resp.status().is_success());
    }
}

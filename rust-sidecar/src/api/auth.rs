//! Authentication API Endpoints
//!
//! REST API endpoints for user authentication, registration, and account management
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

use crate::modules::auth::{
    AuthEngine, AuthError, LoginRequest, PasswordResetConfirm, PasswordResetRequest,
    RegisterRequest, SsoRequest,
};
use crate::modules::logging_engine::get_logging_engine;
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use tracing::{error, info, warn};

// Route constants
const AUTH_ROUTE_BASE: &str = "/auth";

pub fn auth_routes() -> actix_web::Scope {
    web::scope(AUTH_ROUTE_BASE)
        .route("/register", web::post().to(register))
        .route("/login", web::post().to(login))
        .route("/logout", web::post().to(logout))
        .route("/refresh", web::post().to(refresh_token))
        .route("/password-reset", web::post().to(initiate_password_reset))
        .route(
            "/password-reset/confirm",
            web::post().to(confirm_password_reset),
        )
        .route("/mfa/setup", web::post().to(setup_mfa))
        .route("/mfa/verify", web::post().to(verify_mfa))
        .route("/sso", web::post().to(sso_authenticate))
        .route("/me", web::get().to(get_current_user))
        .route("/validate-password", web::post().to(validate_password))
        .route("/validate-email", web::post().to(validate_email))
}

// Request/Response DTOs for API

#[derive(Debug, Serialize)]
struct ApiResponse<T> {
    success: bool,
    data: Option<T>,
    error: Option<String>,
}

impl<T> ApiResponse<T> {
    fn success(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
        }
    }

    fn error(message: String) -> Self {
        Self {
            success: false,
            data: None,
            error: Some(message),
        }
    }
}

// Register endpoint
pub async fn register(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<RegisterRequest>,
) -> impl Responder {
    let email = req.email.clone();
    info!(
        email = %email,
        "Intento de registro de usuario"
    );

    match auth_engine.register(req.into_inner()) {
        Ok(user) => {
            info!(
                user_id = %user.id,
                email = %user.email,
                "Usuario registrado exitosamente"
            );

            // Log de auditoría para registro de usuario
            get_logging_engine().log_audit(
                crate::modules::logging_engine::AuditLog {
                    timestamp: chrono::Utc::now(),
                    actor: user.id.to_string(),
                    action: "register".to_string(),
                    resource: format!("user:{}", user.id),
                    outcome: "success".to_string(),
                }
            );

            HttpResponse::Created().json(ApiResponse::success(user))
        }
        Err(AuthError::EmailAlreadyExists) => {
            warn!(
                email = %email,
                "Intento de registro con email ya existente"
            );
            HttpResponse::Conflict().json(
                ApiResponse::<()>::error("Email already registered".to_string()),
            )
        }
        Err(AuthError::WeakPassword) => {
            warn!(
                email = %email,
                "Intento de registro con contraseña débil"
            );
            HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Password does not meet security requirements".to_string(),
            ))
        }
        Err(e) => {
            error!(
                email = %email,
                error = %e,
                "Error en registro de usuario"
            );
            get_logging_engine().log_error(
                &anyhow::anyhow!("Registration error: {}", e),
                "register_endpoint"
            );
            HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
                "Registration failed: {}",
                e
            )))
        }
    }
}

// Login endpoint
pub async fn login(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let email = req.email.clone();
    info!(
        email = %email,
        "Intento de login de usuario"
    );

    match auth_engine.login(req.into_inner()) {
        Ok(response) => {
            info!(
                user_id = %response.user.id,
                email = %response.user.email,
                "Login exitoso"
            );

            // Log de auditoría para login
            get_logging_engine().log_audit(
                crate::modules::logging_engine::AuditLog {
                    timestamp: chrono::Utc::now(),
                    actor: response.user.id.to_string(),
                    action: "login".to_string(),
                    resource: format!("user:{}", response.user.id),
                    outcome: "success".to_string(),
                }
            );

            HttpResponse::Ok().json(ApiResponse::success(response))
        }
        Err(AuthError::InvalidCredentials) => {
            warn!(
                email = %email,
                "Intento de login con credenciales inválidas"
            );
            HttpResponse::Unauthorized().json(
                ApiResponse::<()>::error("Invalid email or password".to_string()),
            )
        }
        Err(AuthError::MfaRequired) => {
            info!(
                email = %email,
                "Login requiere código MFA"
            );
            HttpResponse::Ok().json(ApiResponse::<()>::error("MFA code required".to_string()))
        }
        Err(e) => {
            error!(
                email = %email,
                error = %e,
                "Error en login de usuario"
            );
            get_logging_engine().log_error(
                &anyhow::anyhow!("Login error: {}", e),
                "login_endpoint"
            );
            HttpResponse::InternalServerError()
                .json(ApiResponse::<()>::error(format!("Login failed: {}", e)))
        }
    }
}

// Logout endpoint
pub async fn logout(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<LogoutRequest>,
) -> impl Responder {
    match auth_engine.logout(req.access_token.clone()) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::success(
            serde_json::json!({"message": "Logged out successfully"}),
        )),
        Err(e) => HttpResponse::InternalServerError()
            .json(ApiResponse::<()>::error(format!("Logout failed: {}", e))),
    }
}

#[derive(Debug, Deserialize)]
pub struct LogoutRequest {
    access_token: String,
}

// Refresh token endpoint
pub async fn refresh_token(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<RefreshTokenRequest>,
) -> impl Responder {
    match auth_engine.refresh_token(req.refresh_token.clone()) {
        Ok(response) => HttpResponse::Ok().json(ApiResponse::success(response)),
        Err(AuthError::InvalidToken) => HttpResponse::Unauthorized().json(
            ApiResponse::<()>::error("Invalid refresh token".to_string()),
        ),
        Err(AuthError::TokenExpired) => HttpResponse::Unauthorized().json(
            ApiResponse::<()>::error("Refresh token expired".to_string()),
        ),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
            "Token refresh failed: {}",
            e
        ))),
    }
}

#[derive(Debug, Deserialize)]
pub struct RefreshTokenRequest {
    refresh_token: String,
}

// Initiate password reset
pub async fn initiate_password_reset(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<PasswordResetRequest>,
) -> impl Responder {
    match auth_engine.initiate_password_reset(req.into_inner()) {
        Ok(_) => {
            // Always return success to prevent email enumeration
            HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
                "message": "If the email exists, a reset link has been sent"
            })))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
            "Password reset failed: {}",
            e
        ))),
    }
}

// Confirm password reset
pub async fn confirm_password_reset(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<PasswordResetConfirm>,
) -> impl Responder {
    match auth_engine.confirm_password_reset(req.into_inner()) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "message": "Password reset successfully"
        }))),
        Err(AuthError::InvalidToken) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "Invalid or expired reset token".to_string(),
        )),
        Err(AuthError::WeakPassword) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "New password does not meet security requirements".to_string(),
        )),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
            "Password reset failed: {}",
            e
        ))),
    }
}

// Setup MFA
pub async fn setup_mfa(
    auth_engine: web::Data<AuthEngine>,
    _req: web::Json<MfaSetupRequest>,
) -> impl Responder {
    // In real implementation, extract user_id from JWT token
    let user_id = uuid::Uuid::new_v4(); // Placeholder

    match auth_engine.setup_mfa(user_id) {
        Ok(response) => HttpResponse::Ok().json(ApiResponse::success(response)),
        Err(e) => HttpResponse::InternalServerError()
            .json(ApiResponse::<()>::error(format!("MFA setup failed: {}", e))),
    }
}

#[derive(Debug, Deserialize)]
pub struct MfaSetupRequest {
    // In real implementation, this would come from JWT
}

// Verify MFA setup
pub async fn verify_mfa(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<MfaVerifyRequest>,
) -> impl Responder {
    let user_id = uuid::Uuid::new_v4(); // Placeholder from JWT

    match auth_engine.verify_mfa_setup(user_id, req.code.clone()) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "message": "MFA enabled successfully"
        }))),
        Err(AuthError::InvalidToken) => HttpResponse::BadRequest()
            .json(ApiResponse::<()>::error("Invalid MFA code".to_string())),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
            "MFA verification failed: {}",
            e
        ))),
    }
}

#[derive(Debug, Deserialize)]
pub struct MfaVerifyRequest {
    code: String,
}

// SSO authentication
pub async fn sso_authenticate(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<SsoRequest>,
) -> impl Responder {
    match auth_engine.sso_authenticate(req.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(ApiResponse::success(response)),
        Err(AuthError::InvalidToken) => HttpResponse::Unauthorized()
            .json(ApiResponse::<()>::error("Invalid SSO token".to_string())),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(format!(
            "SSO authentication failed: {}",
            e
        ))),
    }
}

// Get current user
pub async fn get_current_user(// In real implementation, extract user_id from JWT
) -> impl Responder {
    // Placeholder response
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "User profile endpoint"
    })))
}

// Validate password with Rust security engine
pub async fn validate_password(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<PasswordValidationRequest>,
) -> impl Responder {
    let validation = auth_engine.validate_password_strength_detailed(&req.password);

    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "valid": validation.is_valid,
        "strength_score": validation.strength_score,
        "security_level": validation.security_level,
        "errors": validation.errors,
        "suggestions": validation.suggestions
    })))
}

#[derive(Debug, Deserialize)]
pub struct PasswordValidationRequest {
    password: String,
}

// Validate email with Rust security engine
pub async fn validate_email(
    auth_engine: web::Data<AuthEngine>,
    req: web::Json<EmailValidationRequest>,
) -> impl Responder {
    let validation = auth_engine.validate_email_format(&req.email);

    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "valid": validation.is_valid,
        "errors": validation.errors,
        "normalized": validation.normalized
    })))
}

#[derive(Debug, Deserialize)]
pub struct EmailValidationRequest {
    email: String,
}

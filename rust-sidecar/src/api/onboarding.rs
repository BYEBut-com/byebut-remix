//! Onboarding API Endpoints
//!
//! REST API endpoints for user onboarding flow after registration

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

pub fn onboarding_routes() -> actix_web::Scope {
    web::scope("/onboarding")
        .route("/complete", web::post().to(complete_onboarding))
        .route("/progress", web::get().to(get_onboarding_progress))
        .route("/skip", web::post().to(skip_onboarding))
}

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

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct OnboardingCompleteRequest {
    user_id: String,
    family_name: String,
    device_code: String,
    basic_rules: BasicRules,
    child_profile: ChildProfile,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct BasicRules {
    curfew_enabled: bool,
    curfew_time: String,
    app_limits_enabled: bool,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct ChildProfile {
    name: String,
    age: u8,
    device_type: String,
}

#[derive(Debug, Serialize)]
pub struct OnboardingProgress {
    current_step: u8,
    total_steps: u8,
    completed_steps: Vec<u8>,
    estimated_time_remaining: u64, // seconds
}

pub async fn complete_onboarding(req: web::Json<OnboardingCompleteRequest>) -> impl Responder {
    // Validate onboarding data
    if req.family_name.is_empty() {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "Family name is required".to_string(),
        ));
    }

    if req.device_code.len() < 6 {
        return HttpResponse::BadRequest()
            .json(ApiResponse::<()>::error("Invalid device code".to_string()));
    }

    if req.child_profile.age < 5 || req.child_profile.age > 18 {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "Child age must be between 5 and 18".to_string(),
        ));
    }

    // In real implementation, save to database and trigger device connection
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Onboarding completed successfully",
        "family_id": uuid::Uuid::new_v4(),
        "device_id": uuid::Uuid::new_v4(),
        "child_id": uuid::Uuid::new_v4()
    })))
}

pub async fn get_onboarding_progress(// In real implementation, extract user_id from JWT
) -> impl Responder {
    // Placeholder response
    HttpResponse::Ok().json(ApiResponse::success(OnboardingProgress {
        current_step: 0,
        total_steps: 6,
        completed_steps: vec![],
        estimated_time_remaining: 180,
    }))
}

pub async fn skip_onboarding(// In real implementation, extract user_id from JWT
) -> impl Responder {
    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "message": "Onboarding skipped, can be completed later"
    })))
}

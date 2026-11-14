//! Orchestrator API Endpoints
//!
//! REST API endpoints for the User Flow Orchestrator
//! This is the single source of truth for user state across all frontends

use crate::modules::meta_orchestrator::{
    FlowState, OnboardingData, TransitionTrigger, UserFlowPlugin as UserFlowOrchestrator,
    UserPreferences,
};
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

pub fn orchestrator_routes() -> actix_web::Scope {
    web::scope("/orchestrator")
        .route("/initialize", web::post().to(initialize_user))
        .route("/state", web::get().to(get_user_state))
        .route("/transition", web::post().to(transition_user))
        .route("/next-states", web::get().to(get_next_states))
        .route("/can-access", web::get().to(can_access))
        .route("/onboarding-data", web::put().to(update_onboarding_data))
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
pub struct InitializeUserRequest {
    user_id: String,
    preferences: UserPreferences,
}

#[derive(Debug, Deserialize)]
pub struct TransitionRequest {
    user_id: String,
    to_state: FlowState,
    trigger: TransitionTrigger,
}

#[derive(Debug, Deserialize)]
pub struct UpdateOnboardingDataRequest {
    user_id: String,
    onboarding_data: OnboardingData,
}

// Initialize user (first visit to landing)
pub async fn initialize_user(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    req: web::Json<InitializeUserRequest>,
) -> impl Responder {
    let user_id =
        uuid::Uuid::parse_str(&req.user_id).map_err(|_| "Invalid user_id format".to_string());

    let user_id = match user_id {
        Ok(id) => id,
        Err(e) => return HttpResponse::BadRequest().json(ApiResponse::<()>::error(e)),
    };

    match orchestrator.initialize_user(user_id, req.preferences.clone()) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "message": "User initialized successfully",
            "user_id": user_id
        }))),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(e.to_string())),
    }
}

// Get current user state
pub async fn get_user_state(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let user_id = match query.get("user_id") {
        Some(id) => id,
        None => {
            return HttpResponse::BadRequest()
                .json(ApiResponse::<()>::error("user_id required".to_string()))
        }
    };

    let user_id = match uuid::Uuid::parse_str(user_id) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Invalid user_id format".to_string(),
            ))
        }
    };

    match orchestrator.get_state(user_id) {
        Ok(state) => HttpResponse::Ok().json(ApiResponse::success(state)),
        Err(e) => HttpResponse::NotFound().json(ApiResponse::<()>::error(e.to_string())),
    }
}

// Transition user to new state
pub async fn transition_user(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    req: web::Json<TransitionRequest>,
) -> impl Responder {
    let user_id = match uuid::Uuid::parse_str(&req.user_id) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Invalid user_id format".to_string(),
            ))
        }
    };

    match orchestrator.transition(user_id, req.to_state.clone(), req.trigger.clone()) {
        Ok(state) => HttpResponse::Ok().json(ApiResponse::success(state)),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(e.to_string())),
    }
}

// Get next allowed states
pub async fn get_next_states(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let user_id = match query.get("user_id") {
        Some(id) => id,
        None => {
            return HttpResponse::BadRequest()
                .json(ApiResponse::<()>::error("user_id required".to_string()))
        }
    };

    let user_id = match uuid::Uuid::parse_str(user_id) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Invalid user_id format".to_string(),
            ))
        }
    };

    match orchestrator.get_next_states(user_id) {
        Ok(states) => HttpResponse::Ok().json(ApiResponse::success(states)),
        Err(e) => HttpResponse::NotFound().json(ApiResponse::<()>::error(e.to_string())),
    }
}

// Check if user can access a specific state
pub async fn can_access(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let user_id = match query.get("user_id") {
        Some(id) => id,
        None => {
            return HttpResponse::BadRequest()
                .json(ApiResponse::<()>::error("user_id required".to_string()))
        }
    };

    let required_state = match query.get("required_state") {
        Some(state) => match serde_json::from_str::<FlowState>(state) {
            Ok(s) => s,
            Err(_) => {
                return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                    "Invalid required_state".to_string(),
                ))
            }
        },
        None => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "required_state required".to_string(),
            ))
        }
    };

    let user_id = match uuid::Uuid::parse_str(user_id) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Invalid user_id format".to_string(),
            ))
        }
    };

    match orchestrator.can_access(user_id, required_state) {
        Ok(can_access) => HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "can_access": can_access
        }))),
        Err(e) => HttpResponse::NotFound().json(ApiResponse::<()>::error(e.to_string())),
    }
}

// Update onboarding data
pub async fn update_onboarding_data(
    orchestrator: web::Data<Arc<UserFlowOrchestrator>>,
    req: web::Json<UpdateOnboardingDataRequest>,
) -> impl Responder {
    let user_id = match uuid::Uuid::parse_str(&req.user_id) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "Invalid user_id format".to_string(),
            ))
        }
    };

    match orchestrator.update_onboarding_data(user_id, req.onboarding_data.clone()) {
        Ok(state) => HttpResponse::Ok().json(ApiResponse::success(state)),
        Err(e) => HttpResponse::NotFound().json(ApiResponse::<()>::error(e.to_string())),
    }
}

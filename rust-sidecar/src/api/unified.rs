//! Unified API Router
//!
//! Single entry point for all API calls, eliminating duplicate endpoints
//! Routes are organized by domain, not by frontend
//!
//! Landing, Onboarding, and Dashboard all consume from this same router

use crate::api::dashboard::DashboardHandler;
use actix_web::{web, HttpResponse, Responder};

/// Unified API structure - single source of truth for all endpoints
pub fn unified_routes(dashboard_handler: web::Data<DashboardHandler>) -> actix_web::Scope {
    web::scope("/api")
        // User & Authentication (all frontends)
        .service(auth_routes())
        // User Flow & State (all frontends)
        .service(orchestrator_routes())
        // Onboarding (onboarding + dashboard)
        .service(onboarding_routes())
        // Devices (dashboard)
        .service(device_routes())
        // Metrics & Analytics (landing + dashboard)
        .service(metrics_routes())
        // Rules & Policies (dashboard)
        .service(rules_routes())
        // Payments & Billing (all frontends)
        .service(payment_routes())
        // Notifications (all frontends)
        .service(notification_routes())
        // WebSocket (real-time, all frontends)
        .service(websocket_routes())
        // Dashboard (dashboard)
        .service(dashboard_routes(dashboard_handler))
}

// Domain-specific route groups

fn auth_routes() -> actix_web::Scope {
    web::scope("/auth")
        .route("/register", web::post().to(register))
        .route("/login", web::post().to(login))
        .route("/logout", web::post().to(logout))
        .route("/refresh", web::post().to(refresh))
        .route("/validate-password", web::post().to(validate_password))
        .route("/validate-email", web::post().to(validate_email))
}

fn orchestrator_routes() -> actix_web::Scope {
    web::scope("/orchestrator")
        .route("/initialize", web::post().to(initialize_user))
        .route("/state", web::get().to(get_user_state))
        .route("/transition", web::post().to(transition_user))
        .route("/next-states", web::get().to(get_next_states))
        .route("/can-access", web::get().to(can_access))
        .route("/onboarding-data", web::put().to(update_onboarding_data))
}

fn onboarding_routes() -> actix_web::Scope {
    web::scope("/onboarding")
        .route("/complete", web::post().to(complete_onboarding))
        .route("/progress", web::get().to(get_onboarding_progress))
        .route("/skip", web::post().to(skip_onboarding))
}

fn device_routes() -> actix_web::Scope {
    web::scope("/devices")
        .route("/register", web::post().to(register_device))
        .route("/list", web::get().to(list_devices))
        .route("/{device_id}", web::get().to(get_device))
        .route("/{device_id}", web::put().to(update_device))
        .route("/{device_id}", web::delete().to(delete_device))
        .route("/{device_id}/heartbeat", web::post().to(device_heartbeat))
}

fn metrics_routes() -> actix_web::Scope {
    web::scope("/metrics")
        .route("/landing", web::get().to(get_landing_metrics))
        .route("/user", web::get().to(get_user_metrics))
        .route("/devices", web::get().to(get_device_metrics))
        .route("/activity", web::get().to(get_activity_metrics))
}

fn rules_routes() -> actix_web::Scope {
    web::scope("/rules")
        .route("/", web::get().to(get_rules))
        .route("/", web::post().to(create_rule))
        .route("/{rule_id}", web::get().to(get_rule))
        .route("/{rule_id}", web::put().to(update_rule))
        .route("/{rule_id}", web::delete().to(delete_rule))
        .route("/{rule_id}/toggle", web::post().to(toggle_rule))
}

fn payment_routes() -> actix_web::Scope {
    web::scope("/payments")
        .route("/checkout", web::post().to(create_checkout))
        .route("/plans", web::get().to(get_plans))
        .route("/subscription", web::get().to(get_subscription))
        .route("/subscription/cancel", web::post().to(cancel_subscription))
}

fn notification_routes() -> actix_web::Scope {
    web::scope("/notifications")
        .route("/", web::get().to(get_notifications))
        .route("/{notification_id}/read", web::post().to(mark_read))
        .route("/preferences", web::get().to(get_notification_preferences))
        .route(
            "/preferences",
            web::put().to(update_notification_preferences),
        )
}

fn websocket_routes() -> actix_web::Scope {
    web::scope("/ws").route("/{user_id}", web::get().to(websocket_connection))
}

fn dashboard_routes(dashboard_handler: web::Data<DashboardHandler>) -> actix_web::Scope {
    use crate::api::dashboard::{
        casino_dashboard_handler, enterprise_dashboard_handler, family_dashboard_handler,
        government_dashboard_handler, healthcare_dashboard_handler, office_dashboard_handler,
        retail_dashboard_handler, school_dashboard_handler,
    };

    web::scope("/dashboard")
        .app_data(dashboard_handler.clone())
        .route("/family/{user_id}", web::get().to(family_dashboard_handler))
        .route(
            "/enterprise/{organization_id}",
            web::get().to(enterprise_dashboard_handler),
        )
        .route(
            "/school/{school_id}",
            web::get().to(school_dashboard_handler),
        )
        .route(
            "/government/{government_id}",
            web::get().to(government_dashboard_handler),
        )
        .route(
            "/healthcare/{hospital_id}",
            web::get().to(healthcare_dashboard_handler),
        )
        .route(
            "/casino/{casino_id}",
            web::get().to(casino_dashboard_handler),
        )
        .route(
            "/retail/{store_id}",
            web::get().to(retail_dashboard_handler),
        )
        .route(
            "/office/{office_id}",
            web::get().to(office_dashboard_handler),
        )
}

// Placeholder implementations - these would call the actual handlers

pub async fn register() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Register endpoint"}))
}

pub async fn login() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Login endpoint"}))
}

pub async fn logout() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Logout endpoint"}))
}

pub async fn refresh() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Refresh endpoint"}))
}

pub async fn validate_password() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Validate password endpoint"}))
}

pub async fn validate_email() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Validate email endpoint"}))
}

pub async fn initialize_user() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Initialize user endpoint"}))
}

pub async fn get_user_state() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get user state endpoint"}))
}

pub async fn transition_user() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Transition user endpoint"}))
}

pub async fn get_next_states() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get next states endpoint"}))
}

pub async fn can_access() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Can access endpoint"}))
}

pub async fn update_onboarding_data() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Update onboarding data endpoint"}))
}

pub async fn complete_onboarding() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Complete onboarding endpoint"}))
}

pub async fn get_onboarding_progress() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get onboarding progress endpoint"}))
}

pub async fn skip_onboarding() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Skip onboarding endpoint"}))
}

pub async fn register_device() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Register device endpoint"}))
}

pub async fn list_devices() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "List devices endpoint"}))
}

pub async fn get_device() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get device endpoint"}))
}

pub async fn update_device() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Update device endpoint"}))
}

pub async fn delete_device() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Delete device endpoint"}))
}

pub async fn device_heartbeat() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Device heartbeat endpoint"}))
}

pub async fn get_landing_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get landing metrics endpoint"}))
}

pub async fn get_user_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get user metrics endpoint"}))
}

pub async fn get_device_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get device metrics endpoint"}))
}

pub async fn get_activity_metrics() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get activity metrics endpoint"}))
}

pub async fn get_rules() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get rules endpoint"}))
}

pub async fn create_rule() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Create rule endpoint"}))
}

pub async fn get_rule() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get rule endpoint"}))
}

pub async fn update_rule() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Update rule endpoint"}))
}

pub async fn delete_rule() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Delete rule endpoint"}))
}

pub async fn toggle_rule() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Toggle rule endpoint"}))
}

pub async fn create_checkout() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Create checkout endpoint"}))
}

pub async fn get_plans() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get plans endpoint"}))
}

pub async fn get_subscription() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get subscription endpoint"}))
}

pub async fn cancel_subscription() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Cancel subscription endpoint"}))
}

pub async fn get_notifications() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get notifications endpoint"}))
}

pub async fn mark_read() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Mark read endpoint"}))
}

pub async fn get_notification_preferences() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "Get notification preferences endpoint"}))
}

pub async fn update_notification_preferences() -> impl Responder {
    HttpResponse::Ok()
        .json(serde_json::json!({"message": "Update notification preferences endpoint"}))
}

pub async fn websocket_connection() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({"message": "WebSocket connection endpoint"}))
}

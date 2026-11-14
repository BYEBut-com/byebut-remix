//! Security API Endpoints
//!
//! Exposes DLP, egress monitoring, and DPI functionality via REST API.
//! Integrates with data_sovereignty, data_loss_prevention, and rule_engine modules.

use crate::modules::data_loss_prevention::{DlpEngine, DlpPolicy};
use crate::modules::data_sovereignty::{DataSovereigntyLayer, SovereigntyConfig};
use crate::modules::intelligence_engine::IntelligenceEngine;
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

/// Shared security state
#[derive(Clone)]
pub struct SecurityState {
    pub dlp_engine: Arc<Mutex<DlpEngine>>,
    pub intelligence_engine: Arc<Mutex<IntelligenceEngine>>,
    pub sovereignty_layer: Arc<Mutex<DataSovereigntyLayer>>,
}

impl SecurityState {
    pub fn new() -> Self {
        let dlp_policy = DlpPolicy::default();
        let dlp_engine = DlpEngine::new(dlp_policy);
        let intelligence_engine = IntelligenceEngine::new();
        let sovereignty_config = SovereigntyConfig::default();
        let sovereignty_layer = DataSovereigntyLayer::new(sovereignty_config);

        Self {
            dlp_engine: Arc::new(Mutex::new(dlp_engine)),
            intelligence_engine: Arc::new(Mutex::new(intelligence_engine)),
            sovereignty_layer: Arc::new(Mutex::new(sovereignty_layer)),
        }
    }
}

impl Default for SecurityState {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// REQUEST/RESPONSE TYPES
// ============================================================================

#[derive(Debug, Deserialize)]
pub struct ValidateS3ExportRequest {
    pub bucket: String,
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub device_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ValidateS3ExportResponse {
    pub allowed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub violation_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ValidateContentRequest {
    pub content: String,
    #[serde(default)]
    pub destination: Option<String>,
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub device_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ValidateContentResponse {
    pub allowed: bool,
    pub risk_score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detected_patterns: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct LogEgressBlockedRequest {
    pub port: u16,
    #[serde(default)]
    pub domain: Option<String>,
    pub reason: String,
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub device_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct LogEgressBlockedResponse {
    pub logged: bool,
}

#[derive(Debug, Serialize)]
pub struct EgressStatusResponse {
    pub is_blocked: bool,
    pub allowed_ports: Vec<u16>,
    pub allowed_domains: Vec<String>,
    pub egress_log_count: usize,
}

// ============================================================================
// API HANDLERS
// ============================================================================

/// Validate S3 export using DLP engine
pub async fn validate_s3_export(
    state: web::Data<SecurityState>,
    req: web::Json<ValidateS3ExportRequest>,
) -> impl Responder {
    let mut dlp_engine = state.dlp_engine.lock().unwrap_or_else(|e| e.into_inner());

    match dlp_engine.validate_s3_export(&req.bucket, req.content.as_deref()) {
        Ok(allowed) => {
            if allowed {
                HttpResponse::Ok().json(ValidateS3ExportResponse {
                    allowed: true,
                    violation_type: None,
                    details: None,
                })
            } else {
                // Get the last violation for details
                let violations = dlp_engine.violation_log();
                let last_violation = violations.last();

                HttpResponse::Ok().json(ValidateS3ExportResponse {
                    allowed: false,
                    violation_type: last_violation.map(|v| format!("{:?}", v.violation_type)),
                    details: last_violation.map(|v| v.details.clone()),
                })
            }
        }
        Err(e) => {
            tracing::error!("Failed to validate S3 export: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to validate S3 export",
                "details": e.to_string()
            }))
        }
    }
}

/// Validate content for any export using DPI
pub async fn validate_content_export(
    state: web::Data<SecurityState>,
    req: web::Json<ValidateContentRequest>,
) -> impl Responder {
    let intelligence_engine = state
        .intelligence_engine
        .lock()
        .unwrap_or_else(|e| e.into_inner());

    let risk_score = intelligence_engine.calculate_exfiltration_risk(&req.content);
    let detected_patterns = intelligence_engine.scan_packet_content(&req.content);
    let pattern_names: Vec<String> = detected_patterns.iter().map(|p| p.name.clone()).collect();

    let allowed =
        intelligence_engine.should_block_content(&req.content, req.destination.as_deref());

    HttpResponse::Ok().json(ValidateContentResponse {
        allowed: !allowed, // Invert: should_block returns true if should block
        risk_score,
        detected_patterns: if pattern_names.is_empty() {
            None
        } else {
            Some(pattern_names)
        },
    })
}

/// Log egress blocking event
pub async fn log_egress_blocked(
    state: web::Data<SecurityState>,
    req: web::Json<LogEgressBlockedRequest>,
) -> impl Responder {
    let mut sovereignty_layer = state
        .sovereignty_layer
        .lock()
        .unwrap_or_else(|e| e.into_inner());

    sovereignty_layer.egress_monitor.log_egress_attempt(
        req.port,
        req.domain.clone(),
        false, // blocked
        req.reason.clone(),
    );

    HttpResponse::Ok().json(LogEgressBlockedResponse { logged: true })
}

/// Get egress monitoring status
pub async fn get_egress_status(state: web::Data<SecurityState>) -> impl Responder {
    let sovereignty_layer = state
        .sovereignty_layer
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let egress_monitor = &sovereignty_layer.egress_monitor;

    HttpResponse::Ok().json(EgressStatusResponse {
        is_blocked: egress_monitor.is_egress_blocked(),
        allowed_ports: vec![443], // Default allowed ports
        allowed_domains: vec![
            "api.mercadopago.com".to_string(),
            "api.stripe.com".to_string(),
            "paypal.com".to_string(),
        ],
        egress_log_count: egress_monitor.egress_log().len(),
    })
}

/// Configure security routes
/// NOTE: mounted inside the parent `/api` scope in main.rs — prefix must
/// stay relative so the final path is `/api/security/*`, not `/api/api/*`.
pub fn configure_security_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/security")
            .route("/dlp/validate-s3", web::post().to(validate_s3_export))
            .route(
                "/dpi/validate-content",
                web::post().to(validate_content_export),
            )
            .route("/egress/log-blocked", web::post().to(log_egress_blocked))
            .route("/egress/status", web::get().to(get_egress_status)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_state_creation() {
        let state = SecurityState::new();
        assert!(Arc::strong_count(&state.dlp_engine) > 0);
    }
}

//! Heartbeat API endpoints for device enforcement
//!
//! This module handles heartbeat requests from the child agent's Service Worker,
//! verifying device status and returning curfew enforcement state.

use actix_web::{web, HttpRequest, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::sync::Arc;
use tracing::{error, info, warn};

use crate::modules::auth::AuthEngine;
use crate::modules::wellness_engine::{CurfewEngine, CurfewStatus};
use crate::swarm::database::CurfewDatabase;

#[derive(Deserialize)]
pub struct HeartbeatRequest {
    device_id: String,
    #[allow(dead_code)]
    timestamp: i64,
    #[allow(dead_code)]
    user_id: Option<String>,
}

#[derive(Deserialize)]
pub struct HeartbeatFailureRequest {
    device_id: String,
    failure_count: i32,
    #[allow(dead_code)]
    last_successful_heartbeat: Option<String>, // ISO 8601 string
    #[allow(dead_code)]
    timestamp: i64,
}

#[derive(Serialize)]
pub struct HeartbeatResponse {
    status: String,
    timestamp: DateTime<Utc>,
    device_id: String,
    curfew_active: bool,
    curfew_data: Option<CurfewDataResponse>,
    enforcement_level: String,
    next_heartbeat_in: i64, // seconds
}

#[derive(Serialize)]
pub struct DeviceHeartbeatStatus {
    device_id: String,
    device_name: String,
    last_seen: Option<DateTime<Utc>>,
    heartbeat_status: String, // "active", "warning", "critical", "offline"
    seconds_since_last_heartbeat: Option<i64>,
    user_id: String,
}

#[derive(Serialize)]
pub struct CurfewDataResponse {
    start_time: String,
    end_time: String,
    remaining_minutes: i64,
    strict_mode: bool,
    nudge_message: Option<String>,
    user_id: String,
    device_id: String,
    timezone: String,
}

/// Handle heartbeat from child agent device
///
/// This endpoint:
/// 1. Validates the JWT token
/// 2. Updates device last_seen timestamp
/// 3. Checks current curfew status for the device
/// 4. Returns enforcement state
pub async fn handle_heartbeat(
    auth_engine: web::Data<AuthEngine>,
    curfew_database: web::Data<Arc<CurfewDatabase>>,
    req: web::Json<HeartbeatRequest>,
    http_req: HttpRequest,
) -> impl Responder {
    // Extract and validate JWT token
    let token = match http_req.headers().get("Authorization") {
        Some(auth_header) => {
            let auth_str = auth_header.to_str().unwrap_or("");
            if let Some(token) = auth_str.strip_prefix("Bearer ") {
                token.to_string()
            } else {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "error": "Invalid authorization header format"
                }));
            }
        }
        None => {
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Missing authorization header"
            }));
        }
    };

    // Validate JWT token
    let claims = match auth_engine.validate_token(&token).await {
        Ok(claims) => claims,
        Err(e) => {
            warn!("Heartbeat: Invalid JWT token: {}", e);
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Invalid or expired token"
            }));
        }
    };

    let user_id = claims.sub;
    let device_id = &req.device_id;
    let now = Utc::now();

    info!(
        "Heartbeat received from device {} (user {})",
        device_id, user_id
    );

    // Update device last_seen timestamp in database
    if let Err(e) = update_device_last_seen(&curfew_database, device_id, &now).await {
        warn!("Failed to update device last_seen for {}: {}", device_id, e);
        // Continue anyway - don't fail heartbeat if DB update fails
    }

    // Get curfew config for this device
    let curfew_config = match curfew_database.get_curfew_config_by_device(device_id).await {
        Ok(Some(config)) => {
            info!("Found curfew config for device {}", device_id);
            config
        }
        Ok(None) => {
            info!(
                "No curfew config for device {}, assuming no curfew",
                device_id
            );
            return HttpResponse::Ok().json(HeartbeatResponse {
                status: "ok".to_string(),
                timestamp: now,
                device_id: device_id.clone(),
                curfew_active: false,
                curfew_data: None,
                enforcement_level: "none".to_string(),
                next_heartbeat_in: 30,
            });
        }
        Err(e) => {
            error!(
                "Failed to get curfew config for device {}: {}",
                device_id, e
            );
            // Graceful degradation: return no curfew if database fails
            return HttpResponse::Ok().json(HeartbeatResponse {
                status: "degraded".to_string(),
                timestamp: now,
                device_id: device_id.clone(),
                curfew_active: false,
                curfew_data: None,
                enforcement_level: "none".to_string(),
                next_heartbeat_in: 30,
            });
        }
    };

    // Validate curfew status
    let engine = CurfewEngine::new();
    let curfew_status = engine.validate_curfew(&curfew_config, now);

    // Determine curfew active state and data
    let (curfew_active, curfew_data) = match curfew_status {
        CurfewStatus::Active {
            started_at: _,
            remaining_minutes,
        } => {
            let data = CurfewDataResponse {
                start_time: curfew_config.start_time.clone(),
                end_time: curfew_config.end_time.clone(),
                remaining_minutes: remaining_minutes as i64,
                strict_mode: curfew_config.strict_mode,
                nudge_message: curfew_config.nudge_message.clone(),
                user_id: curfew_config.user_id.clone(),
                device_id: device_id.clone(),
                timezone: curfew_config.timezone.clone(),
            };
            (true, Some(data))
        }
        CurfewStatus::Inactive { .. } => (false, None),
        CurfewStatus::Transitioning { .. } => {
            // During transition, we treat it as inactive but with data
            let data = CurfewDataResponse {
                start_time: curfew_config.start_time.clone(),
                end_time: curfew_config.end_time.clone(),
                remaining_minutes: 0,
                strict_mode: curfew_config.strict_mode,
                nudge_message: curfew_config.nudge_message.clone(),
                user_id: curfew_config.user_id.clone(),
                device_id: device_id.clone(),
                timezone: curfew_config.timezone.clone(),
            };
            (false, Some(data))
        }
    };

    // Determine enforcement level
    let enforcement_level = if curfew_active {
        if curfew_config.strict_mode {
            "strict".to_string()
        } else {
            "flexible".to_string()
        }
    } else {
        "none".to_string()
    };

    HttpResponse::Ok().json(HeartbeatResponse {
        status: "ok".to_string(),
        timestamp: now,
        device_id: device_id.clone(),
        curfew_active,
        curfew_data,
        enforcement_level,
        next_heartbeat_in: 30,
    })
}

/// Update device last_seen timestamp in database
async fn update_device_last_seen(
    curfew_database: &Arc<CurfewDatabase>,
    device_id: &str,
    now: &DateTime<Utc>,
) -> std::result::Result<(), sqlx::Error> {
    let query = r#"
        UPDATE devices_unified 
        SET last_seen_at = $1, updated_at = $1
        WHERE device_id = $2
    "#;

    sqlx::query(query)
        .bind(now)
        .bind(device_id)
        .execute(&curfew_database.pool)
        .await?;

    info!("Updated last_seen for device {} to {}", device_id, now);
    Ok(())
}

/// Handle heartbeat failure notification from Service Worker
pub async fn handle_heartbeat_failure(
    auth_engine: web::Data<AuthEngine>,
    curfew_database: web::Data<Arc<CurfewDatabase>>,
    req: web::Json<HeartbeatFailureRequest>,
    http_req: HttpRequest,
) -> impl Responder {
    // Extract and validate JWT token
    let token = match http_req.headers().get("Authorization") {
        Some(auth_header) => {
            let auth_str = auth_header.to_str().unwrap_or("");
            if let Some(token) = auth_str.strip_prefix("Bearer ") {
                token.to_string()
            } else {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "error": "Invalid authorization header format"
                }));
            }
        }
        None => {
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Missing authorization header"
            }));
        }
    };

    // Validate JWT token
    let claims = match auth_engine.validate_token(&token).await {
        Ok(claims) => claims,
        Err(e) => {
            warn!("Heartbeat failure: Invalid JWT token: {}", e);
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Invalid or expired token"
            }));
        }
    };

    let user_id = claims.sub;
    let device_id = &req.device_id;
    let failure_count = req.failure_count;
    let now = Utc::now();

    warn!(
        "Heartbeat failure notification from device {} (user {}): {} consecutive failures",
        device_id, user_id, failure_count
    );

    // Log the failure for parental notification
    // In a real implementation, this would trigger push notifications, emails, etc.
    // For now, we'll update the device status to indicate connectivity issues

    let query = r#"
        UPDATE devices_unified 
        SET 
            last_seen_at = COALESCE(
                (SELECT last_seen_at FROM devices_unified WHERE device_id = $1),
                NOW() - INTERVAL '5 minutes'
            ),
            connectivity_status = 'unstable',
            connectivity_failures = COALESCE(connectivity_failures, 0) + 1,
            updated_at = $2
        WHERE device_id = $1
    "#;

    if let Err(e) = sqlx::query(query)
        .bind(device_id)
        .bind(now)
        .execute(&curfew_database.pool)
        .await
    {
        error!(
            "Failed to update device connectivity status for {}: {}",
            device_id, e
        );
    }

    // If failure count is high, this could indicate the app was closed or SW was killed
    if failure_count >= 5 {
        error!(
            "CRITICAL: Device {} may have gone offline or app was closed. {} consecutive failures.",
            device_id, failure_count
        );

        // Trigger immediate parental notification via Node.js backend
        let notification_status = trigger_parental_notification(
            &curfew_database,
            &user_id,
            device_id,
            failure_count,
            &now,
        )
        .await;

        if let Err(e) = notification_status {
            error!("Failed to send parental notification: {}", e);
        }
    }

    HttpResponse::Ok().json(serde_json::json!({
        "status": "notified",
        "device_id": device_id,
        "failure_count": failure_count,
        "timestamp": now,
        "message": "Parent will be notified about connectivity issues"
    }))
}

/// Trigger parental notification via Node.js backend.
/// Resuelve email del padre y nombre real del dispositivo desde la DB —
/// si no existen, no fabrica datos: devuelve Err honesto.
async fn trigger_parental_notification(
    curfew_database: &Arc<CurfewDatabase>,
    user_id: &str,
    device_id: &str,
    failure_count: i32,
    timestamp: &DateTime<Utc>,
) -> Result<(), Box<dyn std::error::Error>> {
    // Get Node.js backend URL from environment
    let node_backend_url =
        std::env::var("NODE_BACKEND_URL").unwrap_or_else(|_| "http://localhost:3001".to_string());

    let internal_api_key = std::env::var("INTERNAL_API_KEY")
        .ok()
        .filter(|k| !k.is_empty())
        .ok_or("INTERNAL_API_KEY no configurada — notificación omitida")?;

    // Email real del padre desde public.profiles. Si no hay perfil,
    // no notificamos con datos inventados.
    let parent_email: Option<String> =
        sqlx::query_scalar("SELECT email FROM profiles WHERE id = $1::uuid LIMIT 1")
            .bind(user_id)
            .fetch_optional(&curfew_database.pool)
            .await
            .ok()
            .flatten();

    let parent_email = match parent_email {
        Some(e) if !e.is_empty() => e,
        _ => {
            warn!(
                "Sin email de perfil para user {} — notificación de conectividad omitida",
                user_id
            );
            return Err("parent email not found in profiles".into());
        }
    };

    let device_name: String =
        sqlx::query_scalar("SELECT device_name FROM devices_unified WHERE device_id = $1 LIMIT 1")
            .bind(device_id)
            .fetch_optional(&curfew_database.pool)
            .await
            .ok()
            .flatten()
            .unwrap_or_else(|| device_id.to_string());

    // Determine status based on failure count
    let status = if failure_count >= 10 {
        "offline"
    } else if failure_count >= 7 {
        "critical"
    } else {
        "warning"
    };

    let client = Client::new();
    let notification_url = format!("{}/api/notifications/connectivity-alert", node_backend_url);

    let payload = serde_json::json!({
        "parentUserId": user_id,
        "parentEmail": parent_email,
        "deviceName": device_name,
        "deviceId": device_id,
        "status": status,
        "lastSeen": timestamp.to_rfc3339()
    });

    let response = client
        .post(&notification_url)
        .header("Content-Type", "application/json")
        .header("X-API-Key", internal_api_key)
        .json(&payload)
        .send()
        .await;

    match response {
        Ok(resp) => {
            if resp.status().is_success() {
                info!(
                    "Parental notification sent successfully for device {}",
                    device_id
                );
                Ok(())
            } else {
                let status = resp.status();
                let error_text = resp
                    .text()
                    .await
                    .unwrap_or_else(|_| "Unknown error".to_string());
                error!(
                    "Parental notification failed with status {}: {}",
                    status, error_text
                );
                Err(format!("Notification failed: {} - {}", status, error_text).into())
            }
        }
        Err(e) => {
            error!("Failed to send parental notification request: {}", e);
            Err(e.into())
        }
    }
}

/// Get heartbeat status for all devices of a user
pub async fn get_device_heartbeat_status(
    auth_engine: web::Data<AuthEngine>,
    curfew_database: web::Data<Arc<CurfewDatabase>>,
    http_req: HttpRequest,
) -> impl Responder {
    // Extract and validate JWT token
    let token = match http_req.headers().get("Authorization") {
        Some(auth_header) => {
            let auth_str = auth_header.to_str().unwrap_or("");
            if let Some(token) = auth_str.strip_prefix("Bearer ") {
                token.to_string()
            } else {
                return HttpResponse::Unauthorized().json(serde_json::json!({
                    "error": "Invalid authorization header format"
                }));
            }
        }
        None => {
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Missing authorization header"
            }));
        }
    };

    // Validate JWT token
    let claims = match auth_engine.validate_token(&token).await {
        Ok(claims) => claims,
        Err(e) => {
            warn!("Heartbeat status: Invalid JWT token: {}", e);
            return HttpResponse::Unauthorized().json(serde_json::json!({
                "error": "Invalid or expired token"
            }));
        }
    };

    let user_id = claims.sub;
    let now = Utc::now();

    // Get all devices for this user
    let query = r#"
        SELECT device_id, device_name, last_seen_at, user_id
        FROM devices_unified
        WHERE user_id = $1
        ORDER BY last_seen_at DESC NULLS LAST
    "#;

    let devices = match sqlx::query(query)
        .bind(&user_id)
        .fetch_all(&curfew_database.pool)
        .await
    {
        Ok(devices) => devices,
        Err(e) => {
            error!("Failed to fetch devices for user {}: {}", user_id, e);
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "Failed to fetch devices"
            }));
        }
    };

    let device_statuses: Vec<DeviceHeartbeatStatus> = devices
        .iter()
        .map(|row| {
            let device_id: String = row
                .try_get("device_id")
                .unwrap_or_else(|_| "unknown".to_string());
            let device_name: String = row
                .try_get("device_name")
                .unwrap_or_else(|_| "Unknown Device".to_string());
            let last_seen: Option<DateTime<Utc>> = row.try_get("last_seen_at").ok();
            let user_id: String = row.try_get("user_id").unwrap_or_else(|_| user_id.clone());

            let (heartbeat_status, seconds_since_last_heartbeat) =
                if let Some(last_seen_time) = last_seen {
                    let seconds_since = (now - last_seen_time).num_seconds();

                    let status = if seconds_since < 60 {
                        "active".to_string()
                    } else if seconds_since < 180 {
                        // 3 minutes
                        "warning".to_string()
                    } else if seconds_since < 300 {
                        // 5 minutes
                        "critical".to_string()
                    } else {
                        "offline".to_string()
                    };

                    (status, Some(seconds_since))
                } else {
                    ("offline".to_string(), None)
                };

            DeviceHeartbeatStatus {
                device_id,
                device_name,
                last_seen,
                heartbeat_status,
                seconds_since_last_heartbeat,
                user_id,
            }
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "user_id": user_id,
        "timestamp": now,
        "devices": device_statuses
    }))
}

pub fn heartbeat_routes() -> actix_web::Scope {
    web::scope("/heartbeat")
        .route("", web::post().to(handle_heartbeat))
        .route("/status", web::get().to(get_device_heartbeat_status))
        .route("/failure", web::post().to(handle_heartbeat_failure))
}

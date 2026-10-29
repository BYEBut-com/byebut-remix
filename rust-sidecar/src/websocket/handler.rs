//! WebSocket message handler
//!
//! Processes incoming WebSocket messages and routes them to appropriate handlers

use super::protocol::{AgentCommandParameters, MessageType, WebSocketMessage};
use crate::agent_interface::AgentCommandProcessor;
use crate::modules::wellness_engine::{CurfewConfig, CurfewEngine, CurfewStatus};
use chrono::Utc;
use sqlx::PgPool;
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::{error, info, warn};

/// Dynamic WebSocket configuration loaded from environment variables.
///
/// All fields fall back to safe defaults so the service boots without explicit env config.
#[derive(Debug, Clone)]
pub struct WebSocketConfig {
    /// Maximum concurrent connections per user.
    /// Env: `WS_MAX_CONNECTIONS`, default `10`.
    pub max_connections: u32,
    /// Per-connection message rate limit (messages / second).
    /// Env: `WS_MESSAGE_RATE_LIMIT`, default `100`.
    pub message_rate_limit: u32,
    /// Whether the WebSocket endpoint accepts new connections.
    /// Env: `WS_ENABLED`, default `true`.
    pub enabled: bool,
    /// Interval between server-initiated pings in seconds.
    /// Env: `WS_PING_INTERVAL_SECS`, default `30`.
    pub ping_interval_secs: u64,
}

impl Default for WebSocketConfig {
    fn default() -> Self {
        Self {
            max_connections: 10,
            message_rate_limit: 100,
            enabled: true,
            ping_interval_secs: 30,
        }
    }
}

impl WebSocketConfig {
    /// Build config from environment variables, falling back to defaults for any missing var.
    pub fn from_env() -> Self {
        use std::env;
        Self {
            max_connections: env::var("WS_MAX_CONNECTIONS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(10),
            message_rate_limit: env::var("WS_MESSAGE_RATE_LIMIT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(100),
            enabled: env::var("WS_ENABLED")
                .map(|v| !matches!(v.to_lowercase().as_str(), "false" | "0" | "no"))
                .unwrap_or(true),
            ping_interval_secs: env::var("WS_PING_INTERVAL_SECS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(30),
        }
    }

    /// Build config from database for a specific user, falling back to env vars if not found.
    /// TODO [2026-10-10][devin]: Create websocket_config table in Supabase migrations
    pub async fn from_db_or_env(pool: &PgPool, user_id: &str) -> Self {
        // Try to fetch from database
        let query = r#"
            SELECT
                max_connections,
                message_rate_limit,
                enabled,
                ping_interval_secs
            FROM websocket_config
            WHERE user_id = $1
        "#;

        match sqlx::query_as::<_, (Option<i32>, Option<i32>, Option<bool>, Option<i64>)>(query)
            .bind(user_id)
            .fetch_optional(pool)
            .await
        {
            Ok(Some((max_conn, rate_limit, enabled, ping))) => {
                info!(
                    "[WebSocketConfig] Loaded config from database for user {}",
                    user_id
                );
                Self {
                    max_connections: max_conn.unwrap_or(10) as u32,
                    message_rate_limit: rate_limit.unwrap_or(100) as u32,
                    enabled: enabled.unwrap_or(true),
                    ping_interval_secs: ping.unwrap_or(30) as u64,
                }
            }
            Ok(None) => {
                info!(
                    "[WebSocketConfig] No config found in database for user {}, using env vars",
                    user_id
                );
                Self::from_env()
            }
            Err(e) => {
                warn!(
                    "[WebSocketConfig] Failed to load from database: {:?}, using env vars",
                    e
                );
                Self::from_env()
            }
        }
    }
}

/// Handle incoming WebSocket message
pub async fn handle_websocket_message(
    message: WebSocketMessage,
    client_id: &str,
    authenticated: &mut bool,
    user_id: &mut Option<String>,
    command_processor: Arc<Mutex<AgentCommandProcessor>>,
) -> WebSocketMessage {
    info!(
        "Handling WebSocket message from {}: {:?}",
        client_id, message.message_type
    );

    // Check authentication if required
    if message.message_type.requires_auth() && !*authenticated {
        return WebSocketMessage::error(
            "UNAUTHORIZED".to_string(),
            "Authentication required for this message type".to_string(),
            Some(client_id.to_string()),
        );
    }

    match message.message_type {
        // Agent commands
        MessageType::AgentCommand {
            command,
            parameters,
        } => {
            let params = parameters.unwrap_or_default();
            handle_agent_command(command, params, command_processor, client_id).await
        }

        // Chat messages
        MessageType::ChatMessage { role, content } => {
            handle_chat_message(role, content, command_processor, client_id).await
        }

        // Authentication
        MessageType::Auth { token } => handle_auth(token, authenticated, user_id, client_id),

        // Curfew-related
        MessageType::CurfewStatusRequest {
            user_id: req_user_id,
        } => handle_curfew_status_request(req_user_id, client_id),
        MessageType::CurfewConfigUpdate { config } => {
            handle_curfew_config_update(config, client_id)
        }

        // Habit-related
        MessageType::HabitCompletionRequest {
            habit_id,
            user_id: req_user_id,
        } => handle_habit_completion(habit_id, req_user_id, client_id),

        // XP-related
        MessageType::XpCalculationRequest {
            base_xp,
            multiplier,
            streak_bonus,
        } => handle_xp_calculation(base_xp, multiplier, streak_bonus, client_id),

        // CO2-related
        MessageType::Co2SavingsRequest {
            screen_time_hours,
            device_type,
        } => handle_co2_savings(screen_time_hours, device_type, client_id),

        // Heartbeat
        MessageType::Heartbeat => {
            WebSocketMessage::new(MessageType::HeartbeatAck, Some(client_id.to_string()))
        }

        // Unknown message type
        _ => {
            warn!("Unknown message type from {}", client_id);
            WebSocketMessage::error(
                "UNKNOWN_MESSAGE_TYPE".to_string(),
                "Unknown message type".to_string(),
                Some(client_id.to_string()),
            )
        }
    }
}

/// Handle authentication message
fn handle_auth(
    token: String,
    authenticated: &mut bool,
    user_id: &mut Option<String>,
    client_id: &str,
) -> WebSocketMessage {
    use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
    use serde::{Deserialize, Serialize};
    use std::env;

    #[derive(Debug, Serialize, Deserialize)]
    struct DeviceClaims {
        device_id: String,
        user_id: String,
        device_uuid: String,
        exp: usize,
        iat: usize,
        iss: String,
        aud: String,
    }

    // Get DEVICE_JWT_SECRET from environment
    let jwt_secret = match env::var("DEVICE_JWT_SECRET") {
        Ok(secret) => secret,
        Err(_) => {
            eprintln!("[WebSocket Auth] ERROR: DEVICE_JWT_SECRET not set");
            return WebSocketMessage::new(
                MessageType::AuthResponse {
                    success: false,
                    user_id: None,
                },
                Some(client_id.to_string()),
            );
        }
    };

    // Validate JWT token
    if token.is_empty() {
        return WebSocketMessage::new(
            MessageType::AuthResponse {
                success: false,
                user_id: None,
            },
            Some(client_id.to_string()),
        );
    }

    // Decode and verify JWT
    let mut validation = Validation::new(Algorithm::HS256);
    validation.set_issuer(&["byebut-api"]);
    validation.set_audience(&["device-agent"]);

    match decode::<DeviceClaims>(
        &token,
        &DecodingKey::from_secret(jwt_secret.as_bytes()),
        &validation,
    ) {
        Ok(token_data) => {
            let claims = token_data.claims;
            *authenticated = true;
            *user_id = Some(claims.user_id.clone());

            println!(
                "[WebSocket Auth] ✅ Device authenticated: device_id={}, user_id={}",
                claims.device_id, claims.user_id
            );

            WebSocketMessage::new(
                MessageType::AuthResponse {
                    success: true,
                    user_id: user_id.clone(),
                },
                Some(client_id.to_string()),
            )
        }
        Err(err) => {
            eprintln!("[WebSocket Auth] ❌ JWT validation failed: {:?}", err);
            *authenticated = false;
            *user_id = None;

            WebSocketMessage::new(
                MessageType::AuthResponse {
                    success: false,
                    user_id: None,
                },
                Some(client_id.to_string()),
            )
        }
    }
}

/// Handle curfew status request
fn handle_curfew_status_request(user_id: String, client_id: &str) -> WebSocketMessage {
    let engine = CurfewEngine::new();

    // WebSocket runtime config — read once from env on each request.
    // max_connections and message_rate_limit are available via WebSocketConfig::from_env()
    // for callers that need to enforce per-session limits before dispatching here.
    let _ws_config = WebSocketConfig::from_env();

    let config = CurfewConfig {
        id: "test-curfew".to_string(),
        user_id: user_id.clone(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        timezone: "UTC".to_string(),
        enabled: true,
        strict_mode: true,
        nudge_message: Some("Time to rest!".to_string()),
        created_at: Utc::now(),
        updated_at: Utc::now(),
    };

    let status = engine.validate_curfew(&config, Utc::now());
    let status_data = match status {
        CurfewStatus::Active {
            started_at,
            remaining_minutes,
        } => super::protocol::CurfewStatusData {
            is_active: true,
            started_at: Some(started_at),
            remaining_minutes,
            next_start: None,
            minutes_until_start: 0,
        },
        CurfewStatus::Inactive {
            next_start,
            minutes_until_start,
        } => super::protocol::CurfewStatusData {
            is_active: false,
            started_at: None,
            remaining_minutes: 0,
            next_start: Some(next_start),
            minutes_until_start,
        },
        CurfewStatus::Transitioning { .. } => super::protocol::CurfewStatusData {
            is_active: false,
            started_at: None,
            remaining_minutes: 0,
            next_start: None,
            minutes_until_start: 0,
        },
    };

    WebSocketMessage::new(
        MessageType::CurfewStatusUpdate {
            user_id,
            status: status_data,
        },
        Some(client_id.to_string()),
    )
}

/// Handle curfew config update
fn handle_curfew_config_update(
    config: super::protocol::CurfewConfigData,
    client_id: &str,
) -> WebSocketMessage {
    // NOTE: Config persistence requires database integration
    // For MVP, curfew config is handled through the REST API (/api/curfew/config)
    // WebSocket updates are acknowledged but persisted via REST endpoints
    //
    // Implementation tracked in: https://github.com/byebut-latam/byebut-remix/issues/XXX
    info!("Updating curfew config for user: {}", config.user_id);

    // For now, just acknowledge the update
    WebSocketMessage::new(MessageType::HeartbeatAck, Some(client_id.to_string()))
}

/// Handle habit completion request
fn handle_habit_completion(habit_id: String, user_id: String, client_id: &str) -> WebSocketMessage {
    // NOTE: Habit tracking requires gamification system integration
    // For MVP, habit completion is tracked through the REST API (/api/habits/complete)
    // WebSocket updates are acknowledged but persisted via REST endpoints
    //
    // Implementation tracked in: https://github.com/byebut-latam/byebut-remix/issues/XXX
    info!("Habit completion: {} for user {}", habit_id, user_id);

    WebSocketMessage::new(
        MessageType::HabitCompletionResponse {
            success: true,
            xp_earned: 30,
        },
        Some(client_id.to_string()),
    )
}

/// Handle XP calculation request
fn handle_xp_calculation(
    base_xp: u32,
    multiplier: f64,
    streak_bonus: u32,
    client_id: &str,
) -> WebSocketMessage {
    use crate::modules::xp_calculator::{XpCalculationParams, XpCalculator};

    let calculator = XpCalculator::new();
    let params = XpCalculationParams {
        base_xp,
        multiplier,
        streak_bonus,
        difficulty_modifier: 0.0,
        time_of_day_modifier: 0.0,
    };

    match calculator.calculate_xp(&params, 0) {
        Ok(result) => WebSocketMessage::new(
            MessageType::XpCalculationResponse {
                total_xp: result.total_xp,
                level_progression: super::protocol::LevelProgressionData {
                    current_level: result.level_progression.current_level,
                    current_xp: result.level_progression.current_xp,
                    xp_to_next_level: result.level_progression.xp_to_next_level,
                    percentage_complete: result.level_progression.percentage_complete,
                },
            },
            Some(client_id.to_string()),
        ),
        Err(e) => {
            error!("Failed to calculate XP: {}", e);
            WebSocketMessage::error(
                "XP_CALCULATION_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            )
        }
    }
}

/// Handle CO2 savings request
fn handle_co2_savings(
    screen_time_hours: f64,
    device_type: String,
    client_id: &str,
) -> WebSocketMessage {
    use crate::modules::co2_tracker::{Co2CalculationParams, Co2Tracker, DeviceType};

    let tracker = Co2Tracker::new();
    let device = match device_type.as_str() {
        "smartphone" => DeviceType::Smartphone,
        "tablet" => DeviceType::Tablet,
        "laptop" => DeviceType::Laptop,
        "desktop" => DeviceType::Desktop,
        _ => DeviceType::Smartphone, // Default
    };

    let params = Co2CalculationParams {
        screen_time_hours,
        device_type: device,
        energy_efficiency: 0.005,
        carbon_intensity: 0.5,
    };

    match tracker.calculate_savings(&params) {
        Ok(savings) => WebSocketMessage::new(
            MessageType::Com2SavingsResponse {
                avoided_kg: savings.avoided_kg,
                equivalent_trees: savings.equivalent_trees_planted,
            },
            Some(client_id.to_string()),
        ),
        Err(e) => {
            error!("Failed to calculate CO2 savings: {}", e);
            WebSocketMessage::error(
                "CO2_CALCULATION_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            )
        }
    }
}

/// Handle agent command via WebSocket
async fn handle_agent_command(
    command: String,
    parameters: AgentCommandParameters,
    command_processor: Arc<Mutex<AgentCommandProcessor>>,
    client_id: &str,
) -> WebSocketMessage {
    let mut processor = command_processor.lock().await;

    // Build command string for parsing
    let command_str = format!("{} {:?}", command, parameters);

    // Parse and process command
    let parsed_command = match processor.parse_command(&command_str) {
        Ok(cmd) => cmd,
        Err(e) => {
            error!("Failed to parse agent command: {}", e);
            return WebSocketMessage::error(
                "COMMAND_PARSE_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            );
        }
    };

    match processor.process_command(parsed_command).await {
        Ok(response) => WebSocketMessage::new(
            MessageType::AgentResponse {
                success: response.success,
                message: response.message,
                data: response.data,
                confidence: response.confidence,
                requires_approval: false,
                auto_executed: response.auto_executed,
            },
            Some(client_id.to_string()),
        ),
        Err(e) => {
            error!("Failed to process agent command: {}", e);
            WebSocketMessage::error(
                "COMMAND_PROCESSING_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            )
        }
    }
}

/// Handle chat message via WebSocket
async fn handle_chat_message(
    _role: String,
    content: String,
    command_processor: Arc<Mutex<AgentCommandProcessor>>,
    client_id: &str,
) -> WebSocketMessage {
    let mut processor = command_processor.lock().await;

    // Build command string for chat
    let command_str = format!("chat {}", content);

    // Parse and process as chat command
    let parsed_command = match processor.parse_command(&command_str) {
        Ok(cmd) => cmd,
        Err(e) => {
            error!("Failed to parse chat message: {}", e);
            return WebSocketMessage::error(
                "CHAT_PARSE_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            );
        }
    };

    match processor.process_command(parsed_command).await {
        Ok(response) => WebSocketMessage::new(
            MessageType::ChatMessage {
                role: "agent".to_string(),
                content: response.message,
            },
            Some(client_id.to_string()),
        ),
        Err(e) => {
            error!("Failed to process chat message: {}", e);
            WebSocketMessage::error(
                "CHAT_PROCESSING_ERROR".to_string(),
                e.to_string(),
                Some(client_id.to_string()),
            )
        }
    }
}

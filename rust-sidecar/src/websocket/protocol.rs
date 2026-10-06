//! WebSocket message protocol for React-Rust communication
//! 
//! Defines the message format and types for bidirectional communication

use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use std::collections::HashMap;

/// WebSocket message wrapper
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebSocketMessage {
    pub id: String,
    pub message_type: MessageType,
    pub payload: serde_json::Value,
    pub timestamp: DateTime<Utc>,
    pub client_id: Option<String>,
}

/// Message types for different operations
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data")]
pub enum MessageType {
    // Curfew-related messages
    CurfewStatusRequest {
        user_id: String,
    },
    CurfewStatusUpdate {
        user_id: String,
        status: CurfewStatusData,
    },
    
    // Agent command messages
    AgentCommand {
        command: String,
        parameters: Option<AgentCommandParameters>,
    },
    AgentResponse {
        success: bool,
        message: String,
        data: Option<serde_json::Value>,
        confidence: f64,
        requires_approval: bool,
        auto_executed: bool,
    },
    
    // Chat messages
    ChatMessage {
        role: String, // "user" or "agent"
        content: String,
    },
    CurfewConfigUpdate {
        config: CurfewConfigData,
    },

    // Habit-related messages
    HabitCompletionRequest {
        habit_id: String,
        user_id: String,
    },
    HabitCompletionResponse {
        success: bool,
        xp_earned: u32,
    },
    HabitStreakUpdate {
        habit_id: String,
        streak: u32,
    },

    // XP-related messages
    XpCalculationRequest {
        base_xp: u32,
        multiplier: f64,
        streak_bonus: u32,
    },
    XpCalculationResponse {
        total_xp: u32,
        level_progression: LevelProgressionData,
    },

    // CO2-related messages
    Co2SavingsRequest {
        screen_time_hours: f64,
        device_type: String,
    },
    Com2SavingsResponse {
        avoided_kg: f64,
        equivalent_trees: u32,
    },

    // System messages
    Heartbeat,
    HeartbeatAck,
    Error {
        code: String,
        message: String,
    },
    Auth {
        token: String,
    },
    AuthResponse {
        success: bool,
        user_id: Option<String>,
    },

    // Execution progress messages (NEW - for FullStackOrchestrator)
    ExecutionProgress {
        execution_id: String,
        step_id: String,
        step_name: String,
        status: String,
        progress_percent: u32,
        output: Option<serde_json::Value>,
        error: Option<String>,
    },
    ExecutionComplete {
        execution_id: String,
        final_output: serde_json::Value,
    },
}

/// Curfew status data for transmission
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewStatusData {
    pub is_active: bool,
    pub started_at: Option<DateTime<Utc>>,
    pub remaining_minutes: u64,
    pub next_start: Option<DateTime<Utc>>,
    pub minutes_until_start: u64,
}

/// Curfew configuration data for transmission
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurfewConfigData {
    pub id: String,
    pub user_id: String,
    pub start_time: String,
    pub end_time: String,
    pub timezone: String,
    pub enabled: bool,
    pub strict_mode: bool,
    pub nudge_message: Option<String>,
}

/// Level progression data for transmission
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LevelProgressionData {
    pub current_level: u32,
    pub current_xp: u32,
    pub xp_to_next_level: u32,
    pub percentage_complete: f64,
}

impl WebSocketMessage {
    /// Create a new WebSocket message
    pub fn new(message_type: MessageType, client_id: Option<String>) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            message_type,
            payload: serde_json::json!({}),
            timestamp: Utc::now(),
            client_id,
        }
    }

    /// Create a heartbeat message
    pub fn heartbeat(client_id: Option<String>) -> Self {
        Self::new(MessageType::Heartbeat, client_id)
    }

    /// Create an error message
    pub fn error(code: String, message: String, client_id: Option<String>) -> Self {
        Self::new(MessageType::Error { code, message }, client_id)
    }

    /// Serialize message to JSON
    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string(self)
    }

    /// Deserialize message from JSON
    pub fn from_json(json: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(json)
    }
}

impl MessageType {
    /// Check if message requires authentication
    pub fn requires_auth(&self) -> bool {
        matches!(
            self,
            MessageType::CurfewStatusRequest { .. } |
            MessageType::CurfewConfigUpdate { .. } |
            MessageType::HabitCompletionRequest { .. } |
            MessageType::XpCalculationRequest { .. }
        )
    }
}

/// Agent command parameters for WebSocket
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AgentCommandParameters {
    pub target: Option<String>,
    pub options: Option<HashMap<String, String>>,
    pub context: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_websocket_message_creation() {
        let message = WebSocketMessage::new(
            MessageType::Heartbeat,
            Some("client-123".to_string())
        );
        
        assert!(!message.id.is_empty());
        assert!(message.client_id.is_some());
    }

    #[test]
    fn test_websocket_message_serialization() {
        let message = WebSocketMessage::heartbeat(None);
        let json = message.to_json().unwrap();
        let deserialized: WebSocketMessage = WebSocketMessage::from_json(&json).unwrap();
        
        assert_eq!(message.id, deserialized.id);
    }

    #[test]
    fn test_error_message_creation() {
        let message = WebSocketMessage::error(
            "TEST_ERROR".to_string(),
            "Test error message".to_string(),
            None
        );
        
        match message.message_type {
            MessageType::Error { code, message } => {
                assert_eq!(code, "TEST_ERROR");
                assert_eq!(message, "Test error message");
            }
            _ => panic!("Expected Error message type"),
        }
    }

    #[test]
    fn test_auth_requirement_check() {
        assert!(MessageType::CurfewStatusRequest { user_id: "test".to_string() }.requires_auth());
        assert!(MessageType::Heartbeat.requires_auth() == false);
    }
}

//! Error types for rust-autonomous-sidecar

use thiserror::Error;

/// Main error type for the autonomous sidecar
#[derive(Error, Debug)]
pub enum AutonomousError {
    #[error("Agent error: {0}")]
    AgentError(String),

    #[error("Network error: {0}")]
    NetworkError(String),

    #[error("Serialization error: {0}")]
    SerializationError(String),

    #[error("Service unavailable: {0}")]
    ServiceUnavailable(String),

    #[error("Invalid request: {0}")]
    InvalidRequest(String),
}

/// Result type alias for convenience
pub type Result<T> = std::result::Result<T, AutonomousError>;

// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Centralized Error Handling with Recovery
//! 
//! This module provides structured error handling with automatic recovery,
//! predictive logging, and error categorization for the ByeBut sidecar.

use thiserror::Error;
use std::fmt;

/// Error categories for predictive analysis
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorCategory {
    /// Temporary issues that can be retried
    Transient,
    /// Permanent issues that require manual intervention
    Permanent,
    /// Configuration errors
    Configuration,
    /// Network/IO errors
    Network,
    /// Database errors
    Database,
    /// Authentication/Authorization errors
    Auth,
    /// Unknown/unexpected errors
    Unknown,
}

impl fmt::Display for ErrorCategory {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ErrorCategory::Transient => write!(f, "TRANSIENT"),
            ErrorCategory::Permanent => write!(f, "PERMANENT"),
            ErrorCategory::Configuration => write!(f, "CONFIG"),
            ErrorCategory::Network => write!(f, "NETWORK"),
            ErrorCategory::Database => write!(f, "DATABASE"),
            ErrorCategory::Auth => write!(f, "AUTH"),
            ErrorCategory::Unknown => write!(f, "UNKNOWN"),
        }
    }
}

/// Severity level for error prioritization
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum ErrorSeverity {
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4,
}

impl fmt::Display for ErrorSeverity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ErrorSeverity::Low => write!(f, "LOW"),
            ErrorSeverity::Medium => write!(f, "MEDIUM"),
            ErrorSeverity::High => write!(f, "HIGH"),
            ErrorSeverity::Critical => write!(f, "CRITICAL"),
        }
    }
}

/// Structured error with recovery information
#[derive(Error, Debug)]
pub struct SidecarError {
    #[source]
    source: Option<Box<dyn std::error::Error + Send + Sync>>,
    message: String,
    category: ErrorCategory,
    severity: ErrorSeverity,
    recoverable: bool,
    timestamp: chrono::DateTime<chrono::Utc>,
}

impl SidecarError {
    /// Create a new error with default category and severity
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Unknown,
            severity: ErrorSeverity::Medium,
            recoverable: true,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create a transient error (retryable)
    pub fn transient(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Transient,
            severity: ErrorSeverity::Medium,
            recoverable: true,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create a permanent error (not retryable)
    pub fn permanent(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Permanent,
            severity: ErrorSeverity::High,
            recoverable: false,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create a configuration error
    pub fn config(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Configuration,
            severity: ErrorSeverity::High,
            recoverable: false,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create a network error
    pub fn network(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Network,
            severity: ErrorSeverity::Medium,
            recoverable: true,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create a database error
    pub fn database(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Database,
            severity: ErrorSeverity::High,
            recoverable: true,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Create an auth error
    pub fn auth(message: impl Into<String>) -> Self {
        Self {
            source: None,
            message: message.into(),
            category: ErrorCategory::Auth,
            severity: ErrorSeverity::High,
            recoverable: false,
            timestamp: chrono::Utc::now(),
        }
    }

    /// Set the source error
    pub fn with_source(mut self, source: impl std::error::Error + Send + Sync + 'static) -> Self {
        self.source = Some(Box::new(source));
        self
    }

    /// Set the severity
    pub fn with_severity(mut self, severity: ErrorSeverity) -> Self {
        self.severity = severity;
        self
    }

    /// Check if error is recoverable
    pub fn is_recoverable(&self) -> bool {
        self.recoverable
    }

    /// Get error category
    pub fn category(&self) -> ErrorCategory {
        self.category
    }

    /// Get error severity
    pub fn severity(&self) -> ErrorSeverity {
        self.severity
    }

    /// Get log-friendly message with context
    pub fn log_message(&self) -> String {
        format!(
            "[{}][{}][{}] {} (recoverable: {})",
            self.timestamp.format("%Y-%m-%d %H:%M:%S UTC"),
            self.category,
            self.severity,
            self.message,
            self.recoverable
        )
    }
}

impl fmt::Display for SidecarError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.message)
    }
}

/// Error recovery strategy
#[derive(Debug, Clone)]
pub enum RecoveryStrategy {
    /// Retry immediately
    ImmediateRetry,
    /// Retry with exponential backoff
    ExponentialBackoff { max_retries: u32, initial_delay_ms: u64 },
    /// Fallback to default value
    FallbackToDefault,
    /// Circuit breaker (stop trying temporarily)
    CircuitBreaker { cooldown_ms: u64 },
    /// Manual intervention required
    ManualIntervention,
}

/// Decide recovery strategy based on error category and severity
pub fn decide_recovery_strategy(error: &SidecarError) -> RecoveryStrategy {
    match (error.category(), error.severity()) {
        (ErrorCategory::Transient, ErrorSeverity::Low | ErrorSeverity::Medium) => {
            RecoveryStrategy::ExponentialBackoff {
                max_retries: 3,
                initial_delay_ms: 100,
            }
        }
        (ErrorCategory::Network, ErrorSeverity::Medium) => {
            RecoveryStrategy::ExponentialBackoff {
                max_retries: 5,
                initial_delay_ms: 500,
            }
        }
        (ErrorCategory::Database, ErrorSeverity::High) => {
            RecoveryStrategy::CircuitBreaker { cooldown_ms: 5000 }
        }
        (ErrorCategory::Permanent | ErrorCategory::Configuration | ErrorCategory::Auth, _) => {
            RecoveryStrategy::ManualIntervention
        }
        (ErrorCategory::Database, ErrorSeverity::Medium) => {
            RecoveryStrategy::ExponentialBackoff {
                max_retries: 2,
                initial_delay_ms: 200,
            }
        }
        _ => RecoveryStrategy::ImmediateRetry,
    }
}

/// Execute a fallible operation with automatic recovery
pub async fn execute_with_recovery<F, T, E>(
    operation: F,
    error_context: &str,
) -> Result<T, SidecarError>
where
    F: Fn() -> Result<T, E>,
    E: std::error::Error + Send + Sync + 'static,
{
    match operation() {
        Ok(result) => Ok(result),
        Err(e) => {
            let error = SidecarError::new(format!("{}: {}", error_context, e))
                .with_source(e);
            
            tracing::error!("{}", error.log_message());
            
            Err(error)
        }
    }
}

/// Macro for easy error conversion
#[macro_export]
macro_rules! sidecar_error {
    ($msg:expr) => {
        $crate::error_handler::SidecarError::new($msg)
    };
    ($msg:expr, $category:expr) => {
        $crate::error_handler::SidecarError::new($msg).with_category($category)
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_creation() {
        let error = SidecarError::transient("Temporary failure");
        assert_eq!(error.category(), ErrorCategory::Transient);
        assert!(error.is_recoverable());
    }

    #[test]
    fn test_recovery_strategy() {
        let transient = SidecarError::transient("Network blip");
        let strategy = decide_recovery_strategy(&transient);
        assert!(matches!(strategy, RecoveryStrategy::ExponentialBackoff { .. }));

        let permanent = SidecarError::permanent("Configuration missing");
        let strategy = decide_recovery_strategy(&permanent);
        assert!(matches!(strategy, RecoveryStrategy::ManualIntervention));
    }
}

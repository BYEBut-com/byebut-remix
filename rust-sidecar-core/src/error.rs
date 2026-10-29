// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Error types for ByeBut sidecar core
//!
//! Enhanced centralized error handling with error codes, context, and recovery suggestions

use std::time::{SystemTime, UNIX_EPOCH};
use thiserror::Error;

/// Error codes for standardized error handling
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorCode {
    Database = 1000,
    Serialization = 2000,
    Io = 3000,
    Validation = 4000,
    CurfewEngine = 5000,
    HabitTracker = 6000,
    XpCalculator = 7000,
    Co2Tracker = 8000,
    PolicyValidator = 9000,
    Authentication = 10000,
    Authorization = 11000,
    RateLimit = 12000,
    ServiceUnavailable = 13000,
    Internal = 14000,
    Network = 15000,
    Configuration = 16000,
    Dependency = 17000,
}

/// Error severity levels
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorSeverity {
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4,
}

/// Enhanced error context with metadata
#[derive(Debug, Clone)]
pub struct ErrorContext {
    pub timestamp: u64,
    pub error_code: ErrorCode,
    pub severity: ErrorSeverity,
    pub retryable: bool,
    pub suggestion: Option<String>,
    pub context: std::collections::HashMap<String, String>,
}

impl ErrorContext {
    pub fn new(error_code: ErrorCode, severity: ErrorSeverity) -> Self {
        Self {
            timestamp: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
            error_code,
            severity,
            retryable: true,
            suggestion: None,
            context: std::collections::HashMap::new(),
        }
    }

    pub fn with_suggestion(mut self, suggestion: impl Into<String>) -> Self {
        self.suggestion = Some(suggestion.into());
        self
    }

    pub fn with_context(mut self, key: impl Into<String>, value: impl Into<String>) -> Self {
        self.context.insert(key.into(), value.into());
        self
    }

    pub fn not_retryable(mut self) -> Self {
        self.retryable = false;
        self
    }
}

/// Main error type for the sidecar with enhanced context
#[derive(Error, Debug)]
pub enum SidecarError {
    #[error("Database error: {0}")]
    Database(sqlx::Error),

    #[error("Serialization error: {0}")]
    Serialization(serde_json::Error),

    #[error("IO error: {0}")]
    Io(std::io::Error),

    #[error("Validation error: {message}")]
    Validation {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Curfew engine error: {message}")]
    CurfewEngine {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Habit tracker error: {message}")]
    HabitTracker {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Lock error: {0}")]
    LockError(String),

    #[error("XP calculator error: {message}")]
    XpCalculator {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("CO2 tracker error: {message}")]
    Co2Tracker {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Policy validator error: {message}")]
    PolicyValidator {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Authentication error: {message}")]
    Authentication {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Authorization error: {message}")]
    Authorization {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Rate limit exceeded")]
    RateLimitExceeded(Option<ErrorContext>),

    #[error("Other error: {0}")]
    Other(String),

    #[error("Service unavailable: {message}")]
    ServiceUnavailable {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Internal server error: {message}")]
    Internal {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Network error: {message}")]
    Network {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Configuration error: {message}")]
    Configuration {
        message: String,
        context: Option<ErrorContext>,
    },

    #[error("Dependency error: {message}")]
    Dependency {
        message: String,
        context: Option<ErrorContext>,
    },
}

/// Result type alias for convenience
pub type Result<T> = std::result::Result<T, SidecarError>;

impl SidecarError {
    /// Get error code
    pub fn error_code(&self) -> ErrorCode {
        match self {
            SidecarError::Database(_) => ErrorCode::Database,
            SidecarError::Serialization(_) => ErrorCode::Serialization,
            SidecarError::Io(_) => ErrorCode::Io,
            SidecarError::Validation { .. } => ErrorCode::Validation,
            SidecarError::CurfewEngine { .. } => ErrorCode::CurfewEngine,
            SidecarError::HabitTracker { .. } => ErrorCode::HabitTracker,
            SidecarError::XpCalculator { .. } => ErrorCode::XpCalculator,
            SidecarError::Co2Tracker { .. } => ErrorCode::Co2Tracker,
            SidecarError::PolicyValidator { .. } => ErrorCode::PolicyValidator,
            SidecarError::Authentication { .. } => ErrorCode::Authentication,
            SidecarError::Authorization { .. } => ErrorCode::Authorization,
            SidecarError::RateLimitExceeded(_) => ErrorCode::RateLimit,
            SidecarError::ServiceUnavailable { .. } => ErrorCode::ServiceUnavailable,
            SidecarError::Internal { .. } => ErrorCode::Internal,
            SidecarError::Network { .. } => ErrorCode::Network,
            SidecarError::Configuration { .. } => ErrorCode::Configuration,
            SidecarError::Dependency { .. } => ErrorCode::Dependency,
            SidecarError::LockError(_) => ErrorCode::Internal,
            SidecarError::Other(_) => ErrorCode::Internal,
        }
    }

    /// Get error context if available
    pub fn context(&self) -> Option<&ErrorContext> {
        match self {
            SidecarError::Database(_) => None,
            SidecarError::Serialization(_) => None,
            SidecarError::Io(_) => None,
            SidecarError::Validation { context, .. } => context.as_ref(),
            SidecarError::CurfewEngine { context, .. } => context.as_ref(),
            SidecarError::HabitTracker { context, .. } => context.as_ref(),
            SidecarError::XpCalculator { context, .. } => context.as_ref(),
            SidecarError::Co2Tracker { context, .. } => context.as_ref(),
            SidecarError::PolicyValidator { context, .. } => context.as_ref(),
            SidecarError::Authentication { context, .. } => context.as_ref(),
            SidecarError::Authorization { context, .. } => context.as_ref(),
            SidecarError::RateLimitExceeded(ctx) => ctx.as_ref(),
            SidecarError::ServiceUnavailable { context, .. } => context.as_ref(),
            SidecarError::Internal { context, .. } => context.as_ref(),
            SidecarError::Network { context, .. } => context.as_ref(),
            SidecarError::Configuration { context, .. } => context.as_ref(),
            SidecarError::Dependency { context, .. } => context.as_ref(),
            SidecarError::LockError(_) => None,
            SidecarError::Other(_) => None,
        }
    }

    /// Check if error is retryable
    pub fn is_retryable(&self) -> bool {
        self.context().map(|ctx| ctx.retryable).unwrap_or(true)
    }

    /// Get error severity
    pub fn severity(&self) -> ErrorSeverity {
        self.context()
            .map(|ctx| ctx.severity)
            .unwrap_or(ErrorSeverity::Medium)
    }

    /// Create a validation error with context
    pub fn validation(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::Validation, ErrorSeverity::Medium)
            .with_suggestion("Check input format and constraints");
        Self::Validation {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create a curfew engine error with context
    pub fn curfew_engine(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::CurfewEngine, ErrorSeverity::High)
            .with_suggestion("Check curfew rules and time configurations");
        Self::CurfewEngine {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create a habit tracker error with context
    pub fn habit_tracker(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::HabitTracker, ErrorSeverity::Medium)
            .with_suggestion("Verify habit definitions and tracking data");
        Self::HabitTracker {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create an internal error with context
    pub fn internal(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::Internal, ErrorSeverity::Critical)
            .with_suggestion("Contact support if persists")
            .not_retryable();
        Self::Internal {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create a network error with context
    pub fn network(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::Network, ErrorSeverity::High)
            .with_suggestion("Check network connectivity and retry");
        Self::Network {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create a rate limit error
    pub fn rate_limit(_msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::RateLimit, ErrorSeverity::Medium)
            .with_suggestion("Wait before retrying or implement exponential backoff");
        Self::RateLimitExceeded(Some(context))
    }

    /// Create a configuration error
    pub fn configuration(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::Configuration, ErrorSeverity::High)
            .with_suggestion("Check environment variables and config files")
            .not_retryable();
        Self::Configuration {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Create a dependency error
    pub fn dependency(msg: impl Into<String>) -> Self {
        let context = ErrorContext::new(ErrorCode::Dependency, ErrorSeverity::Critical)
            .with_suggestion("Ensure all required services are available")
            .not_retryable();
        Self::Dependency {
            message: msg.into(),
            context: Some(context),
        }
    }

    /// Add context to existing error
    pub fn with_context(mut self, key: impl Into<String>, value: impl Into<String>) -> Self {
        if let Some(ctx) = self.get_context_mut() {
            ctx.context.insert(key.into(), value.into());
        }
        self
    }

    fn get_context_mut(&mut self) -> Option<&mut ErrorContext> {
        match self {
            SidecarError::Database(_) => None,
            SidecarError::Serialization(_) => None,
            SidecarError::Io(_) => None,
            SidecarError::Validation { context, .. } => context.as_mut(),
            SidecarError::CurfewEngine { context, .. } => context.as_mut(),
            SidecarError::HabitTracker { context, .. } => context.as_mut(),
            SidecarError::XpCalculator { context, .. } => context.as_mut(),
            SidecarError::Co2Tracker { context, .. } => context.as_mut(),
            SidecarError::PolicyValidator { context, .. } => context.as_mut(),
            SidecarError::Authentication { context, .. } => context.as_mut(),
            SidecarError::Authorization { context, .. } => context.as_mut(),
            SidecarError::RateLimitExceeded(ctx) => ctx.as_mut(),
            SidecarError::ServiceUnavailable { context, .. } => context.as_mut(),
            SidecarError::Internal { context, .. } => context.as_mut(),
            SidecarError::Network { context, .. } => context.as_mut(),
            SidecarError::Configuration { context, .. } => context.as_mut(),
            SidecarError::Dependency { context, .. } => context.as_mut(),
            SidecarError::LockError(_) => None,
            SidecarError::Other(_) => None,
        }
    }
}

// Manual From implementations
impl From<sqlx::Error> for SidecarError {
    fn from(err: sqlx::Error) -> Self {
        SidecarError::Database(err)
    }
}

impl From<serde_json::Error> for SidecarError {
    fn from(err: serde_json::Error) -> Self {
        SidecarError::Serialization(err)
    }
}

impl From<std::io::Error> for SidecarError {
    fn from(err: std::io::Error) -> Self {
        SidecarError::Io(err)
    }
}

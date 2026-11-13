//! Configuration traits for shared configuration behavior
//!
//! This module provides traits for common configuration patterns across modules.
//! Only common semantics are shared - module-specific fields remain in individual structs.

use std::time::Duration;

/// Common API configuration behavior
///
/// This trait provides common API configuration methods for modules that
/// interact with external APIs. Implementations should provide:
/// - API key access
/// - Enabled/disabled state
/// - Timeout configuration
/// - Retry configuration
pub trait ApiConfig {
    /// Get the API key (if configured)
    fn api_key(&self) -> Option<&str>;

    /// Check if this API integration is enabled
    fn enabled(&self) -> bool;

    /// Get the timeout duration
    fn timeout(&self) -> Duration;

    /// Get the maximum number of retries
    fn max_retries(&self) -> u32;
}

/// Helper trait for loading configuration from environment variables
pub trait EnvLoadable: Sized {
    /// Load configuration from environment variables
    fn from_env() -> Option<Self>;
}

/// Common timeout configuration
pub trait TimeoutConfig {
    /// Get the timeout in seconds
    fn timeout_seconds(&self) -> u64;

    /// Get the timeout as Duration
    fn timeout_duration(&self) -> Duration {
        Duration::from_secs(self.timeout_seconds())
    }
}

/// Common retry configuration
pub trait RetryConfig {
    /// Get the maximum number of retries
    fn max_retries(&self) -> u32;

    /// Check if retries are enabled
    fn retries_enabled(&self) -> bool {
        self.max_retries() > 0
    }
}

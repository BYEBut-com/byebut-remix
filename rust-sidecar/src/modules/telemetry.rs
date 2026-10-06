//! Telemetry Module - Distributed Tracing Infrastructure
//!
//! Este módulo proporciona instrumentación para distributed tracing
//! usando tracing estándar con preparación para OpenTelemetry future integration.
//!
//! Features:
//! - Tracing de operaciones críticas (crypto, rule engine, prediction)
//! - Spans jerárquicos para seguimiento de llamadas
//! - Structured logging con context
//! - Preparado para migración a OpenTelemetry
//!
//! OpenTelemetry Integration (Future):
//! - Agregar dependencias: opentelemetry, opentelemetry-jaeger, tracing-opentelemetry
//! - Configurar Jaeger endpoint via env var JAEGER_ENDPOINT
//! - Implementar sampling rate configurable
//! - Context propagation entre servicios

use tracing::{info, warn, instrument};

/// Configuración de Telemetry
#[derive(Debug, Clone)]
pub struct TelemetryConfig {
    /// Nombre del servicio (ej: "rust-sidecar")
    pub service_name: String,
    /// Versión del servicio
    pub service_version: String,
    /// Nivel de logging (default: INFO)
    pub log_level: String,
}

impl Default for TelemetryConfig {
    fn default() -> Self {
        Self {
            service_name: "rust-sidecar".to_string(),
            service_version: env!("CARGO_PKG_VERSION").to_string(),
            log_level: std::env::var("LOG_LEVEL").unwrap_or_else(|_| "info".to_string()),
        }
    }
}

/// Inicializar telemetry con tracing estándar
pub fn init_telemetry(config: TelemetryConfig) {
    let log_level = match config.log_level.to_lowercase().as_str() {
        "trace" => tracing::Level::TRACE,
        "debug" => tracing::Level::DEBUG,
        "info" => tracing::Level::INFO,
        "warn" => tracing::Level::WARN,
        "error" => tracing::Level::ERROR,
        _ => tracing::Level::INFO,
    };

    tracing_subscriber::fmt()
        .with_max_level(log_level)
        .with_target(true)
        .with_thread_ids(true)
        .with_file(true)
        .with_line_number(true)
        .init();

    info!(
        service_name = %config.service_name,
        service_version = %config.service_version,
        "Telemetry initialized"
    );
}

/// Macro simplificada para crear spans instrumentados
#[macro_export]
macro_rules! trace_span {
    ($name:expr) => {
        tracing::span!(tracing::Level::INFO, $name)
    };
    ($name:expr, $($key:ident = $value:expr),*) => {
        tracing::span!(tracing::Level::INFO, $name, $($key = $value),*)
    };
}

/// Macro simplificada para eventos de tracing
#[macro_export]
macro_rules! trace_event {
    ($level:expr, $($key:ident = $value:expr),*) => {
        tracing::event!($level, $($key = $value),*)
    };
}

/// Wrapper para operaciones instrumentadas
#[instrument(skip_all)]
pub fn instrumented_operation<F, R>(operation_name: &str, f: F) -> R
where
    F: FnOnce() -> R,
{
    info!(operation = %operation_name, "Starting operation");
    let result = f();
    info!(operation = %operation_name, "Completed operation");
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = TelemetryConfig::default();
        assert_eq!(config.service_name, "rust-sidecar");
        assert!(config.log_level == "info" || config.log_level == "INFO");
    }

    #[test]
    fn test_instrumented_operation() {
        let result = instrumented_operation("test_op", || {
            42
        });
        assert_eq!(result, 42);
    }
}

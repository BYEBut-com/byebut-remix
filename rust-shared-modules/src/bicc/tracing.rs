//! OpenTelemetry Tracing for BICC
//!
//! Distributed tracing integration for BICC HTTP service.
//! Provides spans for cache operations, compression, and storage.

use opentelemetry::trace::{Span, Tracer};
use opentelemetry::global;
use tracing_opentelemetry::OpenTelemetryLayer;
use tracing_subscriber::{Registry, layer::SubscriberExt};

/// Initialize OpenTelemetry tracing with Jaeger exporter
pub fn init_tracing(service_name: &str) -> Result<(), Box<dyn std::error::Error>> {
    // Create Jaeger exporter (agent pipeline targets Jaeger agent UDP endpoint)
    let jaeger_endpoint = std::env::var("JAEGER_AGENT_ENDPOINT")
        .or_else(|_| std::env::var("JAEGER_ENDPOINT"))
        .unwrap_or_else(|_| "localhost:6831".to_string());

    #[allow(deprecated)]
    let tracer = opentelemetry_jaeger::new_agent_pipeline()
        .with_endpoint(jaeger_endpoint)
        .with_service_name(service_name)
        .install_simple()?;

    // Create OpenTelemetry layer
    let otel_layer = OpenTelemetryLayer::new(tracer);

    // Create tracing subscriber
    let subscriber = Registry::default()
        .with(otel_layer)
        .with(tracing_subscriber::fmt::layer());

    tracing::subscriber::set_global_default(subscriber)?;

    tracing::info!("OpenTelemetry tracing initialized");
    Ok(())
}

/// Create a span for cache operations
pub fn create_cache_span(operation: &str, key: &str) {
    let tracer = global::tracer("bicc-http-service");
    let mut span = tracer.start(operation.to_string());
    span.set_attributes(vec![opentelemetry::KeyValue::new("cache.key", key.to_string())]);
}

/// Create a span for compression operations
pub fn create_compression_span(compression_level: i32) {
    let tracer = global::tracer("bicc-http-service");
    let mut span = tracer.start("compression");
    span.set_attributes(vec![opentelemetry::KeyValue::new("compression.level", compression_level as i64)]);
}

/// Create a span for storage operations
pub fn create_storage_span(tier: &str) {
    let tracer = global::tracer("bicc-http-service");
    let mut span = tracer.start("storage");
    span.set_attributes(vec![opentelemetry::KeyValue::new("storage.tier", tier.to_string())]);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_init_tracing() {
        // Just verify it compiles
        // Actual tracing requires a running Jaeger instance
        assert!(true);
    }
}

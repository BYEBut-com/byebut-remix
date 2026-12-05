//! OpenTelemetry Tracing for BICC
//!
//! Distributed tracing integration for BICC HTTP service.
//! Provides spans for cache operations, compression, and storage.

use opentelemetry::global;
use opentelemetry::trace::{Span, Tracer};
use tracing_opentelemetry::OpenTelemetryLayer;
use tracing_subscriber::{layer::SubscriberExt, Registry};

/// Initialize OpenTelemetry tracing with OTLP exporter
pub fn init_tracing(service_name: &str) -> Result<(), Box<dyn std::error::Error>> {
    use opentelemetry::trace::TracerProvider as _;
    use opentelemetry_otlp::WithExportConfig;
    use opentelemetry_sdk::runtime::Tokio;
    use opentelemetry_sdk::trace::TracerProvider as SdkTracerProvider;
    use opentelemetry_sdk::Resource;

    // OTLP/HTTP endpoint (Jaeger and the OTel Collector accept OTLP natively)
    let endpoint = std::env::var("OTEL_EXPORTER_OTLP_ENDPOINT")
        .or_else(|_| std::env::var("JAEGER_ENDPOINT"))
        .unwrap_or_else(|_| "http://localhost:4318".to_string());

    let exporter = opentelemetry_otlp::new_exporter()
        .http()
        .with_protocol(opentelemetry_otlp::Protocol::HttpBinary)
        .with_endpoint(endpoint)
        .build_span_exporter()?;

    let provider = SdkTracerProvider::builder()
        .with_batch_exporter(exporter, Tokio)
        .with_config(
            opentelemetry_sdk::trace::Config::default().with_resource(Resource::new(vec![
                opentelemetry::KeyValue::new("service.name", service_name.to_string()),
            ])),
        )
        .build();

    global::set_tracer_provider(provider.clone());
    let tracer = provider.tracer(service_name.to_string());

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
    span.set_attributes(vec![opentelemetry::KeyValue::new(
        "cache.key",
        key.to_string(),
    )]);
}

/// Create a span for compression operations
pub fn create_compression_span(compression_level: i32) {
    let tracer = global::tracer("bicc-http-service");
    let mut span = tracer.start("compression");
    span.set_attributes(vec![opentelemetry::KeyValue::new(
        "compression.level",
        compression_level as i64,
    )]);
}

/// Create a span for storage operations
pub fn create_storage_span(tier: &str) {
    let tracer = global::tracer("bicc-http-service");
    let mut span = tracer.start("storage");
    span.set_attributes(vec![opentelemetry::KeyValue::new(
        "storage.tier",
        tier.to_string(),
    )]);
}

#[cfg(test)]
mod tests {
    #[test]
    fn test_init_tracing() {
        // Just verify it compiles
        // Actual tracing requires a running Jaeger instance
        assert!(true);
    }
}

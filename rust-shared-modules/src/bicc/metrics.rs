//! Prometheus Metrics for BICC
//!
//! Provides metrics collection for monitoring BICC performance in production.
//!
//! ## Metrics
//!
//! - `bicc_cache_hits_total` - Total cache hits
//! - `bicc_cache_misses_total` - Total cache misses
//! - `bicc_cache_operations_total` - Total cache operations (by operation type)
//! - `bicc_cache_operation_duration_seconds` - Cache operation duration
//! - `bicc_compression_ratio` - Current compression ratio
//! - `bicc_deduplication_ratio` - Current deduplication ratio
//! - `bicc_storage_bytes` - Storage usage by tier
//! - `bicc_webpack_assets_total` - Total Webpack assets stored
//! - `bicc_node_packages_total` - Total Node packages deduplicated

use once_cell::sync::Lazy;
use prometheus::{Counter, Encoder, Gauge, Histogram, HistogramOpts, Registry, TextEncoder};
use std::sync::Arc;

pub static REGISTRY: Lazy<Arc<Registry>> = Lazy::new(|| Arc::new(Registry::new()));

// Cache metrics
pub static CACHE_HITS: Lazy<Counter> = Lazy::new(|| {
    let counter = Counter::new("bicc_cache_hits_total", "Total cache hits")
        .expect("Failed to create cache_hits metric");
    REGISTRY
        .register(Box::new(counter.clone()))
        .expect("Failed to register cache_hits metric");
    counter
});

pub static CACHE_MISSES: Lazy<Counter> = Lazy::new(|| {
    let counter = Counter::new("bicc_cache_misses_total", "Total cache misses")
        .expect("Failed to create cache_misses metric");
    REGISTRY
        .register(Box::new(counter.clone()))
        .expect("Failed to register cache_misses metric");
    counter
});

pub static CACHE_OPERATIONS: Lazy<Counter> = Lazy::new(|| {
    let counter = Counter::new("bicc_cache_operations_total", "Total cache operations")
        .expect("Failed to create cache_operations metric");
    REGISTRY
        .register(Box::new(counter.clone()))
        .expect("Failed to register cache_operations metric");
    counter
});

pub static CACHE_OPERATION_DURATION: Lazy<Histogram> = Lazy::new(|| {
    let histogram = Histogram::with_opts(
        HistogramOpts::new(
            "bicc_cache_operation_duration_seconds",
            "Cache operation duration in seconds",
        )
        .buckets(vec![
            0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0,
        ]),
    )
    .expect("Failed to create cache_operation_duration metric");
    REGISTRY
        .register(Box::new(histogram.clone()))
        .expect("Failed to register cache_operation_duration metric");
    histogram
});

// Compression metrics
pub static COMPRESSION_RATIO: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_compression_ratio", "Current compression ratio")
        .expect("Failed to create compression_ratio metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register compression_ratio metric");
    gauge
});

pub static DEDUPLICATION_RATIO: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_deduplication_ratio", "Current deduplication ratio")
        .expect("Failed to create deduplication_ratio metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register deduplication_ratio metric");
    gauge
});

// Storage metrics
pub static STORAGE_HOT_BYTES: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_storage_hot_bytes", "Hot tier storage in bytes")
        .expect("Failed to create storage_hot_bytes metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register storage_hot_bytes metric");
    gauge
});

pub static STORAGE_WARM_BYTES: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_storage_warm_bytes", "Warm tier storage in bytes")
        .expect("Failed to create storage_warm_bytes metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register storage_warm_bytes metric");
    gauge
});

pub static STORAGE_COLD_BYTES: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_storage_cold_bytes", "Cold tier storage in bytes")
        .expect("Failed to create storage_cold_bytes metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register storage_cold_bytes metric");
    gauge
});

// Webpack metrics
pub static WEBPACK_ASSETS_TOTAL: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_webpack_assets_total", "Total Webpack assets stored")
        .expect("Failed to create webpack_assets_total metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register webpack_assets_total metric");
    gauge
});

pub static WEBPACK_SIZE_BYTES: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new(
        "bicc_webpack_size_bytes",
        "Total Webpack assets size in bytes",
    )
    .expect("Failed to create webpack_size_bytes metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register webpack_size_bytes metric");
    gauge
});

// Node deduplication metrics
pub static NODE_PACKAGES_TOTAL: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new(
        "bicc_node_packages_total",
        "Total Node packages deduplicated",
    )
    .expect("Failed to create node_packages_total metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register node_packages_total metric");
    gauge
});

pub static NODE_SIZE_BYTES: Lazy<Gauge> = Lazy::new(|| {
    let gauge = Gauge::new("bicc_node_size_bytes", "Total Node packages size in bytes")
        .expect("Failed to create node_size_bytes metric");
    REGISTRY
        .register(Box::new(gauge.clone()))
        .expect("Failed to register node_size_bytes metric");
    gauge
});

/// Export metrics in Prometheus format
pub fn export_metrics() -> Result<String, prometheus::Error> {
    let encoder = TextEncoder::new();
    let metric_families = REGISTRY.gather();
    let mut buffer = Vec::new();
    encoder.encode(&metric_families, &mut buffer)?;
    Ok(String::from_utf8(buffer).unwrap_or_default())
}

/// Update storage metrics from TieredStorageStats
pub fn update_storage_metrics(hot_bytes: u64, warm_bytes: u64, cold_bytes: u64) {
    STORAGE_HOT_BYTES.set(hot_bytes as f64);
    STORAGE_WARM_BYTES.set(warm_bytes as f64);
    STORAGE_COLD_BYTES.set(cold_bytes as f64);
}

/// Update compression metrics
pub fn update_compression_metrics(compression_ratio: f64, deduplication_ratio: f64) {
    COMPRESSION_RATIO.set(compression_ratio);
    DEDUPLICATION_RATIO.set(deduplication_ratio);
}

/// Update Webpack metrics
pub fn update_webpack_metrics(assets_count: usize, size_bytes: u64) {
    WEBPACK_ASSETS_TOTAL.set(assets_count as f64);
    WEBPACK_SIZE_BYTES.set(size_bytes as f64);
}

/// Update Node deduplication metrics
pub fn update_node_metrics(packages_count: usize, size_bytes: u64) {
    NODE_PACKAGES_TOTAL.set(packages_count as f64);
    NODE_SIZE_BYTES.set(size_bytes as f64);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_export_metrics() {
        let metrics = export_metrics();
        assert!(metrics.is_ok());
        let output = metrics.unwrap();
        assert!(output.contains("bicc_"));
    }

    #[test]
    fn test_update_storage_metrics() {
        update_storage_metrics(1024, 2048, 4096);
        assert_eq!(STORAGE_HOT_BYTES.get(), 1024.0);
        assert_eq!(STORAGE_WARM_BYTES.get(), 2048.0);
        assert_eq!(STORAGE_COLD_BYTES.get(), 4096.0);
    }

    #[test]
    fn test_cache_operations_increment() {
        let initial = CACHE_OPERATIONS.get();
        CACHE_OPERATIONS.inc();
        assert!(CACHE_OPERATIONS.get() > initial);
    }
}

//! BICC HTTP Service
//!
//! REST API server for BICC cache operations.
//! Provides HTTP endpoints for cache get/put, Webpack asset storage,
//! and Node.js deduplication.
//!
//! ## Endpoints
//!
//! - GET /health - Health check
//! - GET /v1/cache/:key - Get cached value (Next.js compatible)
//! - PUT /v1/cache/:key - Store value in cache (Next.js compatible)
//! - DELETE /v1/cache/:key - Delete cached value (Next.js compatible)
//! - POST /v1/tags/revalidate - Revalidate tags (Next.js compatible)
//! - POST /cache/revalidate - Revalidate tags (legacy)
//! - POST /webpack/store - Store Next.js build assets
//! - POST /webpack/restore - Restore Next.js build assets
//! - POST /node/index - Index node_modules
//! - POST /node/restore - Restore node_modules
//! - GET /stats - Get cache statistics
//! - GET /metrics - Prometheus metrics

use anyhow::{Context, Result};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post, put, delete},
    Json, Router,
};
use rust_shared_modules::bicc::{
    BICC, BICCConfig, NodeDedupEngine, WebpackAssetStorage,
    metrics::{self, CACHE_HITS, CACHE_MISSES, CACHE_OPERATIONS, CACHE_OPERATION_DURATION},
    tracing as bicc_tracing,
};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::RwLock;
use tower_http::cors::CorsLayer;
use tracing::{info, warn};

const DEFAULT_PORT: u16 = 8080;
const DEFAULT_CACHE_DIR: &str = ".bicc_http_cache";

#[derive(Clone)]
struct AppState {
    bicc: Arc<RwLock<BICC>>,
    webpack_storage: Arc<WebpackAssetStorage>,
    node_dedup: Arc<NodeDedupEngine>,
    cache_dir: PathBuf,
}

#[derive(Debug, Serialize, Deserialize)]
struct CachePutRequest {
    value: serde_json::Value,
    tags: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
struct CacheResponse {
    found: bool,
    value: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize)]
struct RevalidateRequest {
    tags: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct RevalidateResponse {
    invalidated_count: u64,
}

#[derive(Debug, Serialize, Deserialize)]
struct WebpackStoreRequest {
    next_dir: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct WebpackRestoreRequest {
    next_dir: String,
    build_id: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct NodeIndexRequest {
    project_dir: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct NodeRestoreRequest {
    project_dir: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ErrorResponse {
    error: String,
}

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize OpenTelemetry tracing if configured
    if std::env::var("JAEGER_ENDPOINT").is_ok() || std::env::var("OTEL_EXPORTER_OTLP_ENDPOINT").is_ok() {
        if let Err(e) = bicc_tracing::init_tracing("bicc-http-service") {
            eprintln!("Failed to initialize tracing: {}", e);
        }
    } else {
        tracing_subscriber::fmt::init();
    }

    let cache_dir = std::env::var("BICC_CACHE_DIR")
        .unwrap_or_else(|_| DEFAULT_CACHE_DIR.to_string());

    let port: u16 = std::env::var("BICC_PORT")
        .unwrap_or_else(|_| DEFAULT_PORT.to_string())
        .parse()
        .context("Invalid BICC_PORT")?;

    info!("Starting BICC HTTP Service on port {}", port);
    info!("Cache directory: {}", cache_dir);

    let config = BICCConfig {
        cache_dir: PathBuf::from(&cache_dir),
        compression_level: 19,
        enable_deduplication: true,
        enable_tiered_storage: true,
        enable_predictive_lru: true,
        ..Default::default()
    };

    let bicc = BICC::with_config(config).await?;
    let webpack_storage = WebpackAssetStorage::new(&cache_dir)?;
    let node_dedup = NodeDedupEngine::new(&cache_dir)?;

    let state = AppState {
        bicc: Arc::new(RwLock::new(bicc)),
        webpack_storage: Arc::new(webpack_storage),
        node_dedup: Arc::new(node_dedup),
        cache_dir: PathBuf::from(cache_dir),
    };

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/v1/cache/:key", get(get_cache).put(put_cache).delete(delete_cache))
        .route("/v1/tags/revalidate", post(revalidate_tags))
        .route("/cache/:key", get(get_cache).put(put_cache).delete(delete_cache))
        .route("/cache/revalidate", post(revalidate_tags))
        .route("/webpack/store", post(store_webpack))
        .route("/webpack/restore", post(restore_webpack))
        .route("/node/index", post(index_node))
        .route("/node/restore", post(restore_node))
        .route("/stats", get(get_stats))
        .route("/metrics", get(get_metrics))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .context("Failed to bind to address")?;

    info!("BICC HTTP Service listening on {}", addr);
    axum::serve(listener, app).await?;

    Ok(())
}

async fn health_check() -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "healthy",
        "service": "bicc-http-service",
    }))
}

async fn get_metrics() -> Response {
    match metrics::export_metrics() {
        Ok(metrics) => {
            (StatusCode::OK, [("content-type", "text/plain")], metrics).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, format!("Failed to export metrics: {}", e)).into_response()
        }
    }
}

async fn get_cache(
    State(state): State<AppState>,
    Path(key): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let timer = CACHE_OPERATION_DURATION.start_timer();
    CACHE_OPERATIONS.inc();

    let bicc = state.bicc.read().await;
    match bicc.get::<serde_json::Value>(&key).await {
        Ok(Some(value)) => {
            CACHE_HITS.inc();
            timer.observe_duration();
            // Return JSON for simplicity (Next.js handler can work with JSON response)
            Ok(Json(CacheResponse {
                found: true,
                value: Some(value),
            }))
        }
        Ok(None) => {
            CACHE_MISSES.inc();
            timer.observe_duration();
            Ok(Json(CacheResponse {
                found: false,
                value: None,
            }))
        }
        Err(e) => {
            timer.observe_duration();
            Err((
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    error: format!("Failed to get cache: {}", e),
                }),
            ))
        }
    }
}

async fn put_cache(
    State(state): State<AppState>,
    Path(key): Path<String>,
    body: axum::body::Body,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    use axum::body::Bytes;

    let bicc = state.bicc.write().await;

    // Try to read as binary (Next.js format with tags prefix)
    let bytes = match axum::body::to_bytes(body, 10 * 1024 * 1024).await {
        Ok(b) => b,
        Err(e) => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(ErrorResponse {
                    error: format!("Failed to read request body: {}", e),
                }),
            ))
        }
    };

    // Check if this is Next.js binary format (tags prefix)
    if bytes.len() >= 4 {
        let tags_len = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
        if tags_len > 0 && bytes.len() >= 4 + tags_len {
            // Parse tags from binary format
            let tags_bytes = &bytes[4..4 + tags_len];
            let tags_str = match std::str::from_utf8(tags_bytes) {
                Ok(s) => s,
                Err(_) => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        Json(ErrorResponse {
                            error: "Invalid UTF-8 in tags".to_string(),
                        }),
                    ))
                }
            };
            let tags: Vec<String> = match serde_json::from_str(tags_str) {
                Ok(t) => t,
                Err(_) => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        Json(ErrorResponse {
                            error: "Invalid JSON in tags".to_string(),
                        }),
                    ))
                }
            };

            // Parse entry value from remaining bytes
            let entry_bytes = &bytes[4 + tags_len..];
            let entry: serde_json::Value = match serde_json::from_slice(entry_bytes) {
                Ok(v) => v,
                Err(_) => {
                    return Err((
                        StatusCode::BAD_REQUEST,
                        Json(ErrorResponse {
                            error: "Invalid JSON in entry value".to_string(),
                        }),
                    ))
                }
            };

            match bicc.put_with_tags(&key, &entry, &tags).await {
                Ok(_) => Ok(Json(serde_json::json!({
                    "status": "stored",
                    "key": key,
                }))),
                Err(e) => Err((
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorResponse {
                        error: format!("Failed to store cache: {}", e),
                    }),
                )),
            }
        } else {
            // Fallback: try to parse as JSON (legacy format)
            match serde_json::from_slice::<CachePutRequest>(&bytes) {
                Ok(req) => {
                    let tags = req.tags.unwrap_or_default();
                    match bicc.put_with_tags(&key, &req.value, &tags).await {
                        Ok(_) => Ok(Json(serde_json::json!({
                            "status": "stored",
                            "key": key,
                        }))),
                        Err(e) => Err((
                            StatusCode::INTERNAL_SERVER_ERROR,
                            Json(ErrorResponse {
                                error: format!("Failed to store cache: {}", e),
                            }),
                        )),
                    }
                }
                Err(_) => Err((
                    StatusCode::BAD_REQUEST,
                    Json(ErrorResponse {
                        error: "Invalid request body format".to_string(),
                    }),
                )),
            }
        }
    } else {
        // Too short, try JSON
        match serde_json::from_slice::<CachePutRequest>(&bytes) {
            Ok(req) => {
                let tags = req.tags.unwrap_or_default();
                match bicc.put_with_tags(&key, &req.value, &tags).await {
                    Ok(_) => Ok(Json(serde_json::json!({
                        "status": "stored",
                        "key": key,
                    }))),
                    Err(e) => Err((
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(ErrorResponse {
                            error: format!("Failed to store cache: {}", e),
                        }),
                    )),
                }
            }
            Err(_) => Err((
                StatusCode::BAD_REQUEST,
                Json(ErrorResponse {
                    error: "Invalid request body format".to_string(),
                }),
            )),
        }
    }
}

async fn delete_cache(
    State(state): State<AppState>,
    Path(key): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let bicc = state.bicc.write().await;
    match bicc.delete(&key).await {
        Ok(removed) => Ok(Json(serde_json::json!({
            "status": "deleted",
            "key": key,
            "removed": removed,
        }))),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to delete cache: {}", e),
            }),
        )),
    }
}

async fn revalidate_tags(
    State(state): State<AppState>,
    Json(req): Json<RevalidateRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let bicc = state.bicc.write().await;
    match bicc.revalidate_tags(&req.tags).await {
        Ok(count) => Ok(Json(RevalidateResponse {
            invalidated_count: count,
        })),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to revalidate tags: {}", e),
            }),
        )),
    }
}

async fn store_webpack(
    State(state): State<AppState>,
    Json(req): Json<WebpackStoreRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let next_dir = PathBuf::from(&req.next_dir);
    match state.webpack_storage.store_build(&next_dir) {
        Ok(manifest) => Ok(Json(serde_json::json!({
            "status": "stored",
            "build_id": manifest.build_id,
            "assets_count": manifest.assets.len(),
            "total_size_bytes": manifest.total_size_bytes,
            "total_compressed_bytes": manifest.total_compressed_bytes,
            "compression_ratio": manifest.overall_compression_ratio,
        }))),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to store Webpack assets: {}", e),
            }),
        )),
    }
}

async fn restore_webpack(
    State(state): State<AppState>,
    Json(req): Json<WebpackRestoreRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let next_dir = PathBuf::from(&req.next_dir);
    match state.webpack_storage.restore_build(&next_dir, &req.build_id) {
        Ok(_) => Ok(Json(serde_json::json!({
            "status": "restored",
            "build_id": req.build_id,
        }))),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to restore Webpack assets: {}", e),
            }),
        )),
    }
}

async fn index_node(
    State(state): State<AppState>,
    Json(req): Json<NodeIndexRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let project_dir = PathBuf::from(&req.project_dir);
    match state.node_dedup.index_project(&project_dir) {
        Ok(manifest) => Ok(Json(serde_json::json!({
            "status": "indexed",
            "packages_count": manifest.packages.len(),
        }))),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to index node_modules: {}", e),
            }),
        )),
    }
}

async fn restore_node(
    State(state): State<AppState>,
    Json(req): Json<NodeRestoreRequest>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let project_dir = PathBuf::from(&req.project_dir);
    match state.node_dedup.restore_workspace(&project_dir) {
        Ok(_) => Ok(Json(serde_json::json!({
            "status": "restored",
        }))),
        Err(e) => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: format!("Failed to restore node_modules: {}", e),
            }),
        )),
    }
}

async fn get_stats(
    State(state): State<AppState>,
) -> Result<impl IntoResponse, (StatusCode, Json<ErrorResponse>)> {
    let bicc = state.bicc.read().await;
    let stats = bicc.stats().await;
    let storage_stats = bicc.storage_stats();
    let webpack_stats = state.webpack_storage.stats();
    let node_stats = state.node_dedup.calculate_savings();

    match (storage_stats, webpack_stats, node_stats) {
        (Ok(storage), Ok(webpack), Ok(node)) => {
            // Update Prometheus metrics
            metrics::update_storage_metrics(storage.hot_bytes, storage.warm_bytes, storage.cold_bytes);
            metrics::update_compression_metrics(stats.compression_ratio, stats.deduplication_ratio);
            metrics::update_webpack_metrics(webpack.total_assets, webpack.total_size_bytes);
            metrics::update_node_metrics(node.total_packages, node.total_size_bytes);

            Ok(Json(serde_json::json!({
                "bicc": {
                    "total_input_bytes": stats.total_input_bytes,
                    "total_compressed_bytes": stats.total_compressed_bytes,
                    "total_dedup_savings": stats.total_dedup_savings,
                    "compression_ratio": stats.compression_ratio,
                    "deduplication_ratio": stats.deduplication_ratio,
                    "cache_hits": stats.cache_hits,
                    "cache_misses": stats.cache_misses,
                    "hit_rate": stats.hit_rate,
                    "total_items": stats.total_items,
                },
                "storage": storage,
                "webpack": webpack,
                "node": node,
            })))
        }
        _ => Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ErrorResponse {
                error: "Failed to get statistics".to_string(),
            }),
        )),
    }
}

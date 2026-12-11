// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.

//! Proxy Layer — The Traffic Aduana
//!
//! Intercepts all local HTTP traffic between frontend and backend services,
//! maintaining a live route coverage map and injecting traceability headers.

pub mod route_map;

use self::route_map::RouteMap;
use crate::auditor::transit_scanner::TransitScanner;
use crate::cache::{CachedResponse, ResponseCache};
use crate::config::GatewayConfig;
use actix_web::{web, HttpRequest, HttpResponse};
use chrono::Utc;
use dashmap::DashMap;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use std::time::Instant;

/// Recorded observation of a route being called
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RouteObservation {
    pub method: String,
    pub path: String,
    pub upstream_target: String,
    pub status_code: u16,
    pub latency_ms: u64,
    pub timestamp: String,
    pub request_id: String,
}

/// The reverse proxy state shared across actix workers
pub struct ProxyState {
    pub client: Client,
    pub config: GatewayConfig,
    /// Live route coverage map: path -> list of observations
    pub route_observations: Arc<DashMap<String, Vec<RouteObservation>>>,
    /// Route map aggregator
    pub route_map: Arc<RouteMap>,
    /// Count of total requests proxied
    pub total_requests: Arc<std::sync::atomic::AtomicU64>,
    /// Count of 404/501 responses detected
    pub orphan_route_hits: Arc<std::sync::atomic::AtomicU64>,
    /// Instant when proxy started
    pub started_at: Instant,
    /// BICC response cache (only used for whitelisted GET prefixes)
    pub response_cache: Arc<ResponseCache>,
    /// Path prefixes eligible for response caching (from GATEWAY_CACHE_PATHS)
    pub cache_prefixes: Vec<String>,
}

impl ProxyState {
    pub fn new(config: GatewayConfig) -> Self {
        let client = Client::builder()
            .connect_timeout(std::time::Duration::from_secs(2))
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .expect("valid proxy HTTP client configuration");

        Self {
            client,
            config,
            route_observations: Arc::new(DashMap::new()),
            route_map: Arc::new(RouteMap::new()),
            total_requests: Arc::new(std::sync::atomic::AtomicU64::new(0)),
            orphan_route_hits: Arc::new(std::sync::atomic::AtomicU64::new(0)),
            started_at: Instant::now(),
            response_cache: Arc::new(ResponseCache::new()),
            cache_prefixes: std::env::var("GATEWAY_CACHE_PATHS")
                .unwrap_or_default()
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect(),
        }
    }

    /// A request is cache-eligible only for GETs under a configured prefix,
    /// without credentials, so authenticated traffic is never cached.
    fn cache_key_for(&self, method: &str, path: &str, query: Option<&str>) -> Option<String> {
        if method != "GET" || self.cache_prefixes.is_empty() {
            return None;
        }
        if !self.cache_prefixes.iter().any(|p| path.starts_with(p)) {
            return None;
        }
        Some(match query {
            Some(q) => format!("{}?{}", path, q),
            None => path.to_string(),
        })
    }

    /// Determine which upstream service should handle this request based on the path
    pub fn resolve_upstream(&self, path: &str) -> Option<&str> {
        // Route resolution logic:
        // /api/v1/* → express-backend (3002)
        // /api/v1/media/* → rust-media-sidecar (8083) when available
        // /api/v1/predictions/* → rust-prediction-sidecar (8087)
        // /api/v1/drp/*, /api/v1/esg/*, /api/v1/co2/* → rust-sidecar-core (8080)
        // /api/v1/subagents/* → rust-autonomous-sidecar (8084)
        // Everything else → express-backend as default
        if path.starts_with("/api/v1/predictions/") {
            Some("rust-prediction-sidecar")
        } else if path.starts_with("/api/v1/media/") {
            Some("rust-media-sidecar")
        } else if path.starts_with("/api/v1/subagents/") {
            Some("rust-autonomous-sidecar")
        } else if path.starts_with("/api/v1/drp/")
            || path.starts_with("/api/v1/esg/")
            || path.starts_with("/api/v1/co2/")
            || path.starts_with("/api/v1/intelligence/")
        {
            Some("rust-sidecar-core")
        } else if path.starts_with("/api/") {
            Some("express-backend")
        } else {
            None // Not an API call — don't proxy
        }
    }

    /// Record a route observation for coverage tracking
    pub fn record_observation(&self, obs: RouteObservation) {
        self.total_requests
            .fetch_add(1, std::sync::atomic::Ordering::Relaxed);

        if obs.status_code == 404 || obs.status_code == 501 {
            self.orphan_route_hits
                .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            tracing::warn!(
                path = %obs.path,
                method = %obs.method,
                status = obs.status_code,
                upstream = %obs.upstream_target,
                "[ADUANA] Ruta huérfana o no implementada detectada"
            );
        }

        self.route_observations
            .entry(obs.path.clone())
            .or_default()
            .push(obs.clone());
        self.route_map.record(obs);
    }

    /// Get summary stats for the proxy
    pub fn stats(&self) -> ProxyStats {
        let total = self
            .total_requests
            .load(std::sync::atomic::Ordering::Relaxed);
        let orphans = self
            .orphan_route_hits
            .load(std::sync::atomic::Ordering::Relaxed);
        let unique_routes = self.route_observations.len();

        ProxyStats {
            total_requests_proxied: total,
            orphan_route_hits: orphans,
            unique_routes_observed: unique_routes,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProxyStats {
    pub total_requests_proxied: u64,
    pub orphan_route_hits: u64,
    pub unique_routes_observed: usize,
}

/// The main proxy handler — intercepts requests and forwards to upstream
pub async fn proxy_handler(
    req: HttpRequest,
    body: web::Bytes,
    state: web::Data<Arc<ProxyState>>,
) -> HttpResponse {
    let started_at = Instant::now();
    let method = req.method().to_string();
    let path = req.path().to_string();
    let request_id = uuid::Uuid::new_v4().to_string();

    // GUARDIAN transit scan (audit mode: findings are logged + reported via
    // response header, never block the request).
    let transit_findings = if state.config.security_scanning_enabled && !body.is_empty() {
        TransitScanner::scan_payload(&path, &body)
    } else {
        Vec::new()
    };
    if !transit_findings.is_empty() {
        tracing::warn!(
            path = %path,
            findings = transit_findings.len(),
            "[ADUANA][GUARDIAN] Transit security findings on {}",
            path
        );
    }
    let security_findings_count = transit_findings.len();

    // BICC response cache: only whitelisted GET prefixes without credentials.
    let has_credentials = req
        .headers()
        .contains_key("authorization")
        || req.headers().contains_key("cookie");
    let cache_key = if has_credentials {
        None
    } else {
        state.cache_key_for(&method, &path, req.uri().query())
    };
    if state.config.response_cache_enabled {
        if let Some(key) = cache_key.as_deref() {
            if let Some(cached) = state.response_cache.get(key) {
                let mut builder = HttpResponse::build(
                    actix_web::http::StatusCode::from_u16(cached.status)
                        .unwrap_or(actix_web::http::StatusCode::OK),
                );
                builder.insert_header(("X-DevCore-RequestId", request_id.as_str()));
                builder.insert_header(("X-DevCore-Cache", "HIT"));
                builder.insert_header(("X-DevCore-Upstream", "cache"));
                if security_findings_count > 0 {
                    builder.insert_header((
                        "X-DevCore-Security-Findings",
                        security_findings_count.to_string(),
                    ));
                }
                for (name, value) in &cached.headers {
                    builder.insert_header((name.as_str(), value.as_str()));
                }
                return builder.body(cached.body);
            }
        }
    }

    // Resolve upstream target
    let upstream_name = match state.resolve_upstream(&path) {
        Some(name) => name,
        None => {
            // Not an API route — return 404 without proxying
            return HttpResponse::NotFound().json(serde_json::json!({
                "error": "GATEWAY_ROUTE_NOT_MAPPED",
                "path": path,
                "hint": "This path is not mapped to any upstream service"
            }));
        }
    };

    let upstream_url = match state.config.upstreams.get(upstream_name) {
        Some(target) if target.enabled => &target.url,
        _ => {
            tracing::warn!(
                upstream = upstream_name,
                path = %path,
                "[ADUANA] Upstream service not available"
            );
            return HttpResponse::BadGateway().json(serde_json::json!({
                "error": "GATEWAY_UPSTREAM_UNAVAILABLE",
                "upstream": upstream_name,
                "path": path
            }));
        }
    };

    let target_url = format!("{}{}", upstream_url, path);

    // Build the proxied request
    let mut proxy_req = match method.as_str() {
        "GET" => state.client.get(&target_url),
        "POST" => state.client.post(&target_url),
        "PUT" => state.client.put(&target_url),
        "DELETE" => state.client.delete(&target_url),
        "PATCH" => state.client.patch(&target_url),
        _ => state.client.get(&target_url),
    };

    // Forward relevant headers
    for (name, value) in req.headers() {
        let name_str = name.as_str();
        if name_str != "host" && name_str != "connection" {
            if let Ok(val) = value.to_str() {
                proxy_req = proxy_req.header(name_str, val);
            }
        }
    }

    // Forward query string
    if let Some(query) = req.uri().query() {
        let target_with_query = format!("{}?{}", target_url, query);
        proxy_req = match method.as_str() {
            "GET" => state.client.get(&target_with_query),
            "POST" => state.client.post(&target_with_query),
            "PUT" => state.client.put(&target_with_query),
            "DELETE" => state.client.delete(&target_with_query),
            "PATCH" => state.client.patch(&target_with_query),
            _ => state.client.get(&target_with_query),
        };

        // Re-forward headers after rebuilding request
        for (name, value) in req.headers() {
            let name_str = name.as_str();
            if name_str != "host" && name_str != "connection" {
                if let Ok(val) = value.to_str() {
                    proxy_req = proxy_req.header(name_str, val);
                }
            }
        }
    }

    // Forward body if present
    if !body.is_empty() {
        proxy_req = proxy_req.body(body.to_vec());
    }

    // Execute the proxied request
    let response = match proxy_req.send().await {
        Ok(resp) => resp,
        Err(err) => {
            let latency_ms = started_at.elapsed().as_millis() as u64;
            tracing::error!(
                upstream = upstream_name,
                path = %path,
                latency_ms,
                "[ADUANA] Upstream request failed: {}", err
            );

            state.record_observation(RouteObservation {
                method,
                path,
                upstream_target: upstream_name.to_string(),
                status_code: 502,
                latency_ms,
                timestamp: Utc::now().to_rfc3339(),
                request_id,
            });

            return HttpResponse::BadGateway().json(serde_json::json!({
                "error": "GATEWAY_UPSTREAM_ERROR",
                "upstream": upstream_name,
            }));
        }
    };

    let latency_ms = started_at.elapsed().as_millis() as u64;
    let status_code = response.status().as_u16();

    // Record observation for route coverage tracking
    state.record_observation(RouteObservation {
        method: method.clone(),
        path: path.clone(),
        upstream_target: upstream_name.to_string(),
        status_code,
        latency_ms,
        timestamp: Utc::now().to_rfc3339(),
        request_id: request_id.clone(),
    });

    // Collect upstream headers before consuming the body (bytes() takes self).
    let upstream_headers: Vec<(String, String)> = response
        .headers()
        .iter()
        .filter(|(name, _)| {
            let n = name.as_str();
            n != "transfer-encoding" && n != "connection" && n != "content-length"
        })
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|v| (name.as_str().to_string(), v.to_string()))
        })
        .collect();

    // Read upstream body once so it can be cached and forwarded.
    let upstream_body = match response.bytes().await {
        Ok(b) => b.to_vec(),
        Err(_) => return HttpResponse::BadGateway().finish(),
    };

    // Store in BICC cache when eligible (GET + whitelisted prefix + 200).
    if state.config.response_cache_enabled && status_code == 200 {
        if let Some(key) = cache_key.as_deref() {
            state.response_cache.set(
                key.to_string(),
                CachedResponse {
                    status: status_code,
                    headers: upstream_headers.clone(),
                    body: upstream_body.clone(),
                    created_at: std::time::Instant::now(),
                },
            );
        }
    }

    // Build the response with traceability headers
    let mut builder = HttpResponse::build(
        actix_web::http::StatusCode::from_u16(status_code)
            .unwrap_or(actix_web::http::StatusCode::INTERNAL_SERVER_ERROR),
    );

    // Inject DevCore traceability headers
    builder.insert_header(("X-DevCore-RequestId", request_id.as_str()));
    builder.insert_header(("X-DevCore-Latency-Ms", latency_ms.to_string()));
    builder.insert_header(("X-DevCore-Upstream", upstream_name));
    if security_findings_count > 0 {
        builder.insert_header((
            "X-DevCore-Security-Findings",
            security_findings_count.to_string(),
        ));
    }

    // Forward upstream response headers (collected before body consumption)
    for (name, value) in &upstream_headers {
        builder.insert_header((name.as_str(), value.as_str()));
    }

    builder.body(upstream_body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_upstream_routes_predictions_to_prediction_sidecar() {
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        assert_eq!(
            state.resolve_upstream("/api/v1/predictions/analyze"),
            Some("rust-prediction-sidecar")
        );
    }

    #[test]
    fn resolve_upstream_routes_media_to_media_sidecar() {
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        assert_eq!(
            state.resolve_upstream("/api/v1/media/generate-image"),
            Some("rust-media-sidecar")
        );
    }

    #[test]
    fn resolve_upstream_routes_generic_api_to_express() {
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        assert_eq!(
            state.resolve_upstream("/api/v1/generator/create-app"),
            Some("express-backend")
        );
    }

    #[test]
    fn resolve_upstream_returns_none_for_non_api_paths() {
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        assert_eq!(state.resolve_upstream("/dashboard/family"), None);
    }

    #[test]
    fn proxy_stats_start_at_zero() {
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        let stats = state.stats();
        assert_eq!(stats.total_requests_proxied, 0);
        assert_eq!(stats.orphan_route_hits, 0);
    }
}

// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.

//! Proxy Layer — The Traffic Aduana
//!
//! Intercepts all local HTTP traffic between frontend and backend services,
//! maintaining a live route coverage map and injecting traceability headers.

pub mod route_map;

use self::route_map::RouteMap;
use crate::auditor::transit_scanner::{TransitScanner, TransitSecurityFinding};
use crate::cache::{CachedResponse, ResponseCache};
use crate::config::{EnforceMode, GatewayConfig};
use crate::traffic_log::JsonlSink;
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
    /// Cantidad de findings GUARDIAN en este request (0 = limpio).
    #[serde(default)]
    pub security_findings: u32,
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
    /// Sensor: JSONL persistente del tráfico observado (La Aduana).
    pub traffic_sink: Arc<JsonlSink>,
    /// Sensor: JSONL de findings GUARDIAN (secretos, inyección, traversal).
    pub findings_sink: Arc<JsonlSink>,
    /// Rate limit por IP: ip -> (window_start_unix_secs, count).
    pub rate_windows: Arc<DashMap<String, (u64, u32)>>,
}

impl ProxyState {
    pub fn new(config: GatewayConfig) -> Self {
        let client = Client::builder()
            .connect_timeout(std::time::Duration::from_secs(2))
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .expect("valid proxy HTTP client configuration");

        let aduana_dir = config
            .workspace_root
            .join(".agents")
            .join("data")
            .join("gateway");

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
            traffic_sink: Arc::new(JsonlSink::new(aduana_dir.clone(), "traffic")),
            findings_sink: Arc::new(JsonlSink::new(aduana_dir, "security-findings")),
            rate_windows: Arc::new(DashMap::new()),
        }
    }

    /// Rate limit de ventana fija por IP (1 minuto).
    /// Devuelve `true` si el request EXCEDE el límite configurado.
    pub fn rate_limit_exceeded(&self, client_key: &str) -> bool {
        let limit = self.config.rate_limit_per_min;
        if limit == 0 {
            return false;
        }
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let mut entry = self
            .rate_windows
            .entry(client_key.to_string())
            .or_insert((now, 0));
        if now.saturating_sub(entry.0) >= 60 {
            *entry = (now, 0);
        }
        entry.1 += 1;
        entry.1 > limit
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

    /// Determine which upstream service should handle this request.
    ///
    /// La Aduana es FILTER edge, no router de dominio: TODO el tráfico
    /// proxied va a `express-backend`, que resuelve sidecars con su
    /// lógica completa (blue-green active slot, `x-sidecar-key`,
    /// AgentCredential VC, health checks). Routers directos gateway→
    /// sidecar se evaluaron y se descartaron: bypaseaban la auth de
    /// Express y el slot activo blue-green (un rebuild mueve el activo
    /// a otro puerto y el upstream estático queda apuntando al standby).
    pub fn resolve_upstream(&self, path: &str) -> Option<&str> {
        let _ = path; // la ruta concreta la resuelve Express, no la Aduana
        if self.config.upstreams.get("express-backend").map(|u| u.enabled).unwrap_or(false) {
            Some("express-backend")
        } else {
            None
        }
    }

    /// Record a route observation for coverage tracking + persistencia JSONL.
    /// `findings` son los hallazgos GUARDIAN del request (si hubo scan).
    pub fn record_observation(
        &self,
        obs: RouteObservation,
        findings: &[TransitSecurityFinding],
    ) {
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

        // Persistencia: una línea por request (siempre) + una por finding.
        // El sensor sobrevive restarts — antes todo moría en el DashMap.
        let obs_json = serde_json::json!({
            "kind": "traffic",
            "method": obs.method,
            "path": obs.path,
            "upstream": obs.upstream_target,
            "status": obs.status_code,
            "latency_ms": obs.latency_ms,
            "request_id": obs.request_id,
            "timestamp": obs.timestamp,
            "security_findings": findings.len(),
        });
        self.traffic_sink.append(&obs_json);

        for f in findings {
            self.findings_sink.append(&serde_json::json!({
                "kind": "security_finding",
                "rule": f.rule,
                "severity": f.severity,
                "description": f.description,
                "method": obs.method,
                "path": obs.path,
                "upstream": obs.upstream_target,
                "status": obs.status_code,
                "request_id": obs.request_id,
                "timestamp": obs.timestamp,
            }));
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

    // Rate limit por IP (default off en dev: todo el tráfico llega vía
    // loopback — Next server-side o browser local — así que "por IP" es
    // global; se habilita con GATEWAY_RATE_LIMIT_PER_MIN si hace falta).
    let client_key = req
        .peer_addr()
        .map(|a| a.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string());
    if state.rate_limit_exceeded(&client_key) {
        state.record_observation(
            RouteObservation {
                method: method.clone(),
                path: path.clone(),
                upstream_target: "rate-limited".to_string(),
                status_code: 429,
                latency_ms: started_at.elapsed().as_millis() as u64,
                timestamp: Utc::now().to_rfc3339(),
                request_id: request_id.clone(),
                security_findings: 0,
            },
            &[],
        );
        return HttpResponse::TooManyRequests().json(serde_json::json!({
            "error": "GATEWAY_RATE_LIMITED",
            "path": path,
        }));
    }

    // GUARDIAN transit scan — body + headers (audit mode: findings se
    // loguean + reportan vía header; en enforce mode los HIGH bloquean).
    let transit_findings = if state.config.security_scanning_enabled {
        let mut f = if !body.is_empty() {
            TransitScanner::scan_payload(&path, &body)
        } else {
            Vec::new()
        };
        let header_pairs: Vec<(String, String)> = req
            .headers()
            .iter()
            .filter_map(|(n, v)| v.to_str().ok().map(|s| (n.as_str().to_string(), s.to_string())))
            .collect();
        f.extend(TransitScanner::scan_headers(&path, &header_pairs));
        f
    } else {
        Vec::new()
    };

    // Modo enforce: findings bloqueantes (HIGH/CRITICAL) → 403 sin upstream.
    if state.config.enforce_mode == EnforceMode::Enforce
        && transit_findings.iter().any(|f| f.is_blocking())
    {
        let blocking_rules: Vec<&str> = transit_findings
            .iter()
            .filter(|f| f.is_blocking())
            .map(|f| f.rule.as_str())
            .collect();
        tracing::warn!(
            path = %path,
            rules = ?blocking_rules,
            "[ADUANA][GUARDIAN] Request BLOCKED by enforce mode"
        );
        state.record_observation(
            RouteObservation {
                method: method.clone(),
                path: path.clone(),
                upstream_target: "blocked".to_string(),
                status_code: 403,
                latency_ms: started_at.elapsed().as_millis() as u64,
                timestamp: Utc::now().to_rfc3339(),
                request_id: request_id.clone(),
                security_findings: transit_findings.len() as u32,
            },
            &transit_findings,
        );
        return HttpResponse::Forbidden().json(serde_json::json!({
            "error": "GATEWAY_SECURITY_BLOCK",
            "path": path,
            "rules": blocking_rules,
        }));
    }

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
            // Not an API route — return 404 without proxying (se registra:
            // el sensor quiere ver también lo que NO está mapeado).
            state.record_observation(
                RouteObservation {
                    method: method.clone(),
                    path: path.clone(),
                    upstream_target: "unmapped".to_string(),
                    status_code: 404,
                    latency_ms: started_at.elapsed().as_millis() as u64,
                    timestamp: Utc::now().to_rfc3339(),
                    request_id: request_id.clone(),
                    security_findings: security_findings_count as u32,
                },
                &transit_findings,
            );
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

            state.record_observation(
                RouteObservation {
                    method,
                    path,
                    upstream_target: upstream_name.to_string(),
                    status_code: 502,
                    latency_ms,
                    timestamp: Utc::now().to_rfc3339(),
                    request_id,
                    security_findings: security_findings_count as u32,
                },
                &transit_findings,
            );

            return HttpResponse::BadGateway().json(serde_json::json!({
                "error": "GATEWAY_UPSTREAM_ERROR",
                "upstream": upstream_name,
            }));
        }
    };

    let latency_ms = started_at.elapsed().as_millis() as u64;
    let status_code = response.status().as_u16();

    // Record observation for route coverage tracking
    state.record_observation(
        RouteObservation {
            method: method.clone(),
            path: path.clone(),
            upstream_target: upstream_name.to_string(),
            status_code,
            latency_ms,
            timestamp: Utc::now().to_rfc3339(),
            request_id: request_id.clone(),
            security_findings: security_findings_count as u32,
        },
        &transit_findings,
    );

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
    fn resolve_upstream_routes_everything_to_express() {
        // La Aduana es filter edge: TODO va a Express (router de dominio).
        let config = GatewayConfig::from_env();
        let state = ProxyState::new(config);
        for path in [
            "/api/v1/predictions/analyze",
            "/api/v1/media/generate-image",
            "/api/v1/subagents/execute",
            "/api/v1/generator/create-app",
            "/public/lot/org/lot-1",
            "/anything/else",
        ] {
            assert_eq!(state.resolve_upstream(path), Some("express-backend"), "path: {}", path);
        }
    }

    #[test]
    fn resolve_upstream_none_when_express_disabled() {
        let mut config = GatewayConfig::from_env();
        config.upstreams.get_mut("express-backend").unwrap().enabled = false;
        let state = ProxyState::new(config);
        assert_eq!(state.resolve_upstream("/api/v1/x"), None);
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

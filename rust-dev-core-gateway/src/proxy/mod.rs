// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.

//! Proxy Layer — The Traffic Aduana
//!
//! Intercepts all local HTTP traffic between frontend and backend services,
//! maintaining a live route coverage map and injecting traceability headers.

pub mod route_map;
pub mod ws_tunnel;

use self::route_map::RouteMap;
use crate::auditor::transit_scanner::{TransitScanner, TransitSecurityFinding};
use crate::cache::{CachedResponse, ResponseCache};
use crate::config::{EnforceMode, GatewayConfig};
use crate::traffic_log::JsonlSink;
use actix_web::{web, HttpRequest, HttpResponse};
use chrono::Utc;
use dashmap::DashMap;
use futures_util::StreamExt;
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
    /// Snapshot en disco de `rate_windows` — sobrevive restarts del gateway.
    rate_persist_path: std::path::PathBuf,
    /// Último unix-secs en que se persistió el snapshot (throttle 30s).
    rate_last_persist: Arc<std::sync::atomic::AtomicU64>,
    /// Honeytokens emitidos: token -> (issued_unix_secs, path origen).
    /// Si un token reaparece en un request posterior = replay/exfiltración.
    pub canaries: Arc<DashMap<String, (u64, String)>>,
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
            findings_sink: Arc::new(JsonlSink::new(aduana_dir.clone(), "security-findings")),
            rate_windows: Arc::new(DashMap::new()),
            rate_persist_path: aduana_dir.join("rate-windows.json"),
            rate_last_persist: Arc::new(std::sync::atomic::AtomicU64::new(0)),
            canaries: Arc::new(DashMap::new()),
        }
    }

    /// Restaurar ventanas persistidas — llamar una vez tras construir el
    /// state (fuera del constructor porque `Self` ya está armado).
    pub fn restore_rate_windows(&self) {
        self.load_rate_windows();
    }

    /// Carga el snapshot persistido de ventanas de rate limit (si existe).
    /// Las entradas con ventana vieja se descartan al primer chequeo —
    /// el load es best-effort: un archivo corrupto nunca rompe el arranque.
    fn load_rate_windows(&self) {
        let raw = match std::fs::read_to_string(&self.rate_persist_path) {
            Ok(r) => r,
            Err(_) => return,
        };
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, (u64, u32)>>(&raw) {
            let mut loaded = 0u32;
            for (k, (window_start, count)) in map {
                // Solo ventanas de los últimos 2 minutos son relevantes.
                if now.saturating_sub(window_start) < 120 {
                    self.rate_windows.insert(k, (window_start, count));
                    loaded += 1;
                }
            }
            if loaded > 0 {
                tracing::info!(loaded, "[ADUANA] rate-limit windows restauradas desde snapshot");
            }
        }
    }

    /// Persiste `rate_windows` a disco (throttled a 1 escritura / 30s).
    /// Escritura atómica: tmp + rename. Se llama desde el path caliente del
    /// proxy, así que el costo está acotado por el throttle + tamaño acotado
    /// del mapa (evicta entradas con ventana > 5min antes de serializar).
    fn maybe_persist_rate_windows(&self, now: u64) {
        const THROTTLE_SECS: u64 = 30;
        const MAX_ENTRIES: usize = 20_000;
        let last = self
            .rate_last_persist
            .load(std::sync::atomic::Ordering::Relaxed);
        if now.saturating_sub(last) < THROTTLE_SECS {
            return;
        }
        if self
            .rate_last_persist
            .compare_exchange(
                last,
                now,
                std::sync::atomic::Ordering::Relaxed,
                std::sync::atomic::Ordering::Relaxed,
            )
            .is_err()
        {
            return; // otro worker ganó el throttle
        }

        // Evicción perezosa: solo ventanas del último minuto viajan al disco.
        let mut snapshot: Vec<(String, (u64, u32))> = Vec::new();
        self.rate_windows.retain(|k, v| {
            let fresh = now.saturating_sub(v.0) < 60;
            if fresh && snapshot.len() < MAX_ENTRIES {
                snapshot.push((k.clone(), *v));
            }
            fresh
        });

        if let Ok(json) = serde_json::to_string(&snapshot) {
            let tmp = self.rate_persist_path.with_extension("json.tmp");
            if std::fs::write(&tmp, json).is_ok() {
                let _ = std::fs::rename(&tmp, &self.rate_persist_path);
            }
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
        let exceeded = entry.1 > limit;
        drop(entry);
        self.maybe_persist_rate_windows(now);
        exceeded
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

    // ── Honeytokens ────────────────────────────────────────────────────
    // La Aduana inyecta `X-Byebu-Canary: bbcanary_<uuid>` en una fracción
    // de responses (GATEWAY_CANARY_RATE, default ~2%). El token es un
    // secreto señuelo: si reaparece en un request posterior (header,
    // query o body), alguien lo está reproduciendo = exfiltración o
    // replay. Mismo principio que un canarytoken de red, pero a nivel
    // HTTP en el único punto por el que pasa todo el tráfico.

    /// Prefijo de los canarios — también es el ancla de detección.
    pub const CANARY_PREFIX: &'static str = "bbcanary_";
    /// TTL de un canario en memoria (24h) y tope del mapa.
    const CANARY_TTL_SECS: u64 = 24 * 3600;
    const CANARY_MAX: usize = 4096;

    /// Decide si esta response lleva canario (lotería determinística
    /// sobre el request_id — ya es un UUIDv4 aleatorio por request).
    /// Devuelve el token a inyectar, o None.
    pub fn maybe_issue_canary(&self, request_id: &str, path: &str) -> Option<String> {
        let rate = self.config.canary_rate;
        if rate <= 0.0 {
            return None;
        }
        let Ok(uuid) = uuid::Uuid::parse_str(request_id) else {
            return None;
        };
        let bytes = uuid.as_bytes();
        let draw = u16::from_be_bytes([bytes[0], bytes[1]]) as f64 / 65536.0;
        if draw >= rate {
            return None;
        }
        let token = format!("{}{}", Self::CANARY_PREFIX, uuid::Uuid::new_v4().simple());
        self.register_canary(&token, path);
        Some(token)
    }

    fn register_canary(&self, token: &str, path: &str) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        if self.canaries.len() >= Self::CANARY_MAX {
            self.canaries
                .retain(|_, (ts, _)| now.saturating_sub(*ts) < Self::CANARY_TTL_SECS);
            if self.canaries.len() >= Self::CANARY_MAX {
                return; // mapa saturado de canarios frescos: no emitir más
            }
        }
        self.canaries
            .insert(token.to_string(), (now, path.to_string()));
    }

    /// Extrae tokens `bbcanary_<32 hex>` de un texto arbitrario.
    fn extract_canaries(text: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut rest = text;
        while let Some(pos) = rest.find(Self::CANARY_PREFIX) {
            rest = &rest[pos + Self::CANARY_PREFIX.len()..];
            let candidate = &rest[..rest.len().min(32)];
            if candidate.len() == 32
                && candidate.bytes().all(|b| b.is_ascii_hexdigit())
            {
                out.push(format!("{}{}", Self::CANARY_PREFIX, candidate));
            }
        }
        out
    }

    /// Busca replay de canarios en headers, query y body del request.
    /// Cada token emitido que reaparece genera un finding HIGH
    /// `HONEYTOKEN_REPLAY` (bloqueable en enforce mode).
    pub fn detect_canary_replay(
        &self,
        req: &HttpRequest,
        body: &[u8],
        path: &str,
    ) -> Vec<TransitSecurityFinding> {
        if self.canaries.is_empty() {
            return Vec::new();
        }
        let mut candidates: Vec<String> = Vec::new();
        for (_, value) in req.headers() {
            if let Ok(s) = value.to_str() {
                candidates.extend(Self::extract_canaries(s));
            }
        }
        if let Some(q) = req.uri().query() {
            candidates.extend(Self::extract_canaries(q));
        }
        if !body.is_empty() {
            if let Ok(text) = std::str::from_utf8(body) {
                candidates.extend(Self::extract_canaries(text));
            }
        }

        let mut findings = Vec::new();
        let mut seen = std::collections::HashSet::new();
        for token in candidates {
            if !seen.insert(token.clone()) {
                continue;
            }
            if let Some(entry) = self.canaries.get(&token) {
                let issued_path = entry.value().1.clone();
                findings.push(TransitSecurityFinding {
                    rule: "HONEYTOKEN_REPLAY".to_string(),
                    description: format!(
                        "Canary token emitido en {} reapareció en request a {} — posible exfiltración o replay",
                        issued_path, path
                    ),
                    severity: "HIGH".to_string(),
                });
            }
        }
        findings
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
    payload: web::Payload,
    state: web::Data<Arc<ProxyState>>,
) -> HttpResponse {
    // WebSocket upgrades no pasan por reqwest (no entiende 101) —
    // se tunelizan a nivel L7 hacia Express, que proxea a :8085 con
    // wsSecurity escaneando cada frame.
    if ws_tunnel::is_ws_upgrade(&req) {
        return ws_tunnel::ws_tunnel_handler(req, payload, state).await;
    }

    // Payload crudo → body buffer (mismo comportamiento que web::Bytes,
    // pero deja el Payload disponible para el branch WS de arriba).
    let mut body_buf = web::BytesMut::new();
    let mut payload = payload;
    while let Some(chunk) = payload.next().await {
        match chunk {
            Ok(c) => {
                body_buf.extend_from_slice(&c);
                if body_buf.len() > 32 * 1024 * 1024 {
                    return HttpResponse::PayloadTooLarge().finish();
                }
            }
            Err(_) => return HttpResponse::BadRequest().finish(),
        }
    }
    let body = body_buf.freeze();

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
        // Honeytoken replay: un canario emitido que vuelve en un request
        // es señal dura de exfiltración — HIGH, bloqueable en enforce.
        f.extend(state.detect_canary_replay(&req, &body, &path));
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
    // Honeytoken: ~GATEWAY_CANARY_RATE de responses llevan un secreto
    // señuelo. Se inyecta acá (post-cache) para que las respuestas
    // cacheadas no reutilicen el mismo token.
    if let Some(canary) = state.maybe_issue_canary(&request_id, &path) {
        builder.insert_header(("X-Byebu-Canary", canary.as_str()));
    }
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

    #[test]
    fn canary_rate_zero_disables_issuance() {
        let mut config = GatewayConfig::from_env();
        config.canary_rate = 0.0;
        let state = ProxyState::new(config);
        assert!(state.maybe_issue_canary(&uuid::Uuid::new_v4().to_string(), "/x").is_none());
        assert!(state.canaries.is_empty());
    }

    #[test]
    fn canary_rate_one_always_issues_and_registers() {
        let mut config = GatewayConfig::from_env();
        config.canary_rate = 1.0;
        let state = ProxyState::new(config);
        let rid = uuid::Uuid::new_v4().to_string();
        let token = state
            .maybe_issue_canary(&rid, "/api/v1/test")
            .expect("rate=1.0 must always issue");
        assert!(token.starts_with(ProxyState::CANARY_PREFIX));
        assert_eq!(token.len(), ProxyState::CANARY_PREFIX.len() + 32);
        let path = state
            .canaries
            .get(&token)
            .expect("canary registered")
            .value()
            .1
            .clone();
        assert_eq!(path, "/api/v1/test");
    }

    #[test]
    fn extract_canaries_finds_tokens_in_text() {
        let token = format!(
            "{}{}",
            ProxyState::CANARY_PREFIX,
            uuid::Uuid::new_v4().simple()
        );
        let text = format!("prefix {} suffix bbcanary_ZZZ no-es-hex", token);
        let found = ProxyState::extract_canaries(&text);
        assert_eq!(found, vec![token]);
    }

    #[test]
    fn canary_map_lookup_matches_issued_token() {
        let mut config = GatewayConfig::from_env();
        config.canary_rate = 1.0;
        let state = ProxyState::new(config);
        let token = state
            .maybe_issue_canary(&uuid::Uuid::new_v4().to_string(), "/a")
            .unwrap();
        assert!(state.canaries.contains_key(&token));
        assert!(!state.canaries.contains_key("bbcanary_00000000000000000000000000000000"));
    }
}

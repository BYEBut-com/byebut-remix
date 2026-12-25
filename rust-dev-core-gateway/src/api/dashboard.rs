// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Dashboard API Handlers

use crate::debt::DebtWatcher;
use crate::proxy::ProxyState;
use actix_web::{web, HttpResponse, Responder};
use std::sync::Arc;

pub async fn get_dashboard_summary(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    let routes_summary = data.route_map.get_summary();
    let orphan_routes = data.route_map.get_orphan_routes();

    HttpResponse::Ok().json(serde_json::json!({
        "status": "online",
        "total_observed_routes": routes_summary.len(),
        "orphan_routes_count": orphan_routes.len(),
        "orphan_routes": orphan_routes,
        "routes": routes_summary,
    }))
}

pub async fn get_debt_status(data: web::Data<Arc<DebtWatcher>>) -> impl Responder {
    match data.index().get_snapshot() {
        Some(snapshot) => HttpResponse::Ok().json(serde_json::json!({
            "status": "ok",
            "debt": snapshot,
        })),
        None => HttpResponse::Ok().json(serde_json::json!({
            "status": "pending_first_scan",
            "debt": null,
        })),
    }
}

pub async fn get_upstream_status(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "upstreams": data.config.upstreams
    }))
}

/// GET /api/v1/gateway/metrics — agregados del tráfico observado.
/// Fuente: route_observations en memoria (ventana rolling de 100/ruta).
/// Para historia completa está el JSONL en .agents/data/gateway/.
pub async fn get_gateway_metrics(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    use std::collections::HashMap;

    #[derive(Default)]
    struct Agg {
        requests: u64,
        errors: u64,
        latencies: Vec<u64>,
        security_findings: u64,
    }

    let mut by_upstream: HashMap<String, Agg> = HashMap::new();
    let mut by_route: HashMap<String, Agg> = HashMap::new();
    let mut all_latencies: Vec<u64> = Vec::new();
    let mut blocked: u64 = 0;
    let mut unmapped: u64 = 0;

    for entry in data.route_observations.iter() {
        for obs in entry.value() {
            let up = by_upstream.entry(obs.upstream_target.clone()).or_default();
            up.requests += 1;
            if obs.status_code >= 400 {
                up.errors += 1;
            }
            up.latencies.push(obs.latency_ms);
            up.security_findings += obs.security_findings as u64;

            let route_key = format!("{} {}", obs.method, obs.path);
            let rt = by_route.entry(route_key).or_default();
            rt.requests += 1;
            if obs.status_code >= 400 {
                rt.errors += 1;
            }
            rt.latencies.push(obs.latency_ms);
            rt.security_findings += obs.security_findings as u64;

            all_latencies.push(obs.latency_ms);
            if obs.upstream_target == "blocked" {
                blocked += 1;
            }
            if obs.upstream_target == "unmapped" {
                unmapped += 1;
            }
        }
    }

    fn p95(mut v: Vec<u64>) -> u64 {
        if v.is_empty() {
            return 0;
        }
        v.sort_unstable();
        let idx = ((v.len() as f64 * 0.95).ceil() as usize).saturating_sub(1);
        v.get(idx).copied().unwrap_or(0)
    }
    fn avg(v: &[u64]) -> f64 {
        if v.is_empty() {
            return 0.0;
        }
        v.iter().sum::<u64>() as f64 / v.len() as f64
    }

    let upstreams_json: serde_json::Map<String, serde_json::Value> = by_upstream
        .into_iter()
        .map(|(name, a)| {
            (
                name,
                serde_json::json!({
                    "requests": a.requests,
                    "errors": a.errors,
                    "error_rate": if a.requests > 0 { a.errors as f64 / a.requests as f64 } else { 0.0 },
                    "avg_latency_ms": avg(&a.latencies),
                    "p95_latency_ms": p95(a.latencies),
                    "security_findings": a.security_findings,
                }),
            )
        })
        .collect();

    // Top rutas por latencia promedio (mínimo 3 samples para no premiar ruido)
    let mut route_vec: Vec<(String, f64, u64, u64)> = by_route
        .into_iter()
        .map(|(r, a)| (r, avg(&a.latencies), a.requests, a.errors))
        .collect();
    route_vec.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let slowest_routes: Vec<serde_json::Value> = route_vec
        .iter()
        .filter(|(_, _, n, _)| *n >= 3)
        .take(10)
        .map(|(r, lat, n, e)| {
            serde_json::json!({"route": r, "avg_latency_ms": lat, "requests": n, "errors": e})
        })
        .collect();

    HttpResponse::Ok().json(serde_json::json!({
        "uptime_secs": data.started_at.elapsed().as_secs(),
        "total_requests": data.stats().total_requests_proxied,
        "orphan_route_hits": data.stats().orphan_route_hits,
        "unique_routes": data.stats().unique_routes_observed,
        "global_p95_latency_ms": p95(all_latencies.clone()),
        "blocked_by_guardian": blocked,
        "unmapped_requests": unmapped,
        "enforce_mode": format!("{:?}", data.config.enforce_mode).to_lowercase(),
        "upstreams": upstreams_json,
        "slowest_routes": slowest_routes,
        "note": "ventana rolling en memoria (últimas 100 obs/ruta); historia completa en .agents/data/gateway/*.jsonl",
    }))
}

/// GET /api/v1/gateway/verify-chain — verifica el hash-chain BLAKE3 de
/// todos los JSONL del directorio de la Aduana. Si alguna línea fue
/// editada, borrada o reordenada, el archivo reporta la primera rotura.
/// Esto es lo que convierte el audit trail en evidencia tamper-evident.
pub async fn get_chain_verify(data: web::Data<Arc<ProxyState>>) -> impl Responder {
    let dir = data.traffic_sink.dir().to_path_buf();
    let mut files = Vec::new();
    let mut all_ok = true;

    let entries = match std::fs::read_dir(&dir) {
        Ok(e) => e,
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "error": format!("no se pudo leer {}: {}", dir.display(), e),
            }));
        }
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
            continue;
        }
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        match crate::traffic_log::verify_jsonl_file(&path) {
            Ok(report) => files.push(serde_json::json!({
                "file": name,
                "status": "ok",
                "total_lines": report.total_lines,
                "chained_ok": report.chained_ok,
                "unchained_legacy": report.unchained,
            })),
            Err(reason) => {
                all_ok = false;
                files.push(serde_json::json!({
                    "file": name,
                    "status": "CHAIN_BREAK",
                    "reason": reason,
                }));
            }
        }
    }

    let status_code = if all_ok {
        actix_web::http::StatusCode::OK
    } else {
        actix_web::http::StatusCode::CONFLICT
    };
    HttpResponse::build(status_code).json(serde_json::json!({
        "status": if all_ok { "ok" } else { "chain_break_detected" },
        "dir": dir.display().to_string(),
        "files": files,
    }))
}

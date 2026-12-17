//! API HTTP del sidecar.

use actix_web::{web, HttpResponse};
use rust_tech_lead_sidecar::observer;
use rust_tech_lead_sidecar::safety;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;

use crate::AppState;

pub async fn health(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let llm_ok = state.engine.ping_llm().await;
    HttpResponse::Ok().json(json!({
        "status": "ok",
        "service": "rust-tech-lead-sidecar",
        "mode": state.cfg.mode.as_str(),
        "llm_mesh": llm_ok,
        "uptime_secs": state.started.elapsed().as_secs(),
    }))
}

pub async fn live() -> HttpResponse {
    HttpResponse::Ok().json(json!({"status":"alive","service":"rust-tech-lead-sidecar"}))
}

pub async fn metrics(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let stats = state.stats.lock().await;
    HttpResponse::Ok().json(json!({
        "cycles_run": stats.cycles_run,
        "agents_diagnosed": stats.agents_diagnosed,
        "patches_applied": stats.patches_applied,
        "patches_dry_run": stats.patches_dry_run,
        "patches_review_rejected": stats.patches_review_rejected,
        "verify_failures": stats.verify_failures,
        "rollbacks": stats.rollbacks,
        "llm_errors": stats.llm_errors,
        "uptime_secs": state.started.elapsed().as_secs(),
    }))
}

pub async fn status(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let env_off = std::env::var("BYEBUT_TECHLEAD")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(false);
    let halted = safety::is_halted(&state.cfg.root, env_off);
    let running = *state.running.lock().await;
    let health_map = observer::load_health(&state.cfg.agent_perf_abs(), state.cfg.perf_window_hours);
    HttpResponse::Ok().json(json!({
        "service": "rust-tech-lead-sidecar",
        "mode": state.cfg.mode.as_str(),
        "halted": halted,
        "cycle_running": running,
        "root": state.cfg.root,
        "agents_observed": health_map.len(),
        "interval_secs": state.cfg.cycle_interval_secs,
        "llm_url": state.cfg.llm_url,
        "battery_url": state.cfg.battery_url,
        "allowed_roots": state.cfg.allowed_roots,
    }))
}

pub async fn agents(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let health_map = observer::load_health(&state.cfg.agent_perf_abs(), state.cfg.perf_window_hours);
    let mut ranked: Vec<Value> = health_map
        .values()
        .map(|h| {
            json!({
                "agent": h.agent,
                "total": h.total,
                "successes": h.successes,
                "agent_errors": h.agent_errors,
                "infra_errors": h.infra_errors,
                "caller_errors": h.caller_errors,
                "attributable_rate": h.attributable_rate,
                "avg_ms": h.avg_ms,
                "priority_score": h.priority_score,
            })
        })
        .collect();
    ranked.sort_by(|a, b| {
        b["priority_score"]
            .as_f64()
            .unwrap_or(0.0)
            .partial_cmp(&a["priority_score"].as_f64().unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    HttpResponse::Ok().json(json!({"agents": ranked, "count": ranked.len()}))
}

pub async fn cycles(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let cycles = state.cycles.lock().await;
    HttpResponse::Ok().json(json!({"cycles": *cycles, "count": cycles.len()}))
}

pub async fn audit(state: web::Data<Arc<AppState>>, query: web::Query<AuditQuery>) -> HttpResponse {
    let path = state.cfg.root.join(".agents/data/techlead/audit.jsonl");
    let Ok(content) = std::fs::read_to_string(&path) else {
        return HttpResponse::Ok().json(json!({"entries": [], "count": 0}));
    };
    let n = query.limit.unwrap_or(50).min(500);
    let entries: Vec<Value> = content
        .lines()
        .rev()
        .take(n)
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect();
    HttpResponse::Ok().json(json!({"entries": entries, "count": entries.len()}))
}

#[derive(Deserialize)]
pub struct AuditQuery {
    limit: Option<usize>,
}

#[derive(Deserialize)]
pub struct CycleRequest {
    agent: Option<String>,
}

pub async fn run_cycle(
    state: web::Data<Arc<AppState>>,
    body: web::Json<CycleRequest>,
) -> HttpResponse {
    let agent = body.agent.clone();
    let report = rust_tech_lead_sidecar::cycle::run_cycle(state.get_ref(), agent.as_deref()).await;
    HttpResponse::Ok().json(report)
}

pub async fn improve_agent(
    state: web::Data<Arc<AppState>>,
    path: web::Path<String>,
) -> HttpResponse {
    let name = path.into_inner();
    let report = rust_tech_lead_sidecar::cycle::run_cycle(state.get_ref(), Some(&name)).await;
    HttpResponse::Ok().json(report)
}

pub async fn pending(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let items = rust_tech_lead_sidecar::pending::list(&state.cfg.root);
    let pending_count = items.iter().filter(|v| v.get("status").and_then(|s| s.as_str()) == Some("pending")).count();
    HttpResponse::Ok().json(json!({"items": items, "count": items.len(), "pending": pending_count}))
}

pub async fn approve_pending(
    state: web::Data<Arc<AppState>>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    let report = rust_tech_lead_sidecar::cycle::approve_pending(state.get_ref(), &id).await;
    HttpResponse::Ok().json(report)
}

pub async fn reject_pending(
    state: web::Data<Arc<AppState>>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    let report = rust_tech_lead_sidecar::cycle::reject_pending(state.get_ref(), &id).await;
    HttpResponse::Ok().json(report)
}

pub async fn halt(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let dir = state.cfg.root.join(".agents/data/techlead");
    let _ = std::fs::create_dir_all(&dir);
    let halt = dir.join("HALT");
    let _ = std::fs::write(&halt, format!("halted at {}\n", chrono::Utc::now().to_rfc3339()));
    HttpResponse::Ok().json(json!({"status":"halted","path":halt}))
}

pub async fn resume(state: web::Data<Arc<AppState>>) -> HttpResponse {
    let halt = state.cfg.root.join(".agents/data/techlead/HALT");
    if halt.exists() {
        let _ = std::fs::remove_file(&halt);
    }
    HttpResponse::Ok().json(json!({"status":"resumed"}))
}

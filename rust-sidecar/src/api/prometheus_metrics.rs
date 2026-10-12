//! Prometheus metrics endpoint
//!
//! Exposes internal runtime counters in Prometheus text format (version 0.0.4).
//! No external crate dependency: the format is trivially hand-formatted.
//!
//! Endpoint: GET /metrics
//! Content-Type: text/plain; version=0.0.4

use actix_web::{web, HttpResponse, Responder};
use std::sync::Arc;

use crate::autonomous::subagents::SubagentOrchestrator;
use crate::swarm::SwarmOrchestrator;
use crate::tick_scheduler::TickScheduler;

/// Render a counter metric block.
fn counter_block(name: &str, help: &str, value: u64) -> String {
    format!("# HELP {name} {help}\n# TYPE {name} counter\n{name} {value}\n")
}

/// Render a gauge metric block.
fn gauge_block(name: &str, help: &str, value: f64) -> String {
    format!("# HELP {name} {help}\n# TYPE {name} gauge\n{name} {value}\n")
}

/// GET /metrics — Prometheus text format (version 0.0.4)
pub async fn prometheus_metrics(
    swarm: web::Data<Arc<SwarmOrchestrator>>,
    tick: web::Data<Arc<TickScheduler>>,
    subagents: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    let swarm_snap = swarm.get_metrics().await;
    let tick_snap = tick.get_metrics().await;
    let subagent_snap = subagents.get_metrics().await;

    let mut output = String::with_capacity(2048);

    // ── Swarm counters ────────────────────────────────────────────────────────
    output.push_str(&counter_block(
        "byebut_swarm_messages_total",
        "Total WebSocket/swarm messages processed",
        swarm_snap.total_messages_processed,
    ));
    output.push_str(&counter_block(
        "byebut_swarm_decisions_total",
        "Total autonomous decisions made by swarm agents",
        swarm_snap.total_decisions_made,
    ));
    output.push_str(&counter_block(
        "byebut_swarm_errors_total",
        "Total errors recorded by swarm orchestrator",
        swarm_snap.total_errors,
    ));
    output.push_str(&counter_block(
        "byebut_swarm_circuit_breaker_trips_total",
        "Total circuit-breaker trips in swarm orchestrator",
        swarm_snap.circuit_breaker_trips,
    ));
    output.push_str(&counter_block(
        "byebut_swarm_fallback_used_total",
        "Total times swarm orchestrator fell back to safe defaults",
        swarm_snap.fallback_used,
    ));

    // ── Swarm gauges ──────────────────────────────────────────────────────────
    output.push_str(&gauge_block(
        "byebut_swarm_active_agents",
        "Number of currently registered swarm agents",
        swarm_snap.active_agents_count as f64,
    ));
    output.push_str(&gauge_block(
        "byebut_swarm_avg_latency_ms",
        "Average message processing latency in milliseconds",
        swarm_snap.avg_latency_ms,
    ));
    output.push_str(&gauge_block(
        "byebut_swarm_uptime_seconds",
        "Swarm orchestrator uptime in seconds",
        swarm_snap.uptime_seconds as f64,
    ));

    // ── Tick-scheduler gauges ─────────────────────────────────────────────────
    output.push_str(&counter_block(
        "byebut_tick_frames_total",
        "Total tick-scheduler frames executed",
        tick_snap.total_frames,
    ));
    output.push_str(&counter_block(
        "byebut_tick_deferred_frames_total",
        "Total tick-scheduler frames with at least one deferred group",
        tick_snap.frames_with_deferred,
    ));

    // ── Subagent gauges ───────────────────────────────────────────────────────
    output.push_str(&gauge_block(
        "byebut_subagents_registered",
        "Number of registered specialized subagents",
        subagent_snap.registered_subagents as f64,
    ));
    output.push_str(&counter_block(
        "byebut_subagents_tasks_total",
        "Total subagent tasks processed",
        subagent_snap.total_tasks_processed as u64,
    ));
    output.push_str(&counter_block(
        "byebut_subagents_tasks_successful_total",
        "Total subagent tasks completed successfully",
        subagent_snap.successful_tasks as u64,
    ));
    output.push_str(&counter_block(
        "byebut_subagents_tasks_failed_total",
        "Total subagent tasks that failed",
        subagent_snap.failed_tasks as u64,
    ));

    HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(output)
}

pub fn prometheus_metrics_routes() -> actix_web::Scope {
    web::scope("/metrics").route("", web::get().to(prometheus_metrics))
}

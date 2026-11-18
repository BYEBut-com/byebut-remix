//! Health Summary API - Unified observability dashboard
//!
//! Provides a single endpoint with health status of all system components:
//! - Rust Sidecar (uptime, tick scheduler metrics)
//! - Database (connection status, latency)
//! - Redis (connection status — honest "not_configured" si no hay cliente)
//! - Prediction Engines (estado honesto: viven en :8087, no en este proceso)
//! - Swarm Agents (métricas reales de SwarmOrchestrator + SubagentOrchestrator)
//! - Autonomous Agent (métricas reales del SubagentOrchestrator)

use crate::swarm::SwarmOrchestrator;
use crate::tick_scheduler::TickScheduler;
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::sync::Arc;
use std::time::Instant;
use tracing::info;

use crate::autonomous::subagents::SubagentOrchestrator;

/// Unified health summary response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthSummary {
    pub timestamp: chrono::DateTime<chrono::Utc>,
    pub rust_sidecar: RustSidecarHealth,
    pub database: DatabaseHealth,
    pub redis: RedisHealth,
    pub prediction_engines: PredictionEnginesHealth,
    pub swarm_agents: SwarmAgentsHealth,
    pub autonomous_agent: AutonomousAgentHealth,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RustSidecarHealth {
    pub status: String,
    pub uptime_secs: u64,
    pub tick_scheduler: Option<TickSchedulerHealth>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TickSchedulerHealth {
    pub total_frames: u64,
    pub frames_with_deferred: u64,
    pub frames_with_overbudget: u64,
    pub total_tasks_completed: u64,
    pub total_tasks_deferred: u64,
    pub total_overbudget_ms: u64,
    pub registered_tasks_hint: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseHealth {
    pub status: String,
    pub latency_ms: Option<u64>,
    pub pool_size: u32,
    pub active_connections: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RedisHealth {
    pub status: String,
    pub active_connections: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionEnginesHealth {
    /// "external_sidecar" — los motores de predicción viven en :8087,
    /// no en este proceso. No reportamos métricas que no podemos medir.
    pub status: String,
    pub active: u32,
    pub avg_accuracy: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmAgentsHealth {
    pub status: String,
    pub active_agents: usize,
    pub messages_processed: u64,
    pub decisions_made: u64,
    pub errors: u64,
    pub circuit_breaker_trips: u64,
    pub subagents_registered: usize,
    pub subagent_queue_depth: usize,
    pub subagent_tasks_processed: usize,
    pub subagent_success_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutonomousAgentHealth {
    pub status: String,
    pub registered_subagents: usize,
    pub tasks_processed: usize,
    pub successful_tasks: usize,
    pub failed_tasks: usize,
    pub success_rate: f64,
    pub average_latency_ms: f64,
}

/// Global startup time for uptime calculation
static STARTUP_TIME: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();

/// GET /api/health/summary - Unified health summary
pub async fn health_summary(
    db_pool: web::Data<Arc<PgPool>>,
    tick_scheduler: web::Data<Arc<TickScheduler>>,
    swarm_orchestrator: web::Data<Arc<SwarmOrchestrator>>,
    subagent_orchestrator: web::Data<Arc<SubagentOrchestrator>>,
) -> impl Responder {
    let startup = *STARTUP_TIME.get_or_init(Instant::now);
    let uptime_secs = startup.elapsed().as_secs();

    // Check database health (real query)
    let db_health = check_database_health(&db_pool).await;

    // Redis: el monolito no tiene cliente Redis propio — honesto.
    let redis_health = RedisHealth {
        status: "not_configured".to_string(),
        active_connections: 0,
    };

    // Prediction engines viven en rust-prediction-sidecar (:8087).
    let prediction_health = PredictionEnginesHealth {
        status: "external_sidecar".to_string(),
        active: 0,
        avg_accuracy: None,
    };

    // Métricas reales del swarm
    let swarm_metrics = swarm_orchestrator.get_metrics().await;
    let sub_metrics = subagent_orchestrator.get_metrics().await;
    let swarm_health = SwarmAgentsHealth {
        status: if swarm_metrics.total_errors > swarm_metrics.total_decisions_made / 2
            && swarm_metrics.total_decisions_made > 0
        {
            "degraded".to_string()
        } else {
            "healthy".to_string()
        },
        active_agents: swarm_metrics.active_agents_count,
        messages_processed: swarm_metrics.total_messages_processed,
        decisions_made: swarm_metrics.total_decisions_made,
        errors: swarm_metrics.total_errors,
        circuit_breaker_trips: swarm_metrics.circuit_breaker_trips,
        subagents_registered: sub_metrics.registered_subagents,
        subagent_queue_depth: sub_metrics.queue_depth,
        subagent_tasks_processed: sub_metrics.total_tasks_processed,
        subagent_success_rate: sub_metrics.success_rate,
    };

    let autonomous_health = AutonomousAgentHealth {
        status: if sub_metrics.registered_subagents > 0 {
            "active".to_string()
        } else {
            "idle".to_string()
        },
        registered_subagents: sub_metrics.registered_subagents,
        tasks_processed: sub_metrics.total_tasks_processed,
        successful_tasks: sub_metrics.successful_tasks,
        failed_tasks: sub_metrics.failed_tasks,
        success_rate: sub_metrics.success_rate,
        average_latency_ms: sub_metrics.average_latency_ms,
    };

    // Tick scheduler metrics reales
    let tick_metrics = tick_scheduler.get_metrics().await;
    let tick_health = TickSchedulerHealth {
        total_frames: tick_metrics.total_frames,
        frames_with_deferred: tick_metrics.frames_with_deferred,
        frames_with_overbudget: tick_metrics.frames_with_overbudget,
        total_tasks_completed: tick_metrics.total_tasks_completed,
        total_tasks_deferred: tick_metrics.total_tasks_deferred,
        total_overbudget_ms: tick_metrics.total_overbudget_ms,
        registered_tasks_hint: tick_metrics.group_metrics.len(),
    };

    let summary = HealthSummary {
        timestamp: chrono::Utc::now(),
        rust_sidecar: RustSidecarHealth {
            status: "healthy".to_string(),
            uptime_secs,
            tick_scheduler: Some(tick_health),
        },
        database: db_health,
        redis: redis_health,
        prediction_engines: prediction_health,
        swarm_agents: swarm_health,
        autonomous_agent: autonomous_health,
    };

    info!(
        "[HealthSummary] Generated health summary: rust=healthy, db={}, swarm_agents={}",
        summary.database.status, summary.swarm_agents.active_agents
    );

    HttpResponse::Ok().json(summary)
}

async fn check_database_health(pool: &PgPool) -> DatabaseHealth {
    let start = Instant::now();

    match sqlx::query("SELECT 1").fetch_one(pool).await {
        Ok(_) => {
            let latency_ms = start.elapsed().as_millis() as u64;
            DatabaseHealth {
                status: "healthy".to_string(),
                latency_ms: Some(latency_ms),
                pool_size: pool.size(),
                active_connections: pool.num_idle() as u32,
            }
        }
        Err(e) => {
            tracing::error!("[HealthSummary] Database health check failed: {:?}", e);
            DatabaseHealth {
                status: "unhealthy".to_string(),
                latency_ms: None,
                pool_size: 0,
                active_connections: 0,
            }
        }
    }
}

pub fn health_summary_routes() -> actix_web::Scope {
    actix_web::web::scope("/health").route("/summary", web::get().to(health_summary))
}

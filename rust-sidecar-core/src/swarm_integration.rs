//! SWARM_HARNESS integration with Supabase for multi-tenant traceability
//!
//! This module implements TraceSink for Supabase, enabling:
//! - Multi-tenant decision trace storage
//! - Deviation recording for audit trails
//! - Correlation ID tracking for debugging

use anyhow::{Context, Result};
use sqlx::PgPool;
use std::sync::{Mutex, MutexGuard, OnceLock};
use swarm_harness::{DecisionTrace, Deviation, TraceSink};
use tracing::{error, info, warn};

/// Supabase-backed TraceSink for multi-tenant swarm traceability
pub struct SupabaseTraceSink {
    pool: PgPool,
}

impl SupabaseTraceSink {
    /// Create a new SupabaseTraceSink with a database connection pool
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Initialize the required tables if they don't exist
    pub async fn init_tables(&self) -> Result<()> {
        // Create swarm_decision_traces table
        // NOTE: raw_sql (simple query protocol) — sqlx::query uses the
        // extended protocol which rejects multi-statement strings.
        sqlx::raw_sql(
            r#"
            CREATE TABLE IF NOT EXISTS swarm_decision_traces (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ts_unix_ms BIGINT NOT NULL,
                tenant_id TEXT NOT NULL,
                correlation_id TEXT NOT NULL,
                agent TEXT NOT NULL,
                action TEXT NOT NULL,
                autonomy TEXT NOT NULL,
                gate TEXT NOT NULL,
                was_executed BOOLEAN NOT NULL,
                pending_approval BOOLEAN NOT NULL,
                deviation_id TEXT,
                why TEXT NOT NULL,
                sensor_hits JSONB NOT NULL DEFAULT '[]'::jsonb,
                created_at TIMESTAMPTZ DEFAULT NOW()
            );
            
            CREATE INDEX IF NOT EXISTS idx_swarm_traces_tenant ON swarm_decision_traces(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_swarm_traces_correlation ON swarm_decision_traces(correlation_id);
            CREATE INDEX IF NOT EXISTS idx_swarm_traces_ts ON swarm_decision_traces(ts_unix_ms);
            "#
        )
        .execute(&self.pool)
        .await
        .context("Failed to create swarm_decision_traces table")?;

        // Create swarm_deviations table
        sqlx::raw_sql(
            r#"
            CREATE TABLE IF NOT EXISTS swarm_deviations (
                id TEXT PRIMARY KEY,
                tenant_id TEXT NOT NULL,
                correlation_id TEXT NOT NULL,
                agent TEXT NOT NULL,
                action TEXT NOT NULL,
                kind TEXT NOT NULL,
                when_unix_ms BIGINT NOT NULL,
                where_detail TEXT NOT NULL,
                why TEXT NOT NULL,
                loop_n INTEGER NOT NULL,
                correction TEXT NOT NULL,
                sensor_hits JSONB NOT NULL DEFAULT '[]'::jsonb,
                created_at TIMESTAMPTZ DEFAULT NOW()
            );
            
            CREATE INDEX IF NOT EXISTS idx_swarm_deviations_tenant ON swarm_deviations(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_swarm_deviations_correlation ON swarm_deviations(correlation_id);
            "#
        )
        .execute(&self.pool)
        .await
        .context("Failed to create swarm_deviations table")?;

        info!("SWARM_HARNESS Supabase tables initialized");
        Ok(())
    }
}

impl TraceSink for SupabaseTraceSink {
    fn record_decision(&mut self, t: DecisionTrace) {
        let pool = self.pool.clone();
        let tenant_id = t.tenant_id.clone();
        let correlation_id = t.correlation_id.clone();

        tokio::spawn(async move {
            // Convert sensor hits to JSON
            let sensor_hits_json =
                serde_json::to_value(&t.hits).unwrap_or_else(|_| serde_json::Value::Array(vec![]));

            let result = sqlx::query(
                r#"
                INSERT INTO swarm_decision_traces (
                    ts_unix_ms, tenant_id, correlation_id, agent, action,
                    autonomy, gate, was_executed, pending_approval,
                    deviation_id, why, sensor_hits
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                "#,
            )
            .bind(t.ts_unix_ms as i64)
            .bind(&t.tenant_id)
            .bind(&t.correlation_id)
            .bind(t.agent.as_str())
            .bind(&t.action)
            .bind(format!("{:?}", t.autonomy))
            .bind(&t.gate)
            .bind(t.was_executed)
            .bind(t.pending_approval)
            .bind(&t.deviation_id)
            .bind(&t.why)
            .bind(sensor_hits_json)
            .execute(&pool)
            .await;

            match result {
                Ok(_) => {
                    info!(
                        "SWARM decision recorded: tenant={}, correlation={}, agent={}, action={}",
                        tenant_id,
                        correlation_id,
                        t.agent.as_str(),
                        t.action
                    );
                }
                Err(e) => {
                    error!(
                        "Failed to record SWARM decision: tenant={}, correlation={}, error={}",
                        tenant_id, correlation_id, e
                    );
                }
            }
        });
    }

    fn record_deviation(&mut self, d: Deviation) {
        let pool = self.pool.clone();
        let tenant_id = d.tenant_id.clone();
        let correlation_id = d.correlation_id.clone();
        let deviation_id = d.id.clone();

        tokio::spawn(async move {
            // Convert sensor hits to JSON
            let sensor_hits_json = serde_json::to_value(&d.sensor_hits)
                .unwrap_or_else(|_| serde_json::Value::Array(vec![]));

            let result = sqlx::query(
                r#"
                INSERT INTO swarm_deviations (
                    id, tenant_id, correlation_id, agent, action,
                    kind, when_unix_ms, where_detail, why,
                    loop_n, correction, sensor_hits
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                "#,
            )
            .bind(&d.id)
            .bind(&d.tenant_id)
            .bind(&d.correlation_id)
            .bind(d.agent.as_str())
            .bind(&d.action)
            .bind(format!("{:?}", d.kind))
            .bind(d.when_unix_ms as i64)
            .bind(&d.where_detail)
            .bind(&d.why)
            .bind(d.loop_n as i32)
            .bind(format!("{:?}", d.correction))
            .bind(sensor_hits_json)
            .execute(&pool)
            .await;

            match result {
                Ok(_) => {
                    warn!(
                        "SWARM deviation recorded: tenant={}, correlation={}, id={}, kind={:?}",
                        tenant_id, correlation_id, deviation_id, d.kind
                    );
                }
                Err(e) => {
                    error!(
                        "Failed to record SWARM deviation: tenant={}, correlation={}, id={}, error={}",
                        tenant_id, correlation_id, deviation_id, e
                    );
                }
            }
        });
    }
}

/// Global SWARM_HARNESS instance for the sidecar.
///
/// Stored behind `OnceLock` + `Mutex` to avoid `static mut` (Rust 2024
/// `static_mut_refs` lint) while keeping interior-mutability semantics:
/// readers obtain a `MutexGuard` that dereferences to `&mut T`.
static GLOBAL_HARNESS: OnceLock<Mutex<swarm_harness::SwarmHarness>> = OnceLock::new();
static GLOBAL_SINK: OnceLock<Mutex<SupabaseTraceSink>> = OnceLock::new();

/// Initialize the global SWARM_HARNESS with Supabase backend
pub async fn init_swarm_harness(pool: PgPool) -> Result<()> {
    let sink = SupabaseTraceSink::new(pool.clone());
    sink.init_tables().await?;

    if GLOBAL_HARNESS
        .set(Mutex::new(swarm_harness::SwarmHarness::new()))
        .is_err()
    {
        warn!("SWARM_HARNESS already initialized, keeping existing instance");
    }
    if GLOBAL_SINK.set(Mutex::new(sink)).is_err() {
        warn!("SWARM_HARNESS sink already initialized, keeping existing instance");
    }

    info!("SWARM_HARNESS initialized with Supabase backend");
    Ok(())
}

/// Get the global SWARM_HARNESS instance
pub fn get_harness() -> Option<MutexGuard<'static, swarm_harness::SwarmHarness>> {
    GLOBAL_HARNESS.get()?.lock().ok()
}

/// Get the global TraceSink
pub fn get_sink() -> Option<MutexGuard<'static, SupabaseTraceSink>> {
    GLOBAL_SINK.get()?.lock().ok()
}

/// Hook into the dispatcher before executing an agent action
pub fn before_dispatch_hook(
    tenant_id: &str,
    correlation_id: &str,
    agent: Option<swarm_harness::SwarmAgent>,
    action: &str,
    meta: std::collections::HashMap<String, String>,
    payload_bytes_len: u64,
    learning_delta: Option<f64>,
    explanation: &str,
) -> swarm_harness::GateDecision {
    let mut harness = match get_harness() {
        Some(h) => h,
        None => {
            error!("SWARM_HARNESS not initialized, allowing action without gatekeeping");
            return swarm_harness::GateDecision::Execute;
        }
    };

    let mut sink = match get_sink() {
        Some(s) => s,
        None => {
            error!("SWARM_HARNESS sink not initialized, allowing action without traceability");
            return swarm_harness::GateDecision::Execute;
        }
    };

    let input = swarm_harness::DispatchInput {
        tenant_id: tenant_id.to_string(),
        correlation_id: correlation_id.to_string(),
        agent,
        action: action.to_string(),
        meta,
        payload_bytes_len,
        learning_delta,
        explanation: explanation.to_string(),
    };

    harness.before_dispatch(input, &mut *sink)
}

/// Set autonomy level for a tenant
pub fn set_tenant_autonomy(tenant_id: &str, level: swarm_harness::AutonomyLevel) {
    if let Some(mut harness) = get_harness() {
        harness.set_autonomy(tenant_id, level);
        info!(
            "SWARM_HARNESS autonomy set: tenant={}, level={:?}",
            tenant_id, level
        );
    }
}

/// Get autonomy level for a tenant
pub fn get_tenant_autonomy(tenant_id: &str) -> swarm_harness::AutonomyLevel {
    match get_harness() {
        Some(harness) => harness.autonomy(tenant_id),
        None => swarm_harness::AutonomyLevel::Shadow,
    }
}

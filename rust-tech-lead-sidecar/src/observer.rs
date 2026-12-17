//! Observer — lee agent_perf.jsonl y computa salud por agente.
//!
//! Señales: success_rate en ventana, failure_rate, latencia promedio,
//! failure_kind (infra/caller/agent) — los errores de infra/caller NO
//! penalizan al agente (misma doctrina que silicon.rs).

use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Debug, Deserialize)]
struct PerfRecord {
    agent_name: String,
    #[allow(dead_code)]
    task_type: String,
    success: bool,
    #[serde(default)]
    execution_time_ms: u64,
    #[serde(default)]
    failure_kind: Option<String>,
    #[serde(default)]
    recorded_at: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct AgentHealth {
    pub agent: String,
    pub total: u64,
    pub agent_errors: u64,
    pub infra_errors: u64,
    pub caller_errors: u64,
    pub successes: u64,
    pub avg_ms: u64,
    /// success_rate sobre ejecuciones atribuibles al agente
    /// (excluye infra_error y caller_error).
    pub attributable_rate: f64,
    /// failure_rate crudo (incluye todo).
    pub raw_failure_rate: f64,
    /// Score de priorización para TECH_LEAD (mayor = mejorar primero).
    pub priority_score: f64,
    // ── Recencia (últimas 24h) ──────────────────────────────────────
    // Un bug fixeado hace 3 días no debe seguir penalizando al agente
    // (pasó con DuoOrchestrator: verifier_param_overrides ya existía
    // pero agent_perf de 7d mostraba 11.8% → falso positivo).
    pub recent_total: u64,
    pub recent_agent_errors: u64,
    pub recent_successes: u64,
    /// success_rate atribuible en ventana de 24h (None si sin datos).
    pub recent_rate: Option<f64>,
}

/// Parsea el JSONL completo y agrega por agente dentro de la ventana.
pub fn load_health(path: &PathBuf, window_hours: u64) -> HashMap<String, AgentHealth> {
    let Ok(content) = std::fs::read_to_string(path) else {
        return HashMap::new();
    };
    let cutoff = Utc::now() - Duration::hours(window_hours as i64);
    let recent_cutoff = Utc::now() - Duration::hours(24);
    let mut map: HashMap<String, AgentHealth> = HashMap::new();

    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(rec) = serde_json::from_str::<PerfRecord>(line) else {
            continue;
        };
        // Filtro de ventana por recorded_at si existe; si no, incluir
        // (records viejos sin timestamp se asumen recientes por tail-read).
        let mut is_recent = false;
        if let Some(ts) = &rec.recorded_at {
            if let Ok(dt) = DateTime::parse_from_rfc3339(ts) {
                let dt = dt.with_timezone(&Utc);
                if dt < cutoff {
                    continue;
                }
                is_recent = dt >= recent_cutoff;
            }
        }
        let h = map.entry(rec.agent_name.clone()).or_default();
        h.agent = rec.agent_name.clone();
        h.total += 1;
        h.avg_ms = h
            .avg_ms
            .saturating_mul(h.total.saturating_sub(1))
            .saturating_add(rec.execution_time_ms)
            / h.total;
        if rec.success {
            h.successes += 1;
        }
        let kind = rec.failure_kind.as_deref();
        let is_infra = kind == Some("infra_error");
        let is_caller = kind == Some("caller_error");
        match kind {
            Some("infra_error") => h.infra_errors += 1,
            Some("caller_error") => h.caller_errors += 1,
            _ if !rec.success => h.agent_errors += 1,
            _ => {}
        }
        if is_recent {
            h.recent_total += 1;
            if rec.success {
                h.recent_successes += 1;
            } else if !is_infra && !is_caller {
                h.recent_agent_errors += 1;
            }
        }
    }

    for h in map.values_mut() {
        let attributable = h.total.saturating_sub(h.infra_errors + h.caller_errors);
        h.attributable_rate = if attributable > 0 {
            h.successes as f64 / attributable as f64
        } else {
            1.0 // sin datos atribuibles → no penalizar
        };
        h.raw_failure_rate = if h.total > 0 {
            1.0 - (h.successes as f64 / h.total as f64)
        } else {
            0.0
        };
        // recent_rate: atribuible sobre últimas 24h. Los contadores
        // dedicated (recent_successes + recent_agent_errors) ya excluyen
        // infra/caller en el loop. None si <3 registros — muestra
        // insuficiente, no inventar señal.
        let recent_attr = h.recent_successes + h.recent_agent_errors;
        h.recent_rate = if recent_attr >= 3 {
            Some(h.recent_successes as f64 / recent_attr as f64)
        } else {
            None
        };
        // Score: falla más + más volumen = más urgente. La ventana de 24h
        // pesa 65% cuando hay datos — un bug fixeado ayer no debe seguir
        // encabezando la cola (DuoOrchestrator 2026-12-17).
        let volume = (h.total as f64).min(100.0) / 100.0;
        let window_fail = 1.0 - h.attributable_rate;
        let effective_fail = match h.recent_rate {
            Some(rr) => 0.65 * (1.0 - rr) + 0.35 * window_fail,
            None => window_fail,
        };
        // Bonus de urgencia: muchos errores AGENTE en 24h aunque la tasa
        // reciente sea mixta (fallos nuevos detectables antes que el
        // promedio de 7d los diluya).
        let recent_pressure = (h.recent_agent_errors as f64 / 10.0).min(3.0);
        h.priority_score = effective_fail * 100.0 * volume
            + h.agent_errors as f64 * 2.0
            + recent_pressure * 15.0;
    }
    map
}

/// Últimas N líneas crudas del JSONL (para contexto de errores recientes).
pub fn tail_records(path: &PathBuf, n: usize) -> Vec<serde_json::Value> {
    let Ok(content) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    content
        .lines()
        .rev()
        .take(n)
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect()
}

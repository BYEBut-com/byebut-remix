// src/autonomous/subagents/state_inspector.rs
//! Visibilidad del estado interno del sistema de sub‑agentes.
//!
//! Expone un snapshot en tiempo real de:
//! - Tareas activas (en ejecución)
//! - Tareas completadas (últimas N)
//! - Tareas en cola pendientes
//! - Métricas de rendimiento acumuladas
//!
//! El endpoint `GET /api/v1/subagents/state` retorna un `SubagentSystemState`.

use crate::autonomous::subagents::cancellation::ACTIVE_TOKENS;
use crate::autonomous::subagents::streaming_subagent::GLOBAL_HUB;
use chrono::{DateTime, Utc};
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::RwLock;

// ─── Contadores globales atómicos ─────────────────────────────────────────────

static TASKS_SUBMITTED: AtomicU64 = AtomicU64::new(0);
static TASKS_COMPLETED: AtomicU64 = AtomicU64::new(0);
static TASKS_FAILED: AtomicU64 = AtomicU64::new(0);
static TASKS_CANCELLED: AtomicU64 = AtomicU64::new(0);

// ─── Historial de tareas completadas ─────────────────────────────────────────

const MAX_HISTORY: usize = 50;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskHistoryEntry {
    pub task_id: String,
    pub description: String,
    pub status: String, // "completed" | "failed" | "cancelled"
    pub duration_ms: u64,
    pub finished_at: DateTime<Utc>,
}

pub static TASK_HISTORY: Lazy<Arc<RwLock<VecDeque<TaskHistoryEntry>>>> =
    Lazy::new(|| Arc::new(RwLock::new(VecDeque::with_capacity(MAX_HISTORY))));

/// Registra una tarea finalizada en el historial y actualiza contadores.
pub async fn record_task_finished(entry: TaskHistoryEntry) {
    match entry.status.as_str() {
        "completed" => {
            TASKS_COMPLETED.fetch_add(1, Ordering::Relaxed);
        }
        "failed" => {
            TASKS_FAILED.fetch_add(1, Ordering::Relaxed);
        }
        "cancelled" => {
            TASKS_CANCELLED.fetch_add(1, Ordering::Relaxed);
        }
        _ => {}
    }
    let mut history = TASK_HISTORY.write().await;
    if history.len() >= MAX_HISTORY {
        history.pop_front();
    }
    history.push_back(entry);
}

/// Registra que una tarea fue enviada al sistema.
pub fn record_task_submitted() {
    TASKS_SUBMITTED.fetch_add(1, Ordering::Relaxed);
}

// ─── Snapshot ─────────────────────────────────────────────────────────────────

/// Estado completo del sistema de sub‑agentes en un instante dado.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubagentSystemState {
    pub snapshot_at: DateTime<Utc>,
    /// IDs de tareas actualmente en ejecución (con tokens de cancelación vivos).
    pub active_task_ids: Vec<String>,
    /// Número de suscriptores WebSocket activos en el hub de streaming.
    pub active_ws_subscribers: usize,
    /// Métricas acumuladas.
    pub metrics: SystemMetrics,
    /// Últimas tareas terminadas (max 50).
    pub recent_history: Vec<TaskHistoryEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub total_submitted: u64,
    pub total_completed: u64,
    pub total_failed: u64,
    pub total_cancelled: u64,
}

/// Construye un snapshot del estado actual del sistema.
pub async fn take_snapshot() -> SubagentSystemState {
    let active_task_ids: Vec<String> = ACTIVE_TOKENS.iter().map(|e| e.key().clone()).collect();

    let active_ws_subscribers = GLOBAL_HUB.subscribers.read().await.len();

    let metrics = SystemMetrics {
        total_submitted: TASKS_SUBMITTED.load(Ordering::Relaxed),
        total_completed: TASKS_COMPLETED.load(Ordering::Relaxed),
        total_failed: TASKS_FAILED.load(Ordering::Relaxed),
        total_cancelled: TASKS_CANCELLED.load(Ordering::Relaxed),
    };

    let history = TASK_HISTORY.read().await;
    let recent_history: Vec<TaskHistoryEntry> = history.iter().cloned().collect();

    SubagentSystemState {
        snapshot_at: Utc::now(),
        active_task_ids,
        active_ws_subscribers,
        metrics,
        recent_history,
    }
}

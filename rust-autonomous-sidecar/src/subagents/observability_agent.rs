//! ObservabilityAgent — consume alertas de Prometheus/Alertmanager y las
//! convierte en trabajo para los demás agentes.
//!
//! Antes de este agente la cadena de observabilidad era write-only:
//! Prometheus evaluaba 15 reglas y Alertmanager las agrupaba, pero nadie
//! las leía. Este agente cierra ese loop:
//!
//! - `GET {ALERTMANAGER_URL}/api/v2/alerts` → alertas activas, clasificadas
//!   por severidad, con `suggested_tasks` mapeados a agentes reales del
//!   registry (AutoRepairAgent, PerformanceTestAgent, SecurityAgent, ...).
//! - `crate::event_hub::stats_snapshot()` → salud del propio swarm: top
//!   agentes por failure_rate (los eventos `agent.completed` del bus).
//! - `auto_dispatch=true` (o `BYEBUT_OBSERVABILITY_AUTODISPATCH=on`):
//!   dispara remediaciones vía `POST {SELF_URL}/api/v1/subagents/execute`
//!   — self-call HTTP al propio sidecar, con `x-sidecar-key` si
//!   `SIDECAR_API_KEY` está configurada. Default OFF.
//!
//! Niveles de autonomía (2026-11-16):
//! - Nivel 1 (actual): solo auto-ejecuta diagnósticos READ-ONLY de la
//!   `DIAGNOSTIC_ALLOWLIST` — agentes que analizan y reportan pero no
//!   tocan archivos, procesos ni config (verificado en sus `execute`).
//!   Todo lo demás sigue siendo `suggested_tasks` para decisión humana.
//! - Cooldown por fingerprint de alerta (`DISPATCH_COOLDOWN`): la misma
//!   alerta no re-dispara dentro de la ventana — corta loops
//!   alerta→dispatch→alerta.
//! - Nivel 2 (futuro, NO implementado): remediaciones reversibles con
//!   allowlist explícita + audit log. Requiere diseño aparte.
//!
//! Config:
//! - `ALERTMANAGER_URL` (default http://127.0.0.1:9093)
//! - `SELF_URL` (default http://127.0.0.1:{RUST_AUTONOMOUS_SIDECAR_PORT|8084})
//! - `BYEBUT_OBSERVABILITY_AUTODISPATCH` — "on"/"1"/"true" habilita dispatch.
//! - Parámetros del task: `mode` ("full" default | "alerts" | "events"),
//!   `max_dispatch` (default 3), `alertmanager_url`, `auto_dispatch`.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::collections::HashMap;

const DEFAULT_ALERTMANAGER: &str = "http://127.0.0.1:9093";
const DEFAULT_SELF_PORT: u16 = 8084;
const MAX_ALERTS_REPORTED: usize = 50;
const ALERT_FETCH_TIMEOUT_SECS: u64 = 5;
const DISPATCH_TIMEOUT_SECS: u64 = 120;
/// Ventana de cooldown por fingerprint de alerta — evita loops de
/// re-dispatch cuando la remediación no resuelve la causa raíz.
const DISPATCH_COOLDOWN: std::time::Duration = std::time::Duration::from_secs(30 * 60);

/// Nivel 1 — diagnósticos read-only que SÍ pueden auto-ejecutarse.
/// Verificado 2026-11-16 leyendo cada `execute`: ninguno escribe archivos,
/// mata procesos ni toca config — producen reportes/findings.
/// `PerformanceTestAgent` (load tests reales) y `TestExecutionAgent`
/// (corre cargo/npm) quedan FUERA a propósito.
const DIAGNOSTIC_ALLOWLIST: &[(&str, &str)] = &[
    ("AutoRepairAgent", "auto_repair"),   // análisis SPARK, no aplica fixes
    ("SecurityAgent", "security"),        // audit de snippet, read-only
    ("DebtTrackerAgent", "debt_scan"),    // scan DIANA del directorio
    ("PlanningAgent", "plan"),            // genera planes, no ejecuta
];

fn is_diagnostic(agent_name: &str, task_type: &str) -> bool {
    DIAGNOSTIC_ALLOWLIST.contains(&(agent_name, task_type))
}

/// Fingerprint equivalente calculado desde una entrada `suggested_tasks`
/// (que ya trae alert_context en parameters.alert, no el alert crudo).
fn suggested_fingerprint(s: &Value) -> String {
    let ctx = s.pointer("/parameters/alert").cloned().unwrap_or(Value::Null);
    let sidecar = ctx
        .pointer("/labels/sidecar")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    format!(
        "{}|{}|{}",
        s.get("alertname").and_then(|v| v.as_str()).unwrap_or(""),
        s.get("severity").and_then(|v| v.as_str()).unwrap_or(""),
        sidecar
    )
}

/// Registro de dispatches recientes: fingerprint → timestamp.
/// `Mutex` porque `execute` puede correr concurrente en distintos workers.
fn dispatch_log() -> &'static std::sync::Mutex<std::collections::HashMap<String, std::time::Instant>> {
    static LOG: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<String, std::time::Instant>>,
    > = std::sync::OnceLock::new();
    LOG.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

/// true si la alerta ya fue despachada dentro del cooldown.
fn in_cooldown(fingerprint: &str) -> bool {
    let Ok(log) = dispatch_log().lock() else { return false };
    log.get(fingerprint)
        .map(|ts| ts.elapsed() < DISPATCH_COOLDOWN)
        .unwrap_or(false)
}

fn mark_dispatched(fingerprint: &str) {
    if let Ok(mut log) = dispatch_log().lock() {
        // Prune perezoso: acota el mapa si se acumulan fingerprints viejos.
        if log.len() > 256 {
            let cutoff = std::time::Instant::now() - DISPATCH_COOLDOWN;
            log.retain(|_, ts| *ts > cutoff);
        }
        log.insert(fingerprint.to_string(), std::time::Instant::now());
    }
}

pub struct ObservabilityAgent {
    client: reqwest::Client,
}

impl std::fmt::Debug for ObservabilityAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ObservabilityAgent").finish()
    }
}

impl Clone for ObservabilityAgent {
    fn clone(&self) -> Self {
        Self {
            client: self.client.clone(),
        }
    }
}

impl ObservabilityAgent {
    pub fn new() -> Self {
        Self {
            client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(ALERT_FETCH_TIMEOUT_SECS))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }
}

impl Default for ObservabilityAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn alertmanager_url(task: &Task) -> String {
    task.parameters
        .get("alertmanager_url")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .or_else(|| std::env::var("ALERTMANAGER_URL").ok())
        .unwrap_or_else(|| DEFAULT_ALERTMANAGER.to_string())
        .trim_end_matches('/')
        .to_string()
}

fn self_url() -> String {
    if let Ok(url) = std::env::var("SELF_URL") {
        return url.trim_end_matches('/').to_string();
    }
    let port = std::env::var("RUST_AUTONOMOUS_SIDECAR_PORT")
        .ok()
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(DEFAULT_SELF_PORT);
    format!("http://127.0.0.1:{}", port)
}

fn auto_dispatch_enabled(task: &Task) -> bool {
    if let Some(v) = task.parameters.get("auto_dispatch").and_then(|v| v.as_bool()) {
        return v;
    }
    std::env::var("BYEBUT_OBSERVABILITY_AUTODISPATCH")
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "on" | "1" | "true" | "yes"))
        .unwrap_or(false)
}

/// Nivel 2 — auto-reparación real vía ServiceGuardianAgent.
/// Gate propio: `repair_autodispatch=true` en parameters o
/// `BYEBUT_REPAIR_AUTODISPATCH=on`. Independiente del nivel 1.
fn repair_autodispatch_enabled(task: &Task) -> bool {
    if let Some(v) = task.parameters.get("repair_autodispatch").and_then(|v| v.as_bool()) {
        return v;
    }
    std::env::var("BYEBUT_REPAIR_AUTODISPATCH")
        .map(|v| matches!(v.trim().to_lowercase().as_str(), "on" | "1" | "true" | "yes"))
        .unwrap_or(false)
}

/// GET /api/v2/alerts de Alertmanager. Devuelve (reachable, alerts).
/// Reachable=false NO es error del agente: el reporte sale degradado y
/// honesto (mismo patrón fail-open del factcheck gate).
async fn fetch_alerts(
    client: &reqwest::Client,
    base_url: &str,
) -> (bool, Vec<Value>) {
    match client
        .get(format!("{}/api/v2/alerts", base_url))
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            match resp.json::<Vec<Value>>().await {
                Ok(alerts) => (true, alerts),
                Err(e) => {
                    tracing::warn!("ObservabilityAgent: alerts bad JSON: {}", e);
                    (true, Vec::new())
                }
            }
        }
        Ok(resp) => {
            tracing::warn!("ObservabilityAgent: alerts HTTP {}", resp.status());
            (false, Vec::new())
        }
        Err(e) => {
            tracing::debug!("ObservabilityAgent: alertmanager unreachable: {}", e);
            (false, Vec::new())
        }
    }
}

fn severity_of(alert: &Value) -> String {
    alert
        .pointer("/labels/severity")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string()
}

fn alert_name(alert: &Value) -> String {
    alert
        .pointer("/labels/alertname")
        .and_then(|v| v.as_str())
        .unwrap_or("unnamed")
        .to_string()
}

/// Mapea una alerta a un agente real del registry + task_type. Las reglas
/// son por keyword sobre alertname/summary — conservadoras: lo que no
/// matchea cae a AutoRepairAgent (reporte + findings, no ejecuta fix solo).
fn suggested_agent(alert: &Value) -> (&'static str, &'static str) {
    let name = alert_name(alert).to_lowercase();
    let summary = alert
        .pointer("/annotations/summary")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let hay = format!("{} {}", name, summary);

    if hay.contains("security") || hay.contains("vulnerab") || hay.contains("cve") {
        ("SecurityAgent", "security")
    } else if hay.contains("latency") || hay.contains("slow") || hay.contains("perf")
        || hay.contains("p95") || hay.contains("response_time")
    {
        ("PerformanceTestAgent", "performance")
    } else if hay.contains("test") || hay.contains("coverage") || hay.contains("flaky") {
        ("TestExecutionAgent", "test")
    } else if hay.contains("debt") || hay.contains("complexity") {
        ("DebtTrackerAgent", "debt_scan")
    } else if hay.contains("disk") || hay.contains("memory") || hay.contains("oom")
        || hay.contains("cpu") || hay.contains("resource") || hay.contains("capacity")
    {
        ("PlanningAgent", "plan")
    } else {
        ("AutoRepairAgent", "auto_repair")
    }
}

/// Serializa el contexto mínimo de la alerta para los parameters del task
/// de remediación — sin labels/annotations completos (payload chico).
fn alert_context(alert: &Value) -> Value {
    json!({
        "alertname": alert_name(alert),
        "severity": severity_of(alert),
        "state": alert.pointer("/status/state").and_then(|v| v.as_str()).unwrap_or("unknown"),
        "starts_at": alert.get("startsAt").cloned().unwrap_or(Value::Null),
        "summary": alert.pointer("/annotations/summary").and_then(|v| v.as_str()).unwrap_or(""),
        "description": alert.pointer("/annotations/description").and_then(|v| v.as_str()).unwrap_or("").chars().take(500).collect::<String>(),
        "labels": alert.get("labels").cloned().unwrap_or(json!({})),
    })
}

/// Dispara una tarea de remediación contra el propio sidecar
/// (`POST /api/v1/subagents/execute`). Honesto: devuelve el resultado HTTP
/// por dispatch, nunca simula éxito.
async fn dispatch_task(
    client: &reqwest::Client,
    task_type: &str,
    agent_name: &str,
    parameters: Value,
) -> Value {
    let url = format!("{}/api/v1/subagents/execute", self_url());
    let mut req = client
        .post(&url)
        .timeout(std::time::Duration::from_secs(DISPATCH_TIMEOUT_SECS))
        .json(&json!({
            "task_type": task_type,
            "agent_name": agent_name,
            "parameters": parameters,
            "task_id": format!("obs-{}", uuid::Uuid::new_v4()),
        }));
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    // Firma HMAC por request (anti-TOFU): el guard del propio sidecar
    // la verifica; path sin query ni host.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(
        req,
        "POST",
        "/api/v1/subagents/execute",
    );
    match req.send().await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let body = resp.json::<Value>().await.unwrap_or(json!({}));
            json!({
                "agent_name": agent_name,
                "task_type": task_type,
                "http_status": status,
                "success": body.get("success").and_then(|v| v.as_bool()).unwrap_or(false),
                "error": body.get("error").cloned().unwrap_or(Value::Null),
            })
        }
        Err(e) => json!({
            "agent_name": agent_name,
            "task_type": task_type,
            "http_status": 0,
            "success": false,
            "error": format!("dispatch failed: {e}"),
        }),
    }
}

#[async_trait]
impl Subagent for ObservabilityAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("full");
        let want_alerts = mode != "events";
        let want_events = mode != "alerts";

        let mut result = json!({
            "agent": "ObservabilityAgent",
            "mode": mode,
            "timestamp": chrono::Utc::now().to_rfc3339(),
        });

        // ── Alertmanager ────────────────────────────────────────────
        let mut suggested_all: Vec<Value> = Vec::new();
        if want_alerts {
            let am_url = alertmanager_url(task);
            let (reachable, alerts) = fetch_alerts(&self.client, &am_url).await;

            let mut by_severity: HashMap<String, usize> = HashMap::new();
            let mut findings: Vec<Value> = Vec::new();

            for alert in alerts.iter() {
                let sev = severity_of(alert);
                *by_severity.entry(sev).or_insert(0) += 1;
            }

            for alert in alerts.iter().take(MAX_ALERTS_REPORTED) {
                let (agent, task_type) = suggested_agent(alert);
                findings.push(json!({
                    "alertname": alert_name(alert),
                    "severity": severity_of(alert),
                    "state": alert.pointer("/status/state").and_then(|v| v.as_str()).unwrap_or("unknown"),
                    "summary": alert.pointer("/annotations/summary").and_then(|v| v.as_str()).unwrap_or(""),
                    "starts_at": alert.get("startsAt").cloned().unwrap_or(Value::Null),
                    "suggested_agent": agent,
                    "suggested_task_type": task_type,
                }));
                suggested_all.push(json!({
                    "alertname": alert_name(alert),
                    "severity": severity_of(alert),
                    "agent_name": agent,
                    "task_type": task_type,
                    "parameters": { "alert": alert_context(alert) },
                }));
            }

            result["alertmanager"] = json!({
                "url": am_url,
                "reachable": reachable,
                "active_alerts": alerts.len(),
                "by_severity": by_severity,
            });
            result["alerts"] = json!({
                "reported": findings.len(),
                "truncated": alerts.len() > MAX_ALERTS_REPORTED,
                "findings": findings,
            });
            // Alertmanager caído = ciegueira de alertas. No es un bug de
            // agente: es infraestructura. Se declara como gap explícito
            // y se sugiere remediación manual (ServiceGuardianAgent solo
            // reinicia sidecars Rust — Alertmanager no está en su
            // allowlist, así que no hay dispatch automático posible).
            if !reachable {
                result["infrastructure_gaps"] = json!([{
                    "component": "alertmanager",
                    "url": am_url,
                    "impact": "alertas Prometheus no triageables; active_alerts=0 NO significa sistema sano",
                    "remediation": "levantar Alertmanager (docker compose / prometheus stack) y re-correr alert_triage",
                }]);
                suggested_all.push(json!({
                    "alertname": "AlertmanagerDown",
                    "severity": "warning",
                    "agent_name": "ManualOps",
                    "task_type": "infra_remediation",
                    "parameters": {
                        "component": "alertmanager",
                        "url": am_url,
                        "note": "sin agente automático disponible — remediación manual requerida",
                    },
                }));
            }
        }

        // ── Event bus stats + degradación local de agentes ──────────
        if want_events {
            let bus_stats = crate::event_hub::stats_snapshot();
            result["agent_events"] = bus_stats.clone();
            let cap = crate::event_hub::capacity_snapshot();
            if let Some(agents) = cap.get("agents").and_then(|v| v.as_array()) {
                let mut degraded = Vec::new();
                for row in agents {
                    let execs = row.get("executions").and_then(|v| v.as_u64()).unwrap_or(0);
                    let pct = row.get("capacity_pct").and_then(|v| v.as_f64()).unwrap_or(100.0);
                    if execs >= 5 && pct < 80.0 {
                        let name = row.get("agent").and_then(|v| v.as_str()).unwrap_or("?");
                        degraded.push(json!({"agent": name, "executions": execs, "capacity_pct": pct}));
                        suggested_all.push(json!({
                            "alertname": "AgentDegraded",
                            "severity": "warning",
                            "agent_name": "ImprovementDiscoveryAgent",
                            "task_type": "improvement",
                            "parameters": {
                                "mode": "scan",
                                "degraded_agent": name,
                                "capacity_pct": pct,
                            },
                        }));
                    }
                }
                if !degraded.is_empty() {
                    result["degraded_agents"] = json!(degraded);
                }
            }
        }

        // ── Event reactor (pipeline SCRIBE: specs + sesiones) ───────
        // spec.candidate → sugerencia de planificación; session.struggling
        // → sugerencia de revisión de learnings. Severities warning/info:
        // nunca entran al auto-dispatch (que exige critical + allowlist).
        let reactor = crate::event_reactor::snapshot();
        let struggling = reactor
            .get("struggling_sessions")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let spec_backlog = reactor
            .get("spec_backlog")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        if !struggling.is_empty() || !spec_backlog.is_empty() {
            result["event_reactor"] = json!({
                "struggling_sessions": struggling,
                "spec_backlog_size": spec_backlog.len(),
                "top_spec_candidates": spec_backlog.iter().take(5).cloned().collect::<Vec<_>>(),
                "config": reactor.get("config").cloned().unwrap_or(Value::Null),
            });
            for s in &struggling {
                suggested_all.push(json!({
                    "alertname": "SessionStruggling",
                    "severity": "warning",
                    "agent_name": "DocFreshnessAgent",
                    "task_type": "doc_freshness",
                    "parameters": {
                        "mode": "learnings",
                        "session_id": s.get("session_id"),
                        "reason": "turnos verificados fallidos consecutivos en sesión Devin",
                        "failures_in_window": s.get("failures_in_window"),
                    },
                }));
            }
            for c in spec_backlog.iter().take(3) {
                suggested_all.push(json!({
                    "alertname": "SpecCandidate",
                    "severity": "info",
                    "agent_name": "PlanningAgent",
                    "task_type": "planning",
                    "parameters": {
                        "goal": c.get("goal"),
                        "candidate_id": c.get("candidate_id"),
                        "source": "event_reactor",
                    },
                }));
            }
        }
        if want_alerts || !suggested_all.is_empty() {
            result["suggested_tasks"] = json!(suggested_all);
        }

        // ── Auto-dispatch (opt-in) ──────────────────────────────────
        if auto_dispatch_enabled(task) {
            if let Some(suggested) = result.get("suggested_tasks").and_then(|v| v.as_array()) {
                let max_dispatch = task
                    .parameters
                    .get("max_dispatch")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(3)
                    .min(10) as usize;
                // Nivel 1: solo alertas critical + diagnósticos read-only
                // de DIAGNOSTIC_ALLOWLIST + fuera de cooldown. El resto
                // queda como sugerencia para ejecución humana.
                let mut dispatched = Vec::new();
                let mut skipped = Vec::new();
                for s in suggested.iter().filter(|s| {
                    s.get("severity").and_then(|v| v.as_str()) == Some("critical")
                }) {
                    if dispatched.len() >= max_dispatch {
                        break;
                    }
                    let agent = s.get("agent_name").and_then(|v| v.as_str()).unwrap_or("AutoRepairAgent");
                    let tt = s.get("task_type").and_then(|v| v.as_str()).unwrap_or("auto_repair");
                    let fp = suggested_fingerprint(s);
                    if !is_diagnostic(agent, tt) {
                        skipped.push(json!({
                            "alertname": s.get("alertname"),
                            "agent_name": agent,
                            "task_type": tt,
                            "reason": "not_in_diagnostic_allowlist",
                        }));
                        continue;
                    }
                    if in_cooldown(&fp) {
                        skipped.push(json!({
                            "alertname": s.get("alertname"),
                            "agent_name": agent,
                            "task_type": tt,
                            "reason": "cooldown",
                        }));
                        continue;
                    }
                    let params = s.get("parameters").cloned().unwrap_or(json!({}));
                    let outcome = dispatch_task(&self.client, tt, agent, params).await;
                    if outcome.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                        mark_dispatched(&fp);
                    }
                    dispatched.push(outcome);
                }
                result["dispatched"] = json!(dispatched);
                result["auto_dispatch"] = json!({
                    "enabled": true,
                    "level": 1,
                    "max_dispatch": max_dispatch,
                    "dispatched_count": result["dispatched"].as_array().map(|a| a.len()).unwrap_or(0),
                    "skipped_count": skipped.len(),
                    "skipped": skipped,
                });
            } else {
                result["auto_dispatch"] = json!({ "enabled": true, "dispatched_count": 0, "note": "mode=events: sin suggested_tasks" });
            }
        } else {
            result["auto_dispatch"] = json!({
                "enabled": false,
                "hint": "auto_dispatch=true o BYEBUT_OBSERVABILITY_AUTODISPATCH=on habilita nivel 1: solo diagnósticos read-only de alertas critical",
            });
        }

        // ── Nivel 2: auto-reparación real (opt-in, BYEBUT_REPAIR_AUTODISPATCH) ──
        // SidecarDown critical → ServiceGuardianAgent restart_sidecar.
        // El agente re-verifica /health antes de tocar nada (alertas stale
        // = no-op) y el circuit breaker persistido limita a 3/h por
        // servicio y 8/día global. Mismo cooldown por fingerprint.
        if repair_autodispatch_enabled(task) {
            if let Some(suggested) = result.get("suggested_tasks").and_then(|v| v.as_array()) {
                let max_repair = task
                    .parameters
                    .get("max_repair")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(2)
                    .min(5) as usize;
                let mut repairs = Vec::new();
                for s in suggested.iter().filter(|s| {
                    s.get("alertname").and_then(|v| v.as_str()) == Some("SidecarDown")
                        && s.get("severity").and_then(|v| v.as_str()) == Some("critical")
                }) {
                    if repairs.len() >= max_repair {
                        break;
                    }
                    let sidecar = s
                        .pointer("/parameters/alert/labels/sidecar")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if sidecar.is_empty() {
                        continue;
                    }
                    let fp = format!("repair|{}", sidecar);
                    if in_cooldown(&fp) {
                        continue;
                    }
                    let outcome = dispatch_task(
                        &self.client,
                        "service_guardian",
                        "ServiceGuardianAgent",
                        json!({
                            "action": "restart_sidecar",
                            "target": sidecar,
                            "source": "observability_level2",
                            "alert": s.pointer("/parameters/alert").cloned().unwrap_or(Value::Null),
                        }),
                    )
                    .await;
                    if outcome.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                        mark_dispatched(&fp);
                    }
                    repairs.push(outcome);
                }
                result["repair_dispatch"] = json!({
                    "enabled": true,
                    "level": 2,
                    "dispatched_count": repairs.len(),
                    "dispatched": repairs,
                });
            } else {
                result["repair_dispatch"] = json!({ "enabled": true, "dispatched_count": 0, "note": "sin suggested_tasks" });
            }
        } else {
            result["repair_dispatch"] = json!({
                "enabled": false,
                "hint": "repair_autodispatch=true o BYEBUT_REPAIR_AUTODISPATCH=on habilita nivel 2: restart_sidecar vía ServiceGuardianAgent (con circuit breaker)",
            });
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ObservabilityAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "observability".to_string(),
            "sre".to_string(),
            "alertmanager".to_string(),
            "prometheus".to_string(),
            "alert_triage".to_string(),
            "incident_response".to_string(),
            "auto_dispatch".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        8
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

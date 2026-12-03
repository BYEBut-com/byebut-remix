//! AUTOPILOT (Option A — SHADOW por defecto) — governance automático del
//! StrategyRegistry sobre el prediction sidecar (:8087).
//!
//! Qué hace cada ciclo (default cada 6h, `BYEBUT_AUTOPILOT_INTERVAL_SECS`):
//!
//!   1. Corre `combination_search::search_all` sobre el historial completo
//!      de execution records (mismas funciones que el handler HTTP
//!      `POST /api/v1/predictions/combination-search` — sin self-call HTTP).
//!   2. Upserta los `StrategyCandidate` en el registry (misma evidencia que
//!      el handler manual → `promotion_gates` funciona igual).
//!   3. Candidatos con robustness `win_rate >= 0.6` → auto-VALIDATE
//!      (mismo gate que `POST .../strategies/validate`).
//!   4. Estrategias que pasan `promotion_gates`:
//!      - `BYEBUT_AUTOPILOT_PROMOTE=on`  → transición real a `promoted` +
//!        override en el EnsembleForecaster.
//!      - default (shadow)              → NO toca el registry; loguea qué
//!        SE promovería con evidencia completa. **Modo seguro.**
//!   5. Retirement conservador: una estrategia `promoted` solo se retira
//!      (`autopilot:decayed`) si el search fresco del dominio tiene datos
//!      suficientes (status "ok"), su combinación de métodos YA NO aparece
//!      entre los candidatos, Y hay evidencia clara de decaimiento (existe
//!      un candidato elegible alternativo o drift severo en el ensemble
//!      para ese dominio). `BYEBUT_AUTOPILOT_RETIRE=off` lo desactiva.
//!
//! Fail-soft: cada paso loguea warn y sigue; el autopilot NUNCA puede tirar
//! el sidecar. Un solo ciclo a la vez (guard `RUNNING`).
//!
//! Endpoints:
//!   - GET  /api/v1/predictions/autopilot/status
//!   - POST /api/v1/predictions/autopilot/run   (manual, para ops/testing)
//!
//! Env:
//!   - BYEBUT_AUTOPILOT=off|0|false|no  → desactiva scheduler (default on).
//!   - BYEBUT_AUTOPILOT_INTERVAL_SECS   → default 21600 (6h).
//!   - BYEBUT_AUTOPILOT_PROMOTE=on      → promoción REAL (default shadow).
//!   - BYEBUT_AUTOPILOT_RETIRE=off      → desactiva auto-retire (default on).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use chrono::Utc;
use serde_json::json;
use tracing::{info, warn};

use crate::api::domain_predictors::{ensemble_shared, learning_engine_shared};
use crate::prediction_modules::combination_search as cs;
use crate::prediction_modules::strategy_registry::{self, StrategyState};

// ============================================================================
// CONFIG
// ============================================================================

fn env_flag(name: &str, default: bool) -> bool {
    std::env::var(name)
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(default)
}

pub fn autopilot_enabled() -> bool {
    env_flag("BYEBUT_AUTOPILOT", true)
}

pub fn interval_secs() -> u64 {
    std::env::var("BYEBUT_AUTOPILOT_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .filter(|v| *v >= 60)
        .unwrap_or(21600)
}

/// Modo de promoción: shadow (default, Option A) vs promote real.
pub fn promote_enabled() -> bool {
    env_flag("BYEBUT_AUTOPILOT_PROMOTE", false)
}

/// Auto-retire de estrategias `promoted` con evidencia clara de decaimiento.
pub fn retire_enabled() -> bool {
    env_flag("BYEBUT_AUTOPILOT_RETIRE", true)
}

// ============================================================================
// ESTADO (para /status)
// ============================================================================

static RUNNING: AtomicBool = AtomicBool::new(false);

fn last_run_store() -> &'static Mutex<Option<serde_json::Value>> {
    static LAST: OnceLock<Mutex<Option<serde_json::Value>>> = OnceLock::new();
    LAST.get_or_init(|| Mutex::new(None))
}

fn last_run_started_store() -> &'static Mutex<Option<chrono::DateTime<Utc>>> {
    static LAST: OnceLock<Mutex<Option<chrono::DateTime<Utc>>>> = OnceLock::new();
    LAST.get_or_init(|| Mutex::new(None))
}

fn is_running() -> bool {
    RUNNING.load(Ordering::SeqCst)
}

// ============================================================================
// HELPERS
// ============================================================================

/// Misma evidencia que el handler HTTP `combination_search` — sin esto
/// `promotion_gates` no encontraría `eligible_for_promotion`/`robustness`.
/// Incluye las métricas walk-forward nuevas (WFE, is_score, robust_score,
/// train_window) para que el registry persista evidencia completa y un
/// futuro gate WFE (`BYEBUT_STRATEGY_REQUIRE_WFE`) tenga datos.
fn candidate_evidence(
    cand: &cs::StrategyCandidate,
    report: &cs::DomainSearchReport,
) -> serde_json::Value {
    json!({
        "eligible_for_promotion": cand.eligible_for_promotion,
        "walkforward_score": cand.walkforward_score,
        "is_score": cand.is_score,
        "walkforward_efficiency": cand.walkforward_efficiency,
        "robust_score": cand.robust_score,
        "train_window": report.train_window,
        "delta_pct_vs_uniform": cand.delta_pct_vs_uniform,
        "delta_pct_vs_current": cand.delta_pct_vs_current,
        "folds_won_vs_uniform": cand.folds_won_vs_uniform,
        "folds_won_vs_current": cand.folds_won_vs_current,
        "records_used": cand.records_used,
        "robustness": cand.robustness,
        "report_status": report.status,
    })
}

/// Robustness win_rate de la evidencia persistida (None = sin reporte).
fn evidence_win_rate(entry: &strategy_registry::StrategyEntry) -> Option<f64> {
    entry
        .evidence
        .pointer("/robustness/win_rate")
        .and_then(|v| v.as_f64())
}

/// Sin sync local: los overrides del forecaster se reconcilian con
/// `domain_predictors::sync_strategy_overrides()` (pub(crate)) tras cada
/// promote/retire — maneja keys de dominio y de dominio:dim.

fn same_method_set(a: &[String], b: &[String]) -> bool {
    let mut sa = a.to_vec();
    let mut sb = b.to_vec();
    sa.sort();
    sb.sort();
    sa == sb
}

// ============================================================================
// CICLO DE GOVERNANCE
// ============================================================================

/// Un ciclo completo del autopilot. Devuelve el resumen JSON (también lo
/// persiste /status). Fail-soft: errores parciales quedan en el resumen,
/// nunca propagan panic al caller.
pub async fn run_cycle() -> serde_json::Value {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return json!({
            "status": "skipped",
            "reason": "autopilot already running",
            "engine": "autopilot",
        });
    }
    let started = Utc::now();
    if let Ok(mut g) = last_run_started_store().lock() {
        *g = Some(started);
    }
    info!(
        "[Autopilot] ciclo iniciado (mode={})",
        if promote_enabled() {
            "promote"
        } else {
            "shadow"
        }
    );

    let mut summary = json!({
        "engine": "autopilot",
        "mode": if promote_enabled() { "promote" } else { "shadow" },
        "started_at": started.to_rfc3339(),
        "domains": [],
        "errors": [],
    });

    // ── 1+2. Search + upsert de candidatos ────────────────────────────
    let reports = {
        let records = learning_engine_shared().get_execution_history();
        let domain_weights = ensemble_shared().all_domain_weights();
        let dim_weights = ensemble_shared().all_domain_dim_weights();
        let cfg = cs::SearchConfig::default();
        let reports = cs::search_all(&records, &domain_weights, &dim_weights, &cfg);
        if let Err(e) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            cs::persist_report(&cs::default_reports_dir(), &reports);
        })) {
            warn!("[Autopilot] persist_report falló: {:?}", e);
        }
        reports
    };

    let mut domain_actions: Vec<serde_json::Value> = Vec::new();

    for report in &reports {
        // Upsert de TODOS los candidatos (mismo shape de evidencia que el
        // handler HTTP). Nunca degrada estados superiores del registry.
        for cand in &report.candidates {
            strategy_registry::upsert_candidate(
                &cand.strategy_id,
                &report.domain,
                Some(report.dimension.as_str()),
                cand.methods.clone(),
                cand.weights.clone(),
                candidate_evidence(cand, report),
                "history_replay",
            );
        }

        let mut actions: Vec<serde_json::Value> = Vec::new();
        if report.status != "ok" {
            actions.push(json!({
                "action": "skipped",
                "reason": format!("insufficient_data: {}", report.methodology),
                "records_total": report.records_total,
            }));
            domain_actions.push(json!({
                "domain": report.domain,
                "status": report.status,
                "records_total": report.records_total,
                "candidates": report.candidates.len(),
                "actions": actions,
            }));
            continue;
        }

        // ── 3+4. Validate → promote/shadow por candidato ─────────────
        for cand in &report.candidates {
            let sid = cand.strategy_id.clone();
            let entry = match strategy_registry::get(&sid) {
                Some(e) => e,
                None => {
                    actions.push(json!({
                        "strategy_id": sid, "action": "skipped",
                        "reason": "registry entry missing after upsert",
                    }));
                    continue;
                }
            };

            // Paso 3: auto-validate si pasa robustness (mismo gate que el
            // endpoint manual — solo mira /robustness/win_rate >= 0.6).
            let mut state = entry.state;
            if state == StrategyState::Candidate {
                match evidence_win_rate(&entry) {
                    Some(wr) if wr >= 0.6 => {
                        match strategy_registry::transition(
                            &sid,
                            StrategyState::Validated,
                            "autopilot:robustness_passed",
                        ) {
                            Ok(_) => {
                                state = StrategyState::Validated;
                                actions.push(json!({
                                    "strategy_id": sid, "action": "validated",
                                    "robustness_win_rate": wr,
                                }));
                                info!("[Autopilot] {} → validated (win_rate={:.2})", sid, wr);
                            }
                            Err(e) => {
                                warn!("[Autopilot] validate {} falló: {}", sid, e);
                                actions.push(json!({
                                    "strategy_id": sid, "action": "validate_error",
                                    "error": e,
                                }));
                            }
                        }
                    }
                    other => {
                        actions.push(json!({
                            "strategy_id": sid, "action": "not_validated",
                            "reason": match other {
                                Some(wr) => format!("robustness win_rate {:.2} < 0.60", wr),
                                None => "no robustness evidence".to_string(),
                            },
                        }));
                    }
                }
            }

            // Paso 4: promoción — solo candidate|validated con gates OK.
            if !matches!(state, StrategyState::Candidate | StrategyState::Validated) {
                continue;
            }
            let fresh = strategy_registry::get(&sid).unwrap_or(entry.clone());
            match strategy_registry::promotion_gates(&fresh) {
                Ok(()) => {
                    if promote_enabled() {
                        match strategy_registry::transition(
                            &sid,
                            StrategyState::Promoted,
                            "autopilot:promotion_gates_passed",
                        ) {
                            Ok(_) => {
                                // Sync completo e idempotente: reconcilia
                                // TODAS las override keys (dominio y
                                // dominio:dim) contra el registry — una
                                // estrategia per-dim nunca pisa las dims
                                // vecinas.
                                crate::api::domain_predictors::sync_strategy_overrides();
                                actions.push(json!({
                                    "strategy_id": sid, "action": "promoted",
                                    "methods": cand.methods,
                                    "walkforward_score": cand.walkforward_score,
                                    "walkforward_efficiency": cand.walkforward_efficiency,
                                    "robust_score": cand.robust_score,
                                    "delta_pct_vs_uniform": cand.delta_pct_vs_uniform,
                                }));
                                info!("[Autopilot] {} → PROMOTED (real)", sid);
                            }
                            Err(e) => {
                                warn!("[Autopilot] promote {} falló: {}", sid, e);
                                actions.push(json!({
                                    "strategy_id": sid, "action": "promote_error",
                                    "error": e,
                                }));
                            }
                        }
                    } else {
                        // SHADOW (Option A default): se loguea qué SE
                        // promovería — el registry NO se toca.
                        actions.push(json!({
                            "strategy_id": sid,
                            "action": "promoted_shadow",
                            "would_promote": true,
                            "methods": cand.methods,
                            "weights": cand.weights,
                            "walkforward_score": cand.walkforward_score,
                            "walkforward_efficiency": cand.walkforward_efficiency,
                            "robust_score": cand.robust_score,
                            "delta_pct_vs_uniform": cand.delta_pct_vs_uniform,
                            "delta_pct_vs_current": cand.delta_pct_vs_current,
                            "robustness_win_rate": evidence_win_rate(&fresh),
                            "note": "BYEBUT_AUTOPILOT_PROMOTE=on para aplicar de verdad",
                        }));
                        info!(
                            "[Autopilot][SHADOW] promovería {} ({} métodos, score={:.4})",
                            sid,
                            cand.methods.len(),
                            cand.walkforward_score
                        );
                    }
                }
                Err(gate) => {
                    actions.push(json!({
                        "strategy_id": sid, "action": "promotion_gated",
                        "gate": gate,
                    }));
                }
            }
        }

        domain_actions.push(json!({
            "domain": report.domain,
            "status": report.status,
            "records_total": report.records_total,
            "records_with_votes": report.records_with_votes,
            "methods_available": report.methods_available,
            "candidates": report.candidates.len(),
            "actions": actions,
        }));
    }

    summary["domains"] = json!(domain_actions);
    summary["domains_searched"] = json!(reports.len());
    summary["records_total"] = json!(reports.iter().map(|r| r.records_total).sum::<usize>());

    // ── 5. Retirement conservador de `promoted` ───────────────────────
    if retire_enabled() {
        let drift = ensemble_shared().drift_report();
        let mut retire_actions: Vec<serde_json::Value> = Vec::new();
        for entry in strategy_registry::list() {
            if entry.state != StrategyState::Promoted {
                continue;
            }
            // Reportes per-dim: matchear por (domain, dimension) — una
            // estrategia de "lcoe" se evalúa contra SU dim, no contra la
            // primera que aparezca del dominio. Entries legacy sin
            // dimensión matchean cualquier reporte del dominio.
            let report = reports.iter().find(|r| {
                r.domain == entry.domain
                    && entry
                        .dimension
                        .as_deref()
                        .map_or(true, |dim| r.dimension == dim)
            });
            let decision = match report {
                None => json!({
                    "strategy_id": entry.strategy_id, "action": "retire_skipped",
                    "reason": "domain not present in fresh search",
                }),
                Some(r) if r.status != "ok" => json!({
                    "strategy_id": entry.strategy_id, "action": "retire_skipped",
                    "reason": format!("insufficient_data: {}", r.methodology),
                }),
                Some(r) => {
                    let still_competitive = r
                        .candidates
                        .iter()
                        .any(|c| same_method_set(&c.methods, &entry.methods));
                    if still_competitive {
                        json!({
                            "strategy_id": entry.strategy_id, "action": "retire_skipped",
                            "reason": "method set still among fresh candidates",
                        })
                    } else {
                        let has_eligible_alternative =
                            r.candidates.iter().any(|c| c.eligible_for_promotion);
                        let prefix = format!("{}:", entry.domain);
                        let drifted = drift.iter().any(|d| {
                            d.get("drifted").and_then(|v| v.as_bool()).unwrap_or(false)
                                && d.get("key")
                                    .and_then(|v| v.as_str())
                                    .map(|k| k.starts_with(&prefix))
                                    .unwrap_or(false)
                        });
                        if has_eligible_alternative || drifted {
                            // Evidencia clara de decaimiento → retire real.
                            match strategy_registry::transition(
                                &entry.strategy_id,
                                StrategyState::Retired,
                                "autopilot:decayed",
                            ) {
                                Ok(_) => {
                                    crate::api::domain_predictors::sync_strategy_overrides();
                                    json!({
                                        "strategy_id": entry.strategy_id,
                                        "action": "retired",
                                        "reason": "autopilot:decayed",
                                        "evidence": {
                                            "eligible_alternative": has_eligible_alternative,
                                            "domain_drift": drifted,
                                        },
                                    })
                                }
                                Err(e) => json!({
                                    "strategy_id": entry.strategy_id,
                                    "action": "retire_error",
                                    "error": e,
                                }),
                            }
                        } else {
                            json!({
                                "strategy_id": entry.strategy_id, "action": "retire_skipped",
                                "reason": "no clear decay evidence (no eligible alternative, no drift)",
                            })
                        }
                    }
                }
            };
            retire_actions.push(decision);
        }
        summary["retirement"] = json!(retire_actions);
    } else {
        summary["retirement"] = json!({"disabled": "BYEBUT_AUTOPILOT_RETIRE=off"});
    }

    let finished = Utc::now();
    summary["finished_at"] = json!(finished.to_rfc3339());
    summary["duration_secs"] = json!((finished - started).num_milliseconds() as f64 / 1000.0);
    summary["status"] = json!("ok");

    if let Ok(mut g) = last_run_store().lock() {
        *g = Some(summary.clone());
    }
    RUNNING.store(false, Ordering::SeqCst);
    info!(
        "[Autopilot] ciclo completo en {:.1}s — {} dominios",
        (finished - started).num_milliseconds() as f64 / 1000.0,
        reports.len()
    );
    summary
}

// ============================================================================
// HTTP HANDLERS + SCHEDULER
// ============================================================================

/// GET /api/v1/predictions/autopilot/status — último ciclo, modo, ETA.
pub async fn status() -> actix_web::HttpResponse {
    let last = last_run_store().lock().ok().and_then(|g| g.clone());
    let started = last_run_started_store().lock().ok().and_then(|g| *g);
    let next_eta =
        started.map(|s| (s + chrono::Duration::seconds(interval_secs() as i64)).to_rfc3339());
    actix_web::HttpResponse::Ok().json(json!({
        "engine": "autopilot",
        "enabled": autopilot_enabled(),
        "mode": if promote_enabled() { "promote" } else { "shadow" },
        "promote_enabled": promote_enabled(),
        "retire_enabled": retire_enabled(),
        "interval_secs": interval_secs(),
        "running": is_running(),
        "last_run_started_at": started.map(|s| s.to_rfc3339()),
        "next_run_eta": next_eta,
        "last_run": last,
    }))
}

/// POST /api/v1/predictions/autopilot/run — dispara un ciclo manual.
/// Puede tardar minutos (search + robustness bootstrap por dominio).
pub async fn trigger() -> actix_web::HttpResponse {
    if is_running() {
        return actix_web::HttpResponse::Conflict().json(json!({
            "status": "skipped",
            "reason": "autopilot already running",
        }));
    }
    let summary = run_cycle().await;
    actix_web::HttpResponse::Ok().json(summary)
}

/// Scheduler background: primer ciclo tras el primer intervalo (un search
/// completo al boot competiría con warm-up de los demás schedulers).
/// Fail-soft total: si run_cycle paniquea, el loop sigue vivo.
pub fn spawn_scheduler() {
    if !autopilot_enabled() {
        info!("[Autopilot] deshabilitado por BYEBUT_AUTOPILOT");
        return;
    }
    let secs = interval_secs();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(secs));
        ticker.tick().await; // consume el tick inmediato — primer ciclo a las `secs`
        loop {
            ticker.tick().await;
            // Cada ciclo corre en su propia task: si paniquea, el JoinHandle
            // devuelve Err y el loop del scheduler SIGUE vivo (fail-soft
            // total — el autopilot nunca puede tirar el sidecar).
            match tokio::spawn(run_cycle()).await {
                Ok(_) => {}
                Err(e) => warn!("[Autopilot] ciclo panicó (scheduler sigue vivo): {}", e),
            }
        }
    });
    info!(
        "[Autopilot] scheduler iniciado (intervalo {}s, mode={})",
        secs,
        if promote_enabled() {
            "promote"
        } else {
            "shadow"
        }
    );
}

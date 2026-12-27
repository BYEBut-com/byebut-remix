//! Outcome Oracles — engine del Global Oracle Grid.
//!
//! Productores de ground truth vía APIs externas gratuitas. El problema
//! diagnosticado: los dominios de vida no tienen self-play posible (no hay
//! probe medible para "cuánto cuesta pintar una casa"), pero SÍ tienen
//! oráculos — APIs que devuelven el resultado real.
//!
//! Patrón por oráculo (two-phase, como la vida real):
//!   Fase A (predict): el ensemble predice el scalar → PendingOutcome
//!     persistido (JSON) con members atribuidos + meta del oráculo.
//!   Fase B (resolve): pasados `resolve_after` segundos, el oráculo
//!     re-consulta su API → scalar real → PredictionExecutionRecord con
//!     actual_* medido → alimenta ensemble/ML/searcher/registry.
//!
//! Registry: `api::oracles` — 10 oráculos (binance legacy + fx_frankfurter,
//! weather_openmeteo×9 ciudades, metals_xau×{XAU,XAG}, geo_usgs_quakes,
//! astro_neows, indices_stooq, space_swpc_kp, astro_donki_flares,
//! disasters_pocketworld×3 categorías). Cada uno fail-soft: error de red
//! o parseo → skip del ciclo, nunca crashea el scheduler.
//!
//! Semántica de escalares (resumen — detalle en cada módulo):
//!   - Precios (binance, fx, metals, stooq): retorno % en la ventana.
//!   - weather: delta °C (max real de mañana − max forecast de hoy).
//!   - quakes / pocketworld / donki: conteo de eventos en ventana/día.
//!   - neows: miss distance en distancias lunares.
//!   - swpc: valor Kp del próximo slot de 3h.
//!
//! Config (env):
//!   - `BYEBUT_ORACLE_V2` — "off"/"0"/"false" desactiva todo (default on).
//!   - `BYEBUT_ORACLE_INTERVAL_SECS` — ciclo del scheduler (default 300).
//!   - `BYEBUT_ORACLE_MAX_PENDING` — cap de pendientes POR oráculo
//!     (default 50).
//!   - Por oráculo: `BYEBUT_ORACLE_{KEY}_ENABLED`, `_DELAY_SECS`,
//!     `_MIN_INTERVAL_SECS` + params específicos (ver cada módulo).

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use chrono::Utc;
use tracing::{info, warn};
use uuid::Uuid;

use crate::api::domain_predictors::{ensemble_shared, learning_engine_shared};
use crate::api::oracles::{
    env_f64_or, env_flag, env_i64, find_oracle, oracle_code, oracle_label, registry, Oracle,
    PendingOutcome,
};
use crate::prediction_modules::ensemble_forecaster::PredictionContext;
use crate::prediction_modules::learning_engine::{EnsembleMember, OutcomePair};
use crate::prediction_modules::outcome_bus::{dispatch_outcome, OutcomeEnvelope, OutcomeStream};

// ============================================================================
// PENDING STORE
// ============================================================================

fn pending_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("pending_outcomes.json")
}

fn load_pending() -> Vec<PendingOutcome> {
    std::fs::read_to_string(pending_path())
        .ok()
        .and_then(|c| serde_json::from_str(&c).ok())
        .unwrap_or_default()
}

fn save_pending(items: &[PendingOutcome]) {
    let path = pending_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = std::fs::write(&path, json);
    }
}

// ============================================================================
// STATS POR ORÁCULO (persistidas en .agents/state/oracle_stats.json)
// ============================================================================

#[derive(Default, Clone, Copy, serde::Serialize, serde::Deserialize)]
struct OracleStats {
    created: u64,
    resolved: u64,
    failed: u64,
    dropped: u64,
}

fn stats_path() -> PathBuf {
    pending_path().with_file_name("oracle_stats.json")
}

fn stats() -> &'static Mutex<HashMap<String, OracleStats>> {
    static S: OnceLock<Mutex<HashMap<String, OracleStats>>> = OnceLock::new();
    S.get_or_init(|| {
        let mut m = HashMap::new();
        if let Ok(c) = std::fs::read_to_string(stats_path()) {
            if let Ok(loaded) = serde_json::from_str::<HashMap<String, OracleStats>>(&c) {
                m = loaded;
            }
        }
        Mutex::new(m)
    })
}

/// Persiste el snapshot — llamado una vez por ciclo (no por evento).
fn save_stats() {
    if let Ok(m) = stats().lock() {
        if let Ok(json) = serde_json::to_string(&*m) {
            let path = stats_path();
            if let Some(p) = path.parent() {
                let _ = std::fs::create_dir_all(p);
            }
            let _ = std::fs::write(&path, json);
        }
    }
}

/// Resolve-rate del oráculo: resolved / (resolved+failed+dropped).
/// None si todavía no tiene outcomes terminales.
fn oracle_resolve_rate(id: &str) -> Option<f64> {
    let m = stats().lock().ok()?;
    let s = m.get(id)?;
    let terminal = s.resolved + s.failed + s.dropped;
    if terminal == 0 {
        return None;
    }
    Some(s.resolved as f64 / terminal as f64)
}

/// Health gate de creación: un oráculo con suficientes outcomes
/// terminales y resolve-rate bajo deja de CREAR pendientes nuevos —
/// ahorra cuota de providers escasos (NASA DEMO_KEY 30/h) y slots del
/// pending cap. Los pendientes viejos siguen resolviéndose: si el
/// provider se recupera la tasa sube y el gate abre solo (auto-sanación,
/// no castigo permanente). Kill switch: BYEBUT_ORACLE_HEALTH=off.
fn health_allows(oracle: &dyn Oracle) -> bool {
    if !env_flag("BYEBUT_ORACLE_HEALTH") {
        return true;
    }
    let min_samples = env_i64("BYEBUT_ORACLE_HEALTH_MIN_SAMPLES", 8).max(1) as u64;
    let min_rate = env_f64_or("BYEBUT_ORACLE_HEALTH_MIN_RATE", 0.4);
    let Some(rate) = oracle_resolve_rate(oracle.id()) else {
        return true; // sin datos → no gatear (cold start)
    };
    let m = stats().lock().ok();
    let terminal = m
        .as_ref()
        .and_then(|mm| mm.get(oracle.id()))
        .map(|s| s.resolved + s.failed + s.dropped)
        .unwrap_or(0);
    if terminal >= min_samples && rate < min_rate {
        return false;
    }
    true
}

/// Variante por id para reportes (status) — misma regla que health_allows.
fn health_allows_by_id(id: &str) -> bool {
    if !env_flag("BYEBUT_ORACLE_HEALTH") {
        return true;
    }
    let min_samples = env_i64("BYEBUT_ORACLE_HEALTH_MIN_SAMPLES", 8).max(1) as u64;
    let min_rate = env_f64_or("BYEBUT_ORACLE_HEALTH_MIN_RATE", 0.4);
    match oracle_resolve_rate(id) {
        None => true,
        Some(rate) => {
            let terminal = stats()
                .lock()
                .ok()
                .and_then(|m| m.get(id).map(|s| s.resolved + s.failed + s.dropped))
                .unwrap_or(0);
            !(terminal >= min_samples && rate < min_rate)
        }
    }
}

fn bump(id: &str, f: impl Fn(&mut OracleStats)) {
    if let Ok(mut m) = stats().lock() {
        f(m.entry(id.to_string()).or_default());
    }
}

fn stats_snapshot() -> HashMap<String, OracleStats> {
    stats().lock().map(|m| m.clone()).unwrap_or_default()
}

// ============================================================================
// CONFIG GLOBAL
// ============================================================================

fn max_pending() -> usize {
    std::env::var("BYEBUT_ORACLE_MAX_PENDING")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(50)
}

/// Intentos máximos de resolve antes de descartar el pendiente.
const MAX_RESOLVE_ATTEMPTS: u32 = 30;

// ============================================================================
// HELPERS
// ============================================================================

/// ¿El pendiente pertenece a este oráculo? (oracle_id nuevo o legacy).
fn pending_belongs(p: &PendingOutcome, oracle: &dyn Oracle) -> bool {
    if !p.oracle_id.is_empty() {
        p.oracle_id == oracle.id()
    } else {
        oracle.matches_legacy(&p.oracle)
    }
}

/// ¿El oráculo puede crear una nueva generación de pendientes?
/// - enabled
/// - pendientes propios < max_pending
/// - si tiene min_create_interval: el pendiente propio más reciente es
///   más viejo que el intervalo (o no hay ninguno).
fn can_create(oracle: &dyn Oracle, pending: &[PendingOutcome]) -> bool {
    if !oracle.enabled() || !health_allows(oracle) {
        return false;
    }
    let mine: Vec<&PendingOutcome> = pending
        .iter()
        .filter(|p| pending_belongs(p, oracle))
        .collect();
    if mine.len() >= max_pending() {
        return false;
    }
    if let Some(interval) = oracle.min_create_interval_secs() {
        let newest = mine.iter().map(|p| p.created_at).max();
        if let Some(last) = newest {
            let age = Utc::now() - last;
            if age.num_seconds() < interval as i64 {
                return false;
            }
        }
    }
    true
}

// ============================================================================
// FASE B: RESOLVE
// ============================================================================

/// Resuelve pendientes maduros vía su oráculo. Devuelve (keep, resueltos,
/// fallidos, descartados).
async fn resolve_pending(
    pending: Vec<PendingOutcome>,
) -> (Vec<PendingOutcome>, usize, usize, usize) {
    let mut keep = Vec::new();
    let mut resolved = 0usize;
    let mut failed = 0usize;
    let mut dropped = 0usize;
    let now = Utc::now();

    for p in pending {
        if now < p.resolve_after {
            keep.push(p);
            continue;
        }
        let Some(oracle) = find_oracle(&p) else {
            warn!(
                "[OutcomeOracle] pendiente {} sin oráculo (oracle_id='{}', oracle='{}') — descartado",
                p.prediction_id, p.oracle_id, p.oracle
            );
            dropped += 1;
            bump(&p.oracle_id, |s| s.dropped += 1);
            continue;
        };
        match oracle.resolve(&p).await {
            Ok(actual) => {
                if !actual.is_finite() {
                    warn!(
                        "[Oracle:{}] resolve devolvió no-finito ({}) — reintenta",
                        oracle.id(),
                        actual
                    );
                    let mut p2 = p.clone();
                    p2.resolve_attempts += 1;
                    if p2.resolve_attempts >= MAX_RESOLVE_ATTEMPTS {
                        dropped += 1;
                        bump(oracle.id(), |s| s.dropped += 1);
                    } else {
                        failed += 1;
                        bump(oracle.id(), |s| s.failed += 1);
                        keep.push(p2);
                    }
                    continue;
                }
                // Contrato vigente: el oráculo NUNCA mide el triple
                // (impact/cost/time_hours) — su scalar es una métrica
                // propia (retorno %, downloads, días, delta °C) y va a
                // `outcomes[dim nombrada]`. Triple en centinela 0/0 =
                // "sin outcome" → no vota en ninguna dim core.
                let oid = if p.oracle_id.is_empty() {
                    oracle.id().to_string()
                } else {
                    p.oracle_id.clone()
                };
                let mut outcomes = BTreeMap::new();
                let mut members = p.ensemble_members.clone();
                let mut predicted_impact = 0.0;
                let mut actual_impact = 0.0;
                let mut was_successful = false;
                let mut handled = false;

                if !oracle.outcome_dims().is_empty() {
                    // Oráculo multi-dim: resolve_outcomes llena outcomes;
                    // was_successful se computa sobre el primer par
                    // declarado (mismas unidades por construcción).
                    handled = true;
                    match oracle.resolve_outcomes(&p).await {
                        Ok(actuals) => {
                            let mut first_pair: Option<(f64, f64)> = None;
                            for dim in oracle.outcome_dims() {
                                let (Some(&pred), Some(&act)) =
                                    (p.predicted_outcomes.get(*dim), actuals.get(*dim))
                                else {
                                    continue;
                                };
                                if first_pair.is_none() {
                                    first_pair = Some((pred, act));
                                }
                                outcomes.insert(
                                    dim.to_string(),
                                    OutcomePair {
                                        predicted: pred,
                                        actual: act,
                                    },
                                );
                            }
                            was_successful = first_pair
                                .map(|(pr, ar)| {
                                    let err = (pr - ar).abs();
                                    let baseline = ar.abs();
                                    err < baseline || (baseline == 0.0 && err == 0.0)
                                })
                                .unwrap_or(false);
                        }
                        Err(e) => {
                            warn!("[Oracle:{}] resolve_outcomes failed: {}", oracle.id(), e)
                        }
                    }
                } else if let (Some(dim), Some(pred)) =
                    (oracle.scalar_dim(&p), oracle.scalar_prediction(&p))
                {
                    // Oráculo scalar migrado: el par va a la dim nombrada
                    // y la baseline de persistencia compite como member
                    // `oracle_persist_{id}` — el Hedge aprende por dominio
                    // si "el valor no cambia" sirve como forecast.
                    if pred.is_finite() {
                        handled = true;
                        outcomes.insert(
                            dim.clone(),
                            OutcomePair {
                                predicted: pred,
                                actual,
                            },
                        );
                        members.push(EnsembleMember {
                            method_id: format!("oracle_persist_{}", oid),
                            predicted_impact: 0.0,
                            predicted_cost: 0.0,
                            predicted_time_hours: 0.0,
                            confidence: 0.5,
                            outcomes: BTreeMap::from([(dim.clone(), pred)]),
                        });
                        // was_successful: se evalúa la predicción del
                        // ENSEMBLE para esa dim (p.predicted_outcomes),
                        // igual que el path multi-dim — NO el baseline
                        // persist. Antes se comparaba el baseline contra
                        // sí mismo (pred=0 vs actual≈0 ⇒ err≈|actual| ⇒
                        // siempre false en espacios retorno/delta), lo que
                        // envenenaba confidence_calibration y las stats de
                        // dev_outcome:* (6-30% success espurio). Si el
                        // ensemble no predijo la dim, cae al baseline.
                        let eval_pred = p
                            .predicted_outcomes
                            .get(&dim)
                            .copied()
                            .unwrap_or(pred);
                        let err = (eval_pred - actual).abs();
                        let baseline = actual.abs();
                        was_successful = err < baseline || (baseline == 0.0 && err == 0.0);
                    }
                }

                if !handled {
                    // Fallback legacy: oráculo sin scalar_dim/prediction →
                    // comportamiento histórico (scalar en actual_impact).
                    // Deuda conocida: solo debe ocurrir si un oráculo
                    // nuevo olvida implementar scalar_prediction.
                    predicted_impact = p.predicted_impact;
                    actual_impact = actual;
                    let err = (p.predicted_impact - actual).abs();
                    let baseline = actual.abs();
                    was_successful = err < baseline || (baseline == 0.0 && err == 0.0);
                }

                let _ack = dispatch_outcome(OutcomeEnvelope {
                    source_stream: OutcomeStream::DevOutcome,
                    prediction_id: p.prediction_id,
                    domain: p.domain,
                    predicted_impact,
                    actual_impact,
                    predicted_cost: 0.0,
                    actual_cost: 0.0,
                    predicted_time_hours: 0.0,
                    actual_time_hours: 0.0,
                    confidence_pct: p.confidence_pct,
                    was_successful,
                    executed_at: now,
                    method_id: Some(format!("ensemble@{}", oid)),
                    features: {
                        let mut f = p.features.clone();
                        f.insert("oracle".to_string(), oracle_code(&oid));
                        f.insert("reference_value".to_string(), p.reference_value);
                        f.insert(
                            "resolve_delay_secs".to_string(),
                            (p.resolve_after - p.created_at).num_seconds() as f64,
                        );
                        f
                    },
                    ensemble_members: members,
                    outcomes,
                });
                bump(&oid, |s| s.resolved += 1);
                resolved += 1;
            }
            Err(e) => {
                warn!(
                    "[Oracle:{}] resolve failed (attempt {}): {}",
                    oracle.id(),
                    p.resolve_attempts + 1,
                    e
                );
                let mut p2 = p.clone();
                p2.resolve_attempts += 1;
                if p2.resolve_attempts >= MAX_RESOLVE_ATTEMPTS {
                    warn!(
                        "[Oracle:{}] pendiente {} descartado tras {} intentos",
                        oracle.id(),
                        p2.prediction_id,
                        MAX_RESOLVE_ATTEMPTS
                    );
                    dropped += 1;
                    bump(oracle.id(), |s| s.dropped += 1);
                } else {
                    failed += 1;
                    bump(oracle.id(), |s| s.failed += 1);
                    keep.push(p2);
                }
            }
        }
    }
    (keep, resolved, failed, dropped)
}

// ============================================================================
// FASE A: CREATE
// ============================================================================

/// Corre `predict()` del oráculo y crea un PendingOutcome por spec
/// (cada uno pasa por el ensemble fusionado — sin leaks del outcome).
async fn create_for_oracle(oracle: &dyn Oracle, pending: &mut Vec<PendingOutcome>) -> usize {
    let specs = oracle.predict().await;
    if specs.is_empty() {
        return 0;
    }
    let mut created = 0usize;
    for spec in specs {
        let mut features = spec.features.clone();
        features.insert("oracle".to_string(), oracle_code(oracle.id()));

        let ctx = PredictionContext {
            domain: Some(oracle.domain()),
            features: features.clone(),
            timestamp: None,
        };
        let members = ensemble_shared().collect_members(&ctx);
        let Some(fused) = ensemble_shared().fuse(Some(oracle.domain()), &members) else {
            continue; // sin predicción no hay outcome — honesto
        };

        let now = Utc::now();
        let mut meta = spec.meta.clone();
        meta.insert("oracle_id".to_string(), oracle.id().to_string());
        meta.insert("oracle_key".to_string(), spec.key.clone());

        pending.push(PendingOutcome {
            prediction_id: Uuid::new_v4(),
            oracle: oracle_label(oracle.id(), &spec.key),
            oracle_id: oracle.id().to_string(),
            domain: oracle.domain(),
            reference_value: spec.reference_value,
            predicted_impact: fused.predicted_impact,
            predicted_cost: fused.predicted_cost,
            predicted_time_hours: fused.predicted_time_hours,
            confidence_pct: fused.confidence_pct,
            ensemble_members: members,
            features,
            meta,
            predicted_outcomes: fused.outcomes.clone(),
            created_at: now,
            resolve_after: spec
                .resolve_at
                .unwrap_or_else(|| now + chrono::Duration::seconds(oracle.delay_secs())),
            resolve_attempts: 0,
        });
        created += 1;
    }
    if created > 0 {
        bump(oracle.id(), |s| s.created += created as u64);
    }
    created
}

// ============================================================================
// CYCLE
// ============================================================================

/// Un ciclo completo del oracle engine: resolve maduros + crear nuevos.
pub async fn run_cycle() -> serde_json::Value {
    let mut pending = load_pending();

    // 1) Resolver los que ya maduraron.
    let (keep, resolved, resolve_failed, dropped) = resolve_pending(pending).await;
    pending = keep;

    // 2) Crear nuevas predicciones por oráculo (cap + cadencia por oráculo).
    let mut created_by_oracle: HashMap<String, usize> = HashMap::new();
    let oracles: Vec<&'static dyn Oracle> = registry().iter().map(|o| o.as_ref()).collect();
    for oracle in oracles {
        if !can_create(oracle, &pending) {
            continue;
        }
        let n = create_for_oracle(oracle, &mut pending).await;
        if n > 0 {
            created_by_oracle.insert(oracle.id().to_string(), n);
        }
    }

    save_pending(&pending);
    save_stats();

    // Conteos por oráculo para status/report.
    let mut pending_by_oracle: HashMap<String, usize> = HashMap::new();
    for p in &pending {
        let oid = if p.oracle_id.is_empty() {
            find_oracle(p)
                .map(|o| o.id().to_string())
                .unwrap_or_else(|| p.oracle.clone())
        } else {
            p.oracle_id.clone()
        };
        *pending_by_oracle.entry(oid).or_insert(0) += 1;
    }
    let total_created: usize = created_by_oracle.values().sum();

    info!(
        "[OutcomeOracle] ciclo: {} resueltos, {} fallidos, {} descartados, {} creados, {} pendientes",
        resolved, resolve_failed, dropped, total_created, pending.len()
    );

    serde_json::json!({
        "status": "ok",
        "engine": "outcome_oracles",
        "resolved": resolved,
        "resolve_failed": resolve_failed,
        "dropped": dropped,
        "created": total_created,
        "created_by_oracle": created_by_oracle,
        "pending": pending.len(),
        "pending_by_oracle": pending_by_oracle,
        "oracles": registry().iter().map(|o| serde_json::json!({
            "id": o.id(),
            "domain": format!("{:?}", o.domain()),
            "enabled": o.enabled(),
            "delay_secs": o.delay_secs(),
        })).collect::<Vec<_>>(),
        "timestamp": Utc::now().to_rfc3339(),
    })
}

// ============================================================================
// HTTP + SCHEDULER
// ============================================================================

fn last_cycle() -> &'static std::sync::RwLock<Option<serde_json::Value>> {
    static LAST: std::sync::OnceLock<std::sync::RwLock<Option<serde_json::Value>>> =
        std::sync::OnceLock::new();
    LAST.get_or_init(|| std::sync::RwLock::new(None))
}

/// GET /api/v1/predictions/oracles/status
pub async fn status() -> actix_web::HttpResponse {
    let pending = load_pending();
    let mut pending_by_oracle: HashMap<String, usize> = HashMap::new();
    let mut pending_by_domain: HashMap<String, usize> = HashMap::new();
    for p in &pending {
        let oid = if p.oracle_id.is_empty() {
            find_oracle(p)
                .map(|o| o.id().to_string())
                .unwrap_or_else(|| p.oracle.clone())
        } else {
            p.oracle_id.clone()
        };
        *pending_by_oracle.entry(oid).or_insert(0) += 1;
        *pending_by_domain
            .entry(format!("{:?}", p.domain))
            .or_insert(0) += 1;
    }
    let oracle_codes: HashMap<String, f64> = registry()
        .iter()
        .map(|o| (o.id().to_string(), oracle_code(o.id())))
        .collect();
    let oracle_stats: HashMap<String, serde_json::Value> = stats_snapshot()
        .into_iter()
        .map(|(k, v)| {
            let resolve_rate = oracle_resolve_rate(&k);
            let health_gated = !health_allows_by_id(&k);
            (
                k,
                serde_json::json!({
                    "created": v.created,
                    "resolved": v.resolved,
                    "failed": v.failed,
                    "dropped": v.dropped,
                    "resolve_rate": resolve_rate,
                    "health_gated": health_gated,
                }),
            )
        })
        .collect();
    let last = last_cycle().read().ok().and_then(|g| g.clone());
    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "engine": "outcome_oracles",
        "enabled": oracle_enabled(),
        "interval_secs": oracle_interval_secs(),
        "pending_total": pending.len(),
        "pending_by_oracle": pending_by_oracle,
        "pending_by_domain": pending_by_domain,
        "oracle_codes": oracle_codes,
        "oracle_stats": oracle_stats,
        "oracles": registry().iter().map(|o| serde_json::json!({
            "id": o.id(),
            "env_key": o.env_key(),
            "domain": format!("{:?}", o.domain()),
            "enabled": o.enabled(),
            "delay_secs": o.delay_secs(),
            "min_create_interval_secs": o.min_create_interval_secs(),
        })).collect::<Vec<_>>(),
        "last_cycle": last,
    }))
}

/// POST /api/v1/predictions/oracles/run — ciclo manual.
pub async fn trigger() -> actix_web::HttpResponse {
    let summary = run_cycle().await;
    if let Ok(mut guard) = last_cycle().write() {
        *guard = Some(summary.clone());
    }
    actix_web::HttpResponse::Ok().json(summary)
}

pub fn oracle_enabled() -> bool {
    std::env::var("BYEBUT_ORACLE_V2")
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

pub fn oracle_interval_secs() -> u64 {
    std::env::var("BYEBUT_ORACLE_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(300)
}

/// Scheduler background — mismo patrón que self_play.
pub fn spawn_scheduler() {
    if !oracle_enabled() {
        info!("[OutcomeOracle] deshabilitado por BYEBUT_ORACLE_V2");
        return;
    }
    let secs = oracle_interval_secs();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(secs));
        loop {
            ticker.tick().await;
            let summary = run_cycle().await;
            if let Ok(mut guard) = last_cycle().write() {
                *guard = Some(summary);
            }
        }
    });
    info!("[OutcomeOracle] scheduler iniciado (intervalo {}s)", secs);
}

/// GET /api/v1/predictions/outcomes/streams — outcomes agregados por
/// `source_stream` del OutcomeBus. Los 4 canales (business_oracle,
/// viability_oracle, dev_outcome, self_play) convergen en
/// `dispatch_outcome()` pero antes no había forma de observar cuánto
/// aporta cada uno al learning loop. Atribución: el envelope sella
/// `features["source_stream_code"]`; registros legacy sin el feature
/// se agrupan por prefijo de `method_id` o caen en "unattributed".
pub async fn stream_stats() -> actix_web::HttpResponse {
    #[derive(Default)]
    struct Agg {
        total: usize,
        successful: usize,
        /// Suma de |actual - predicted| sobre dims core con outcome
        /// (impact/cost/time_hours) — error absoluto medio por registro.
        abs_err_sum: f64,
        with_outcome: usize,
        last_at: Option<String>,
    }

    let records = learning_engine_shared().recent_history();
    let mut by_stream: HashMap<String, Agg> = HashMap::new();
    let window = records.len();

    for r in &records {
        let code = r
            .method_id
            .as_deref()
            .and_then(|m| m.split(':').next())
            .filter(|p| {
                matches!(
                    *p,
                    "business_oracle" | "viability_oracle" | "dev_outcome" | "self_play"
                )
            })
            .map(str::to_string)
            .or_else(|| {
                r.features.get("source_stream_code").and_then(|c| {
                    Some(match *c as i64 {
                        1 => "business_oracle",
                        2 => "viability_oracle",
                        3 => "dev_outcome",
                        4 => "self_play",
                        _ => return None,
                    }
                    .to_string())
                })
            })
            .unwrap_or_else(|| "unattributed".to_string());

        let agg = by_stream.entry(code).or_default();
        agg.total += 1;
        if r.was_successful {
            agg.successful += 1;
        }
        let mut err = 0.0;
        let mut dims = 0usize;
        for (_, predicted, actual) in r.iter_outcomes() {
            // Centinela "sin outcome" (mismo criterio que is_core_dim).
            if predicted <= 0.0 && actual == 0.0 {
                continue;
            }
            err += (actual - predicted).abs();
            dims += 1;
        }
        if dims > 0 {
            agg.abs_err_sum += err / dims as f64;
            agg.with_outcome += 1;
        }
        let ts = r.executed_at.to_rfc3339();
        if agg.last_at.as_deref().map_or(true, |prev| ts.as_str() > prev) {
            agg.last_at = Some(ts);
        }
    }

    let mut streams: Vec<serde_json::Value> = by_stream
        .into_iter()
        .map(|(stream, a)| {
            serde_json::json!({
                "source_stream": stream,
                "records": a.total,
                "successful": a.successful,
                "success_rate": if a.total > 0 { a.successful as f64 / a.total as f64 } else { 0.0 },
                "mean_abs_error": if a.with_outcome > 0 { serde_json::json!(a.abs_err_sum / a.with_outcome as f64) } else { serde_json::Value::Null },
                "last_record_at": a.last_at,
            })
        })
        .collect();
    streams.sort_by(|a, b| {
        b["records"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["records"].as_u64().unwrap_or(0))
    });

    actix_web::HttpResponse::Ok().json(serde_json::json!({
        "window_records": window,
        "streams": streams,
    }))
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prediction_modules::domain_type::DomainType;
    use crate::prediction_modules::learning_engine::EnsembleMember;

    fn mk_pending(oracle_id: &str, oracle_label: &str, age_secs: i64) -> PendingOutcome {
        PendingOutcome {
            prediction_id: Uuid::new_v4(),
            oracle: oracle_label.to_string(),
            oracle_id: oracle_id.to_string(),
            domain: DomainType::Finance,
            reference_value: 100.0,
            predicted_impact: 1.0,
            predicted_cost: 0.0,
            predicted_time_hours: 0.0,
            confidence_pct: 50.0,
            ensemble_members: Vec::<EnsembleMember>::new(),
            features: HashMap::new(),
            meta: HashMap::new(),
            predicted_outcomes: BTreeMap::new(),
            created_at: Utc::now() - chrono::Duration::seconds(age_secs),
            resolve_after: Utc::now() - chrono::Duration::seconds(1),
            resolve_attempts: 0,
        }
    }

    #[test]
    fn pending_belongs_by_oracle_id() {
        let fx = registry()
            .iter()
            .find(|o| o.id() == "fx_frankfurter")
            .unwrap();
        let p = mk_pending("fx_frankfurter", "fx_frankfurter:USDJPY", 100);
        assert!(pending_belongs(&p, fx.as_ref()));
        let p2 = mk_pending("weather_openmeteo", "weather_openmeteo:nyc", 100);
        assert!(!pending_belongs(&p2, fx.as_ref()));
    }

    #[test]
    fn legacy_binance_label_matches() {
        let binance = registry()
            .iter()
            .find(|o| o.id() == "finance_binance_btc")
            .unwrap();
        // Registro viejo: sin oracle_id, oracle="binance_BTCUSDT".
        let mut p = mk_pending("", "binance_BTCUSDT", 100);
        p.oracle_id = String::new();
        assert!(pending_belongs(&p, binance.as_ref()));
        // Y find_oracle lo resuelve.
        assert_eq!(find_oracle(&p).unwrap().id(), "finance_binance_btc");
    }

    #[test]
    fn find_oracle_by_id() {
        let p = mk_pending("astro_neows", "astro_neows:3263448", 10);
        assert_eq!(find_oracle(&p).unwrap().id(), "astro_neows");
    }

    #[test]
    fn oracle_codes_are_stable_and_unique() {
        let codes: Vec<f64> = registry().iter().map(|o| oracle_code(o.id())).collect();
        assert_eq!(codes.len(), registry().len());
        for (i, c) in codes.iter().enumerate() {
            assert_eq!(*c, (i + 1) as f64);
        }
    }
}

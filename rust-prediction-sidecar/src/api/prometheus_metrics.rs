//! Prometheus metrics exporter (text exposition format 0.0.4) para el
//! prediction sidecar (:8087). Expone el estado del learning loop a partir
//! de los stores JSON/JSONL en `.agents/state/` — misma convención de paths
//! que `learning_engine.rs`, `strategy_registry.rs` y `outcome_oracles.rs`.
//!
//! Fuentes de datos (todas opcionales — archivos ausentes = métricas vacías,
//! nunca error):
//!   - `prediction_execution_records.jsonl` — append-only, una
//!     `PredictionExecutionRecord` por línea.
//!   - `strategies.json` — mapa strategy_id → StrategyEntry.
//!   - `pending_outcomes.json` — array de PendingOutcome (oráculos vivos).
//!   - `ensemble_weights.json` — NO se usa: los "members" se derivan de los
//!     `ensemble_members` de cada execution record.
//!
//! Las resoluciones de oráculos NO tienen store propio: cuando un oráculo
//! resuelve, escribe un execution record con `features.oracle`/`oracle_kind`.
//! `byebut_oracle_resolved_total` se deriva de ahí (ver `oracle_id_of`).
//!
//! Cache: el JSONL crece sin bound, así que el parseo se cachea 60s y se
//! invalida antes si cambia el mtime del archivo.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const CACHE_TTL: Duration = Duration::from_secs(60);

/// Directorio de state default: `<workspace>/.agents/state`.
/// Override por env (`BYEBUT_METRICS_STATE_DIR`) — útil para tests/ops.
pub fn state_dir() -> PathBuf {
    if let Ok(p) = std::env::var("BYEBUT_METRICS_STATE_DIR") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
}

// ============================================================================
// JSONL RECORD STATS (cached)
// ============================================================================

/// Stats agregadas del JSONL de execution records.
#[derive(Debug, Default, Clone)]
struct RecordStats {
    /// (domain, method_id) → cantidad de records.
    total: BTreeMap<(String, String), u64>,
    /// domain → records con outcome real (algún `actual_*` numérico).
    with_outcome: BTreeMap<String, u64>,
    /// (domain, member method_id) → votos de ensemble members.
    member_votes: BTreeMap<(String, String), u64>,
    /// oracle_id → records resueltos por oráculo.
    oracle_resolved: BTreeMap<String, u64>,
    /// Líneas corruptas / errores de parseo.
    parse_errors: u64,
}

fn json_str(v: &serde_json::Value) -> Option<String> {
    match v {
        serde_json::Value::String(s) => Some(s.clone()),
        serde_json::Value::Number(n) => Some(n.to_string()),
        serde_json::Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

/// `domain` puede ser string ("Technology") u otra repr según DomainType —
/// se coerciona a string; objetos caen a su serialización compacta.
fn domain_of(v: &serde_json::Value) -> String {
    match v.get("domain") {
        Some(serde_json::Value::String(s)) => s.clone(),
        Some(other @ serde_json::Value::Object(_)) => other.to_string(),
        Some(other) => json_str(other).unwrap_or_else(|| "unknown".into()),
        None => "unknown".into(),
    }
}

/// method_id puede faltar en registros históricos (`method` como fallback).
fn method_of(v: &serde_json::Value) -> String {
    for key in ["method_id", "method"] {
        if let Some(s) = v.get(key).and_then(json_str) {
            return s;
        }
    }
    "unknown".into()
}

/// Un record "tiene outcome" si al menos un `actual_*` canónico es
/// numérico O algún `outcomes.*.actual` lo es (dims extra — un record
/// de energía puede tener SOLO `lcoe_usd_mwh.actual` sin triple).
/// (null/missing = predicción sin resultado todavía).
fn has_outcome(v: &serde_json::Value) -> bool {
    ["actual_impact", "actual_cost", "actual_time_hours"]
        .iter()
        .any(|k| v.get(k).map(|x| x.is_number()).unwrap_or(false))
        || v
            .get("outcomes")
            .and_then(|o| o.as_object())
            .map(|o| {
                o.values().any(|pair| {
                    pair.get("actual").map(|x| x.is_number()).unwrap_or(false)
                })
            })
            .unwrap_or(false)
}

/// ID del oráculo que resolvió este record. Los records resueltos llevan
/// `features.oracle`/`oracle_kind` numéricos pero NO el nombre del oráculo
/// (ese vive en pending_outcomes.json, que ya no los tiene). Si aparece un
/// string `oracle_name`/`oracle_id` en features se usa; si no, "unattributed".
fn oracle_id_of(v: &serde_json::Value) -> Option<String> {
    let features = v.get("features")?;
    let is_oracle = ["oracle", "oracle_kind"]
        .iter()
        .any(|k| features.get(k).map(|x| x.is_number()).unwrap_or(false));
    if !is_oracle {
        return None;
    }
    for key in ["oracle_name", "oracle_id", "oracle"] {
        if let Some(s) = features.get(key).and_then(|x| match x {
            serde_json::Value::String(s) => Some(s.clone()),
            _ => None,
        }) {
            return Some(s);
        }
    }
    Some("unattributed".into())
}

/// Parsea el JSONL completo. Líneas vacías se ignoran; líneas corruptas
/// cuentan en `parse_errors` y se saltean.
fn parse_records(path: &Path) -> RecordStats {
    let mut stats = RecordStats::default();
    let Ok(content) = std::fs::read_to_string(path) else {
        return stats; // archivo ausente o ilegible → stats vacíos
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            stats.parse_errors += 1;
            continue;
        };
        let domain = domain_of(&v);
        let method = method_of(&v);
        *stats.total.entry((domain.clone(), method)).or_insert(0) += 1;
        if has_outcome(&v) {
            *stats.with_outcome.entry(domain.clone()).or_insert(0) += 1;
        }
        if let Some(members) = v.get("ensemble_members").and_then(|m| m.as_array()) {
            for m in members {
                if let Some(mid) = m.get("method_id").and_then(json_str) {
                    *stats.member_votes.entry((domain.clone(), mid)).or_insert(0) += 1;
                }
            }
        }
        if let Some(oid) = oracle_id_of(&v) {
            *stats.oracle_resolved.entry(oid).or_insert(0) += 1;
        }
    }
    stats
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    std::fs::metadata(path).and_then(|m| m.modified()).ok()
}

fn cached_stats(path: &Path) -> RecordStats {
    #[derive(Clone)]
    struct Cached {
        path: PathBuf,
        mtime: Option<SystemTime>,
        loaded_at: Instant,
        stats: RecordStats,
    }
    static CACHE: OnceLock<Mutex<Option<Cached>>> = OnceLock::new();
    let cell = CACHE.get_or_init(|| Mutex::new(None));
    let mtime = file_mtime(path);
    if let Ok(guard) = cell.lock() {
        if let Some(c) = guard.as_ref() {
            if c.path == path && c.mtime == mtime && c.loaded_at.elapsed() < CACHE_TTL {
                return c.stats.clone();
            }
        }
    }
    let stats = parse_records(path);
    if let Ok(mut guard) = cell.lock() {
        *guard = Some(Cached {
            path: path.to_path_buf(),
            mtime,
            loaded_at: Instant::now(),
            stats: stats.clone(),
        });
    }
    stats
}

// ============================================================================
// OTHER STORES
// ============================================================================

/// strategies.json: mapa strategy_id → {domain, state, ...}.
/// Devuelve (domain, state) → count. JSON inválido = vacío + 1 parse error.
fn strategy_counts(path: &Path) -> (BTreeMap<(String, String), u64>, u64) {
    let mut counts = BTreeMap::new();
    let mut errors = 0u64;
    let Ok(content) = std::fs::read_to_string(path) else {
        return (counts, errors);
    };
    match serde_json::from_str::<serde_json::Value>(&content) {
        Ok(serde_json::Value::Object(map)) => {
            for entry in map.values() {
                let domain = entry
                    .get("domain")
                    .and_then(json_str)
                    .unwrap_or_else(|| "unknown".into());
                let state = entry
                    .get("state")
                    .and_then(json_str)
                    .unwrap_or_else(|| "unknown".into());
                *counts.entry((domain, state)).or_insert(0) += 1;
            }
        }
        _ => errors += 1,
    }
    (counts, errors)
}

/// pending_outcomes.json: array de PendingOutcome. Devuelve
/// oracle_id → pendientes. Acepta objeto con array anidado por tolerancia.
fn pending_oracle_counts(path: &Path) -> (BTreeMap<String, u64>, u64) {
    let mut counts = BTreeMap::new();
    let mut errors = 0u64;
    let Ok(content) = std::fs::read_to_string(path) else {
        return (counts, errors);
    };
    let items = match serde_json::from_str::<serde_json::Value>(&content) {
        Ok(serde_json::Value::Array(a)) => a,
        Ok(serde_json::Value::Object(o)) => o
            .get("pending")
            .or_else(|| o.get("items"))
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default(),
        _ => {
            errors += 1;
            Vec::new()
        }
    };
    for item in &items {
        let oid = item
            .get("oracle")
            .and_then(json_str)
            .unwrap_or_else(|| "unknown".into());
        *counts.entry(oid).or_insert(0) += 1;
    }
    (counts, errors)
}

// ============================================================================
// RENDER
// ============================================================================

fn esc(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
}

fn now_unix() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs_f64())
        .unwrap_or(0.0)
}

/// Core sync: renderiza todas las métricas leyendo `dir`.
/// Archivos ausentes/inválidos producen secciones vacías, no errores.
pub fn render_metrics_from_dir(dir: &Path) -> String {
    let mut out = String::with_capacity(64 * 1024);
    let mut parse_errors_total = 0u64;

    // -- Execution records (JSONL, cached) --
    let stats = cached_stats(&dir.join("prediction_execution_records.jsonl"));
    parse_errors_total += stats.parse_errors;

    out.push_str(
        "# HELP byebut_prediction_records_total Execution records persisted in the JSONL store.\n",
    );
    out.push_str("# TYPE byebut_prediction_records_total counter\n");
    for ((domain, method), n) in &stats.total {
        out.push_str(&format!(
            "byebut_prediction_records_total{{domain=\"{}\",method=\"{}\"}} {}\n",
            esc(domain),
            esc(method),
            n
        ));
    }

    out.push_str("# HELP byebut_prediction_records_with_outcome_total Execution records with a measured actual_* outcome.\n");
    out.push_str("# TYPE byebut_prediction_records_with_outcome_total counter\n");
    for (domain, n) in &stats.with_outcome {
        out.push_str(&format!(
            "byebut_prediction_records_with_outcome_total{{domain=\"{}\"}} {}\n",
            esc(domain),
            n
        ));
    }

    out.push_str(
        "# HELP byebut_ensemble_members Ensemble member votes observed across execution records.\n",
    );
    out.push_str("# TYPE byebut_ensemble_members gauge\n");
    for ((domain, method), n) in &stats.member_votes {
        out.push_str(&format!(
            "byebut_ensemble_members{{domain=\"{}\",method=\"{}\"}} {}\n",
            esc(domain),
            esc(method),
            n
        ));
    }

    // -- Strategies --
    let (strategies, strat_err) = strategy_counts(&dir.join("strategies.json"));
    parse_errors_total += strat_err;
    out.push_str("# HELP byebut_strategies Strategy registry entries grouped by domain and lifecycle state.\n");
    out.push_str("# TYPE byebut_strategies gauge\n");
    for ((domain, state), n) in &strategies {
        out.push_str(&format!(
            "byebut_strategies{{domain=\"{}\",state=\"{}\"}} {}\n",
            esc(domain),
            esc(state),
            n
        ));
    }

    // -- Oracles --
    let (pending, pend_err) = pending_oracle_counts(&dir.join("pending_outcomes.json"));
    parse_errors_total += pend_err;
    out.push_str("# HELP byebut_oracle_pending Pending outcome oracles waiting for resolution.\n");
    out.push_str("# TYPE byebut_oracle_pending gauge\n");
    for (oid, n) in &pending {
        out.push_str(&format!(
            "byebut_oracle_pending{{oracle_id=\"{}\"}} {}\n",
            esc(oid),
            n
        ));
    }

    out.push_str("# HELP byebut_oracle_resolved_total Execution records produced by resolved outcome oracles.\n");
    out.push_str("# TYPE byebut_oracle_resolved_total counter\n");
    for (oid, n) in &stats.oracle_resolved {
        out.push_str(&format!(
            "byebut_oracle_resolved_total{{oracle_id=\"{}\"}} {}\n",
            esc(oid),
            n
        ));
    }

    // -- Self metrics --
    out.push_str("# HELP byebut_metrics_parse_errors_total Corrupt lines/files skipped while rendering metrics.\n");
    out.push_str("# TYPE byebut_metrics_parse_errors_total counter\n");
    out.push_str(&format!(
        "byebut_metrics_parse_errors_total {}\n",
        parse_errors_total
    ));
    out.push_str("# HELP byebut_metrics_scrape_timestamp_seconds Unix timestamp of the last successful metrics render.\n");
    out.push_str("# TYPE byebut_metrics_scrape_timestamp_seconds gauge\n");
    out.push_str(&format!(
        "byebut_metrics_scrape_timestamp_seconds {}\n",
        now_unix()
    ));

    out
}

/// Endpoint Actix-friendly: GET /metrics → text/plain; version=0.0.4.
/// El render es bloqueante (lee archivos) — va por `spawn_blocking`.
pub async fn metrics_handler() -> actix_web::HttpResponse {
    let body = render_metrics().await;
    actix_web::HttpResponse::Ok()
        .content_type("text/plain; version=0.0.4; charset=utf-8")
        .body(body)
}

/// Render async para handlers: offload del parseo a blocking pool.
pub async fn render_metrics() -> String {
    let dir = state_dir();
    match tokio::task::spawn_blocking(move || render_metrics_from_dir(&dir)).await {
        Ok(s) => s,
        Err(_) => String::new(),
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn fixture_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "byebut_metrics_test_{}_{}",
            name,
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write_jsonl(dir: &Path, lines: &[&str]) {
        let path = dir.join("prediction_execution_records.jsonl");
        fs::write(path, lines.join("\n") + "\n").unwrap();
    }

    #[test]
    fn empty_dir_renders_empty_metrics() {
        let dir = fixture_dir("empty");
        let out = render_metrics_from_dir(&dir);
        assert!(out.contains("# TYPE byebut_prediction_records_total counter"));
        assert!(out.contains("byebut_metrics_scrape_timestamp_seconds"));
        assert!(out.contains("byebut_metrics_parse_errors_total 0"));
        assert!(!out.contains("byebut_prediction_records_total{"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn jsonl_records_counted_by_domain_and_method() {
        let dir = fixture_dir("records");
        write_jsonl(
            &dir,
            &[
                r#"{"domain":"Technology","method_id":"ensemble","predicted_impact":0.7,"actual_impact":0.63,"actual_cost":0.6,"actual_time_hours":0.5,"was_successful":true,"executed_at":"2026-11-13T00:00:00Z","ensemble_members":[{"method_id":"timing_stats"},{"method_id":"ml_v1"}]}"#,
                r#"{"domain":"Technology","method_id":"ensemble","predicted_impact":0.7,"actual_impact":0.69,"was_successful":true,"executed_at":"2026-11-13T00:01:00Z","ensemble_members":[{"method_id":"timing_stats"}]}"#,
                r#"{"domain":"Finance","method_id":"selfplay_measured","predicted_impact":1.0,"actual_impact":null,"was_successful":false,"executed_at":"2026-11-13T00:02:00Z"}"#,
                "{corrupt line",
                r#"{"domain":"Weird\nDomain","method_id":"m\"x","predicted_impact":0.1,"was_successful":true}"#,
            ],
        );
        let out = render_metrics_from_dir(&dir);

        assert!(out.contains(
            "byebut_prediction_records_total{domain=\"Technology\",method=\"ensemble\"} 2"
        ));
        assert!(out.contains(
            "byebut_prediction_records_total{domain=\"Finance\",method=\"selfplay_measured\"} 1"
        ));
        // Outcome: records 1 y 2 tienen actual_impact numérico; el 3 tiene null;
        // el 5 no tiene actual_* → solo 2 con outcome en Technology.
        assert!(
            out.contains("byebut_prediction_records_with_outcome_total{domain=\"Technology\"} 2")
        );
        // Member votes: timing_stats×2, ml_v1×1 en Technology.
        assert!(out
            .contains("byebut_ensemble_members{domain=\"Technology\",method=\"timing_stats\"} 2"));
        assert!(out.contains("byebut_ensemble_members{domain=\"Technology\",method=\"ml_v1\"} 1"));
        // 1 línea corrupta → parse_errors = 1.
        assert!(out.contains("byebut_metrics_parse_errors_total 1"));
        // Escaping de labels: \n → \\n y " → \".
        assert!(out.contains("domain=\"Weird\\nDomain\""));
        assert!(out.contains("method=\"m\\\"x\""));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn strategies_and_pending_oracles() {
        let dir = fixture_dir("stores");
        fs::write(
            dir.join("strategies.json"),
            r#"{
                "Tech:ensemble": {"domain":"Technology","state":"candidate"},
                "Tech:ml": {"domain":"Technology","state":"promoted"},
                "Fin:x": {"domain":"Finance","state":"retired"}
            }"#,
        )
        .unwrap();
        fs::write(
            dir.join("pending_outcomes.json"),
            r#"[
                {"oracle":"binance_BTCUSDT","domain":"Finance"},
                {"oracle":"binance_BTCUSDT","domain":"Finance"},
                {"oracle":"coingecko_ETH","domain":"Finance"}
            ]"#,
        )
        .unwrap();
        let out = render_metrics_from_dir(&dir);

        assert!(out.contains("byebut_strategies{domain=\"Technology\",state=\"candidate\"} 1"));
        assert!(out.contains("byebut_strategies{domain=\"Technology\",state=\"promoted\"} 1"));
        assert!(out.contains("byebut_oracle_pending{oracle_id=\"binance_BTCUSDT\"} 2"));
        assert!(out.contains("byebut_oracle_pending{oracle_id=\"coingecko_ETH\"} 1"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn oracle_resolved_derived_from_records() {
        let dir = fixture_dir("oracle");
        write_jsonl(
            &dir,
            &[
                r#"{"domain":"Finance","method_id":"ensemble","actual_impact":1.5,"features":{"oracle":1.0,"oracle_kind":1.0,"oracle_name":"binance_BTCUSDT"}}"#,
                r#"{"domain":"Finance","method_id":"ensemble","actual_impact":-0.4,"features":{"oracle":1.0,"oracle_kind":1.0}}"#,
                r#"{"domain":"Technology","method_id":"ensemble","actual_impact":0.5,"features":{}}"#,
            ],
        );
        let out = render_metrics_from_dir(&dir);
        assert!(out.contains("byebut_oracle_resolved_total{oracle_id=\"binance_BTCUSDT\"} 1"));
        assert!(out.contains("byebut_oracle_resolved_total{oracle_id=\"unattributed\"} 1"));
        assert!(!out.contains("byebut_oracle_resolved_total{oracle_id=\"Technology\""));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn invalid_json_files_count_as_parse_errors() {
        let dir = fixture_dir("invalid");
        fs::write(dir.join("strategies.json"), "not json{{{").unwrap();
        fs::write(dir.join("pending_outcomes.json"), "42").unwrap();
        let out = render_metrics_from_dir(&dir);
        assert!(out.contains("byebut_metrics_parse_errors_total 2"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn cache_returns_consistent_results() {
        let dir = fixture_dir("cache");
        write_jsonl(
            &dir,
            &[r#"{"domain":"Tech","method_id":"m","actual_impact":1.0}"#],
        );
        let a = render_metrics_from_dir(&dir);
        let b = render_metrics_from_dir(&dir);
        assert!(a.contains("byebut_prediction_records_total{domain=\"Tech\",method=\"m\"} 1"));
        assert!(b.contains("byebut_prediction_records_total{domain=\"Tech\",method=\"m\"} 1"));
        // mtime idéntico + TTL no vencido → mismo resultado cacheado.
        let _ = fs::remove_dir_all(&dir);
    }
}

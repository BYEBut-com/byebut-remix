//! Agregador de métricas Nervio — convierte `.nervio/events.jsonl` +
//! `decisions.jsonl` en KPIs verificables: velocidad (eventos/hora),
//! efectividad (admit/reject, success rate del enjambre), eficiencia
//! (rework: intents repetidos sobre los mismos paths, fallos de
//! ejecución) y calidad (cobertura de `implement` vs `agent:execute`).
//!//! Todo sale de los JSONL en disco — nada estimado ni en memoria.
//! Función pura `compute_metrics` para testear sin sidecar vivo.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

/// Computa el reporte completo. Paths que no existen → contadores en 0.
pub fn compute_metrics(events_path: &Path, decisions_path: &Path) -> Value {
    let events = read_jsonl(events_path);
    let decisions = read_jsonl(decisions_path);

    let mut by_kind: HashMap<String, u64> = HashMap::new();
    let mut by_from: HashMap<String, u64> = HashMap::new();
    let mut hourly: HashMap<String, HourBucket> = HashMap::new();

    // Rework / ejecución
    let mut intent_keys: HashMap<String, u64> = HashMap::new(); // "from|path1,path2"
    let mut path_intents: HashMap<String, u64> = HashMap::new();
    let mut exec_total = 0u64;
    let mut exec_ok = 0u64;
    let mut exec_ms_sum = 0u64;
    let mut exec_ms_samples: Vec<u64> = Vec::new();
    let mut implements = 0u64;

    for e in &events {
        let kind = kind_str(e);
        *by_kind.entry(kind.clone()).or_insert(0) += 1;
        let from = e
            .get("from")
            .and_then(|v| v.as_str())
            .unwrap_or("?")
            .to_string();
        *by_from.entry(from.clone()).or_insert(0) += 1;

        let hour = e
            .get("ts")
            .and_then(|v| v.as_str())
            .map(|t| t.chars().take(13).collect::<String>())
            .unwrap_or_else(|| "?".into());
        let b = hourly.entry(hour).or_default();
        b.events += 1;
        match kind.as_str() {
            "write_intent" | "intent" => b.intents += 1,
            "implement" => {
                b.implements += 1;
                implements += 1;
            }
            "agent:execute" => b.agent_executes += 1,
            _ => {}
        }

        if kind == "write_intent" || kind == "intent" {
            let paths: Vec<String> = e
                .get("paths")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|p| p.as_str().map(String::from))
                        .collect()
                })
                .unwrap_or_default();
            let mut sorted = paths.clone();
            sorted.sort();
            let key = format!("{}|{}", from, sorted.join(","));
            *intent_keys.entry(key).or_insert(0) += 1;
            for p in &paths {
                *path_intents.entry(p.clone()).or_insert(0) += 1;
            }
        }

        if kind == "agent:execute" {
            if let Some(note) = e.get("note").and_then(|v| v.as_str()) {
                if let Ok(n) = serde_json::from_str::<Value>(note) {
                    exec_total += 1;
                    if n.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                        exec_ok += 1;
                    }
                    if let Some(ms) = n.get("execution_time_ms").and_then(|v| v.as_u64()) {
                        exec_ms_sum += ms;
                        exec_ms_samples.push(ms);
                    }
                }
            }
        }
    }

    // Decisiones de la médula
    let mut reflexes: HashMap<String, u64> = HashMap::new();
    let mut reject_reasons: HashMap<String, u64> = HashMap::new();
    for d in &decisions {
        let kind = d
            .get("reflex")
            .and_then(|r| r.get("kind"))
            .and_then(|k| k.as_str())
            .unwrap_or("?")
            .to_string();
        *reflexes.entry(kind.clone()).or_insert(0) += 1;
        if kind == "reject" {
            if let Some(r) = d.pointer("/reflex/reason").and_then(|v| v.as_str()) {
                *reject_reasons.entry(r.to_string()).or_insert(0) += 1;
            }
        }
    }

    let repeat_intents = intent_keys.values().filter(|&&c| c > 1).count() as u64;
    let mut top_paths: Vec<(String, u64)> = path_intents.into_iter().collect();
    top_paths.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    top_paths.truncate(10);

    exec_ms_samples.sort_unstable();
    let p95 = percentile(&exec_ms_samples, 0.95);
    let p50 = percentile(&exec_ms_samples, 0.50);

    let total_decisions: u64 = reflexes.values().sum();
    let rejects = *reflexes.get("reject").unwrap_or(&0);
    let intents_total =
        *by_kind.get("write_intent").unwrap_or(&0) + *by_kind.get("intent").unwrap_or(&0);

    let mut series: Vec<Value> = hourly
        .into_iter()
        .map(|(hour, b)| {
            json!({
                "hour": hour,
                "events": b.events,
                "intents": b.intents,
                "implements": b.implements,
                "agent_executes": b.agent_executes,
            })
        })
        .collect();
    series.sort_by(|a, b| a["hour"].as_str().cmp(&b["hour"].as_str()));

    let mut by_kind_sorted: Vec<(String, u64)> = by_kind.into_iter().collect();
    by_kind_sorted.sort_by(|a, b| b.1.cmp(&a.1));
    let mut by_from_sorted: Vec<(String, u64)> = by_from.into_iter().collect();
    by_from_sorted.sort_by(|a, b| b.1.cmp(&a.1));
    by_from_sorted.truncate(15);
    let mut reflex_sorted: Vec<(String, u64)> = reflexes.into_iter().collect();
    reflex_sorted.sort_by(|a, b| b.1.cmp(&a.1));
    let mut reject_sorted: Vec<(String, u64)> = reject_reasons.into_iter().collect();
    reject_sorted.sort_by(|a, b| b.1.cmp(&a.1));
    reject_sorted.truncate(10);

    json!({
        "status": "ok",
        "generated_at": chrono::Utc::now().to_rfc3339(),
        "sources": {
            "events_jsonl": events_path.display().to_string(),
            "decisions_jsonl": decisions_path.display().to_string(),
            "events_total": events.len(),
            "decisions_total": decisions.len(),
        },
        "totals": {
            "events": events.len(),
            "decisions": decisions.len(),
            "by_kind": by_kind_sorted.iter().map(|(k, c)| json!({"kind": k, "count": c})).collect::<Vec<_>>(),
            "by_from_top": by_from_sorted.iter().map(|(k, c)| json!({"cell": k, "events": c})).collect::<Vec<_>>(),
        },
        "medulla": {
            "reflexes": reflex_sorted.iter().map(|(k, c)| json!({"kind": k, "count": c})).collect::<Vec<_>>(),
            "rejects": rejects,
            "reject_rate": if total_decisions > 0 { rejects as f64 / total_decisions as f64 } else { 0.0 },
            "top_reject_reasons": reject_sorted.iter().map(|(k, c)| json!({"reason": k, "count": c})).collect::<Vec<_>>(),
        },
        "gate": {
            "write_intents": intents_total,
            "implements": implements,
            "implement_coverage": if intents_total > 0 { implements as f64 / intents_total as f64 } else { 0.0 },
        },
        "swarm_execution": {
            "agent_execute_events": exec_total,
            "success_rate": if exec_total > 0 { exec_ok as f64 / exec_total as f64 } else { 0.0 },
            "failed": exec_total - exec_ok,
            "exec_ms_avg": if exec_ms_samples.is_empty() { Value::Null } else { json!(exec_ms_sum / exec_ms_samples.len() as u64) },
            "exec_ms_p50": p50.map(|v| json!(v)).unwrap_or(Value::Null),
            "exec_ms_p95": p95.map(|v| json!(v)).unwrap_or(Value::Null),
        },
        "rework": {
            "repeat_write_intent_keys": repeat_intents,
            "top_intent_paths": top_paths.iter().cloned().map(|(p, c)| json!({"path": p, "intents": c})).collect::<Vec<_>>(),
        },
        "series_hourly": series,
    })
}

#[derive(Default)]
struct HourBucket {
    events: u64,
    intents: u64,
    implements: u64,
    agent_executes: u64,
}

/// `kind` en events.jsonl es string plano o `{"custom": "<nombre>"}`
/// (serde de EventKind::Custom).
fn kind_str(e: &Value) -> String {
    match e.get("kind") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Object(m)) => m
            .get("custom")
            .and_then(|v| v.as_str())
            .unwrap_or("custom")
            .to_string(),
        _ => "?".into(),
    }
}

fn read_jsonl(path: &Path) -> Vec<Value> {
    let Ok(text) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    text.lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .collect()
}

fn percentile(sorted: &[u64], q: f64) -> Option<u64> {
    if sorted.is_empty() {
        return None;
    }
    let idx = ((sorted.len() - 1) as f64 * q).round() as usize;
    Some(sorted[idx.min(sorted.len() - 1)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn tmp_file(name: &str, lines: &[&str]) -> std::path::PathBuf {
        let p = std::env::temp_dir().join(format!(
            "nervio_metrics_test_{name}_{}.jsonl",
            std::process::id()
        ));
        let mut f = std::fs::File::create(&p).unwrap();
        for l in lines {
            writeln!(f, "{l}").unwrap();
        }
        p
    }

    #[test]
    fn compute_metrics_aggregates_events_and_decisions() {
        let ev = tmp_file(
            "events",
            &[
                r#"{"id":"e1","ts":"2026-11-18T10:00:00Z","from":"rust-media","kind":"write_intent","paths":["a.rs"],"note":null}"#,
                r#"{"id":"e2","ts":"2026-11-18T10:05:00Z","from":"rust-media","kind":"write_intent","paths":["a.rs"],"note":null}"#,
                r#"{"id":"e3","ts":"2026-11-18T10:06:00Z","from":"hook:autonomous","kind":{"custom":"agent:execute"},"paths":[],"note":"{\"agent\":\"X\",\"success\":true,\"execution_time_ms\":100}"}"#,
                r#"{"id":"e4","ts":"2026-11-18T11:00:00Z","from":"hook:autonomous","kind":"implement","paths":["a.rs"],"note":null}"#,
            ],
        );
        let dec = tmp_file(
            "decisions",
            &[
                r#"{"event_id":"e1","ts":"2026-11-18T10:00:00Z","reflex":{"kind":"admit","cell":"rust-media"},"reasons":[]}"#,
                r#"{"event_id":"e9","ts":"2026-11-18T10:01:00Z","reflex":{"kind":"reject","reason":"ownership contract violated"},"reasons":[]}"#,
            ],
        );
        let m = compute_metrics(&ev, &dec);
        assert_eq!(m["totals"]["events"], 4);
        assert_eq!(m["medulla"]["rejects"], 1);
        assert_eq!(m["swarm_execution"]["agent_execute_events"], 1);
        assert_eq!(m["swarm_execution"]["success_rate"], 1.0);
        assert_eq!(m["rework"]["repeat_write_intent_keys"], 1);
        assert_eq!(m["series_hourly"].as_array().unwrap().len(), 2);
        std::fs::remove_file(ev).ok();
        std::fs::remove_file(dec).ok();
    }

    #[test]
    fn compute_metrics_empty_files() {
        let m = compute_metrics(Path::new("nope-events.jsonl"), Path::new("nope-dec.jsonl"));
        assert_eq!(m["status"], "ok");
        assert_eq!(m["totals"]["events"], 0);
        assert_eq!(m["medulla"]["reject_rate"], 0.0);
    }
}

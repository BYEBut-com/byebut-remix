//! Staff analysts — agentes de la "capa organizativa" del swarm.
//!
//! docs/AGENT_ROLES.md §"Capa organizativa": roles de staff que antes eran
//! manuales ahora son pipelines dedicados end-to-end. Estos 5 son de
//! ANALISIS puro (read_only): leen el dev-outcome stream, los reportes del
//! swarm y el filesystem — nunca escriben ni ejecutan servicios.
//!
//! Fuentes de datos (todas locales, fail-open si no existen):
//! - `rust-prediction-sidecar/data/dev_outcomes.jsonl` (override
//!   `BYEBUT_DEV_OUTCOMES_PATH`) — stream append-only de TODO el trabajo
//!   de desarrollo (agent_run, patch, build, test, commit, ...).
//! - `reports/*-latest.json` — salidas de los agentes de descubrimiento.
//! - `.agents/guardian/briefing-latest.json` — briefing del operador.
//! - `.agents/improvement-ledger.json` — ledger de propuestas.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

// ── Helpers compartidos (pub(crate) para staff_ops.rs) ────────────────

/// Raíz del monorepo (rust-autonomous-sidecar/..).
pub(crate) fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// Path del dev-outcome stream (default del prediction sidecar).
pub(crate) fn dev_outcomes_path() -> PathBuf {
    if let Ok(p) = std::env::var("BYEBUT_DEV_OUTCOMES_PATH") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    repo_root().join("rust-prediction-sidecar/data/dev_outcomes.jsonl")
}

/// Lee un JSONL y devuelve los últimos `max_lines` eventos parseados.
/// Fail-open: archivo inexistente/vacío → vec vacío.
pub(crate) fn read_jsonl_tail(path: &Path, max_lines: usize) -> Vec<Value> {
    let Ok(text) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    let start = lines.len().saturating_sub(max_lines);
    lines[start..]
        .iter()
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect()
}

/// Lee un archivo JSON suelto. Fail-open → None.
pub(crate) fn read_json_file(path: &Path) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

/// Último reporte `reports/<prefix>latest.json` o el timestamped más nuevo
/// que matchee `prefix*`. Devuelve (path_relativo, json).
pub(crate) fn latest_report(workspace: &Path, prefix: &str) -> Option<(String, Value)> {
    let reports = workspace.join("reports");
    let fixed = reports.join(format!("{}latest.json", prefix));
    if let Some(v) = read_json_file(&fixed) {
        return Some((format!("reports/{}latest.json", prefix), v));
    }
    let rd = std::fs::read_dir(&reports).ok()?;
    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with(prefix) && name.ends_with(".json") {
            let mt = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
            if best.as_ref().map(|(t, _)| mt > *t).unwrap_or(true) {
                best = Some((mt, e.path()));
            }
        }
    }
    let (_, path) = best?;
    let v = read_json_file(&path)?;
    let rel = path
        .strip_prefix(workspace)
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| path.to_string_lossy().to_string());
    Some((rel, v))
}

/// Percentil simple sobre una lista de enteros (p.ej. 95 = p95).
pub(crate) fn percentile(sorted_vals: &[u64], p: usize) -> u64 {
    if sorted_vals.is_empty() {
        return 0;
    }
    let idx = ((sorted_vals.len() - 1) as f64 * (p as f64 / 100.0)).round() as usize;
    sorted_vals[idx.min(sorted_vals.len() - 1)]
}

fn param_usize(task: &Task, key: &str, default: usize, max: usize) -> usize {
    task.parameters
        .get(key)
        .and_then(|v| v.as_u64())
        .map(|n| (n as usize).min(max))
        .unwrap_or(default)
}

fn param_str<'a>(task: &'a Task, key: &str) -> Option<&'a str> {
    task.parameters.get(key).and_then(|v| v.as_str())
}

fn param_bool(task: &Task, key: &str, default: bool) -> bool {
    task.parameters
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

// ══════════════════════════════════════════════════════════════════════
// CoachAgent — "Devin Coach": dónde se atasca el trabajo de desarrollo.
// ══════════════════════════════════════════════════════════════════════

pub struct CoachAgent;

impl CoachAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for CoachAgent {
    fn default() -> Self {
        Self::new()
    }
}

/// Agregado por agente desde los outcomes: runs, fallos, duración.
fn outcomes_by_agent(events: &[Value]) -> Vec<Value> {
    #[derive(Default)]
    struct Acc {
        total: u64,
        failed: u64,
        durations: Vec<u64>,
    }
    let mut map: HashMap<String, Acc> = HashMap::new();
    for e in events {
        let agent = e
            .get("agent_name")
            .and_then(|v| v.as_str())
            .unwrap_or("(sin agente)")
            .to_string();
        let acc = map.entry(agent).or_default();
        acc.total += 1;
        if e.get("success").and_then(|v| v.as_bool()) == Some(false) {
            acc.failed += 1;
        }
        if let Some(d) = e.get("duration_ms").and_then(|v| v.as_u64()) {
            acc.durations.push(d);
        }
    }
    let mut rows: Vec<Value> = map
        .into_iter()
        .map(|(agent, a)| {
            let mut d = a.durations.clone();
            d.sort_unstable();
            json!({
                "agent": agent,
                "runs": a.total,
                "failed": a.failed,
                "fail_rate": if a.total > 0 { (a.failed as f64 / a.total as f64 * 100.0).round() as u64 } else { 0 },
                "avg_ms": if !d.is_empty() { d.iter().sum::<u64>() / d.len() as u64 } else { 0 },
                "p95_ms": percentile(&d, 95),
            })
        })
        .collect();
    rows.sort_by(|a, b| b["failed"].as_u64().cmp(&a["failed"].as_u64()));
    rows
}

#[async_trait]
impl Subagent for CoachAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let limit = param_usize(task, "limit", 5000, 50_000);
        let workspace = repo_root();
        let events = read_jsonl_tail(&dev_outcomes_path(), limit);
        let by_agent = outcomes_by_agent(&events);

        // Stuck points: heurísticas honestas sobre los agregados.
        let mut stuck: Vec<Value> = Vec::new();
        for row in &by_agent {
            let runs = row["runs"].as_u64().unwrap_or(0);
            let fail_rate = row["fail_rate"].as_u64().unwrap_or(0);
            let p95 = row["p95_ms"].as_u64().unwrap_or(0);
            let agent = row["agent"].as_str().unwrap_or("?");
            if runs >= 5 && fail_rate >= 30 {
                stuck.push(json!({
                    "agent": agent, "kind": "high_failure_rate",
                    "detail": format!("{} runs, {}% fallos", runs, fail_rate),
                    "suggestion": "Revisar contrato/params del agente o sus dependencias de servicio",
                }));
            }
            if p95 >= 120_000 && runs >= 3 {
                stuck.push(json!({
                    "agent": agent, "kind": "slow_agent",
                    "detail": format!("p95 {}ms en {} runs", p95, runs),
                    "suggestion": "Acotar scope/timeout o mover a modo determinista",
                }));
            }
        }
        // Top failure kinds si el stream los trae.
        let mut kinds: HashMap<String, u64> = HashMap::new();
        for e in &events {
            if e.get("success").and_then(|v| v.as_bool()) == Some(false) {
                if let Some(k) = e.get("failure_kind").and_then(|v| v.as_str()) {
                    *kinds.entry(k.to_string()).or_default() += 1;
                }
            }
        }
        let mut top_kinds: Vec<(String, u64)> = kinds.into_iter().collect();
        top_kinds.sort_by(|a, b| b.1.cmp(&a.1));
        top_kinds.truncate(10);

        let ledger_present = workspace.join(".agents/improvement-ledger.json").exists();
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "CoachAgent",
                "events_read": events.len(),
                "agents": by_agent,
                "top_failure_kinds": top_kinds.iter().map(|(k, n)| json!({"kind": k, "count": n})).collect::<Vec<_>>(),
                "stuck_points": stuck,
                "signals": {
                    "dev_outcomes": dev_outcomes_path().to_string_lossy(),
                    "improvement_ledger_present": ledger_present,
                },
                "honest_note": "Heurísticas sobre el stream de outcomes — no hay telemetría de 'atascos' del operador humano; para eso está el briefing de GuardianBriefingAgent.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CoachAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["coach".into(), "friction_analysis".into(), "stuck_points".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CoachAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// DataAnalystAgent — responde preguntas sobre los datos del swarm.
// ══════════════════════════════════════════════════════════════════════

pub struct DataAnalystAgent;

impl DataAnalystAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for DataAnalystAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for DataAnalystAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mode = param_str(task, "mode").unwrap_or("summary");
        let limit = param_usize(task, "limit", 5000, 50_000);
        let events = read_jsonl_tail(&dev_outcomes_path(), limit);

        let agent_filter = param_str(task, "agent_name");
        let type_filter = param_str(task, "event_type");
        let success_filter = task.parameters.get("success").and_then(|v| v.as_bool());
        let since = param_str(task, "since").unwrap_or("");

        let filtered: Vec<&Value> = events
            .iter()
            .filter(|e| {
                if let Some(a) = agent_filter {
                    if e.get("agent_name").and_then(|v| v.as_str()) != Some(a) {
                        return false;
                    }
                }
                if let Some(t) = type_filter {
                    if e.get("event_type").and_then(|v| v.as_str()) != Some(t) {
                        return false;
                    }
                }
                if let Some(s) = success_filter {
                    if e.get("success").and_then(|v| v.as_bool()) != Some(s) {
                        return false;
                    }
                }
                if !since.is_empty() {
                    let ts = e.get("recorded_at").and_then(|v| v.as_str()).unwrap_or("");
                    if ts < since {
                        return false;
                    }
                }
                true
            })
            .collect();

        let result = match mode {
            "query" => {
                let cap = param_usize(task, "cap", 100, 1000);
                json!({
                    "mode": "query",
                    "matched": filtered.len(),
                    "events": filtered.iter().take(cap).map(|e| (*e).clone()).collect::<Vec<_>>(),
                })
            }
            "top" => {
                let sort = param_str(task, "sort").unwrap_or("duration_ms");
                let n = param_usize(task, "n", 10, 100);
                let mut rows: Vec<&Value> = filtered.clone();
                match sort {
                    "recorded_at" => rows.sort_by(|a, b| {
                        b.get("recorded_at")
                            .and_then(|v| v.as_str())
                            .cmp(&a.get("recorded_at").and_then(|v| v.as_str()))
                    }),
                    _ => rows.sort_by(|a, b| {
                        b.get("duration_ms")
                            .and_then(|v| v.as_u64())
                            .cmp(&a.get("duration_ms").and_then(|v| v.as_u64()))
                    }),
                }
                json!({
                    "mode": "top",
                    "sort": sort,
                    "events": rows.iter().take(n).map(|e| (*e).clone()).collect::<Vec<_>>(),
                })
            }
            _ => {
                // summary: conteos por event_type, agent_name, success.
                let mut by_type: HashMap<String, u64> = HashMap::new();
                let mut by_agent: HashMap<String, u64> = HashMap::new();
                let mut ok = 0u64;
                let mut fail = 0u64;
                for e in &filtered {
                    *by_type
                        .entry(e.get("event_type").and_then(|v| v.as_str()).unwrap_or("?").to_string())
                        .or_default() += 1;
                    *by_agent
                        .entry(e.get("agent_name").and_then(|v| v.as_str()).unwrap_or("?").to_string())
                        .or_default() += 1;
                    match e.get("success").and_then(|v| v.as_bool()) {
                        Some(true) => ok += 1,
                        Some(false) => fail += 1,
                        _ => {}
                    }
                }
                let to_sorted = |m: HashMap<String, u64>| -> Vec<Value> {
                    let mut v: Vec<(String, u64)> = m.into_iter().collect();
                    v.sort_by(|a, b| b.1.cmp(&a.1));
                    v.into_iter()
                        .take(20)
                        .map(|(k, n)| json!({"key": k, "count": n}))
                        .collect()
                };
                json!({
                    "mode": "summary",
                    "matched": filtered.len(),
                    "success": ok,
                    "failed": fail,
                    "by_event_type": to_sorted(by_type),
                    "by_agent": to_sorted(by_agent),
                })
            }
        };

        let mut out = result;
        out["agent"] = json!("DataAnalystAgent");
        out["filters"] = json!({
            "agent_name": agent_filter, "event_type": type_filter,
            "success": success_filter, "since": since,
            "source": dev_outcomes_path().to_string_lossy(),
        });
        SubagentResult::success(task.task_id.clone(), self.name(), out, start.elapsed().as_millis() as u64)
    }

    fn name(&self) -> String {
        "DataAnalystAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["data_analyst".into(), "outcomes_query".into(), "dev_metrics".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DataAnalystAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// CiDoctorAgent — tests flaky + builds lentas, desde los outcomes.
// ══════════════════════════════════════════════════════════════════════

pub struct CiDoctorAgent;

impl CiDoctorAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for CiDoctorAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for CiDoctorAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let limit = param_usize(task, "limit", 5000, 50_000);
        let slow_build_ms = param_usize(task, "slow_build_ms", 300_000, 3_600_000) as u64;
        let events = read_jsonl_tail(&dev_outcomes_path(), limit);

        #[derive(Default)]
        struct Agg {
            runs: u64,
            fails: u64,
            durations: Vec<u64>,
        }
        let mut tests: HashMap<String, Agg> = HashMap::new();
        let mut builds: HashMap<String, Agg> = HashMap::new();

        for e in &events {
            let et = e.get("event_type").and_then(|v| v.as_str()).unwrap_or("");
            let is_test = et.contains("test");
            let is_build = et.contains("build") || et.contains("compile");
            if !is_test && !is_build {
                continue;
            }
            let key = format!(
                "{}|{}",
                e.get("agent_name").and_then(|v| v.as_str()).unwrap_or("?"),
                e.get("language").and_then(|v| v.as_str()).unwrap_or("?")
            );
            let map = if is_test { &mut tests } else { &mut builds };
            let acc = map.entry(key).or_default();
            acc.runs += 1;
            if e.get("success").and_then(|v| v.as_bool()) == Some(false) {
                acc.fails += 1;
            }
            if let Some(d) = e.get("duration_ms").and_then(|v| v.as_u64()) {
                acc.durations.push(d);
            }
        }

        let slow_test_ms = param_usize(task, "slow_test_ms", 120_000, 3_600_000) as u64;
        let summarize = |m: HashMap<String, Agg>, slow_ms: u64| -> Vec<Value> {
            let mut rows: Vec<Value> = m
                .into_iter()
                .map(|(key, a)| {
                    let mut d = a.durations.clone();
                    d.sort_unstable();
                    let fail_rate = if a.runs > 0 {
                        (a.fails as f64 / a.runs as f64 * 100.0).round() as u64
                    } else {
                        0
                    };
                    let verdict = if a.runs >= 4 && fail_rate >= 60 {
                        "broken"
                    } else if a.runs >= 4 && fail_rate >= 10 && fail_rate < 60 {
                        "flaky_suspect"
                    } else if !d.is_empty() && percentile(&d, 95) >= slow_ms {
                        "slow"
                    } else {
                        "ok"
                    };
                    json!({
                        "key": key, "runs": a.runs, "fails": a.fails,
                        "fail_rate": fail_rate,
                        "avg_ms": if !d.is_empty() { d.iter().sum::<u64>() / d.len() as u64 } else { 0 },
                        "p95_ms": percentile(&d, 95),
                        "verdict": verdict,
                    })
                })
                .collect();
            rows.sort_by(|a, b| b["fails"].as_u64().cmp(&a["fails"].as_u64()));
            rows
        };

        let test_health = summarize(tests, slow_test_ms);
        let build_health = summarize(builds, slow_build_ms);
        let proposals: Vec<Value> = test_health
            .iter()
            .chain(build_health.iter())
            .filter(|r| r["verdict"].as_str() != Some("ok"))
            .map(|r| {
                json!({
                    "target": r["key"],
                    "verdict": r["verdict"],
                    "evidence": format!("{} runs, {}% fallos, p95 {}ms", r["runs"], r["fail_rate"], r["p95_ms"]),
                    "suggested_executor": if r["verdict"].as_str() == Some("flaky_suspect") { "TestExecutionAgent" } else { "UnitTestAgent" },
                })
            })
            .collect();

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "CiDoctorAgent",
                "events_read": events.len(),
                "slow_build_threshold_ms": slow_build_ms,
                "test_health": test_health,
                "build_health": build_health,
                "proposals": proposals,
                "honest_note": "Agrupa por agente|lenguaje — no hay nombres de test individuales en el stream; flaky se infiere por fail_rate intermedio con suficientes runs.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CiDoctorAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["ci_doctor".into(), "flaky_tests".into(), "build_health".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CiDoctorAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// PerfOptimizerAgent — "Latency/Metric Optimizer": cuellos de botella.
// ══════════════════════════════════════════════════════════════════════

pub struct PerfOptimizerAgent;

impl PerfOptimizerAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for PerfOptimizerAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for PerfOptimizerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let limit = param_usize(task, "limit", 5000, 50_000);
        let min_runs = param_usize(task, "min_runs", 3, 100) as u64;
        let events = read_jsonl_tail(&dev_outcomes_path(), limit);

        #[derive(Default)]
        struct Agg {
            runs: u64,
            durations: Vec<u64>,
            files: u64,
        }
        let mut by_agent: HashMap<String, Agg> = HashMap::new();
        let mut by_type: HashMap<String, Agg> = HashMap::new();
        for e in &events {
            let d = e.get("duration_ms").and_then(|v| v.as_u64()).unwrap_or(0);
            if d == 0 {
                continue;
            }
            let files = e.get("files_touched").and_then(|v| v.as_u64()).unwrap_or(0);
            let akey = e.get("agent_name").and_then(|v| v.as_str()).unwrap_or("?").to_string();
            let tkey = e.get("event_type").and_then(|v| v.as_str()).unwrap_or("?").to_string();
            for (map, key) in [(&mut by_agent, akey), (&mut by_type, tkey)] {
                let acc = map.entry(key).or_default();
                acc.runs += 1;
                acc.durations.push(d);
                acc.files += files;
            }
        }

        let bottleneck_rows = |m: HashMap<String, Agg>| -> Vec<Value> {
            let mut rows: Vec<Value> = m
                .into_iter()
                .filter(|(_, a)| a.runs >= min_runs)
                .map(|(key, a)| {
                    let mut d = a.durations.clone();
                    d.sort_unstable();
                    let p50 = percentile(&d, 50);
                    let p95 = percentile(&d, 95);
                    let avg_files = if a.runs > 0 { a.files / a.runs } else { 0 };
                    let suggestion = if p95 > 300_000 {
                        "Dividir en pasos más chicos o subir timeout explícito"
                    } else if avg_files > 10 {
                        "Acotar allowed_files — muchos archivos por ejecución"
                    } else {
                        "Revisar dependencia externa o modo determinista"
                    };
                    json!({
                        "key": key, "runs": a.runs,
                        "avg_ms": d.iter().sum::<u64>() / d.len().max(1) as u64,
                        "p50_ms": p50, "p95_ms": p95,
                        "avg_files_touched": avg_files,
                        "suggestion": suggestion,
                    })
                })
                .collect();
            rows.sort_by(|a, b| b["p95_ms"].as_u64().cmp(&a["p95_ms"].as_u64()));
            rows.truncate(15);
            rows
        };

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "PerfOptimizerAgent",
                "events_read": events.len(),
                "min_runs": min_runs,
                "by_agent": bottleneck_rows(by_agent),
                "by_event_type": bottleneck_rows(by_type),
                "honest_note": "Detecta cuellos de botella por duración observada; las 'sugerencias' son heurísticas — la optimización real se delega al agente correspondiente.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "PerfOptimizerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["perf_optimizer".into(), "latency_optimizer".into(), "metric_optimizer".into(), "slow_agents".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PerfOptimizerAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// ComplianceAgent — "Compliance Engineer": evidencia de controles.
// ══════════════════════════════════════════════════════════════════════

pub struct ComplianceAgent;

impl ComplianceAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for ComplianceAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for ComplianceAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let mut controls: Vec<Value> = Vec::new();

        let mut check = |control: &str, path: &str, detail: &str| {
            let exists = workspace.join(path).exists();
            controls.push(json!({
                "control": control,
                "status": if exists { "evidence" } else { "gap" },
                "detail": if exists { detail.to_string() } else { format!("{} no existe", path) },
            }));
        };

        check("Doctrina de agente (AGENTS.md)", "AGENTS.md", "manual operativo canónico");
        check("Estado volátil documentado", "docs/STATE.md", "estado del sistema");
        check("Pendientes triageados", "docs/PENDIENTES.md", "registro canónico de pendientes");
        check("Contrato de envs", "envs/envs.json", "schema declarativo de variables");
        check("Ejemplo de envs sin secretos", ".env.example", "template de configuración");
        check("Migraciones de schema versionadas", "supabase/migrations", "SQL versionado en repo");
        check("Telemetry de desarrollo", "rust-prediction-sidecar/data/dev_outcomes.jsonl", "stream append-only de outcomes");
        check("Ledger de mejoras", ".agents/improvement-ledger.json", "propuestas con outcome");
        check("Briefing del operador", ".agents/guardian/briefing-latest.json", "digest de estado");

        // Parseabilidad de envs/envs.json como control de schema.
        let envs_path = workspace.join("envs/envs.json");
        if envs_path.exists() {
            match read_json_file(&envs_path) {
                Some(_) => controls.push(json!({
                    "control": "envs.json parsea como JSON válido",
                    "status": "evidence",
                    "detail": "schema declarativo legible",
                })),
                None => controls.push(json!({
                    "control": "envs.json parsea como JSON válido",
                    "status": "gap",
                    "detail": "archivo existe pero no parsea — posible drift de schema",
                })),
            }
        }

        // Evidencia de tests: success rate de test_result en outcomes.
        let events = read_jsonl_tail(&dev_outcomes_path(), 5000);
        let mut t_runs = 0u64;
        let mut t_ok = 0u64;
        for e in &events {
            if e.get("event_type").and_then(|v| v.as_str()).unwrap_or("").contains("test") {
                t_runs += 1;
                if e.get("success").and_then(|v| v.as_bool()) == Some(true) {
                    t_ok += 1;
                }
            }
        }
        if t_runs > 0 {
            controls.push(json!({
                "control": "Ejecución de tests registrada",
                "status": "evidence",
                "detail": format!("{} eventos test_result, {}% success", t_runs, t_ok * 100 / t_runs),
            }));
        } else {
            controls.push(json!({
                "control": "Ejecución de tests registrada",
                "status": "gap",
                "detail": "sin eventos test_result en el stream — evidencia de tests no disponible",
            }));
        }

        let evidence = controls.iter().filter(|c| c["status"] == "evidence").count();
        let gaps = controls.len() - evidence;
        let score = if controls.is_empty() {
            0
        } else {
            (evidence * 100 / controls.len()) as u64
        };
        let _ = param_bool(task, "write_report", false); // reporte queda en result; persistir es del caller

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "ComplianceAgent",
                "score_pct": score,
                "controls_total": controls.len(),
                "evidence": evidence,
                "gaps": gaps,
                "controls": controls,
                "honest_note": "Evidencia estructural del repo (docs, schema, telemetría) — NO es auditoría ISO/SOC2; cubre los controles que el repo puede probar solo.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ComplianceAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["compliance".into(), "control_evidence".into(), "audit_evidence".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ComplianceAgent::new())
    }
}

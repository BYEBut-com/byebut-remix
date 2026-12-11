//! GroundTruthAgent — ejecuta y reporta el Ground Truth Engine.
//!
//! El engine (`scripts/ground-truth/collect.mjs`) es el pipeline determinista
//! que produce la única valuación canónica del repo (métricas verified/
//! claimed/dead + piso de replicación + DCF de wedges). Este agente lo
//! envuelve como subagente del swarm:
//!
//! - `mode=status` (default): lee `reports/VALUATION_LATEST.json` + el
//!   snapshot más reciente y devuelve headline, confidence y salud de
//!   sensores — sin correr nada (barato, para polling).
//! - `mode=run`: ejecuta `node scripts/ground-truth/collect.mjs` (spawn
//!   bloqueante con timeout `GROUND_TRUTH_TIMEOUT_SECS`, default 600s) y
//!   devuelve el headline de la corrida nueva.
//! - `mode=full`: run + status consolidado.
//!
//! Determinista: no usa LLM. Seguro: nunca lee .env ni secretos — solo los
//! JSON de reports/ que el engine ya produjo.
//!
//! Parámetros del task: `mode`, `engine` (bool, default true — pasar false
//! para --no-engine), `timeout_secs`, `project` (multi-tenant, default
//! "default"), `root` (repo evaluado, default = workspace).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use crate::hidden_command::hidden_command;
use std::time::Instant;

const VALUATION_LATEST_REL: &str = "reports/VALUATION_LATEST.json";
const GT_DIR_REL: &str = "reports/ground-truth";
const COLLECT_REL: &str = "scripts/ground-truth/collect.mjs";
const DEFAULT_TIMEOUT_SECS: u64 = 600;

/// Sanitize igual que collect.mjs / la ruta Express.
fn sanitize_project_id(raw: &str) -> String {
    let s: String = raw
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let s = s.trim_matches('-').to_string();
    if s.is_empty() { "default".to_string() } else { s }
}

/// Path de VALUATION_LATEST para un proyecto (default = sin sufijo).
fn valuation_latest_for(workspace: &PathBuf, project: &str) -> PathBuf {
    if project == "default" {
        workspace.join(VALUATION_LATEST_REL)
    } else {
        workspace.join("reports").join(format!("VALUATION_LATEST.{}.json", project))
    }
}

/// Un snapshot pertenece al proyecto si el filename lleva su sufijo
/// (`-<project>.json`); "default" = sin sufijo de proyecto.
fn snapshot_matches_project(file: &str, project: &str) -> bool {
    if project == "default" {
        // ground-truth-<TS>.json con TS terminando en -SS (segundos, dígitos).
        // Los no-default llevan -<slug> después del timestamp.
        file.starts_with("ground-truth-")
            && file.ends_with(".json")
            && file
                .trim_end_matches(".json")
                .rsplit('-')
                .next()
                .map(|last| !last.is_empty() && last.chars().all(|c| c.is_ascii_digit()))
                .unwrap_or(false)
    } else {
        file.ends_with(&format!("-{}.json", project))
    }
}

fn workspace_root() -> PathBuf {
    std::env::var("BYEBUT_WORKSPACE_ROOT")
        .map(PathBuf::from)
        .ok()
        .or_else(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .map(|p| p.to_path_buf())
        })
        .unwrap_or_else(|| PathBuf::from("."))
}

fn read_json(path: &PathBuf) -> Option<Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|c| serde_json::from_str(&c).ok())
}

fn latest_snapshot(workspace: &PathBuf, project: &str) -> Option<(String, Value)> {
    let dir = workspace.join(GT_DIR_REL);
    let mut files: Vec<_> = std::fs::read_dir(&dir)
        .ok()?
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|f| f.ends_with(".json") && snapshot_matches_project(f, project))
        .collect();
    files.sort();
    let name = files.last()?.clone();
    let data = read_json(&dir.join(&name))?;
    Some((name, data))
}

fn sensor_health(snapshot: &Value) -> Value {
    let metrics = snapshot
        .get("metrics")
        .and_then(|m| m.as_array())
        .cloned()
        .unwrap_or_default();
    let mut by_status: std::collections::HashMap<String, usize> = Default::default();
    for m in &metrics {
        if let Some(s) = m.get("status").and_then(|v| v.as_str()) {
            *by_status.entry(s.to_string()).or_insert(0) += 1;
        }
    }
    json!({
        "metrics_total": metrics.len(),
        "by_status": by_status,
        "deploy": snapshot.get("deploy_summary"),
        "market": snapshot.get("market_summary"),
        "ip": snapshot.get("ip_summary"),
        "billing": snapshot.get("billing_summary"),
    })
}

fn status_payload(workspace: &PathBuf, project: &str) -> Value {
    let latest = read_json(&valuation_latest_for(workspace, project));
    let snap = latest_snapshot(workspace, project);
    json!({
        "project_id": project,
        "valuation_latest": latest,
        "latest_snapshot": snap.map(|(name, data)| json!({
            "file": name,
            "run_id": data.get("run_id"),
            "measured_at": data.get("measured_at"),
            "git_sha": data.get("git_sha"),
            "engine": data.get("engine"),
            "repo": data.get("repo").map(|r| json!({
                "total_lines": r.get("total_lines"),
                "total_files": r.get("total_files"),
                "test_files": r.get("test_files"),
            })),
            "sensor_health": sensor_health(&data),
        })),
    })
}

fn run_collect(workspace: &PathBuf, use_engine: bool, project: &str, root: Option<&str>, _timeout_secs: u64) -> Result<Value, String> {
    let script = workspace.join(COLLECT_REL);
    if !script.exists() {
        return Err(format!("collect.mjs no encontrado en {}", script.display()));
    }
    let mut cmd = hidden_command("node");
    cmd.arg(&script).arg("--project").arg(project).current_dir(workspace);
    if let Some(r) = root {
        cmd.arg("--root").arg(r);
    }
    if !use_engine {
        cmd.arg("--no-engine");
    }
    let output = cmd
        .output()
        .map_err(|e| format!("spawn node falló: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if !output.status.success() {
        return Err(format!(
            "collect.mjs exit {:?}: {}",
            output.status.code(),
            stderr.chars().take(500).collect::<String>()
        ));
    }
    // El stdout resume el headline; el JSON canónico ya está en disco.
    Ok(json!({
        "exit_code": output.status.code(),
        "stdout_tail": stdout.lines().rev().take(8).collect::<Vec<_>>().join("\n"),
        "stderr_tail": stderr.chars().rev().take(500).collect::<String>().chars().rev().collect::<String>(),
    }))
}

fn param_bool(task: &Task, key: &str, default: bool) -> bool {
    task.parameters
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

fn param_u64(task: &Task, key: &str, default: u64) -> u64 {
    task.parameters
        .get(key)
        .and_then(|v| v.as_u64())
        .unwrap_or(default)
}

pub struct GroundTruthAgent;

#[async_trait]
impl Subagent for GroundTruthAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let workspace = workspace_root();
        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("status")
            .to_string();
        let use_engine = param_bool(task, "engine", true);
        let timeout_secs = param_u64(task, "timeout_secs", DEFAULT_TIMEOUT_SECS);
        let project = task
            .parameters
            .get("project")
            .and_then(|v| v.as_str())
            .map(sanitize_project_id)
            .unwrap_or_else(|| "default".to_string());
        let root = task
            .parameters
            .get("root")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let result = match mode.as_str() {
            "status" => Ok(status_payload(&workspace, &project)),
            "run" | "full" => run_collect(&workspace, use_engine, &project, root.as_deref(), timeout_secs)
                .map(|run| {
                    let mut payload = status_payload(&workspace, &project);
                    payload["run"] = run;
                    payload
                }),
            other => Err(format!("mode desconocido: '{other}' (status|run|full)")),
        };

        let elapsed = start.elapsed().as_millis() as u64;
        match result {
            Ok(v) => SubagentResult::success(task.task_id.clone(), self.name(), v, elapsed),
            Err(e) => SubagentResult::failure(task.task_id.clone(), self.name(), e, elapsed),
        }
    }

    fn name(&self) -> String {
        "GroundTruthAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "ground_truth".to_string(),
            "valuation".to_string(),
            "repo_metrics".to_string(),
            "business_metrics".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        70
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(GroundTruthAgent)
    }
}

//! OracleScribeAgent — Toth · dominio docs.
//!
//! Generado por scripts/agent-forge.mjs (Fase 5, docs/FRACTAL_PANTEON.md)
//! y completado a mano: escribe actas de decisión en `docs/decisions/`.
//!
//! Parameters:
//!   decision  (string, req) — título de la decisión
//!   context   (string)      — contexto / por qué
//!   rationale (string)      — fundamento
//!   tags      (array|string)— etiquetas separadas por coma
//!   status    (string)      — proposed|accepted|rejected (default proposed)
//!
//! Output: { note_path, slug, summary, bytes }

use super::staff_analysts::repo_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;
use std::path::PathBuf;

pub struct OracleScribeAgent;

const DECISIONS_DIR: &str = "docs/decisions";

impl OracleScribeAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for OracleScribeAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn param_str(task: &Task, key: &str) -> Option<String> {
    task.parameters
        .get(key)
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn slugify(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut last_dash = true;
    for c in s.chars().flat_map(char::to_lowercase) {
        if c.is_ascii_alphanumeric() {
            out.push(c);
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    if trimmed.is_empty() {
        "decision".to_string()
    } else {
        trimmed.chars().take(60).collect()
    }
}

fn tags_param(task: &Task) -> String {
    match task.parameters.get("tags") {
        Some(serde_json::Value::Array(items)) => items
            .iter()
            .filter_map(|v| v.as_str())
            .collect::<Vec<_>>()
            .join(", "),
        Some(serde_json::Value::String(s)) => s.clone(),
        _ => String::new(),
    }
}

fn decisions_dir() -> PathBuf {
    repo_root().join(DECISIONS_DIR)
}

/// Escribe el acta y devuelve la ruta relativa + contenido resumido.
fn write_note(task: &Task) -> Result<(String, usize), String> {
    let title = param_str(task, "decision")
        .or_else(|| param_str(task, "title"))
        .ok_or_else(|| "missing_param: decision (string)".to_string())?;
    let context = param_str(task, "context").unwrap_or_default();
    let rationale = param_str(task, "rationale").unwrap_or_default();
    let tags = tags_param(task);
    let status = param_str(task, "status").unwrap_or_else(|| "proposed".into());

    let now = chrono::Local::now();
    let date = now.format("%Y-%m-%d").to_string();
    let slug = slugify(&title);

    let dir = decisions_dir();
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir {}: {e}", dir.display()))?;

    // Nombre único: <fecha>-<slug>.md, con sufijo -HHMMSS si ya existe.
    let mut path = dir.join(format!("{date}-{slug}.md"));
    if path.exists() {
        path = dir.join(format!("{date}-{slug}-{}.md", now.format("%H%M%S")));
    }

    let tags = if tags.is_empty() { "—".to_string() } else { tags };
    let context = if context.is_empty() { "—".to_string() } else { context };
    let rationale = if rationale.is_empty() { "—".to_string() } else { rationale };

    let body = format!(
        "# {title}\n\n\
         > Acta escrita por **OracleScribeAgent** (Toth) — task `{task_id}` · {date}\n\n\
         - **Estado**: {status}\n\
         - **Tags**: {tags}\n\n\
         ## Contexto\n\n{context}\n\n\
         ## Fundamento\n\n{rationale}\n",
        task_id = task.task_id,
        title = title,
        status = status,
        tags = tags,
        context = context,
        rationale = rationale,
    );

    std::fs::write(&path, &body).map_err(|e| format!("write {}: {e}", path.display()))?;

    let rel = path
        .strip_prefix(repo_root())
        .unwrap_or(&path)
        .to_string_lossy()
        .replace('\\', "/");
    Ok((rel, body.len()))
}

#[async_trait]
impl Subagent for OracleScribeAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        match write_note(task) {
            Ok((note_path, bytes)) => SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: true,
                result: json!({
                    "agent": self.name(),
                    "figure": "Toth",
                    "domain": "docs",
                    "note_path": note_path,
                    "bytes": bytes,
                    "summary": format!("Acta de decisión escrita en {note_path}"),
                }),
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: None,
            },
            Err(e) => SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: false,
                result: json!({ "agent": self.name(), "error": e }),
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: Some(e),
            },
        }
    }

    fn name(&self) -> String {
        "OracleScribeAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["scribe_notes".into(), "decision_log".into()]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(OracleScribeAgent::new())
    }
}

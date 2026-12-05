//! DiffReviewAgent — review de cambios de código vía LLM local (Ollama).
//!
//! Nace del gap detectado el 2026-11-20: `SemanticReviewAgent` es un
//! analizador determinista de código muerto (orphans/dead code), NO un
//! reviewer de diffs — un pipeline que pedía "review these changes" recibía
//! un reporte de archivos unreachable. Este agente cubre ese rol:
//! toma el diff real (`git diff`, `parameters.diff` literal, o
//! `parameters.files` acotado) y lo manda al modelo local con un prompt
//! de code review en español.
//!
//! Parameters:
//!   files            (array<string>, opcional) — paths relativos al
//!                     workspace; se pasa a `git diff HEAD -- <files>`.
//!   diff             (string, opcional) — diff unificado literal; si
//!                     viene, tiene prioridad sobre git.
//!   range            (string, default "HEAD") — rango/commit base para
//!                     `git diff <range>` cuando no hay files.
//!   instruction      (string, opcional) — foco extra del review
//!                     (ej. "verificar que no haya near-miss fabricado").
//!   max_diff_bytes   (u64, default 48_000) — cap del diff enviado al LLM;
//!                     si excede se trunca conservando head+tail.
//!   model            (string, opcional) — override del modelo Ollama.
//!
//! Devuelve { files_reviewed, diff_bytes, model, verdict, issues[],
//! summary, raw_review }. `verdict` se parsea de una línea
//! "VERDICT: approve|changes_requested|comment" si el modelo la emite;
//! si no, queda null y el caller decide por `raw_review`.

use super::{Subagent, SubagentResult, Task};
use crate::modules::ollama_client::{OllamaClient, OllamaConfig};
use async_trait::async_trait;
use serde_json::json;
use std::path::PathBuf;
use crate::hidden_command::hidden_command;
use std::time::Instant;

const DEFAULT_MAX_DIFF_BYTES: usize = 48 * 1024;
const REVIEW_MAX_TOKENS: usize = 2048;

pub struct DiffReviewAgent {
    model: String,
}

fn workspace_root() -> PathBuf {
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| manifest.to_path_buf())
}

/// Trunca el diff conservando head + tail con marcador — el LLM ve el
/// principio (contexto) y el final (los cambios recientes) del archivo.
fn truncate_diff(diff: &str, max_bytes: usize) -> String {
    if diff.len() <= max_bytes {
        return diff.to_string();
    }
    let head = max_bytes * 2 / 3;
    let tail = max_bytes - head;
    let h = &diff[..floor_char_boundary(diff, head)];
    let t = &diff[diff.len() - floor_char_boundary_tail(diff, tail)..];
    format!(
        "{h}\n\n... [diff truncado: {} bytes omitidos] ...\n\n{t}",
        diff.len() - h.len() - t.len()
    )
}

fn floor_char_boundary(s: &str, idx: usize) -> usize {
    let mut i = idx.min(s.len());
    while i > 0 && !s.is_char_boundary(i) {
        i -= 1;
    }
    i
}

fn floor_char_boundary_tail(s: &str, len: usize) -> usize {
    let start = s.len().saturating_sub(len);
    let mut i = start;
    while i < s.len() && !s.is_char_boundary(i) {
        i += 1;
    }
    s.len() - i
}

fn param_string_array(task: &Task, key: &str) -> Vec<String> {
    task.parameters
        .get(key)
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default()
}

fn param_usize(task: &Task, key: &str, default: usize) -> usize {
    task.parameters
        .get(key)
        .and_then(|v| v.as_u64())
        .map(|v| v as usize)
        .unwrap_or(default)
}

impl Default for DiffReviewAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl DiffReviewAgent {
    pub fn new() -> Self {
        let model = std::env::var("BYEBUT_REVIEW_MODEL")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| "gemini-flash-lite-latest".to_string());
        Self { model }
    }

    /// Obtiene el diff: literal > files-scoped git diff > git diff range.
    fn collect_diff(&self, task: &Task) -> Result<(String, Vec<String>), String> {
        if let Some(diff) = task.parameters.get("diff").and_then(|v| v.as_str()) {
            let files = param_string_array(task, "files");
            return Ok((diff.to_string(), files));
        }

        let root = workspace_root();
        let files = param_string_array(task, "files");
        let range = task
            .parameters
            .get("range")
            .and_then(|v| v.as_str())
            .unwrap_or("HEAD")
            .to_string();

        let mut cmd = hidden_command("git");
        cmd.arg("-C").arg(&root).arg("diff").arg(&range).arg("--");
        if files.is_empty() {
            // Sin files ni diff: diff completo del rango (cap después).
        } else {
            for f in &files {
                cmd.arg(f);
            }
        }
        let output = cmd
            .output()
            .map_err(|e| format!("git diff falló: {e}"))?;
        if !output.status.success() {
            return Err(format!(
                "git diff exit {}: {}",
                output.status,
                String::from_utf8_lossy(&output.stderr)
            ));
        }
        let mut diff = String::from_utf8_lossy(&output.stdout).to_string();
        for file in &files {
            let normalized_file = file.replace('\\', "/");
            if diff.contains(&format!("+++ b/{normalized_file}")) {
                continue;
            }

            let tracked = hidden_command("git")
                .arg("-C")
                .arg(&root)
                .arg("ls-files")
                .arg("--error-unmatch")
                .arg("--")
                .arg(file)
                .output()
                .map_err(|e| format!("git ls-files falló para {file}: {e}"))?;
            if tracked.status.success() {
                continue;
            }

            let root = root
                .canonicalize()
                .map_err(|e| format!("No se pudo resolver el workspace: {e}"))?;
            let path = root
                .join(file)
                .canonicalize()
                .map_err(|e| format!("No se pudo leer archivo nuevo {file}: {e}"))?;
            if !path.starts_with(&root) || !path.is_file() {
                return Err(format!("Archivo fuera del workspace o inválido: {file}"));
            }
            let content = std::fs::read_to_string(&path)
                .map_err(|e| format!("No se pudo leer archivo nuevo {file}: {e}"))?;
            diff.push_str(&format!(
                "\ndiff --git a/{normalized_file} b/{normalized_file}\nnew file mode 100644\n--- /dev/null\n+++ b/{normalized_file}\n{}\n",
                content
                    .lines()
                    .map(|line| format!("+{line}"))
                    .collect::<Vec<_>>()
                    .join("\n")
            ));
        }
        Ok((diff, files))
    }

    fn build_prompt(&self, diff: &str, task: &Task) -> String {
        let instruction = task
            .parameters
            .get("instruction")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        format!(
            "Sos un senior code reviewer. Revisá el siguiente diff unificado \
             de un monorepo (Rust sidecars + Next.js/TypeScript frontend).\n\
             {instruction}\n\n\
             Evaluá: corrección lógica, regresiones, imports necesarios y \
             correctos, estructura, tipos, casos límite, convenciones del \
             codebase, seguridad (secretos, injection), y si el cambio \
             realmente hace lo que aparenta. NO elogie: reportá solo issues \
             concretos con severidad (critical|major|minor|nit) y archivo:línea \
             cuando sea posible.\n\n\
             Respondé EXACTAMENTE en este formato:\n\
             VERDICT: approve|changes_requested|comment\n\
             SUMMARY: <2-3 líneas>\n\
             ISSUES:\n\
             - [severidad] archivo:línea — descripción\n\
             (o 'ISSUES: ninguna' si está limpio)\n\n\
             === DIFF ===\n{diff}"
        )
    }

    /// Parsea el veredicto del review si el modelo lo emitió en formato.
    fn parse_verdict(raw: &str) -> Option<String> {
        for line in raw.lines() {
            let l = line.trim();
            if let Some(rest) = l.strip_prefix("VERDICT:") {
                let v = rest.trim().to_lowercase();
                if v.contains("approve") || v.contains("changes") || v.contains("comment") {
                    return Some(v);
                }
            }
        }
        None
    }

    /// Extrae issues "- [sev] file:line — desc" del bloque ISSUES.
    fn parse_issues(raw: &str) -> Vec<serde_json::Value> {
        let mut issues = Vec::new();
        let mut in_issues = false;
        for line in raw.lines() {
            let l = line.trim();
            if l.starts_with("ISSUES:") {
                in_issues = true;
                continue;
            }
            if in_issues {
                if l.starts_with("VERDICT:") || l.starts_with("SUMMARY:") {
                    break;
                }
                if let Some(stripped) = l.strip_prefix("- ") {
                    let (sev, rest) = stripped
                        .split_once(']')
                        .map(|(a, b)| (a.trim_start_matches('[').to_string(), b))
                        .unwrap_or_else(|| ("minor".to_string(), stripped));
                    issues.push(json!({ "severity": sev, "text": rest.trim() }));
                }
            }
        }
        issues
    }
}

#[async_trait]
impl Subagent for DiffReviewAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let max_bytes = param_usize(task, "max_diff_bytes", DEFAULT_MAX_DIFF_BYTES);

        let (diff_raw, files) = match self.collect_diff(task) {
            Ok(v) => v,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        if diff_raw.trim().is_empty() {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({
                    "agent": "DiffReviewAgent",
                    "files_reviewed": files,
                    "diff_bytes": 0,
                    "verdict": "approve",
                    "issues": [],
                    "summary": "Sin cambios en el diff — nada que revisar.",
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        let diff = truncate_diff(&diff_raw, max_bytes);
        let prompt = self.build_prompt(&diff, task);
        // Override por task: parameters.model permite usar un modelo más
        // rápido (ej. "qwen2.5:1.5b-instruct") en CPUs lentas sin
        // reconfigurar el sidecar.
        let model_override = task
            .parameters
            .get("model")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let model = model_override.unwrap_or_else(|| self.model.clone());
        let client = OllamaClient::new(OllamaConfig {
            model: model.clone(),
            timeout: std::time::Duration::from_secs(300),
            ..OllamaConfig::default()
        });

        // Pre-flight: fallar en ~3s si el LLM no responde en vez de
        // esperar el timeout de 300s del cliente.
        let healthy = tokio::time::timeout(
            std::time::Duration::from_secs(3),
            client.health_check(),
        )
        .await;
        if !matches!(healthy, Ok(Ok(true))) {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Ollama review no disponible ({model}): health check falló"),
                start.elapsed().as_millis() as u64,
            );
        }

        let raw = match client
            .generate_with_max_tokens(&prompt, REVIEW_MAX_TOKENS)
            .await
        {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Ollama review falló ({model}): {e}"),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let result = json!({
            "agent": "DiffReviewAgent",
            "files_reviewed": files,
            "diff_bytes": diff_raw.len(),
            "diff_truncated": diff_raw.len() > max_bytes,
            "model": model,
            "verdict": Self::parse_verdict(&raw),
            "issues": Self::parse_issues(&raw),
            "raw_review": raw,
        });
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "DiffReviewAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "code_review".to_string(),
            "diff_analysis".to_string(),
            "llm_review".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        60
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new())
    }
}

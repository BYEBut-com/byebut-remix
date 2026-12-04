//! DocsVerifierAgent — verificación factual de documentación propia.
//!
//! Cierra el dogfooding loop KeepHonest↔FactCheck: los claims que aparecen
//! en `docs/`, `AGENTS.md` y la landing se verifican contra el servicio
//! factcheck propio (:8087 `/api/v1/factcheck`) — el mismo que se vende
//! como producto. Detecta drift factual (métricas inventadas, promesas
//! que el código no cumple, features "en desarrollo" ya deployadas).
//!
//! Fuentes de claims (en orden de precedencia):
//! - `parameters.claims[]` — claims explícitos, se usan tal cual.
//! - `parameters.files[]` / `paths[]` — paths repo-relativos que se leen
//!   del workspace (solo extensiones de texto, cap de tamaño) y se
//!   concatenan como `text` → el servicio extrae claims.
//! - `parameters.text` — texto libre directo.
//!
//! Determinista en el orquestado (no usa LLM propio); la verificación la
//! hace el servicio factcheck (`mode:"fast"` determinista, `"llm"` con
//! segunda pasada semántica del LLM sidecar — más lenta).
//!
//! Auth: el servicio acepta `x-api-key`/`Bearer` contra
//! `BYEBUT_FACTCHECK_API_KEYS`; si esa env no está seteada queda abierto
//! (dev). Este agente envía `x-api-key` desde `BYEBUT_FACTCHECK_KEY`
//! cuando existe — esa key debe figurar en `BYEBUT_FACTCHECK_API_KEYS`
//! del sidecar :8087 para uso interno con plan propio.
//!
//! Parámetros del task:
//! - `claims` (array<string>), `text` (string), `files`/`paths` (array)
//! - `country` ISO alpha-2 opcional (default: global)
//! - `mode` "fast"|"llm"|"propose_fixes"|"verify_and_learn" (default "fast")
//! - `action` "verify"|"propose_fixes"|"verify_and_learn"|"pipeline"
//! - `max_claims` (default 5, clamp 1..=20)
//! - `timeout_secs` (default 180)
//! - `write_report` (bool — escribe reports/docs-verify-<ts>.json)
//! - `max_files` (default 5), `max_file_kb` (default 200 por archivo)
//!
//! Env:
//! - `BYEBUT_FACTCHECK_URL` — override de la URL base (default :8087)
//! - `RUST_PREDICTION_SIDECAR_URL` — fallback de la URL base
//! - `BYEBUT_FACTCHECK_KEY` — API key interna para x-api-key (fallback: dotenv / `rust-prediction-sidecar/.env`)
//! - `DOCS_VERIFY_MAX_FILES`, `DOCS_VERIFY_MAX_FILE_KB` — caps de lectura

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Instant;

const DEFAULT_SIDECAR: &str = "http://127.0.0.1:8087";
const FACTCHECK_PATH: &str = "/api/v1/factcheck";
const DEFAULT_MAX_FILES: usize = 5;
const DEFAULT_MAX_FILE_KB: usize = 200;
const DEFAULT_MAX_CLAIMS: usize = 5;
const HARD_MAX_CLAIMS: usize = 20;
const DEFAULT_TIMEOUT_SECS: u64 = 180;

/// Extensiones de texto verificables — docs, código fuente y configs.
/// Binarios/imágenes quedan afuera a propósito.
const TEXT_EXTS: &[&str] = &[
    "md", "txt", "rs", "ts", "tsx", "js", "jsx", "json", "toml", "yaml", "yml", "sql",
    "py", "go", "css", "html", "env.example", "example",
];

fn sidecar_url() -> String {
    std::env::var("BYEBUT_FACTCHECK_URL")
        .ok()
        .filter(|u| !u.trim().is_empty())
        .or_else(|| {
            std::env::var("RUST_PREDICTION_SIDECAR_URL")
                .ok()
                .filter(|u| !u.trim().is_empty())
        })
        .unwrap_or_else(|| DEFAULT_SIDECAR.to_string())
        .trim_end_matches('/')
        .to_string()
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

fn env_usize(name: &str, default: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(default)
}

fn param_usize(task: &Task, name: &str, default: usize) -> usize {
    task.parameters
        .get(name)
        .and_then(|v| v.as_u64())
        .map(|v| v as usize)
        .unwrap_or(default)
}

fn param_str<'a>(task: &'a Task, name: &str) -> Option<&'a str> {
    task.parameters.get(name).and_then(|v| v.as_str())
}

fn param_bool(task: &Task, name: &str, default: bool) -> bool {
    task.parameters
        .get(name)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

/// ¿La extensión del path está en la allowlist de texto?
fn is_text_path(path: &Path) -> bool {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if name.ends_with(".env.example") || name == ".env.example" {
        return true;
    }
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| TEXT_EXTS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

/// Resuelve un path repo-relativo contra el workspace root SIN escapar.
/// Devuelve None si el path es absoluto, contiene `..`, o canonicaliza
/// fuera del root.
fn resolve_workspace_file(root: &Path, rel: &str) -> Option<PathBuf> {
    let rel_path = Path::new(rel);
    if rel_path.is_absolute() {
        return None;
    }
    for comp in rel_path.components() {
        if matches!(comp, std::path::Component::ParentDir) {
            return None;
        }
    }
    let candidate = root.join(rel_path);
    // canonicalize ambos lados para detectar symlinks que escapen.
    let canon_root = root.canonicalize().ok()?;
    let canon_file = candidate.canonicalize().ok()?;
    if !canon_file.starts_with(&canon_root) {
        return None;
    }
    Some(canon_file)
}

/// Lee los archivos declarados en `files`/`paths` y devuelve el texto
/// concatenado con marcadores de archivo + la lista de archivos leídos
/// y los rechazados (con motivo). Caps: max_files, max_file_kb por
/// archivo, y un total implícito vía max_files × max_file_kb.
fn collect_doc_text(task: &Task, root: &Path) -> (String, Vec<String>, Vec<Value>) {
    let max_files = param_usize(task, "max_files", env_usize("DOCS_VERIFY_MAX_FILES", DEFAULT_MAX_FILES));
    let max_file_kb = param_usize(task, "max_file_kb", env_usize("DOCS_VERIFY_MAX_FILE_KB", DEFAULT_MAX_FILE_KB));
    let max_bytes = max_file_kb.saturating_mul(1024).max(1024);

    let mut files: Vec<String> = Vec::new();
    for key in ["files", "paths"] {
        if let Some(arr) = task.parameters.get(key).and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(s) = item.as_str() {
                    files.push(s.to_string());
                }
            }
        }
    }
    // También acepta un único path en `file`/`path`.
    for key in ["file", "path"] {
        if let Some(s) = param_str(task, key) {
            files.push(s.to_string());
        }
    }

    let mut text_parts: Vec<String> = Vec::new();
    let mut read: Vec<String> = Vec::new();
    let mut rejected: Vec<Value> = Vec::new();

    for rel in files.into_iter().take(max_files) {
        let Some(abs) = resolve_workspace_file(root, &rel) else {
            rejected.push(json!({"path": rel, "reason": "path_escapes_workspace_or_absolute"}));
            continue;
        };
        if !is_text_path(&abs) {
            rejected.push(json!({"path": rel, "reason": "extension_not_text"}));
            continue;
        }
        match std::fs::metadata(&abs) {
            Ok(m) if m.len() as usize > max_bytes => {
                rejected.push(json!({"path": rel, "reason": format!("too_large_{}KB", m.len() / 1024)}));
                continue;
            }
            Ok(_) => {}
            Err(e) => {
                rejected.push(json!({"path": rel, "reason": format!("stat_failed: {e}")}));
                continue;
            }
        }
        match std::fs::read_to_string(&abs) {
            Ok(content) => {
                // Truncar por las dudas aunque metadata haya pasado.
                let truncated: String = content.chars().take(max_bytes).collect();
                text_parts.push(format!("===== FILE: {} =====\n{}", rel, truncated));
                read.push(rel);
            }
            Err(e) => {
                rejected.push(json!({"path": rel, "reason": format!("read_failed: {e}")}));
            }
        }
    }

    (text_parts.join("\n\n"), read, rejected)
}

fn read_dotenv_var(path: &Path, target_key: &str) -> Option<String> {
    let content = std::fs::read_to_string(path).ok()?;
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            if k.trim() == target_key {
                let v = v
                    .trim()
                    .trim_matches('"')
                    .trim_matches('\'')
                    .trim()
                    .to_string();
                if !v.is_empty() {
                    return Some(v);
                }
            }
        }
    }
    None
}

/// Resuelve `BYEBUT_FACTCHECK_KEY` en memoria sin loguearla nunca:
/// process env → `.env` del repo → primer token de `BYEBUT_FACTCHECK_API_KEYS`
/// en `rust-prediction-sidecar/.env`.
fn resolve_factcheck_key() -> Option<String> {
    if let Ok(v) = std::env::var("BYEBUT_FACTCHECK_KEY") {
        let v = v.trim();
        if !v.is_empty() {
            return Some(v.to_string());
        }
    }
    let root = workspace_root();
    for env_path in [root.join(".env"), root.join("rust-prediction-sidecar").join(".env")] {
        if let Some(v) = read_dotenv_var(&env_path, "BYEBUT_FACTCHECK_KEY") {
            return Some(v);
        }
    }
    for env_path in [root.join(".env"), root.join("rust-prediction-sidecar").join(".env")] {
        if let Some(raw) = read_dotenv_var(&env_path, "BYEBUT_FACTCHECK_API_KEYS") {
            if let Some(first_key) = raw
                .split(',')
                .filter_map(|entry| entry.trim().split(':').next())
                .map(str::trim)
                .find(|k| !k.is_empty())
            {
                return Some(first_key.to_string());
            }
        }
    }
    None
}

/// POST al factcheck service con reintento acotado (transporte/5xx).
async fn run_factcheck(base: &str, payload: &Value, timeout_secs: u64) -> Result<Value, String> {
    crate::power::ensure_url(base).await;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| format!("HTTP client: {e}"))?;

    let url = format!("{}{}", base, FACTCHECK_PATH);
    let max_attempts = 2u32;
    let mut last_err = String::new();
    let api_key = resolve_factcheck_key();
    for attempt in 0..max_attempts {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
        let mut req = client.post(&url).json(payload);
        // Auth dual: Bearer (spec pública) + x-api-key (convención interna).
        if let Some(key) = api_key.as_deref() {
            req = req
                .bearer_auth(key)
                .header("x-api-key", key);
        }
        match req.send().await {
            Ok(r) if r.status().is_success() => {
                return r
                    .json::<Value>()
                    .await
                    .map_err(|e| format!("factcheck bad JSON: {e}"));
            }
            Ok(r) => {
                let status = r.status();
                let text = r.text().await.unwrap_or_default();
                last_err = format!("factcheck HTTP {status}: {}", &text[..text.len().min(300)]);
                if status.is_client_error() {
                    break;
                }
            }
            Err(e) => {
                last_err = format!("factcheck request failed: {e}");
            }
        }
    }
    Err(last_err)
}

/// Resume los veredictos del reporte factcheck en counts honestos.
fn summarize(report: &Value) -> Value {
    let mut counts = json!({
        "supported": 0, "partially_supported": 0,
        "contradicted": 0, "insufficient_evidence": 0, "other": 0,
    });
    if let Some(claims) = report.get("claims").and_then(|c| c.as_array()) {
        for c in claims {
            let verdict = c.get("verdict").and_then(|v| v.as_str()).unwrap_or("other");
            let key = match verdict {
                "supported" | "partially_supported" | "contradicted" | "insufficient_evidence" => verdict,
                _ => "other",
            };
            if let Some(n) = counts.get_mut(key).and_then(|v| v.as_u64()) {
                counts[key] = json!(n + 1);
            }
        }
    }
    counts
}

/// Genera propuestas de corrección documental cuando hay claims contradichos o sin evidencia.
pub fn build_fix_proposals(report: &Value, files_read: &[String]) -> Vec<Value> {
    let mut proposals = Vec::new();
    let Some(claims) = report.get("claims").and_then(|c| c.as_array()) else {
        return proposals;
    };
    for c in claims {
        let verdict = c.get("verdict").and_then(|v| v.as_str()).unwrap_or("");
        if matches!(
            verdict,
            "contradicted" | "partially_supported" | "insufficient_evidence"
        ) {
            let text = c
                .get("claim")
                .or_else(|| c.get("text"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let suggested_action = match verdict {
                "contradicted" => "Corregir o retirar afirmación contradicha contra disco/runtime",
                "partially_supported" => "Acotar alcance/condiciones del claim con medición exacta",
                _ => "Aportar fuente verificable o etiquetar como en desarrollo",
            };
            proposals.push(json!({
                "claim": text,
                "verdict": verdict,
                "suggested_action": suggested_action,
                "target_files": files_read,
                "suggested_executor": "DocFreshnessAgent",
            }));
        }
    }
    proposals
}

async fn persist_learnings_to_battery(base: &str, report: &Value, files_read: &[String]) -> bool {
    let Ok(client) = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
    else {
        return false;
    };
    let summary = summarize(report);
    let url = format!("{}/api/v1/battery/record", base.trim_end_matches('/'));
    let query = if files_read.is_empty() {
        "Verificación factual DocsVerifierAgent".to_string()
    } else {
        format!("Verificación factual de {}", files_read.join(", "))
    };
    let payload = json!({
        "query": query,
        "output": {
            "verdict_summary": summary,
            "files": files_read,
            "claims_checked": report.get("claims").and_then(|v| v.as_array()).map(|a| a.len()).unwrap_or(0),
        },
        "domain": "docs:factcheck",
        "confidence": 0.85,
        "source": "agent:DocsVerifierAgent",
        "file": "docs_factcheck_learnings.jsonl",
    });
    client
        .post(&url)
        .json(&payload)
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false)
}

pub struct DocsVerifierAgent;

#[async_trait]
impl Subagent for DocsVerifierAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;

        // 1) Claims explícitos
        let mut claims: Vec<String> = task
            .parameters
            .get("claims")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|c| c.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default();
        // claims también puede venir como array en context.
        if claims.is_empty() {
            claims = task
                .context
                .as_ref()
                .and_then(|c| c.get("claims"))
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|c| c.as_str().map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
        }

        // 2) Texto: param `text` + contenido de `files`/`paths`/`file`/`path`
        let root = workspace_root();
        let (doc_text, files_read, files_rejected) = collect_doc_text(task, &root);
        let mut text = param_str(task, "text").unwrap_or("").to_string();
        if !doc_text.is_empty() {
            if !text.is_empty() {
                text.push_str("\n\n");
            }
            text.push_str(&doc_text);
        }

        if claims.is_empty() && text.trim().is_empty() {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "sin claims ni texto: pasá parameters.claims[], parameters.text o parameters.files[]".to_string(),
                elapsed(),
            );
        }

        // 3) Payload al servicio
        let max_claims = param_usize(task, "max_claims", DEFAULT_MAX_CLAIMS)
            .clamp(1, HARD_MAX_CLAIMS);
        let raw_mode = param_str(task, "mode").unwrap_or("fast").to_string();
        let action = param_str(task, "action")
            .unwrap_or(match raw_mode.as_str() {
                "propose_fixes" => "propose_fixes",
                "verify_and_learn" | "pipeline" => "verify_and_learn",
                _ => "verify",
            })
            .to_string();
        let factcheck_mode = param_str(task, "factcheck_mode")
            .unwrap_or_else(|| if raw_mode == "llm" { "llm" } else { "fast" })
            .to_string();
        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS);

        let mut payload = json!({
            "max_claims": max_claims,
            "mode": factcheck_mode,
        });
        if !claims.is_empty() {
            payload["claims"] = json!(claims);
        }
        if !text.is_empty() {
            payload["text"] = json!(text);
        }
        if let Some(country) = param_str(task, "country") {
            payload["country"] = json!(country);
        }

        let base = sidecar_url();
        match run_factcheck(&base, &payload, timeout_secs).await {
            Ok(mut report) => {
                let summary = summarize(&report);
                report["agent"] = json!("DocsVerifierAgent");
                report["files_read"] = json!(files_read);
                report["files_rejected"] = json!(files_rejected);
                report["verdict_summary"] = summary;
                report["mode_used"] = json!(factcheck_mode);
                report["action_used"] = json!(action);

                if matches!(action.as_str(), "propose_fixes" | "verify_and_learn" | "pipeline") {
                    let proposals = build_fix_proposals(&report, &files_read);
                    report["doc_fix_proposals_count"] = json!(proposals.len());
                    report["doc_fix_proposals"] = json!(proposals);
                }
                if matches!(action.as_str(), "verify_and_learn" | "pipeline") {
                    let learned = persist_learnings_to_battery(&base, &report, &files_read).await;
                    report["battery_learned"] = json!(learned);
                }

                if param_bool(task, "write_report", false) {
                    let ts = chrono::Utc::now().format("%Y%m%d-%H%M%S").to_string();
                    let dir = root.join("reports");
                    let _ = std::fs::create_dir_all(&dir);
                    let path = dir.join(format!("docs-verify-{}.json", ts));
                    if let Ok(s) = serde_json::to_string_pretty(&report) {
                        let _ = std::fs::write(&path, s);
                        report["report_path"] = json!(path.to_string_lossy().to_string());
                    }
                }

                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    report,
                    elapsed(),
                )
            }
            Err(e) => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Docs verification failed: {e}"),
                elapsed(),
            ),
        }
    }

    fn name(&self) -> String {
        "DocsVerifierAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "factcheck".to_string(),
            "claim_verification".to_string(),
            "docs_audit".to_string(),
            "keep_honest".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(DocsVerifierAgent)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_fix_proposals_flags_contradicted_and_insufficient_claims() {
        let rep = json!({
            "claims": [
                {"claim": "A is true", "verdict": "supported"},
                {"claim": "B is always free", "verdict": "contradicted"},
                {"claim": "C reduces latency 99%", "verdict": "insufficient_evidence"}
            ]
        });
        let props = build_fix_proposals(&rep, &["docs/STATE.md".to_string()]);
        assert_eq!(props.len(), 2);
        assert_eq!(props[0]["verdict"], "contradicted");
        assert_eq!(props[1]["verdict"], "insufficient_evidence");
    }
}

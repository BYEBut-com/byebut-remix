//! PatentForgeAgent — wrapper swarm-nativo de `rust-patent-forge`.
//!
//! Cierra el pipeline de tasación multi-repo (2026-12-16):
//!   RepoProfilerAgent (identidad/dominios/métricas)
//!   → PatentForgeAgent (originalidad por módulo + sello Merkle)
//!   → audit_plan por dominio.
//!
//! El agente NO reimplementa nada: localiza el binario `patent-forge`
//! del workspace, corre `scan` como subproceso y parsea
//! `patent-report.json`. Los artefactos caen SIEMPRE en
//! `<primary>/reports/patent-forge/<repo>/` y el ledger en
//! `<primary>/reports/patent-forge-ledger/` — nunca dentro del repo
//! escaneado (`--out`/`--ledger-dir`), así un repo ajeno queda
//! pristine (ver rust-patent-forge `--ledger-dir`).
//!
//! Resolución del target: delega en `repo_profiler_agent::resolve_target`
//! (workspace allowlist → path explícito → root primario) — misma
//! semántica multi-repo que el profiler.
//!
//! Parameters:
//!   workspace | workspace_root | root | repo_root | target_path — repo target
//!   focus            (string)   — substring de path para acotar la
//!                                 invención a un módulo/dominio
//!                                 (ej. "lib/multiplayer", "nervio/src")
//!   offline          (bool)     — air-gap: hashing embedder, sin Ollama,
//!                                 sin corpus expansion, sin LLM polish
//!   expand_corpus    (bool)     — consulta Google Patents (lento, egress)
//!   llm              (bool)     — pulido de abstract vía Ollama local
//!   jurisdiction     (string)   — uspto|epo|inpi|pct (default uspto)
//!   tsa_url          (string)   — RFC 3161 timestamp authority (egress)
//!   timeout_secs     (u64)      — cap del subproceso (default 1200, max 7200)
//!
//! Devuelve { scan, repo, binary, out_dir, report: {...resumen...} }.
//! `report` incluye files_ingested, invariants_extracted,
//! novelty_delta (+semantic si el embedder enganchó), fto_risk,
//! clusters[] (originalidad por módulo — la señal de tasación),
//! merkle_root y claims count. El draft de claims es template:
//! usar clusters/novelty, no el texto legal.

use super::repo_profiler_agent::resolve_target;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::subagents::workspace_registry::WorkspaceRegistry;

const DEFAULT_TIMEOUT_SECS: u64 = 1200;
const MAX_TIMEOUT_SECS: u64 = 7200;

/// Localiza el binario patent-forge. Orden: env PATENT_FORGE_BIN →
/// target/release → target/debug bajo el root primario del registry.
/// `env_override` se pasa como parámetro para tests deterministas.
fn locate_binary(primary_root: &Path, env_override: Option<&str>) -> Option<PathBuf> {
    if let Some(raw) = env_override.map(str::trim).filter(|s| !s.is_empty()) {
        let p = PathBuf::from(raw);
        return if p.is_file() { Some(p) } else { None };
    }
    let exe = if cfg!(windows) { "patent-forge.exe" } else { "patent-forge" };
    for profile in ["release", "debug"] {
        let p = primary_root.join("target").join(profile).join(exe);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

/// Nombre de dir de artefactos por repo: sanitize del dir name.
fn repo_slug(root: &Path) -> String {
    root.file_name()
        .map(|n| {
            n.to_string_lossy()
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
                .collect::<String>()
        })
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "repo".to_string())
}

fn bool_param(task: &Task, key: &str) -> bool {
    task.parameters.get(key).and_then(|v| v.as_bool()).unwrap_or(false)
}

fn str_param<'a>(task: &'a Task, key: &str) -> Option<&'a str> {
    task.parameters.get(key).and_then(|v| v.as_str())
}

#[async_trait]
impl Subagent for PatentForgeAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let fail = |msg: String| {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                msg,
                start.elapsed().as_millis() as u64,
            )
        };

        let (root, via) = match resolve_target(task) {
            Ok(v) => v,
            Err(e) => return fail(e),
        };
        if !root.is_dir() {
            return fail(format!("repo target no es directorio: {}", root.display()));
        }

        let registry = WorkspaceRegistry::shared();
        let primary = registry.primary();
        let env_bin = std::env::var("PATENT_FORGE_BIN").ok();
        let binary = match locate_binary(&primary, env_bin.as_deref()) {
            Some(b) => b,
            None => {
                return fail(
                    "binario patent-forge no encontrado — buildear con \
                     `cargo build -p patent-forge` o setear PATENT_FORGE_BIN"
                        .to_string(),
                )
            }
        };

        // Artefactos SIEMPRE del lado ByeBut — nunca dentro del repo target.
        // Un scan con focus escribe en <repo>/<focus-slug>/ para no pisar el
        // reporte full ni otros focuses del mismo repo.
        let slug = repo_slug(&root);
        let focus_slug = str_param(task, "focus")
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|f| {
                f.chars()
                    .map(|c| {
                        if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                            c
                        } else {
                            '_'
                        }
                    })
                    .collect::<String>()
            });
        let out_dir = match &focus_slug {
            Some(f) => primary
                .join("reports")
                .join("patent-forge")
                .join(&slug)
                .join(f),
            None => primary
                .join("reports")
                .join("patent-forge")
                .join(&slug),
        };
        let ledger_dir = primary.join("reports").join("patent-forge-ledger");
        if let Err(e) = std::fs::create_dir_all(&out_dir) {
            return fail(format!("no se pudo crear out_dir {}: {e}", out_dir.display()));
        }

        let mut args: Vec<String> = vec![
            "scan".to_string(),
            root.to_string_lossy().to_string(),
            "--out".to_string(),
            out_dir.to_string_lossy().to_string(),
            "--ledger-dir".to_string(),
            ledger_dir.to_string_lossy().to_string(),
        ];
        if let Some(f) = str_param(task, "focus").map(str::trim).filter(|s| !s.is_empty()) {
            args.push("--focus".to_string());
            args.push(f.to_string());
        }
        if let Some(j) = str_param(task, "jurisdiction").map(str::trim).filter(|s| !s.is_empty()) {
            args.push("--jurisdiction".to_string());
            args.push(j.to_lowercase());
        }
        if let Some(t) = str_param(task, "tsa_url").map(str::trim).filter(|s| !s.is_empty()) {
            args.push("--tsa-url".to_string());
            args.push(t.to_string());
        }
        if bool_param(task, "offline") {
            args.push("--offline".to_string());
        }
        if bool_param(task, "expand_corpus") {
            args.push("--expand-corpus".to_string());
        }
        if bool_param(task, "llm") {
            args.push("--llm".to_string());
        }

        let timeout_secs = task
            .parameters
            .get("timeout_secs")
            .and_then(|v| v.as_u64())
            .unwrap_or(DEFAULT_TIMEOUT_SECS)
            .clamp(60, MAX_TIMEOUT_SECS);

        let repo_tag = crate::repo_scope::resolved_repo(task);
        let cmd_display = format!("{} {}", binary.display(), args.join(" "));

        // kill_on_drop: si el timeout gana, el future se dropea y el
        // Child mata el subproceso — wait_with_output consume el Child,
        // así que no se puede llamar kill() después.
        let child = match tokio::process::Command::new(&binary)
            .args(&args)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .kill_on_drop(true)
            .spawn()
        {
            Ok(c) => c,
            Err(e) => return fail(format!("spawn patent-forge falló: {e}")),
        };

        let output = match tokio::time::timeout(
            Duration::from_secs(timeout_secs),
            child.wait_with_output(),
        )
        .await
        {
            Ok(Ok(o)) => o,
            Ok(Err(e)) => return fail(format!("patent-forge wait falló: {e}")),
            Err(_) => {
                return fail(format!(
                    "patent-forge timeout tras {}s — scan pesado, subir timeout_secs",
                    timeout_secs
                ));
            }
        };

        let stderr_tail = String::from_utf8_lossy(&output.stderr);
        let stderr_tail: String = stderr_tail
            .lines()
            .rev()
            .take(8)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n");

        if !output.status.success() {
            return fail(format!(
                "patent-forge exit {:?}: {}",
                output.status.code(),
                if stderr_tail.is_empty() {
                    "(sin stderr)".to_string()
                } else {
                    stderr_tail
                }
            ));
        }

        // Parsear el reporte — la fuente de verdad del scan.
        let report_path = out_dir.join("patent-report.json");
        let report_raw = match std::fs::read_to_string(&report_path) {
            Ok(c) => c,
            Err(e) => {
                return fail(format!(
                    "patent-forge ok pero no se leyó {}: {e}",
                    report_path.display()
                ))
            }
        };
        let report: Value = match serde_json::from_str(&report_raw) {
            Ok(v) => v,
            Err(e) => return fail(format!("patent-report.json inválido: {e}")),
        };

        // Resumen para el swarm — clusters = mapa de originalidad por módulo.
        let clusters: Vec<Value> = report
            .get("clusters")
            .and_then(|c| c.as_array())
            .map(|arr| {
                arr.iter()
                    .take(15)
                    .map(|c| {
                        json!({
                            "module": c.get("key").and_then(|v| v.as_str()),
                            "units": c.get("units"),
                            "mean_novelty": c.get("mean_novelty"),
                            "novelty_delta": c.get("novelty_delta"),
                            "top_unit": c.get("top_unit"),
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();

        let prior = report.get("prior_art").cloned().unwrap_or(json!({}));
        let draft = report.get("draft").cloned().unwrap_or(json!({}));
        let seal = report.get("seal").cloned().unwrap_or(json!({}));
        let manifest = report.get("analysis_manifest").cloned().unwrap_or(json!({}));

        let result = json!({
            "scan": "patent_forge",
            "repo": {
                "name": root.file_name().map(|n| n.to_string_lossy().to_string()),
                "path": root.to_string_lossy(),
                "resolved_via": via,
                "repo_tag": repo_tag,
            },
            "binary": binary.to_string_lossy(),
            "cmd": cmd_display,
            "out_dir": out_dir.to_string_lossy(),
            "elapsed_ms": start.elapsed().as_millis() as u64,
            "report": {
                "files_ingested": report.get("files_ingested"),
                "invariants_extracted": report.get("invariants_extracted"),
                "patent_public_units": report.get("patent_public_units"),
                "trade_secret_units": report.get("trade_secret_units"),
                "novelty_delta": prior.get("novelty_delta"),
                "semantic_novelty_delta": prior.get("semantic_novelty_delta"),
                "fto_risk": prior.get("fto_risk"),
                "cpc_codes": prior.get("cpc_codes"),
                "clusters": clusters,
                "merkle_root": seal.get("merkle_root"),
                "seal_file_count": seal.get("file_count"),
                "claims": draft.get("claims").and_then(|c| c.as_array()).map(|a| a.len()),
                "draft_title": draft.get("title"),
                "enablement_sufficient": draft.pointer("/enablement/sufficient"),
                "offline_mode": manifest.get("offline_mode"),
                "corpus_entries": manifest.get("corpus_entries"),
            },
            "note": "novelty_delta es lexical salvo semantic_novelty_delta; draft.claims es template — la señal de tasación son los clusters",
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "PatentForgeAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "patent_scan".to_string(),
            "prior_art".to_string(),
            "originality_map".to_string(),
            "ip_valuation".to_string(),
            "crypto_seal".to_string(),
            "multi_repo".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PatentForgeAgent)
    }
}

pub struct PatentForgeAgent;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locate_binary_prefers_env_override() {
        let tmp = std::env::temp_dir().join("pf_fake_bin_marker");
        std::fs::write(&tmp, b"x").unwrap();
        let root = Path::new("C:/nonexistent-primary");
        let found = locate_binary(root, Some(tmp.to_str().unwrap()));
        assert_eq!(found, Some(tmp.clone()));
        std::fs::remove_file(&tmp).ok();
    }

    #[test]
    fn locate_binary_env_missing_file_returns_none() {
        let found = locate_binary(Path::new("C:/nonexistent-primary"), Some("Z:/no/such/bin"));
        assert!(found.is_none());
    }

    #[test]
    fn repo_slug_sanitizes_dir_name() {
        assert_eq!(repo_slug(Path::new("C:/x/ssgrok-workspace")), "ssgrok-workspace");
        assert_eq!(repo_slug(Path::new("C:/x/My Repo.v2")), "My-Repo-v2");
    }

    #[tokio::test]
    async fn missing_binary_fails_cleanly() {
        let mut params = std::collections::HashMap::new();
        params.insert("workspace_root".to_string(), json!("."));
        let task = Task {
            task_id: "t1".to_string(),
            task_type: "patent_scan".to_string(),
            parameters: params,
            context: None,
            required_capability: None,
            agent_name: Some("PatentForgeAgent".to_string()),
        };
        // PATENT_FORGE_BIN inválido → locate_binary devuelve None → failure.
        // Safety: tests corren en el mismo proceso; si otro test setea la env
        // podría interferir — acá forzamos un path inexistente igual.
        let _guard = std::env::set_var("PATENT_FORGE_BIN", "Z:/definitely/missing/patent-forge");
        let result = PatentForgeAgent.execute(&task).await;
        std::env::remove_var("PATENT_FORGE_BIN");
        assert!(!result.success);
        assert!(result.error.unwrap_or_default().contains("patent-forge"));
    }
}

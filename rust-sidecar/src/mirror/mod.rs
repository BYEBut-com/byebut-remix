//! Code Mirror — passive self-reflection of the codebase.
//!
//! The mirror "looks at itself": it runs the existing `code_evolution`
//! engines (via `CodeInspector`) over configurable repo paths, persists
//! timestamped `MirrorSnapshot`s, computes drift between snapshots, and
//! produces prioritized `ImprovementOption`s — the options the system can
//! later act on (Phase 2: `CodeImprovementAgent`).
//!
//! See `docs/PLAN_CODE_MIRROR_2026-11-12.md`.

pub mod autonomy_task;
pub mod diff;
pub mod options;
pub mod precision;
pub mod seal;
pub mod snapshot;

pub use diff::{diff_snapshots, DriftReport, MirrorScoreDelta};
pub use options::{build_options, calibrate_options, Effort, ImprovementOption, OptionStatus};
pub use precision::{
    append_report as append_precision_report, CategoryPrecision, FindingVerdict, PrecisionReport,
    RulePrecision, Verdict,
};
pub use snapshot::{
    append_snapshot, collect_files, compute_content_hash, compute_scores, detect_language,
    is_test_path, load_snapshot, load_snapshots, repo_root, resolve_scan_root, MirrorScores,
    MirrorSnapshot, SnapshotMeta, DEFAULT_SCAN_PATHS, MAX_FILE_BYTES,
};

use crate::agent_interface::code_inspector::{CodeInspector, FindingCategory, InspectionRequest};
use crate::error::Result;
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, GenerationParams, MessageRole};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::{info, warn};

/// Default roots scanned when the request does not specify paths.
const DEFAULT_PATHS: &[&str] = DEFAULT_SCAN_PATHS;

/// MirrorService — orchestrates snapshot → persist → diff → options.
pub struct MirrorService {
    inspector: Arc<Mutex<CodeInspector>>,
    data_dir: PathBuf,
    /// Cliente LLM opcional para enriquecer `suggested_fix` de las opciones.
    /// Sin él, las opciones usan el fix heurístico del inspector.
    llm: Option<Arc<AdvancedLLMClient>>,
}

impl MirrorService {
    pub fn new(inspector: Arc<Mutex<CodeInspector>>) -> Self {
        let data_dir = std::env::var("MIRROR_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("data").join("mirror"));
        Self {
            inspector,
            data_dir,
            llm: None,
        }
    }

    /// Adjunta un cliente LLM para enriquecer sugerencias de opciones.
    pub fn with_llm_client(mut self, client: Arc<AdvancedLLMClient>) -> Self {
        self.llm = Some(client);
        self
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }

    /// Run a full inspection over the given paths (or defaults), persist the
    /// resulting snapshot, and return it.
    pub async fn take_snapshot(
        &self,
        paths: Option<Vec<String>>,
        categories: Option<Vec<String>>,
    ) -> Result<snapshot::MirrorSnapshot> {
        let requested =
            paths.unwrap_or_else(|| DEFAULT_PATHS.iter().map(|s| s.to_string()).collect());
        let roots: Vec<PathBuf> = requested.iter().map(|p| resolve_scan_root(p)).collect();

        let (files, files_skipped) = collect_files(&roots);
        info!(
            "MirrorService: collected {} files ({} skipped) from {} roots",
            files.len(),
            files_skipped,
            roots.len()
        );

        let content_hash = compute_content_hash(&files);
        let files_analyzed = files.len();
        // Espejo recursivo: el scan incluye el propio código del mirror.
        // Se computa ANTES de mover `files` al InspectionRequest.
        let self_files_count = files
            .iter()
            .filter(|f| snapshot::is_mirror_path(&f.path))
            .count();
        let request = InspectionRequest { files, categories };
        let report = {
            let inspector = self.inspector.lock().await;
            inspector.inspect(&request).await?
        };

        // Filtrar ruido de tests: SEO/A11y no aplican a specs (no son páginas)
        // y HardcodedCredentials en tests es casi siempre un fixture.
        let findings: Vec<_> = report
            .findings
            .into_iter()
            .filter(|f| {
                !(snapshot::is_test_path(&f.file_path)
                    && (matches!(
                        f.category,
                        FindingCategory::SEO | FindingCategory::Accessibility
                    ) || f.title == "HardcodedCredentials"))
            })
            .collect();

        let mut snap = snapshot::MirrorSnapshot::new(findings, files_skipped, files_analyzed);
        snap.repo_commit = roots.first().and_then(git_head_commit);
        snap.content_hash = content_hash;
        snap.self_files = self_files_count;
        snap.self_findings = snap
            .findings
            .iter()
            .filter(|f| snapshot::is_mirror_path(&f.file_path))
            .count();

        append_snapshot(&self.data_dir, &snap)?;
        info!(
            "MirrorService: snapshot {} persisted ({} findings, {} self-files)",
            snap.snapshot_id,
            snap.findings.len(),
            snap.self_files
        );

        // Sellar el snapshot en la cadena tamper-evident (Fase 4). Si el
        // sellado falla no invalidamos el snapshot ya persistido.
        if let Err(e) = self.record_seal("snapshot", &snap.snapshot_id, &snap.content_hash) {
            warn!(
                "MirrorService: failed to seal snapshot {}: {}",
                snap.snapshot_id, e
            );
        }
        Ok(snap)
    }

    /// Append de un sello a la cadena tamper-evident del espejo.
    pub fn record_seal(&self, kind: &str, ref_id: &str, payload: &str) -> Result<seal::MirrorSeal> {
        seal::append_seal(&self.data_dir, kind, ref_id, payload)
    }

    /// Todos los sellos registrados (más viejo → más nuevo).
    pub fn list_seals(&self) -> Result<Vec<seal::MirrorSeal>> {
        seal::load_seals(&self.data_dir)
    }

    /// Verificación de integridad de la cadena de sellos.
    pub fn verify_seals(&self) -> Result<seal::SealVerification> {
        Ok(seal::verify_chain(&seal::load_seals(&self.data_dir)?))
    }

    pub fn list_snapshots(&self) -> Result<Vec<SnapshotMeta>> {
        Ok(load_snapshots(&self.data_dir)?
            .iter()
            .map(|s| s.meta())
            .collect())
    }

    pub fn get_snapshot(&self, id: &str) -> Result<Option<snapshot::MirrorSnapshot>> {
        load_snapshot(&self.data_dir, id)
    }

    /// Diff between two snapshots. `from`/`to` default to the last two.
    pub fn diff(&self, from: Option<&str>, to: Option<&str>) -> Result<DriftReport> {
        let snapshots = load_snapshots(&self.data_dir)?;
        let to_snap = match to {
            Some(id) => snapshots
                .iter()
                .find(|s| s.snapshot_id == id)
                .ok_or_else(|| {
                    crate::error::SidecarError::internal(format!("snapshot not found: {}", id))
                })?,
            None => snapshots.last().ok_or_else(|| {
                crate::error::SidecarError::internal("no snapshots available".to_string())
            })?,
        };
        let from_snap = match from {
            Some(id) => snapshots
                .iter()
                .find(|s| s.snapshot_id == id)
                .ok_or_else(|| {
                    crate::error::SidecarError::internal(format!("snapshot not found: {}", id))
                })?,
            None => {
                let idx = snapshots
                    .iter()
                    .position(|s| s.snapshot_id == to_snap.snapshot_id)
                    .unwrap_or(0);
                if idx == 0 {
                    return Err(crate::error::SidecarError::internal(
                        "need at least two snapshots for a diff".to_string(),
                    ));
                }
                &snapshots[idx - 1]
            }
        };
        Ok(diff_snapshots(from_snap, to_snap))
    }

    /// Prioritized improvement options derived from the latest snapshot,
    /// calibradas por la precisión medida de cada regla (si hay datos en
    /// `precision.jsonl`). Construye un pool más grande que `limit`,
    /// reordena por `priority_score` calibrado y trunca.
    pub fn latest_options(&self, limit: usize) -> Result<Vec<ImprovementOption>> {
        let snapshots = load_snapshots(&self.data_dir)?;
        let latest = snapshots.last().ok_or_else(|| {
            crate::error::SidecarError::internal("no snapshots available".to_string())
        })?;
        let reports = precision::load_reports(&self.data_dir).unwrap_or_default();
        let rule_prec = precision::rule_precisions(&reports);
        // Pool amplio para que la calibración pueda promover opciones que
        // quedaron fuera del top-N crudo.
        let pool_size = (limit.saturating_mul(4)).max(limit).min(500);
        let pool = build_options(latest, pool_size);
        Ok(options::calibrate_options(pool, &rule_prec, limit))
    }

    /// Enriquece `suggested_fix` de las primeras `limit` opciones con el LLM
    /// (best-effort: sin cliente o si la generación falla, queda el fix
    /// heurístico). Las opciones ya deben venir ordenadas por prioridad.
    pub async fn enrich_options(
        &self,
        mut options: Vec<ImprovementOption>,
        limit: usize,
    ) -> Vec<ImprovementOption> {
        let Some(llm) = &self.llm else {
            return options;
        };
        for opt in options.iter_mut().take(limit) {
            match self.llm_suggest_fix(llm, opt).await {
                Ok(fix) if !fix.trim().is_empty() => {
                    opt.suggested_fix = Some(fix);
                }
                Ok(_) => {}
                Err(e) => {
                    warn!(
                        "MirrorService: LLM fix failed for option {} ({}): {}",
                        opt.option_id, opt.title, e
                    );
                }
            }
        }
        options
    }

    /// Mide la precisión del inspector sobre el último snapshot usando el
    /// LLM como juez (sampleo estratificado por categoría). Persiste el
    /// reporte en `precision.jsonl`. Requiere cliente LLM configurado.
    pub async fn measure_precision(&self, per_category: usize) -> Result<PrecisionReport> {
        let snapshots = load_snapshots(&self.data_dir)?;
        let latest = snapshots.last().ok_or_else(|| {
            crate::error::SidecarError::internal("no snapshots available".to_string())
        })?;
        let report = precision::measure_precision(
            self.llm.as_ref(),
            &latest.findings,
            &latest.snapshot_id,
            per_category,
        )
        .await?;
        precision::append_report(&self.data_dir, &report)?;
        Ok(report)
    }

    /// Historial de reportes de precisión (más viejo → más nuevo).
    pub fn precision_history(&self) -> Result<Vec<PrecisionReport>> {
        precision::load_reports(&self.data_dir)
    }

    /// Pide al LLM un fix concreto para una opción. Devuelve el texto plano
    /// de la sugerencia (sin fences markdown).
    async fn llm_suggest_fix(
        &self,
        llm: &AdvancedLLMClient,
        opt: &ImprovementOption,
    ) -> Result<String> {
        let prompt = format!(
            "You are a senior software engineer reviewing a static-analysis finding. \
             Write a CONCRETE, actionable fix suggestion for this finding. \
             Reply with 1-4 sentences of plain text (optionally a short code snippet in backticks). \
             No preamble, no markdown headers.\n\n\
             File: {} (lines {}-{})\n\
             Category: {:?}\n\
             Finding: {}\n\
             Description: {}\n\
             Current heuristic suggestion: {}",
            opt.file_path,
            opt.line_start,
            opt.line_end,
            opt.category,
            opt.title,
            opt.description,
            opt.suggested_fix.as_deref().unwrap_or("(none)"),
        );
        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: "You write precise, minimal code fixes for static analysis findings."
                    .to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];
        let params = GenerationParams {
            temperature: 0.2,
            max_tokens: 512,
            ..Default::default()
        };
        let result = llm.generate(messages, params, None).await?;
        Ok(strip_code_fences(&result.content))
    }
}

/// Quita fences ```...``` envolventes si el LLM respondió con un bloque de código.
fn strip_code_fences(text: &str) -> String {
    let t = text.trim();
    if t.starts_with("```") {
        // Quitar la primera línea (```lang) y el fence final.
        let inner = t.lines().skip(1).collect::<Vec<_>>().join("\n");
        inner.trim_end_matches("```").trim().to_string()
    } else {
        t.to_string()
    }
}

/// Best-effort `git rev-parse HEAD` for provenance.
fn git_head_commit(root: &PathBuf) -> Option<String> {
    let output = crate::hidden_command::hidden_command("git")
        .args(["rev-parse", "HEAD"])
        .current_dir(root)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let commit = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if commit.is_empty() {
        None
    } else {
        Some(commit)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::code_inspector::{FindingCategory, FindingSeverity};
    use crate::llm_integration::{LLMConfig, LLMProvider};

    fn sample_option() -> ImprovementOption {
        ImprovementOption {
            option_id: "opt-1".to_string(),
            file_path: "src/foo.rs".to_string(),
            line_start: 10,
            line_end: 12,
            severity: FindingSeverity::Critical,
            category: FindingCategory::Security,
            title: "SQLInjection".to_string(),
            description: "Potential SQL injection".to_string(),
            suggested_fix: Some("Use parameterized queries".to_string()),
            confidence: 0.9,
            priority_score: 100.0,
            estimated_effort: Effort::Small,
            status: OptionStatus::Proposed,
            rule_precision: None,
        }
    }

    fn service_with_llm(client: AdvancedLLMClient) -> MirrorService {
        MirrorService::new(Arc::new(Mutex::new(CodeInspector::new())))
            .with_llm_client(Arc::new(client))
    }

    #[tokio::test]
    async fn enrich_options_replaces_fix_when_llm_responds() {
        let mut server = mockito::Server::new_async().await;
        let mock = server
            .mock("POST", "/chat/completions")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(
                r#"{"choices":[{"message":{"content":"Use a prepared statement with bound parameters instead of string concatenation."},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":10,"total_tokens":20}}"#,
            )
            .create_async()
            .await;
        let client = AdvancedLLMClient::new(LLMConfig {
            provider: LLMProvider::DeepSeek,
            api_key: "test".to_string(),
            model: "deepseek-chat".to_string(),
            base_url: Some(server.url()),
            ..LLMConfig::default()
        });
        let svc = service_with_llm(client);

        let out = svc.enrich_options(vec![sample_option()], 5).await;
        mock.assert_async().await;
        assert_eq!(
            out[0].suggested_fix.as_deref(),
            Some("Use a prepared statement with bound parameters instead of string concatenation.")
        );
    }

    #[tokio::test]
    async fn enrich_options_keeps_heuristic_fix_when_llm_fails() {
        let mut server = mockito::Server::new_async().await;
        server
            .mock("POST", "/chat/completions")
            .with_status(500)
            .create_async()
            .await;
        let client = AdvancedLLMClient::new(LLMConfig {
            provider: LLMProvider::DeepSeek,
            api_key: "test".to_string(),
            model: "deepseek-chat".to_string(),
            base_url: Some(server.url()),
            max_retries: 0,
            ..LLMConfig::default()
        });
        let svc = service_with_llm(client);

        let out = svc.enrich_options(vec![sample_option()], 5).await;
        assert_eq!(
            out[0].suggested_fix.as_deref(),
            Some("Use parameterized queries")
        );
    }

    #[tokio::test]
    async fn enrich_options_without_client_is_noop() {
        let svc = MirrorService::new(Arc::new(Mutex::new(CodeInspector::new())));
        let out = svc.enrich_options(vec![sample_option()], 5).await;
        assert_eq!(
            out[0].suggested_fix.as_deref(),
            Some("Use parameterized queries")
        );
    }
}

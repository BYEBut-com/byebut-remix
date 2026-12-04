//! Security Agent - Integración con GUARDIAN
//!
//! Este módulo implementa un agente que utiliza GUARDIAN Sentinel para:
//! - Análisis SAST de seguridad y detección de vulnerabilidades
//! - Síntesis automatizada de parches de seguridad
//! - Verificación de cumplimiento (SOC2/GDPR/IAEA/ESG)
//! - Detección de anomalías conductuales

use super::{Subagent, SubagentResult, Task};
use crate::modules::guardian_integration::GuardianIntegration;
use async_trait::async_trait;
use std::sync::Arc;

pub struct SecurityAgent {
    guardian: Arc<GuardianIntegration>,
}

impl std::fmt::Debug for SecurityAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SecurityAgent").finish()
    }
}

impl Clone for SecurityAgent {
    fn clone(&self) -> Self {
        Self {
            guardian: Arc::clone(&self.guardian),
        }
    }
}

impl SecurityAgent {
    pub fn new() -> Self {
        Self {
            guardian: Arc::new(GuardianIntegration::new()),
        }
    }

    fn collect_dir_files(dir_rel: &str, max_files: usize) -> Vec<(String, String)> {
        let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
        if dir_rel.contains("..") || std::path::Path::new(dir_rel).is_absolute() {
            return Vec::new();
        }
        let base = root.join(dir_rel);
        if !base.is_dir() {
            return Vec::new();
        }
        let mut stack = vec![base];
        let mut out = Vec::new();
        while let Some(dir) = stack.pop() {
            if out.len() >= max_files {
                break;
            }
            let Ok(entries) = std::fs::read_dir(&dir) else { continue };
            for entry in entries.flatten() {
                if out.len() >= max_files {
                    break;
                }
                let p = entry.path();
                let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if p.is_dir() {
                    if !matches!(name, "target" | "node_modules" | ".git" | "_attic" | ".next") {
                        stack.push(p);
                    }
                    continue;
                }
                let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
                if matches!(ext, "rs" | "ts" | "tsx" | "js" | "py") {
                    if let Ok(text) = std::fs::read_to_string(&p) {
                        let rel = p
                            .strip_prefix(&root)
                            .unwrap_or(&p)
                            .to_string_lossy()
                            .replace('\\', "/");
                        out.push((rel, text.chars().take(32_000).collect()));
                    }
                }
            }
        }
        out
    }
}

impl Default for SecurityAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for SecurityAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("audit_file");
        let dir_path = task
            .parameters
            .get("dir_path")
            .or_else(|| task.parameters.get("scan_dir"))
            .and_then(|v| v.as_str());

        if dir_path.is_some() || matches!(mode, "scan_dir" | "audit_and_propose" | "pipeline") {
            let target_dir = dir_path.unwrap_or("rust-autonomous-sidecar/src");
            let max_files = task
                .parameters
                .get("max_files")
                .and_then(|v| v.as_u64())
                .unwrap_or(25)
                .clamp(1, 100) as usize;
            let files = Self::collect_dir_files(target_dir, max_files);
            if files.is_empty() {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("No auditable source files found under '{}'", target_dir),
                    start.elapsed().as_millis() as u64,
                );
            }
            let mut file_reports = Vec::new();
            let mut remediations = Vec::new();
            for (rel, content) in &files {
                let assess = rust_shared_modules::guardian::GuardianEngine::assess_capabilities(content);
                let rep = self.guardian.audit_system(
                    rel,
                    content,
                    assess.has_encryption,
                    assess.has_audit,
                    assess.has_gdpr,
                    assess.has_esg,
                );
                let val = serde_json::json!(rep);
                let vulns = val
                    .get("vulnerabilities_found")
                    .and_then(|v| v.as_u64())
                    .or_else(|| {
                        val.get("vulnerabilities")
                            .and_then(|v| v.as_array())
                            .map(|a| a.len() as u64)
                    })
                    .unwrap_or(0);
                if vulns > 0 {
                    remediations.push(serde_json::json!({
                        "file": rel,
                        "vulnerabilities": vulns,
                        "recommended_executor": "AutoRepairAgent",
                    }));
                }
                file_reports.push(serde_json::json!({
                    "file": rel,
                    "vulnerabilities": vulns,
                    "assessment": assess,
                    "report": val,
                }));
            }
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::json!({
                    "security_type": "guardian_dir_audit_and_propose",
                    "mode": mode,
                    "target_dir": target_dir,
                    "files_audited": files.len(),
                    "remediation_proposals": remediations,
                    "file_reports": file_reports,
                    "audited_at": chrono::Utc::now().to_rfc3339(),
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        let file_path = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        // Contenido a auditar: `content` explícito > lectura real del
        // `file_path` en disco (relativo al workspace root). Antes el default
        // era un snippet inventado — el SAST scaneaba código que no existe.
        let code_content: Option<String> = task
            .parameters
            .get("content")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| {
                file_path.as_deref().and_then(|rel| {
                    let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
                    let candidate = if std::path::Path::new(rel).is_absolute() {
                        std::path::PathBuf::from(rel)
                    } else {
                        root.join(rel)
                    };
                    std::fs::read_to_string(&candidate).ok()
                })
            });

        let Some(code_content) = code_content else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "No audit content: pass `content`, `file_path`, or `dir_path`".to_string(),
                start.elapsed().as_millis() as u64,
            );
        };

        let target = file_path.as_deref().unwrap_or("(inline content)");

        // Flags de compliance: override explícito por parámetro; si no, se
        // derivan del contenido real auditado (heurística declarada, no
        // certificación). Antes se pasaban `true` hardcodeado → "100%
        // compliant" sin evidencia.
        let explicit = |key: &str| task.parameters.get(key).and_then(|v| v.as_bool());
        let assessment = rust_shared_modules::guardian::GuardianEngine::assess_capabilities(&code_content);
        let (has_encryption, has_audit, has_gdpr, has_esg) = (
            explicit("has_encryption").unwrap_or(assessment.has_encryption),
            explicit("has_audit").unwrap_or(assessment.has_audit),
            explicit("has_gdpr").unwrap_or(assessment.has_gdpr),
            explicit("has_esg").unwrap_or(assessment.has_esg),
        );

        let report = self.guardian.audit_system(
            target,
            &code_content,
            has_encryption,
            has_audit,
            has_gdpr,
            has_esg,
        );

        let result = serde_json::json!({
            "security_type": "guardian_sentinel_audit",
            "mode": mode,
            "report": report,
            "target_file": target,
            "content_source": if task.parameters.get("content").is_some() { "inline" } else { "file" },
            "capability_assessment": assessment,
            "assessment_method": "content_heuristic_not_certification",
            "audited_at": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "SecurityAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "security".to_string(),
            "security_scan".to_string(),
            "vulnerability".to_string(),
            "audit".to_string(),
            "guardian_integration".to_string(),
            "compliance_audit".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collect_dir_files_rejects_traversal() {
        assert!(SecurityAgent::collect_dir_files("../etc", 5).is_empty());
    }
}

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
                "No audit content: pass `content` or a readable `file_path`".to_string(),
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

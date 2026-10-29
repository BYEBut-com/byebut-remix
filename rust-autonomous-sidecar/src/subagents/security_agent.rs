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
            .unwrap_or("server/auth.ts");

        let code_content = task
            .parameters
            .get("content")
            .and_then(|v| v.as_str())
            .unwrap_or("// Default safe code snippet\nexport const authenticated = true;");

        let report = self.guardian.audit_system(
            file_path,
            code_content,
            true, // has_encryption
            true, // has_audit
            true, // has_gdpr
            true, // has_esg
        );

        let result = serde_json::json!({
            "security_type": "guardian_sentinel_audit",
            "report": report,
            "target_file": file_path,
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

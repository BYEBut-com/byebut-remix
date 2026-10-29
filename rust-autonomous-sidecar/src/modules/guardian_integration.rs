//! GUARDIAN Integration Module
//!
//! Integración con GUARDIAN Sentinel para análisis SAST de seguridad,
//! generación de parches de remediación y auditoría de compliance.

use rust_shared_modules::guardian::{GuardianAuditReport, GuardianEngine};

pub struct GuardianIntegration {
    engine: GuardianEngine,
}

impl GuardianIntegration {
    pub fn new() -> Self {
        Self {
            engine: GuardianEngine::new(),
        }
    }

    pub fn audit_system(
        &self,
        file_path: &str,
        code_content: &str,
        has_encryption: bool,
        has_audit: bool,
        has_gdpr: bool,
        has_esg: bool,
    ) -> GuardianAuditReport {
        self.engine.audit_system(
            file_path,
            code_content,
            has_encryption,
            has_audit,
            has_gdpr,
            has_esg,
        )
    }
}

impl Default for GuardianIntegration {
    fn default() -> Self {
        Self::new()
    }
}

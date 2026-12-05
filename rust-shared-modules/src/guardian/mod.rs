//! GUARDIAN - Security & Compliance Autonomous Sentinel
//!
//! Provides unified SAST/DAST vulnerability scanning, automated security patch synthesis,
//! continuous regulatory compliance verification (SOC2/GDPR/IAEA/ESG), and behavioral intrusion detection.

pub mod behavioral_anomaly;
pub mod compliance_checker;
pub mod sast_scanner;
pub mod security_patcher;

pub use behavioral_anomaly::{AnomalySeverity, AnomalySignal, BehavioralAnomalyDetector};
pub use compliance_checker::{
    ComplianceCheckItem, ComplianceChecker, ComplianceFramework, ComplianceReport,
};
pub use sast_scanner::{
    SastScanner, SecurityScanReport, SecurityVulnerability, VulnerabilitySeverity,
    VulnerabilityType,
};
pub use security_patcher::{SecurityPatcher, SecurityRemediationPatch};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardianAuditReport {
    pub engine_version: String,
    pub timestamp: String,
    pub security_scan: SecurityScanReport,
    pub available_security_patches: Vec<SecurityRemediationPatch>,
    pub compliance: ComplianceReport,
    pub active_anomalies: Vec<AnomalySignal>,
    pub is_system_secure: bool,
}

pub struct GuardianEngine {
    scanner: SastScanner,
    patcher: SecurityPatcher,
    compliance: ComplianceChecker,
    anomaly_detector: BehavioralAnomalyDetector,
}

impl Default for GuardianEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl GuardianEngine {
    pub fn new() -> Self {
        Self {
            scanner: SastScanner::new(),
            patcher: SecurityPatcher::new(),
            compliance: ComplianceChecker::new(),
            anomaly_detector: BehavioralAnomalyDetector::new(),
        }
    }

    pub fn scanner(&self) -> &SastScanner {
        &self.scanner
    }

    pub fn patcher(&self) -> &SecurityPatcher {
        &self.patcher
    }

    pub fn compliance(&self) -> &ComplianceChecker {
        &self.compliance
    }

    pub fn anomaly_detector(&self) -> &BehavioralAnomalyDetector {
        &self.anomaly_detector
    }

    /// Perform comprehensive system security & compliance audit
    pub fn audit_system(
        &self,
        file_path: &str,
        code_content: &str,
        has_encryption: bool,
        has_audit: bool,
        has_gdpr: bool,
        has_esg: bool,
    ) -> GuardianAuditReport {
        let security_scan = self.scanner.scan_content(file_path, code_content);
        let mut available_security_patches = Vec::new();

        for vuln in &security_scan.vulnerabilities {
            let patch = self.patcher.generate_patch(vuln);
            available_security_patches.push(patch);
        }

        let compliance =
            self.compliance
                .assess_compliance(has_encryption, has_audit, has_gdpr, has_esg);
        // Sin fuente de telemetría real no hay anomalías que reportar —
        // antes se fabricaba una señal fija ("system_core", 500.0).
        let active_anomalies = Vec::new();

        let is_system_secure =
            security_scan.critical_count == 0 && compliance.is_production_certified;

        GuardianAuditReport {
            engine_version: env!("CARGO_PKG_VERSION").to_string(),
            timestamp: chrono::Utc::now().to_rfc3339(),
            security_scan,
            available_security_patches,
            compliance,
            active_anomalies,
            is_system_secure,
        }
    }

    /// Evalúa capacidades de compliance a partir del contenido auditado.
    ///
    /// Antes los callers pasaban `true` hardcodeado para las 4 flags, lo que
    /// producía reportes "100% compliant" sin evidencia. Esta heurística
    /// busca señales reales en el código; el resultado es una estimación
    /// declarada (`assessment_method: "content_heuristic"`), no una
    /// certificación — una auditoría formal sigue requiriendo revisión humana.
    pub fn assess_capabilities(code: &str) -> CapabilityAssessment {
        let lower = code.to_ascii_lowercase();

        let encryption_evidence: Vec<&str> = [
            "encrypt",
            "aes-",
            "aes_",
            "crypto",
            "cipher",
            "bcrypt",
            "argon2",
            "sha256",
            "sha-256",
            "hmac",
            "jsonwebtoken",
            "jwt.sign",
        ]
        .iter()
        .copied()
        .filter(|n| lower.contains(n))
        .collect();

        let audit_evidence: Vec<&str> = [
            "audit",
            "audit_log",
            "auditlog",
            "append_only",
            "appendonly",
            "immutable_log",
            "event_log",
            "log_event",
        ]
        .iter()
        .copied()
        .filter(|n| lower.contains(n))
        .collect();

        let gdpr_evidence: Vec<&str> = [
            "gdpr",
            "consent",
            "data_subject",
            "data-subject",
            "right_to_erasure",
            "right-to-erasure",
            "pii",
            "personal_data",
            "anonymiz",
        ]
        .iter()
        .copied()
        .filter(|n| lower.contains(n))
        .collect();

        let esg_evidence: Vec<&str> = [
            "esg",
            "carbon",
            "co2",
            "sustainab",
            "renewable",
            "footprint",
        ]
        .iter()
        .copied()
        .filter(|n| lower.contains(n))
        .collect();

        CapabilityAssessment {
            has_encryption: !encryption_evidence.is_empty(),
            has_audit: !audit_evidence.is_empty(),
            has_gdpr: !gdpr_evidence.is_empty(),
            has_esg: !esg_evidence.is_empty(),
            encryption_evidence,
            audit_evidence,
            gdpr_evidence,
            esg_evidence,
        }
    }
}

/// Resultado de [`GuardianEngine::assess_capabilities`]: flags booleanas +
/// evidencia textual encontrada en el código auditado.
#[derive(Debug, Clone, serde::Serialize)]
pub struct CapabilityAssessment {
    pub has_encryption: bool,
    pub has_audit: bool,
    pub has_gdpr: bool,
    pub has_esg: bool,
    pub encryption_evidence: Vec<&'static str>,
    pub audit_evidence: Vec<&'static str>,
    pub gdpr_evidence: Vec<&'static str>,
    pub esg_evidence: Vec<&'static str>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_guardian_workflow_audits_code_and_compliance() {
        let engine = GuardianEngine::new();

        let vulnerable_code = r#"
            const dbToken = "sk_live_1122334455667788";
            const q = "SELECT * FROM secrets WHERE id = " + id;
        "#;

        let report = engine.audit_system("server/auth.ts", vulnerable_code, true, true, true, true);

        assert_eq!(report.security_scan.total_vulnerabilities, 2);
        assert_eq!(report.available_security_patches.len(), 2);
        assert_eq!(report.compliance.overall_compliance_pct, 100.0);
        assert!(!report.is_system_secure); // False because of critical vulnerabilities in code
    }
}

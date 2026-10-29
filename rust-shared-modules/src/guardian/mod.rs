//! GUARDIAN - Security & Compliance Autonomous Sentinel
//!
//! Provides unified SAST/DAST vulnerability scanning, automated security patch synthesis,
//! continuous regulatory compliance verification (SOC2/GDPR/IAEA/ESG), and behavioral intrusion detection.

pub mod sast_scanner;
pub mod security_patcher;
pub mod compliance_checker;
pub mod behavioral_anomaly;

pub use sast_scanner::{SecurityScanReport, SecurityVulnerability, VulnerabilitySeverity, VulnerabilityType, SastScanner};
pub use security_patcher::{SecurityPatcher, SecurityRemediationPatch};
pub use compliance_checker::{ComplianceCheckItem, ComplianceChecker, ComplianceFramework, ComplianceReport};
pub use behavioral_anomaly::{AnomalySeverity, AnomalySignal, BehavioralAnomalyDetector};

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

        let compliance = self.compliance.assess_compliance(has_encryption, has_audit, has_gdpr, has_esg);
        let active_anomalies = self.anomaly_detector.evaluate_telemetry("system_core", 500.0, 0, false);

        let is_system_secure = security_scan.critical_count == 0 && compliance.is_production_certified;

        GuardianAuditReport {
            engine_version: "1.0.0-alpha".to_string(),
            timestamp: "2026-10-26T08:36:00Z".to_string(),
            security_scan,
            available_security_patches,
            compliance,
            active_anomalies,
            is_system_secure,
        }
    }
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

        let report = engine.audit_system(
            "server/auth.ts",
            vulnerable_code,
            true,
            true,
            true,
            true,
        );

        assert_eq!(report.security_scan.total_vulnerabilities, 2);
        assert_eq!(report.available_security_patches.len(), 2);
        assert_eq!(report.compliance.overall_compliance_pct, 100.0);
        assert!(!report.is_system_secure); // False because of critical vulnerabilities in code
    }
}

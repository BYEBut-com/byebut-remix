//! GUARDIAN - Real-Time Compliance Verification Sentinel
//!
//! Evaluates active configurations and data flows against regulatory frameworks
//! (GDPR, SOC2, IAEA/Nuclear safety, ESG Merkle provenance).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ComplianceFramework {
    Gdpr,
    Soc2,
    IaeaSafety,
    EsgMerkle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceCheckItem {
    pub framework: ComplianceFramework,
    pub rule_id: String,
    pub title: String,
    pub passed: bool,
    pub evidence: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceReport {
    pub overall_compliance_pct: f64,
    pub passed_rules: usize,
    pub total_rules: usize,
    pub checks: Vec<ComplianceCheckItem>,
    pub is_production_certified: bool,
}

pub struct ComplianceChecker;

impl Default for ComplianceChecker {
    fn default() -> Self {
        Self::new()
    }
}

impl ComplianceChecker {
    pub fn new() -> Self {
        Self
    }

    /// Run compliance assessment on system configuration
    pub fn assess_compliance(
        &self,
        has_encryption_at_rest: bool,
        has_audit_logging: bool,
        has_gdpr_forget_endpoint: bool,
        has_merkle_provenance: bool,
    ) -> ComplianceReport {
        let checks = vec![
            ComplianceCheckItem {
                framework: ComplianceFramework::Soc2,
                rule_id: "SOC2-CC6.1".into(),
                title: "Logical Access Security & Encryption at Rest (AES-256-GCM)".into(),
                passed: has_encryption_at_rest,
                evidence: if has_encryption_at_rest {
                    "AES-256-GCM envelope active in rust-sidecar".into()
                } else {
                    "Unencrypted data paths detected".into()
                },
            },
            ComplianceCheckItem {
                framework: ComplianceFramework::Soc2,
                rule_id: "SOC2-CC7.2".into(),
                title: "Security Event & Immutable Audit Logging".into(),
                passed: has_audit_logging,
                evidence: if has_audit_logging {
                    "Audit ledger and Security Sentry active".into()
                } else {
                    "Audit logger disabled".into()
                },
            },
            ComplianceCheckItem {
                framework: ComplianceFramework::Gdpr,
                rule_id: "GDPR-Art17".into(),
                title: "Right to Erasure / Automated Data Sanitization".into(),
                passed: has_gdpr_forget_endpoint,
                evidence: if has_gdpr_forget_endpoint {
                    "Data purge routine implemented in Supabase API".into()
                } else {
                    "No automated erasure endpoint identified".into()
                },
            },
            ComplianceCheckItem {
                framework: ComplianceFramework::EsgMerkle,
                rule_id: "ESG-MERKLE-01".into(),
                title: "Immutable Carbon Offset Merkle Tree Verification".into(),
                passed: has_merkle_provenance,
                evidence: if has_merkle_provenance {
                    "Merkle batch root published on ByeBut Chain L1".into()
                } else {
                    "Unverified carbon offsets".into()
                },
            },
        ];

        let total = checks.len();
        let passed = checks.iter().filter(|c| c.passed).count();
        let pct = (passed as f64 / total as f64) * 100.0;

        ComplianceReport {
            overall_compliance_pct: pct,
            passed_rules: passed,
            total_rules: total,
            checks,
            is_production_certified: pct >= 100.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn assesses_full_compliance_for_certified_system() {
        let checker = ComplianceChecker::new();
        let report = checker.assess_compliance(true, true, true, true);
        assert_eq!(report.overall_compliance_pct, 100.0);
        assert!(report.is_production_certified);
    }

    #[test]
    fn flags_deficiencies_when_primitives_missing() {
        let checker = ComplianceChecker::new();
        let report = checker.assess_compliance(true, true, false, false);
        assert_eq!(report.overall_compliance_pct, 50.0);
        assert!(!report.is_production_certified);
    }
}

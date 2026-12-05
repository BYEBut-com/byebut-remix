//! CHRONOS - Predictive Conflict Detector
//!
//! Predicts breaking version divergences, duplicate major trees, and diamond dependency
//! collisions before installation or compilation.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ConflictSeverity {
    CriticalBreakingMajor,
    WarningMinorDivergence,
    InfoPatchDrift,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictedConflict {
    pub package_name: String,
    pub existing_version: String,
    pub incoming_version: String,
    pub severity: ConflictSeverity,
    pub remediation_advice: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConflictAuditReport {
    pub total_packages_audited: usize,
    pub conflicts_detected: usize,
    pub critical_count: usize,
    pub conflicts: Vec<PredictedConflict>,
}

pub struct ConflictDetector;

impl Default for ConflictDetector {
    fn default() -> Self {
        Self::new()
    }
}

impl ConflictDetector {
    pub fn new() -> Self {
        Self
    }

    /// Compare two version specifications for the same package and detect conflicts
    pub fn audit_dependency_pair(
        &self,
        package_name: &str,
        v1: &str,
        v2: &str,
    ) -> Option<PredictedConflict> {
        let v1_clean = v1.trim_start_matches(['^', '~']);
        let v2_clean = v2.trim_start_matches(['^', '~']);

        if v1_clean == v2_clean {
            return None;
        }

        let major1 = v1_clean.split('.').next().unwrap_or("0");
        let major2 = v2_clean.split('.').next().unwrap_or("0");

        if major1 != major2 {
            Some(PredictedConflict {
                package_name: package_name.to_string(),
                existing_version: v1.to_string(),
                incoming_version: v2.to_string(),
                severity: ConflictSeverity::CriticalBreakingMajor,
                remediation_advice: format!(
                    "Incompatible major versions ({v1} vs {v2}). Unify version in root Cargo.toml [workspace.dependencies] or root package.json overrides."
                ),
            })
        } else {
            let minor1 = v1_clean.split('.').nth(1).unwrap_or("0");
            let minor2 = v2_clean.split('.').nth(1).unwrap_or("0");

            if minor1 != minor2 {
                Some(PredictedConflict {
                    package_name: package_name.to_string(),
                    existing_version: v1.to_string(),
                    incoming_version: v2.to_string(),
                    severity: ConflictSeverity::WarningMinorDivergence,
                    remediation_advice: format!(
                        "Minor feature disparity ({v1} vs {v2}). Upgrade lower version to higher minor version for full compatibility."
                    ),
                })
            } else {
                Some(PredictedConflict {
                    package_name: package_name.to_string(),
                    existing_version: v1.to_string(),
                    incoming_version: v2.to_string(),
                    severity: ConflictSeverity::InfoPatchDrift,
                    remediation_advice: format!(
                        "Patch drift ({v1} vs {v2}). Run cargo update or npm update to reconcile patch releases."
                    ),
                })
            }
        }
    }

    /// Audit a list of dependencies across multiple manifests
    pub fn audit_manifest_pairs(&self, pairs: &[(&str, &str, &str)]) -> ConflictAuditReport {
        let mut conflicts = Vec::new();
        let mut critical = 0;

        for (pkg, v1, v2) in pairs {
            if let Some(conf) = self.audit_dependency_pair(pkg, v1, v2) {
                if conf.severity == ConflictSeverity::CriticalBreakingMajor {
                    critical += 1;
                }
                conflicts.push(conf);
            }
        }

        ConflictAuditReport {
            total_packages_audited: pairs.len(),
            conflicts_detected: conflicts.len(),
            critical_count: critical,
            conflicts,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_critical_major_divergence() {
        let detector = ConflictDetector::new();
        let pairs = vec![
            ("serde", "1.0.190", "2.0.0"),
            ("tokio", "^1.30.0", "^1.38.0"),
            ("regex", "1.10.0", "1.10.0"),
        ];

        let report = detector.audit_manifest_pairs(&pairs);
        assert_eq!(report.conflicts_detected, 2);
        assert_eq!(report.critical_count, 1);
        assert_eq!(
            report.conflicts[0].severity,
            ConflictSeverity::CriticalBreakingMajor
        );
        assert_eq!(
            report.conflicts[1].severity,
            ConflictSeverity::WarningMinorDivergence
        );
    }
}

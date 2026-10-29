//! DIANA Business Value Prioritizer & Debt Velocity Engine
//!
//! Prioritizes technical debt items based on business impact, revenue risk,
//! customer safety, and development velocity ROI.

use super::classifier::{ClassifiedDebt, DebtCategory, DebtSeverity};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Prioritized debt item with business scoring
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrioritizedDebt {
    pub classified: ClassifiedDebt,
    pub business_value_score: f64,
    pub effort_hours: f64,
    pub roi_ratio: f64,
    pub domain_name: String,
    pub priority_rank: usize,
}

/// Overall debt metrics and summary for a project/codebase
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct DebtMetricsSummary {
    pub total_items: usize,
    pub critical_count: usize,
    pub high_count: usize,
    pub medium_count: usize,
    pub low_count: usize,
    pub security_count: usize,
    pub crash_risk_count: usize,
    pub performance_count: usize,
    pub maintainability_count: usize,
    pub architecture_count: usize,
    pub overall_debt_score: f64,
    pub total_remediation_hours: f64,
    pub business_hours_at_risk: f64,
    pub debt_by_module: HashMap<String, usize>,
}

pub struct DebtPrioritizer;

impl DebtPrioritizer {
    pub fn new() -> Self {
        Self
    }

    /// Calculate domain weight based on file path
    pub fn domain_weight(&self, file_path: &str) -> (f64, String) {
        let path = file_path.to_ascii_lowercase();
        if path.contains("billing")
            || path.contains("wallet")
            || path.contains("token")
            || path.contains("ledger")
        {
            (2.2, "Financial & Billing".to_string())
        } else if path.contains("auth") || path.contains("crypto") || path.contains("security") {
            (2.0, "Security & Cryptography".to_string())
        } else if path.contains("rust-sidecar")
            || path.contains("rust-shared-modules")
            || path.contains("engine")
        {
            (1.6, "Sovereign Rust Core".to_string())
        } else if path.contains("server/routes") || path.contains("server/services") {
            (1.4, "Express API Backend".to_string())
        } else if path.contains("landing-next/src/app")
            || path.contains("landing-next/src/components")
        {
            (1.1, "Next.js Frontend & IDE".to_string())
        } else if path.contains("scripts") || path.contains("docs") {
            (0.5, "Scripts & Documentation".to_string())
        } else if path.contains("test") {
            (0.6, "Tests & Fixtures".to_string())
        } else {
            (1.0, "General Codebase".to_string())
        }
    }

    /// Estimate effort in hours to remediate a single debt item
    pub fn estimate_effort_hours(&self, item: &ClassifiedDebt) -> f64 {
        match (&item.item.debt_type, &item.severity) {
            (super::scanner::DebtType::UnwrapPanic, _) => 0.25,
            (super::scanner::DebtType::DangerousEval, _) => 1.5,
            (super::scanner::DebtType::SyncIoInAsync, _) => 0.75,
            (super::scanner::DebtType::TypeBypassAny, _) => 0.5,
            (super::scanner::DebtType::BareExcept, _) => 0.5,
            (super::scanner::DebtType::Fixme, DebtSeverity::Critical) => 2.5,
            (super::scanner::DebtType::Fixme, _) => 1.0,
            (super::scanner::DebtType::Bug, DebtSeverity::Critical) => 3.0,
            (super::scanner::DebtType::Bug, _) => 1.5,
            (super::scanner::DebtType::Hack, _) => 2.0,
            (super::scanner::DebtType::Deprecated, _) => 1.5,
            (super::scanner::DebtType::Todo, DebtSeverity::High) => 1.5,
            (super::scanner::DebtType::Todo, _) => 0.75,
            _ => 0.5,
        }
    }

    /// Prioritize a list of classified debt items
    pub fn prioritize(&self, items: &[ClassifiedDebt]) -> Vec<PrioritizedDebt> {
        let mut prioritized: Vec<PrioritizedDebt> = items
            .iter()
            .map(|item| {
                let (domain_multiplier, domain_name) = self.domain_weight(&item.item.file_path);
                let severity_weight = item.severity.numeric_weight();
                let category_weight = match item.category {
                    DebtCategory::Security => 2.0,
                    DebtCategory::CrashRisk => 1.8,
                    DebtCategory::Performance => 1.5,
                    DebtCategory::Architecture => 1.2,
                    DebtCategory::Maintainability => 1.0,
                };

                let effort_hours = self.estimate_effort_hours(item);

                // Business value score calculation [0 - 100]
                let raw_score =
                    severity_weight * category_weight * domain_multiplier * item.confidence;
                let business_value_score = (raw_score * 2.5).clamp(1.0, 100.0);

                // ROI: Business impact per engineering hour spent
                let roi_ratio = (business_value_score / (effort_hours * 10.0)).clamp(0.1, 50.0);

                PrioritizedDebt {
                    classified: item.clone(),
                    business_value_score,
                    effort_hours,
                    roi_ratio,
                    domain_name,
                    priority_rank: 0, // will be filled after sort
                }
            })
            .collect();

        // Sort descending by business_value_score, then roi_ratio
        prioritized.sort_by(|a, b| {
            b.business_value_score
                .partial_cmp(&a.business_value_score)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| {
                    b.roi_ratio
                        .partial_cmp(&a.roi_ratio)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
        });

        // Assign 1-indexed ranks
        for (i, p) in prioritized.iter_mut().enumerate() {
            p.priority_rank = i + 1;
        }

        prioritized
    }

    /// Compute aggregate metrics and summary
    pub fn summarize(&self, prioritized: &[PrioritizedDebt]) -> DebtMetricsSummary {
        let mut summary = DebtMetricsSummary {
            total_items: prioritized.len(),
            ..Default::default()
        };

        let mut total_score = 0.0;
        let mut total_effort = 0.0;
        let mut total_risk_hours = 0.0;

        for item in prioritized {
            match item.classified.severity {
                DebtSeverity::Critical => {
                    summary.critical_count += 1;
                    total_risk_hours += 8.0;
                }
                DebtSeverity::High => {
                    summary.high_count += 1;
                    total_risk_hours += 4.0;
                }
                DebtSeverity::Medium => {
                    summary.medium_count += 1;
                    total_risk_hours += 1.5;
                }
                DebtSeverity::Low => {
                    summary.low_count += 1;
                    total_risk_hours += 0.5;
                }
            }

            match item.classified.category {
                DebtCategory::Security => summary.security_count += 1,
                DebtCategory::CrashRisk => summary.crash_risk_count += 1,
                DebtCategory::Performance => summary.performance_count += 1,
                DebtCategory::Maintainability => summary.maintainability_count += 1,
                DebtCategory::Architecture => summary.architecture_count += 1,
            }

            total_score += item.business_value_score;
            total_effort += item.effort_hours;

            *summary
                .debt_by_module
                .entry(item.domain_name.clone())
                .or_insert(0) += 1;
        }

        summary.overall_debt_score = if prioritized.is_empty() {
            0.0
        } else {
            (total_score / prioritized.len() as f64).clamp(0.0, 100.0)
        };
        summary.total_remediation_hours = total_effort;
        summary.business_hours_at_risk = total_risk_hours;

        summary
    }
}

impl Default for DebtPrioritizer {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::diana::scanner::DebtType;

    #[test]
    fn prioritizes_financial_critical_over_low_docs() {
        let prioritizer = DebtPrioritizer::new();

        let item_fin = ClassifiedDebt {
            item: crate::diana::scanner::DebtItem {
                id: "1".into(),
                debt_type: DebtType::Bug,
                file_path: "rust-sidecar/src/billing/ledger.rs".into(),
                line_number: 12,
                column: 1,
                line_content: "// BUG: race in token balance".into(),
                snippet: "".into(),
                message: "race in token balance".into(),
                language: "rust".into(),
            },
            severity: DebtSeverity::Critical,
            category: DebtCategory::CrashRisk,
            confidence: 0.95,
            rationale: "Token balance race condition".into(),
            is_critical_path: true,
        };

        let item_doc = ClassifiedDebt {
            item: crate::diana::scanner::DebtItem {
                id: "2".into(),
                debt_type: DebtType::Todo,
                file_path: "docs/readme.md".into(),
                line_number: 5,
                column: 1,
                line_content: "TODO: update diagram".into(),
                snippet: "".into(),
                message: "update diagram".into(),
                language: "unknown".into(),
            },
            severity: DebtSeverity::Low,
            category: DebtCategory::Maintainability,
            confidence: 0.8,
            rationale: "Update docs".into(),
            is_critical_path: false,
        };

        let result = prioritizer.prioritize(&[item_doc, item_fin]);
        assert_eq!(result.len(), 2);
        assert_eq!(result[0].priority_rank, 1);
        assert_eq!(result[0].classified.item.id, "1");
        assert!(result[0].business_value_score > result[1].business_value_score);
    }
}

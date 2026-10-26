//! DIANA ML & Heuristic Severity Classifier
//!
//! Evaluates detected technical debt items using contextual heuristics,
//! keyword pattern matching, and file criticality scoring to determine:
//! - Severity: Critical, High, Medium, Low
//! - Category: Security, CrashRisk, Performance, Maintainability, Architecture
//! - Confidence score in [0.0, 1.0]

use super::scanner::{DebtItem, DebtType};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DebtSeverity {
    Low,
    Medium,
    High,
    Critical,
}

impl DebtSeverity {
    pub fn as_str(&self) -> &str {
        match self {
            Self::Critical => "CRITICAL",
            Self::High => "HIGH",
            Self::Medium => "MEDIUM",
            Self::Low => "LOW",
        }
    }

    pub fn numeric_weight(&self) -> f64 {
        match self {
            Self::Critical => 10.0,
            Self::High => 6.0,
            Self::Medium => 3.0,
            Self::Low => 1.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DebtCategory {
    Security,
    CrashRisk,
    Performance,
    Maintainability,
    Architecture,
}

impl DebtCategory {
    pub fn as_str(&self) -> &str {
        match self {
            Self::Security => "security",
            Self::CrashRisk => "crash_risk",
            Self::Performance => "performance",
            Self::Maintainability => "maintainability",
            Self::Architecture => "architecture",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassifiedDebt {
    pub item: DebtItem,
    pub severity: DebtSeverity,
    pub category: DebtCategory,
    pub confidence: f64,
    pub rationale: String,
    pub is_critical_path: bool,
}

pub struct DebtClassifier;

impl DebtClassifier {
    pub fn new() -> Self {
        Self
    }

    pub fn classify(&self, item: &DebtItem) -> ClassifiedDebt {
        let path_lower = item.file_path.to_ascii_lowercase();
        let msg_lower = item.message.to_ascii_lowercase();

        let is_test_or_mock = path_lower.contains("test")
            || path_lower.contains("mock")
            || path_lower.contains("fixture")
            || path_lower.contains("example");

        let is_security_or_finance = path_lower.contains("auth")
            || path_lower.contains("crypto")
            || path_lower.contains("billing")
            || path_lower.contains("wallet")
            || path_lower.contains("token")
            || path_lower.contains("ledger")
            || path_lower.contains("security");

        let is_runtime_core = path_lower.contains("sidecar")
            || path_lower.contains("server/index")
            || path_lower.contains("routes")
            || path_lower.contains("core");

        let has_urgent_words = msg_lower.contains("leak")
            || msg_lower.contains("crash")
            || msg_lower.contains("race")
            || msg_lower.contains("deadlock")
            || msg_lower.contains("exploit")
            || msg_lower.contains("vulnerab")
            || msg_lower.contains("panic")
            || msg_lower.contains("oom")
            || msg_lower.contains("critical");

        let has_perf_words = msg_lower.contains("slow")
            || msg_lower.contains("timeout")
            || msg_lower.contains("bottleneck")
            || msg_lower.contains("cache")
            || msg_lower.contains("allocat");

        let (category, base_severity, confidence, rationale) = match &item.debt_type {
            DebtType::DangerousEval => (
                DebtCategory::Security,
                DebtSeverity::Critical,
                0.98,
                "Dynamic code evaluation allows direct arbitrary code injection".to_string(),
            ),
            DebtType::UnwrapPanic => {
                if is_security_or_finance || is_runtime_core {
                    (
                        DebtCategory::CrashRisk,
                        DebtSeverity::High,
                        0.92,
                        "Unwrap in sovereign runtime or financial path risks unhandled panics"
                            .to_string(),
                    )
                } else if is_test_or_mock {
                    (
                        DebtCategory::CrashRisk,
                        DebtSeverity::Low,
                        0.85,
                        "Unwrap in test harness is acceptable for assertion verification"
                            .to_string(),
                    )
                } else {
                    (
                        DebtCategory::CrashRisk,
                        DebtSeverity::Medium,
                        0.88,
                        "Unwrap without fallback can cause unexpected panics in production"
                            .to_string(),
                    )
                }
            }
            DebtType::UnsafeBlock => (
                DebtCategory::Security,
                if is_runtime_core {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                },
                0.90,
                "Unsafe memory block bypasses Rust borrow checker guarantees".to_string(),
            ),
            DebtType::SyncIoInAsync => (
                DebtCategory::Performance,
                if is_runtime_core {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                },
                0.93,
                "Synchronous file I/O blocks worker thread or Node event loop".to_string(),
            ),
            DebtType::BareExcept => (
                DebtCategory::CrashRisk,
                DebtSeverity::High,
                0.91,
                "Bare except masks SystemExit and KeyboardInterrupt signals".to_string(),
            ),
            DebtType::TypeBypassAny => (
                DebtCategory::Maintainability,
                if is_security_or_finance {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                },
                0.86,
                "TypeScript 'any' bypasses compiler type safety verification".to_string(),
            ),
            DebtType::Bug => (
                DebtCategory::CrashRisk,
                if has_urgent_words || is_security_or_finance {
                    DebtSeverity::Critical
                } else {
                    DebtSeverity::High
                },
                0.94,
                format!("Explicit BUG annotation: '{}'", item.message),
            ),
            DebtType::Fixme => {
                let sev = if has_urgent_words || is_security_or_finance {
                    DebtSeverity::Critical
                } else if has_perf_words {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                };
                (
                    if has_perf_words {
                        DebtCategory::Performance
                    } else {
                        DebtCategory::Maintainability
                    },
                    sev,
                    0.89,
                    format!("FIXME annotation: '{}'", item.message),
                )
            }
            DebtType::Hack => (
                DebtCategory::Architecture,
                if is_security_or_finance {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                },
                0.85,
                format!("Workaround/HACK flagged: '{}'", item.message),
            ),
            DebtType::Xxx => (
                DebtCategory::Maintainability,
                if has_urgent_words {
                    DebtSeverity::High
                } else {
                    DebtSeverity::Medium
                },
                0.82,
                format!("Warning marker XXX: '{}'", item.message),
            ),
            DebtType::Deprecated => (
                DebtCategory::Architecture,
                DebtSeverity::Medium,
                0.87,
                "Deprecated API will break upon future library upgrades".to_string(),
            ),
            DebtType::Todo => {
                let sev = if has_urgent_words {
                    DebtSeverity::High
                } else if has_perf_words || is_security_or_finance {
                    DebtSeverity::Medium
                } else {
                    DebtSeverity::Low
                };
                let cat = if has_perf_words {
                    DebtCategory::Performance
                } else if is_security_or_finance {
                    DebtCategory::Security
                } else {
                    DebtCategory::Maintainability
                };
                (cat, sev, 0.80, format!("TODO marker: '{}'", item.message))
            }
            _ => (
                DebtCategory::Maintainability,
                DebtSeverity::Low,
                0.75,
                "Generic code smell detected".to_string(),
            ),
        };

        // Adjust severity if in test/mock directory
        let final_severity = if is_test_or_mock && base_severity > DebtSeverity::Low {
            match base_severity {
                DebtSeverity::Critical => DebtSeverity::Medium,
                DebtSeverity::High => DebtSeverity::Low,
                DebtSeverity::Medium => DebtSeverity::Low,
                DebtSeverity::Low => DebtSeverity::Low,
            }
        } else {
            base_severity
        };

        ClassifiedDebt {
            item: item.clone(),
            severity: final_severity,
            category,
            confidence,
            rationale,
            is_critical_path: is_security_or_finance || is_runtime_core,
        }
    }

    pub fn classify_batch(&self, items: &[DebtItem]) -> Vec<ClassifiedDebt> {
        items.iter().map(|item| self.classify(item)).collect()
    }
}

impl Default for DebtClassifier {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_eval_as_critical_security() {
        let classifier = DebtClassifier::new();
        let item = DebtItem {
            id: "1".into(),
            debt_type: DebtType::DangerousEval,
            file_path: "src/api/eval.ts".into(),
            line_number: 10,
            column: 1,
            line_content: "eval(input)".into(),
            snippet: "".into(),
            message: "eval usage".into(),
            language: "typescript".into(),
        };
        let classified = classifier.classify(&item);
        assert_eq!(classified.severity, DebtSeverity::Critical);
        assert_eq!(classified.category, DebtCategory::Security);
        assert!(classified.confidence >= 0.95);
    }

    #[test]
    fn downgrades_severity_for_test_files() {
        let classifier = DebtClassifier::new();
        let item = DebtItem {
            id: "2".into(),
            debt_type: DebtType::UnwrapPanic,
            file_path: "tests/integration_test.rs".into(),
            line_number: 45,
            column: 1,
            line_content: "res.unwrap()".into(),
            snippet: "".into(),
            message: "unwrap()".into(),
            language: "rust".into(),
        };
        let classified = classifier.classify(&item);
        assert_eq!(classified.severity, DebtSeverity::Low);
    }
}

//! DIANA Auto-Remediation & Patch Generation Engine
//!
//! Generates unified code patches and architectural remediation plans
//! for detected technical debt items with rollback verification.

use super::prioritizer::PrioritizedDebt;
use super::scanner::DebtType;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RemediationStrategy {
    AutomatedPatch,
    SuggestedRefactor,
    ArchitecturalDesign,
    ManualReview,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemediationPatch {
    pub patch_id: String,
    pub debt_id: String,
    pub file_path: String,
    pub line_number: usize,
    pub strategy: RemediationStrategy,
    pub original_content: String,
    pub patched_content: String,
    pub unified_diff: String,
    pub description: String,
    pub rollback_hash: String,
    pub can_auto_apply: bool,
}

pub struct RemediationEngine;

impl RemediationEngine {
    pub fn new() -> Self {
        Self
    }

    /// Generate an automated patch or suggested refactor for a prioritized debt item
    pub fn generate_patch(&self, debt: &PrioritizedDebt) -> RemediationPatch {
        let item = &debt.classified.item;
        let line = &item.line_content;

        let (strategy, patched_line, description, can_auto_apply) = match item.debt_type {
            DebtType::UnwrapPanic => {
                if item.language == "rust" && line.contains(".unwrap()") {
                    let sanitized = item.message.replace('"', "'");
                    let replacement = format!(".expect(\"Inherent invariant: {}\")", sanitized);
                    let new_line = line.replace(".unwrap()", &replacement);
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace naked unwrap() with descriptive invariant assertion expect()"
                            .to_string(),
                        true,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Replace panic!/unwrap with Result propagation using ? operator"
                            .to_string(),
                        false,
                    )
                }
            }
            DebtType::TypeBypassAny => {
                if line.contains(": any") {
                    let new_line = line.replace(": any", ": unknown");
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace 'any' with type-safe 'unknown' and narrow at call site"
                            .to_string(),
                        true,
                    )
                } else if line.contains("as any") {
                    let new_line = line.replace("as any", "as unknown");
                    (
                        RemediationStrategy::AutomatedPatch,
                        new_line,
                        "Replace unsafe 'as any' with 'as unknown' type boundary".to_string(),
                        true,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Add explicit TypeScript interface to eliminate any".to_string(),
                        false,
                    )
                }
            }
            DebtType::SyncIoInAsync => {
                if line.contains("readFileSync") {
                    let new_line = line.replace("readFileSync", "await fs.promises.readFile");
                    (
                        RemediationStrategy::SuggestedRefactor,
                        new_line,
                        "Convert blocking readFileSync to async fs.promises.readFile".to_string(),
                        false,
                    )
                } else {
                    (
                        RemediationStrategy::SuggestedRefactor,
                        line.clone(),
                        "Migrate synchronous file system operation to asynchronous non-blocking equivalent".to_string(),
                        false,
                    )
                }
            }
            DebtType::BareExcept => {
                let leading_whitespace = line
                    .chars()
                    .take_while(|c| c.is_whitespace())
                    .collect::<String>();
                let new_line = format!(
                    "{}except Exception as exc:  # DIANA auto-guard",
                    leading_whitespace
                );
                (
                    RemediationStrategy::AutomatedPatch,
                    new_line,
                    "Replace bare except with 'except Exception' to preserve SystemExit and KeyboardInterrupt".to_string(),
                    true,
                )
            }
            DebtType::Todo => {
                let debt_tag = format!(
                    "// @debt(id=\"{}\", rank={}, roi={:.1})",
                    item.id, debt.priority_rank, debt.roi_ratio
                );
                let new_line = format!("{}\n{}", line, debt_tag);
                (
                    RemediationStrategy::AutomatedPatch,
                    new_line,
                    "Enrich TODO with sovereign tracking metadata tag".to_string(),
                    true,
                )
            }
            DebtType::DangerousEval => (
                RemediationStrategy::ArchitecturalDesign,
                line.clone(),
                "Refactor dynamic eval() to a deterministic parser or lookup dictionary"
                    .to_string(),
                false,
            ),
            _ => (
                RemediationStrategy::ManualReview,
                line.clone(),
                format!(
                    "Review and remediate {}: {}",
                    item.debt_type.as_str(),
                    item.message
                ),
                false,
            ),
        };

        let unified_diff = format!(
            "--- a/{}\n+++ b/{}\n@@ -{},1 +{},1 @@\n- {}\n+ {}",
            item.file_path,
            item.file_path,
            item.line_number,
            item.line_number,
            line.trim_end(),
            patched_line.trim_end()
        );

        let mut hasher = Sha256::new();
        hasher.update(line.as_bytes());
        let rollback_hash = format!("sha256:{:x}", hasher.finalize());

        RemediationPatch {
            patch_id: format!("patch-{}", &item.id),
            debt_id: item.id.clone(),
            file_path: item.file_path.clone(),
            line_number: item.line_number,
            strategy,
            original_content: line.clone(),
            patched_content: patched_line,
            unified_diff,
            description,
            rollback_hash,
            can_auto_apply,
        }
    }

    /// Generate remediation patches for all prioritized debt items
    pub fn generate_patches(&self, debts: &[PrioritizedDebt]) -> Vec<RemediationPatch> {
        debts.iter().map(|d| self.generate_patch(d)).collect()
    }
}

impl Default for RemediationEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::diana::classifier::{ClassifiedDebt, DebtCategory, DebtSeverity};
    use crate::diana::scanner::{DebtItem, DebtType};

    #[test]
    fn generates_patch_for_rust_unwrap() {
        let engine = RemediationEngine::new();
        let debt = PrioritizedDebt {
            classified: ClassifiedDebt {
                item: DebtItem {
                    id: "test-123".into(),
                    debt_type: DebtType::UnwrapPanic,
                    file_path: "src/main.rs".into(),
                    line_number: 42,
                    column: 5,
                    line_content: "    let cfg = load_config().unwrap();".into(),
                    snippet: "".into(),
                    message: "config unwrap".into(),
                    language: "rust".into(),
                },
                severity: DebtSeverity::High,
                category: DebtCategory::CrashRisk,
                confidence: 0.9,
                rationale: "Unwrap in main".into(),
                is_critical_path: true,
            },
            business_value_score: 85.0,
            effort_hours: 0.25,
            roi_ratio: 34.0,
            domain_name: "Rust Core".into(),
            priority_rank: 1,
        };

        let patch = engine.generate_patch(&debt);
        assert!(patch.can_auto_apply);
        assert_eq!(patch.strategy, RemediationStrategy::AutomatedPatch);
        assert!(patch.patched_content.contains(".expect("));
        assert!(patch.unified_diff.contains("--- a/src/main.rs"));
        assert!(patch.unified_diff.contains("+++ b/src/main.rs"));
    }

    #[test]
    fn generates_patch_for_python_bare_except() {
        let engine = RemediationEngine::new();
        let debt = PrioritizedDebt {
            classified: ClassifiedDebt {
                item: DebtItem {
                    id: "py-1".into(),
                    debt_type: DebtType::BareExcept,
                    file_path: "device-agent/rewards.py".into(),
                    line_number: 100,
                    column: 1,
                    line_content: "    except:".into(),
                    snippet: "".into(),
                    message: "bare except".into(),
                    language: "python".into(),
                },
                severity: DebtSeverity::High,
                category: DebtCategory::CrashRisk,
                confidence: 0.9,
                rationale: "Bare except".into(),
                is_critical_path: false,
            },
            business_value_score: 75.0,
            effort_hours: 0.5,
            roi_ratio: 15.0,
            domain_name: "Device Agent".into(),
            priority_rank: 2,
        };

        let patch = engine.generate_patch(&debt);
        assert!(patch.can_auto_apply);
        assert!(patch.patched_content.contains("except Exception as exc:"));
    }
}

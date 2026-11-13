//! Temporal diff between two `MirrorSnapshot`s — "what changed since the
//! mirror last looked".

use crate::agent_interface::code_inspector::{InspectionFinding, InspectionReport};
use crate::mirror::snapshot::{MirrorScores, MirrorSnapshot};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// Per-score deltas (to - from). Positive = healthier.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MirrorScoreDelta {
    pub security: f64,
    pub bug_risk: f64,
    pub performance: f64,
    pub overall: f64,
}

/// Drift report between two snapshots.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftReport {
    pub from_snapshot_id: String,
    pub to_snapshot_id: String,
    pub from_created_at: String,
    pub to_created_at: String,
    pub score_deltas: MirrorScoreDelta,
    pub new_findings: Vec<InspectionFinding>,
    pub resolved_findings: Vec<InspectionFinding>,
    pub persistent_findings: usize,
    pub unchanged_content: bool,
}

fn finding_key(f: &InspectionFinding) -> (String, u32, String) {
    (f.file_path.clone(), f.line_start, f.title.clone())
}

fn score_delta(from: &MirrorScores, to: &MirrorScores) -> MirrorScoreDelta {
    MirrorScoreDelta {
        security: to.security_score - from.security_score,
        bug_risk: to.bug_risk_score - from.bug_risk_score,
        performance: to.performance_score - from.performance_score,
        overall: to.overall_score - from.overall_score,
    }
}

/// Diff `to` against `from`.
pub fn diff_snapshots(from: &MirrorSnapshot, to: &MirrorSnapshot) -> DriftReport {
    let from_keys: HashSet<_> = from.findings.iter().map(finding_key).collect();
    let to_keys: HashSet<_> = to.findings.iter().map(finding_key).collect();

    let new_findings: Vec<_> = to
        .findings
        .iter()
        .filter(|f| !from_keys.contains(&finding_key(f)))
        .cloned()
        .collect();
    let resolved_findings: Vec<_> = from
        .findings
        .iter()
        .filter(|f| !to_keys.contains(&finding_key(f)))
        .cloned()
        .collect();
    let persistent_findings = to_keys.intersection(&from_keys).count();

    DriftReport {
        from_snapshot_id: from.snapshot_id.clone(),
        to_snapshot_id: to.snapshot_id.clone(),
        from_created_at: from.created_at.clone(),
        to_created_at: to.created_at.clone(),
        score_deltas: score_delta(&from.scores, &to.scores),
        new_findings,
        resolved_findings,
        persistent_findings,
        unchanged_content: from.content_hash == to.content_hash,
    }
}

/// Helper for tests / callers that only have an `InspectionReport`.
#[allow(dead_code)]
pub fn report_findings(report: &InspectionReport) -> &[InspectionFinding] {
    &report.findings
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::code_inspector::{FindingCategory, FindingSeverity};
    use crate::mirror::snapshot::MirrorSnapshot;

    fn finding(file: &str, line: u32, title: &str) -> InspectionFinding {
        InspectionFinding {
            id: format!("{}:{}:{}", file, line, title),
            file_path: file.to_string(),
            line_start: line,
            line_end: line,
            severity: FindingSeverity::Warning,
            category: FindingCategory::BugRisk,
            title: title.to_string(),
            description: String::new(),
            original_code: String::new(),
            suggested_fix: None,
            confidence: 0.8,
        }
    }

    fn snapshot(id: &str, findings: Vec<InspectionFinding>, hash: &str) -> MirrorSnapshot {
        let mut s = MirrorSnapshot::new(findings, 0, 1);
        s.snapshot_id = id.to_string();
        s.content_hash = hash.to_string();
        s
    }

    #[test]
    fn diff_detects_new_and_resolved() {
        let from = snapshot(
            "from",
            vec![finding("a.rs", 1, "bug-a"), finding("a.rs", 2, "bug-b")],
            "h1",
        );
        let to = snapshot(
            "to",
            vec![finding("a.rs", 2, "bug-b"), finding("b.rs", 9, "bug-c")],
            "h2",
        );
        let report = diff_snapshots(&from, &to);
        assert_eq!(report.new_findings.len(), 1);
        assert_eq!(report.new_findings[0].title, "bug-c");
        assert_eq!(report.resolved_findings.len(), 1);
        assert_eq!(report.resolved_findings[0].title, "bug-a");
        assert_eq!(report.persistent_findings, 1);
        assert!(!report.unchanged_content);
    }

    #[test]
    fn diff_marks_unchanged_content() {
        let a = snapshot("a", vec![], "same");
        let b = snapshot("b", vec![], "same");
        assert!(diff_snapshots(&a, &b).unchanged_content);
    }
}

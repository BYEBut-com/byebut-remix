//! ReviewAggregator — función pura que fusiona los Findings de los dos reviewers.
//!
//! No llama al modelo. No hace I/O.
//!
//! Deduplicación por fingerprint:
//!   file + "/" + floor(line/3) + "/" + category_normalized + "/" + title_normalized
//!
//! Cuando el mismo fingerprint aparece en los dos reviewers:
//!   - seen_by acumula ambos ReviewerId
//!   - queda la severidad mayor (Blocker > Major > Minor)
//!
//! Verdict: ChangesRequested si hay algún Major o Blocker; Approved si no.
//! Orden: severity desc, file asc, line asc.

use std::collections::HashMap;

use super::review_types::{AggregatedReport, Findings, MergedIssue, ReviewerId, Severity, Verdict};

pub struct ReviewAggregator;

impl ReviewAggregator {
    /// Fusiona los findings de múltiples reviewers en un AggregatedReport.
    pub fn merge(run_id: &str, findings: &[Findings]) -> AggregatedReport {
        // fingerprint → (MergedIssue, seen_by set)
        let mut map: HashMap<String, (super::review_types::Issue, Vec<ReviewerId>)> = HashMap::new();

        for finding in findings {
            for issue in &finding.issues {
                let fp = fingerprint(issue);
                map.entry(fp)
                    .and_modify(|(existing, seen_by)| {
                        // Queda la severidad mayor
                        if issue.severity > existing.severity {
                            existing.severity = issue.severity.clone();
                        }
                        // Acumular reviewer si no está ya
                        if !seen_by.contains(&finding.reviewer) {
                            seen_by.push(finding.reviewer.clone());
                        }
                    })
                    .or_insert_with(|| (issue.clone(), vec![finding.reviewer.clone()]));
            }
        }

        // Convertir a Vec<MergedIssue>
        let mut merged: Vec<MergedIssue> = map
            .into_values()
            .map(|(issue, seen_by)| MergedIssue { issue, seen_by })
            .collect();

        // Ordenar: severity desc, file asc, line asc
        merged.sort_by(|a, b| {
            b.issue.severity
                .cmp(&a.issue.severity)
                .then_with(|| a.issue.file.cmp(&b.issue.file))
                .then_with(|| a.issue.line.cmp(&b.issue.line))
        });

        // Verdict
        let verdict = if merged
            .iter()
            .any(|m| m.issue.severity >= Severity::Major)
        {
            Verdict::ChangesRequested
        } else {
            Verdict::Approved
        };

        AggregatedReport {
            run_id: run_id.to_string(),
            verdict,
            issues: merged,
            reviewer_count: findings.len(),
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

fn normalize(s: &str) -> String {
    s.trim().to_lowercase()
}

fn fingerprint(issue: &super::review_types::Issue) -> String {
    let line_bucket = issue.line / 3;
    let category_n = normalize(&issue.category);
    let title_n = normalize(&issue.title);
    format!("{}/{}/{}/{}", issue.file, line_bucket, category_n, title_n)
}

//! Improvement options — prioritized, actionable proposals derived from a
//! snapshot's findings. These are the "options" the mirror offers; Phase 2
//! feeds approved ones into `CodeImprovementAgent`.

use crate::agent_interface::code_inspector::{FindingCategory, FindingSeverity, InspectionFinding};
use crate::mirror::snapshot::MirrorSnapshot;
use serde::{Deserialize, Serialize};

/// Rough effort estimate for applying a fix.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Effort {
    Small,
    Medium,
    Large,
}

/// Lifecycle status of an option (Phase 2 will mutate this).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OptionStatus {
    Proposed,
    Approved,
    Applied,
    Rejected,
}

/// A prioritized, actionable improvement proposal.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImprovementOption {
    pub option_id: String,
    pub file_path: String,
    pub line_start: u32,
    pub line_end: u32,
    pub severity: FindingSeverity,
    pub category: FindingCategory,
    pub title: String,
    pub description: String,
    pub suggested_fix: Option<String>,
    pub confidence: f64,
    pub priority_score: f64,
    pub estimated_effort: Effort,
    pub status: OptionStatus,
    /// Precisión medida por LLM-judge para esta regla (categoría+título),
    /// si existe data en `precision.jsonl`. `None` = regla no medida.
    #[serde(default)]
    pub rule_precision: Option<f64>,
}

fn severity_weight(severity: &FindingSeverity) -> f64 {
    match severity {
        FindingSeverity::Critical => 100.0,
        FindingSeverity::Warning => 50.0,
        FindingSeverity::Info => 10.0,
    }
}

fn category_weight(category: &FindingCategory) -> f64 {
    match category {
        FindingCategory::Security => 1.3,
        FindingCategory::BugRisk => 1.2,
        FindingCategory::Performance => 1.0,
        FindingCategory::SEO => 0.6,
        FindingCategory::Accessibility => 0.6,
        FindingCategory::CodeQuality => 0.8,
    }
}

fn estimate_effort(finding: &InspectionFinding) -> Effort {
    match finding.category {
        FindingCategory::Security | FindingCategory::BugRisk => {
            if finding.suggested_fix.is_some() {
                Effort::Small
            } else {
                Effort::Medium
            }
        }
        FindingCategory::Performance => Effort::Medium,
        FindingCategory::SEO | FindingCategory::Accessibility => {
            if finding.suggested_fix.is_some() {
                Effort::Small
            } else {
                Effort::Medium
            }
        }
        FindingCategory::CodeQuality => Effort::Large,
    }
}

/// Build prioritized options from a snapshot's findings.
pub fn build_options(snapshot: &MirrorSnapshot, limit: usize) -> Vec<ImprovementOption> {
    let mut options: Vec<ImprovementOption> = snapshot
        .findings
        .iter()
        .enumerate()
        .map(|(idx, f)| ImprovementOption {
            option_id: format!(
                "{}-{:03}",
                &snapshot.snapshot_id[..8.min(snapshot.snapshot_id.len())],
                idx
            ),
            file_path: f.file_path.clone(),
            line_start: f.line_start,
            line_end: f.line_end,
            severity: f.severity.clone(),
            category: f.category.clone(),
            title: f.title.clone(),
            description: f.description.clone(),
            suggested_fix: f.suggested_fix.clone(),
            confidence: f.confidence,
            priority_score: severity_weight(&f.severity)
                * f.confidence.max(0.05)
                * category_weight(&f.category),
            estimated_effort: estimate_effort(f),
            status: OptionStatus::Proposed,
            rule_precision: None,
        })
        .collect();

    // Dedup: el inspector emite findings repetidos por archivo (mismo
    // título+c categoría). Colapsar a uno por (file, category, title)
    // quedándose con el de mayor priority_score — la señal, no el ruido.
    let mut best: std::collections::HashMap<(String, String, String), usize> =
        std::collections::HashMap::new();
    for (i, o) in options.iter().enumerate() {
        let key = (
            o.file_path.clone(),
            format!("{:?}", o.category),
            o.title.clone(),
        );
        match best.get(&key) {
            Some(&j) if options[j].priority_score >= o.priority_score => {}
            _ => {
                best.insert(key, i);
            }
        }
    }
    let mut options: Vec<ImprovementOption> =
        best.into_values().map(|i| options[i].clone()).collect();

    options.sort_by(|a, b| {
        b.priority_score
            .partial_cmp(&a.priority_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    options.truncate(limit);
    options
}

/// Auto-calibración: ajusta `priority_score`/`confidence` de cada opción
/// según la precisión medida de su regla (LLM-judge). Reglas no medidas
/// quedan neutras. Reordena y trunca a `limit`.
///
/// Factor = `0.5 + precision` ∈ [0.5, 1.5]: una regla con precision 0
/// pierde la mitad de prioridad; una con 1.0 la gana un 50%.
pub fn calibrate_options(
    mut options: Vec<ImprovementOption>,
    rule_precisions: &std::collections::BTreeMap<String, f64>,
    limit: usize,
) -> Vec<ImprovementOption> {
    for o in options.iter_mut() {
        let key = format!("{:?}::{}", o.category, o.title);
        if let Some(&p) = rule_precisions.get(&key) {
            o.rule_precision = Some(p);
            let factor = 0.5 + p;
            o.priority_score *= factor;
            o.confidence = (o.confidence * factor).min(1.0);
        }
    }
    options.sort_by(|a, b| {
        b.priority_score
            .partial_cmp(&a.priority_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    options.truncate(limit);
    options
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::code_inspector::{FindingCategory, FindingSeverity};
    use crate::mirror::snapshot::MirrorSnapshot;

    fn finding(sev: FindingSeverity, cat: FindingCategory, conf: f64) -> InspectionFinding {
        InspectionFinding {
            id: String::new(),
            file_path: "src/main.rs".to_string(),
            line_start: 1,
            line_end: 1,
            severity: sev,
            category: cat,
            title: "t".to_string(),
            description: "d".to_string(),
            original_code: String::new(),
            suggested_fix: Some("fix".to_string()),
            confidence: conf,
        }
    }

    #[test]
    fn options_sorted_by_priority() {
        let mut s = MirrorSnapshot::new(
            vec![
                finding(FindingSeverity::Info, FindingCategory::SEO, 0.9),
                finding(FindingSeverity::Critical, FindingCategory::Security, 0.9),
                finding(FindingSeverity::Warning, FindingCategory::BugRisk, 0.5),
            ],
            0,
            3,
        );
        s.snapshot_id = "test-snapshot-id".to_string();
        let options = build_options(&s, 10);
        assert_eq!(options.len(), 3);
        assert_eq!(options[0].severity, FindingSeverity::Critical);
        assert!(options[0].priority_score > options[1].priority_score);
        assert!(options[1].priority_score > options[2].priority_score);
    }

    #[test]
    fn options_respect_limit() {
        // Títulos distintos por finding: build_options deduplica por
        // (file, category, title) — findings idénticos colapsan a uno.
        let findings: Vec<_> = (0..50)
            .map(|i| {
                let mut f = finding(FindingSeverity::Info, FindingCategory::SEO, 0.5);
                f.title = format!("issue-{}", i);
                f
            })
            .collect();
        let s = MirrorSnapshot::new(findings, 0, 50);
        assert_eq!(build_options(&s, 5).len(), 5);
    }

    #[test]
    fn calibrate_options_adjusts_priority_by_rule_precision() {
        let mut s = MirrorSnapshot::new(
            vec![
                finding(FindingSeverity::Critical, FindingCategory::Security, 0.9),
                finding(FindingSeverity::Critical, FindingCategory::BugRisk, 0.9),
            ],
            0,
            2,
        );
        s.snapshot_id = "calib".to_string();
        // dar títulos distintos para no deduplicar
        // (build_options deduplica por file+category+title — categorías
        // distintas ya no colisionan, pero lo hacemos explícito)
        let mut options = build_options(&s, 10);
        options[0].title = "SecurityRule".to_string();
        options[1].title = "BugRule".to_string();

        let mut map = std::collections::BTreeMap::new();
        map.insert("Security::SecurityRule".to_string(), 0.0); // FP total → factor 0.5
        map.insert("BugRisk::BugRule".to_string(), 1.0); // TP total → factor 1.5

        let calibrated = calibrate_options(options, &map, 10);
        let sec = calibrated
            .iter()
            .find(|o| o.title == "SecurityRule")
            .unwrap();
        let bug = calibrated.iter().find(|o| o.title == "BugRule").unwrap();
        assert_eq!(sec.rule_precision, Some(0.0));
        assert_eq!(bug.rule_precision, Some(1.0));
        // BugRisk (100*0.9*1.2=108 *1.5=162) supera a Security (100*0.9*1.3=117 *0.5=58.5)
        assert!(bug.priority_score > sec.priority_score);
        assert!(calibrated[0].priority_score >= calibrated[1].priority_score);
    }

    #[test]
    fn options_dedup_identical_findings() {
        // 50 findings idénticos (mismo archivo/categoría/título) → 1 opción.
        let findings: Vec<_> = (0..50)
            .map(|_| finding(FindingSeverity::Warning, FindingCategory::BugRisk, 0.8))
            .collect();
        let s = MirrorSnapshot::new(findings, 0, 50);
        assert_eq!(build_options(&s, 100).len(), 1);
    }
}

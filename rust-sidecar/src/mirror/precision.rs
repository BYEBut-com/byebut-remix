//! Precision measurement — LLM-as-judge over a stratified sample of the
//! latest snapshot's findings.
//!
//! Answers "how many of the inspector's findings are real?" per category
//! and per rule (`title`). Results persist to `precision.jsonl` so rule
//! precision can trend over time and eventually feed option weights
//! (auto-calibration, see docs/PLAN_CODE_MIRROR_2026-11-12.md).

use crate::agent_interface::code_inspector::{FindingCategory, InspectionFinding};
use crate::error::{Result, SidecarError};
use crate::llm_integration::{
    AdvancedLLMClient, ChatMessage, GenerationParams, MessageRole,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;
use tracing::{info, warn};

/// Verdict del juez LLM sobre un finding.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    TruePositive,
    FalsePositive,
    Uncertain,
}

/// Juicio individual sobre un finding.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FindingVerdict {
    pub finding_id: String,
    pub file_path: String,
    pub line_start: u32,
    pub line_end: u32,
    pub category: FindingCategory,
    pub title: String,
    pub verdict: Verdict,
    pub reason: String,
}

/// Precision agregada por categoría.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryPrecision {
    pub category: FindingCategory,
    pub judged: usize,
    pub true_positives: usize,
    pub false_positives: usize,
    pub uncertain: usize,
    /// tp / (tp + fp); `None` si no hubo verdicts decisivos.
    pub precision: Option<f64>,
}

/// Precision agregada por regla (finding `title`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RulePrecision {
    pub rule: String,
    pub category: FindingCategory,
    pub judged: usize,
    pub true_positives: usize,
    pub false_positives: usize,
    pub uncertain: usize,
    pub precision: Option<f64>,
}

/// Reporte completo de una corrida de medición.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrecisionReport {
    pub measured_at: String,
    pub snapshot_id: String,
    pub requested_sample: usize,
    pub judged: usize,
    pub llm_errors: usize,
    pub overall_precision: Option<f64>,
    pub by_category: Vec<CategoryPrecision>,
    pub by_rule: Vec<RulePrecision>,
    pub verdicts: Vec<FindingVerdict>,
}

const MAX_SNIPPET_CHARS: usize = 1800;

/// Categorías muestreadas por igual (las 6 del inspector).
const CATEGORIES: &[FindingCategory] = &[
    FindingCategory::Security,
    FindingCategory::BugRisk,
    FindingCategory::Performance,
    FindingCategory::CodeQuality,
    FindingCategory::SEO,
    FindingCategory::Accessibility,
];

/// Sampleo estratificado: hasta `per_category` findings por categoría,
/// orden determinista por `id` para que corridas distintas del mismo
/// snapshot juzguen el mismo subset.
pub fn stratified_sample(findings: &[InspectionFinding], per_category: usize) -> Vec<InspectionFinding> {
    let mut out = Vec::new();
    for cat in CATEGORIES {
        let mut group: Vec<&InspectionFinding> = findings
            .iter()
            .filter(|f| &f.category == cat)
            .collect();
        group.sort_by(|a, b| a.id.cmp(&b.id));
        for f in group.into_iter().take(per_category) {
            out.push(f.clone());
        }
    }
    out
}

/// Parsea el veredicto desde la respuesta libre del LLM. Acepta las
/// variantes con guiones/espacios; default `Uncertain` si no matchea.
pub fn parse_verdict(text: &str) -> Verdict {
    let t = text.to_uppercase();
    if t.contains("FALSE_POSITIVE") || t.contains("FALSE POSITIVE") {
        Verdict::FalsePositive
    } else if t.contains("TRUE_POSITIVE") || t.contains("TRUE POSITIVE") {
        Verdict::TruePositive
    } else {
        Verdict::Uncertain
    }
}

fn judge_prompt(f: &InspectionFinding) -> String {
    let snippet: String = f.original_code.chars().take(MAX_SNIPPET_CHARS).collect();
    format!(
        "You are auditing a static-analysis finding. Decide if it is a REAL issue \
         in the shown code (not a false positive from a naive pattern match).\n\n\
         File: {} (lines {}-{})\n\
         Rule: {} — {}\n\
         Severity: {:?}\n\
         Code snippet:\n```\n{}\n```\n\n\
         Reply on the FIRST line with exactly one of: TRUE_POSITIVE, FALSE_POSITIVE, UNCERTAIN. \
         Then one sentence of justification.",
        f.file_path,
        f.line_start,
        f.line_end,
        f.title,
        f.description,
        f.severity,
        snippet,
    )
}

/// Juzga un finding con el LLM. Devuelve `(verdict, reason)`.
async fn judge(
    llm: &AdvancedLLMClient,
    f: &InspectionFinding,
) -> Result<(Verdict, String)> {
    let messages = vec![
        ChatMessage {
            role: MessageRole::System,
            content: "You are a precise code reviewer. You answer with a verdict token first, then a short justification.".to_string(),
            tool_calls: None,
            tool_call_id: None,
        },
        ChatMessage {
            role: MessageRole::User,
            content: judge_prompt(f),
            tool_calls: None,
            tool_call_id: None,
        },
    ];
    let params = GenerationParams {
        temperature: 0.0,
        max_tokens: 256,
        ..Default::default()
    };
    let result = llm.generate(messages, params, None).await?;
    let verdict = parse_verdict(&result.content);
    let reason = result
        .content
        .lines()
        .skip(1)
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .chars()
        .take(400)
        .collect();
    Ok((verdict, reason))
}

fn precision_of(tp: usize, fp: usize) -> Option<f64> {
    let decisive = tp + fp;
    if decisive == 0 {
        None
    } else {
        Some(tp as f64 / decisive as f64)
    }
}

/// Agrega verdicts en reportes por categoría y por regla.
fn aggregate(
    snapshot_id: &str,
    requested_sample: usize,
    verdicts: Vec<FindingVerdict>,
    llm_errors: usize,
) -> PrecisionReport {
    let mut cats: BTreeMap<String, (usize, usize, usize, usize, FindingCategory)> = BTreeMap::new();
    let mut rules: BTreeMap<String, (usize, usize, usize, usize, FindingCategory)> = BTreeMap::new();
    let mut tp_total = 0usize;
    let mut fp_total = 0usize;

    for v in &verdicts {
        let cat_key = serde_json::to_string(&v.category).unwrap_or_default();
        let e = cats.entry(cat_key).or_insert((0, 0, 0, 0, v.category.clone()));
        e.0 += 1;
        match v.verdict {
            Verdict::TruePositive => {
                e.1 += 1;
                tp_total += 1;
            }
            Verdict::FalsePositive => {
                e.2 += 1;
                fp_total += 1;
            }
            Verdict::Uncertain => e.3 += 1,
        }

        let r = rules
            .entry(format!("{}::{}", serde_json::to_string(&v.category).unwrap_or_default(), v.title))
            .or_insert((0, 0, 0, 0, v.category.clone()));
        r.0 += 1;
        match v.verdict {
            Verdict::TruePositive => r.1 += 1,
            Verdict::FalsePositive => r.2 += 1,
            Verdict::Uncertain => r.3 += 1,
        }
    }

    let by_category = cats
        .into_values()
        .map(|(judged, tp, fp, unc, cat)| CategoryPrecision {
            category: cat,
            judged,
            true_positives: tp,
            false_positives: fp,
            uncertain: unc,
            precision: precision_of(tp, fp),
        })
        .collect();

    let mut by_rule: Vec<RulePrecision> = rules
        .into_iter()
        .map(|(key, (judged, tp, fp, unc, cat))| RulePrecision {
            rule: key.split_once("::").map(|(_, t)| t.to_string()).unwrap_or(key),
            category: cat,
            judged,
            true_positives: tp,
            false_positives: fp,
            uncertain: unc,
            precision: precision_of(tp, fp),
        })
        .collect();
    by_rule.sort_by(|a, b| b.judged.cmp(&a.judged).then(a.rule.cmp(&b.rule)));

    PrecisionReport {
        measured_at: chrono::Utc::now().to_rfc3339(),
        snapshot_id: snapshot_id.to_string(),
        requested_sample,
        judged: verdicts.len(),
        llm_errors,
        overall_precision: precision_of(tp_total, fp_total),
        by_category,
        by_rule,
        verdicts,
    }
}

/// Corre la medición sobre el último snapshot: samplea estratificado,
/// juzga cada finding con el LLM y agrega. Persiste el reporte en
/// `precision.jsonl`. Falla si no hay cliente LLM configurado.
pub async fn measure_precision(
    llm: Option<&Arc<AdvancedLLMClient>>,
    findings: &[InspectionFinding],
    snapshot_id: &str,
    sample: usize,
) -> Result<PrecisionReport> {
    let llm = llm.ok_or_else(|| {
        SidecarError::internal("precision measurement requires an LLM client".to_string())
    })?;

    // `sample` = findings por categoría; cap defensivo total.
    let per_category = sample.clamp(1, 50);
    let sample_findings = stratified_sample(findings, per_category);
    info!(
        "precision: judging {} findings ({} per category) for snapshot {}",
        sample_findings.len(),
        per_category,
        snapshot_id
    );

    let mut verdicts = Vec::with_capacity(sample_findings.len());
    let mut llm_errors = 0usize;
    for f in &sample_findings {
        match judge(llm, f).await {
            Ok((verdict, reason)) => verdicts.push(FindingVerdict {
                finding_id: f.id.clone(),
                file_path: f.file_path.clone(),
                line_start: f.line_start,
                line_end: f.line_end,
                category: f.category.clone(),
                title: f.title.clone(),
                verdict,
                reason,
            }),
            Err(e) => {
                llm_errors += 1;
                warn!("precision: judge failed for {} ({}): {}", f.id, f.title, e);
            }
        }
    }

    let report = aggregate(snapshot_id, per_category, verdicts, llm_errors);
    Ok(report)
}

/// Append del reporte a `precision.jsonl` (una línea JSON por corrida).
pub fn append_report(data_dir: &Path, report: &PrecisionReport) -> Result<()> {
    std::fs::create_dir_all(data_dir)?;
    let path = data_dir.join("precision.jsonl");
    let line = serde_json::to_string(report)?;
    use std::io::Write;
    let mut f = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)?;
    writeln!(f, "{}", line)?;
    Ok(())
}

/// Reportes históricos de precision (más viejo → más nuevo).
pub fn load_reports(data_dir: &Path) -> Result<Vec<PrecisionReport>> {
    let path = data_dir.join("precision.jsonl");
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = std::fs::read_to_string(path)?;
    let mut out = Vec::new();
    for line in content.lines() {
        if line.trim().is_empty() {
            continue;
        }
        match serde_json::from_str::<PrecisionReport>(line) {
            Ok(r) => out.push(r),
            Err(e) => warn!("precision: skipping corrupt report line: {}", e),
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::code_inspector::FindingSeverity;
    use crate::llm_integration::{LLMConfig, LLMProvider};

    fn finding(id: &str, cat: FindingCategory, title: &str) -> InspectionFinding {
        InspectionFinding {
            id: id.to_string(),
            file_path: "src/foo.rs".to_string(),
            line_start: 1,
            line_end: 3,
            severity: FindingSeverity::Warning,
            category: cat,
            title: title.to_string(),
            description: "desc".to_string(),
            original_code: "let x = 1;".to_string(),
            suggested_fix: None,
            confidence: 0.8,
        }
    }

    #[test]
    fn parse_verdict_variants() {
        assert_eq!(parse_verdict("TRUE_POSITIVE\nbecause..."), Verdict::TruePositive);
        assert_eq!(parse_verdict("false positive: it's fine"), Verdict::FalsePositive);
        assert_eq!(parse_verdict("maybe?"), Verdict::Uncertain);
        assert_eq!(parse_verdict(""), Verdict::Uncertain);
    }

    #[test]
    fn stratified_sample_caps_per_category_and_is_deterministic() {
        let mut findings = Vec::new();
        for i in 0..10 {
            findings.push(finding(&format!("s{}", i), FindingCategory::Security, "SQLInjection"));
            findings.push(finding(&format!("b{}", i), FindingCategory::BugRisk, "NullPointer"));
        }
        let sample = stratified_sample(&findings, 3);
        assert_eq!(sample.len(), 6); // 3 security + 3 bugrisk
        let again = stratified_sample(&findings, 3);
        assert_eq!(
            sample.iter().map(|f| f.id.clone()).collect::<Vec<_>>(),
            again.iter().map(|f| f.id.clone()).collect::<Vec<_>>()
        );
    }

    #[test]
    fn aggregate_computes_precision() {
        let mk = |id: &str, cat: FindingCategory, title: &str, v: Verdict| FindingVerdict {
            finding_id: id.to_string(),
            file_path: "f".to_string(),
            line_start: 1,
            line_end: 1,
            category: cat,
            title: title.to_string(),
            verdict: v,
            reason: String::new(),
        };
        let verdicts = vec![
            mk("1", FindingCategory::Security, "SQLInjection", Verdict::TruePositive),
            mk("2", FindingCategory::Security, "SQLInjection", Verdict::FalsePositive),
            mk("3", FindingCategory::Security, "HardcodedCredentials", Verdict::Uncertain),
        ];
        let report = aggregate("snap1", 5, verdicts, 0);
        assert_eq!(report.judged, 3);
        assert_eq!(report.overall_precision, Some(0.5));
        let sec = report.by_category.iter().find(|c| c.category == FindingCategory::Security).unwrap();
        assert_eq!(sec.precision, Some(0.5));
        let rule = report.by_rule.iter().find(|r| r.rule == "SQLInjection").unwrap();
        assert_eq!(rule.judged, 2);
        assert_eq!(rule.precision, Some(0.5));
    }

    #[tokio::test]
    async fn measure_precision_uses_llm_and_aggregates() {
        let mut server = mockito::Server::new_async().await;
        server
            .mock("POST", "/chat/completions")
            .with_status(200)
            .with_header("content-type", "application/json")
            .with_body(
                r#"{"choices":[{"message":{"content":"TRUE_POSITIVE\nThe pattern is real."},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":5,"total_tokens":10}}"#,
            )
            .expect(2) // 2 findings (1 security + 1 bugrisk con sample=1)
            .create_async()
            .await;
        let client = Arc::new(AdvancedLLMClient::new(LLMConfig {
            provider: LLMProvider::DeepSeek,
            api_key: "test".to_string(),
            model: "deepseek-chat".to_string(),
            base_url: Some(server.url()),
            ..LLMConfig::default()
        }));
        let findings = vec![
            finding("a", FindingCategory::Security, "SQLInjection"),
            finding("b", FindingCategory::BugRisk, "NullPointer"),
        ];
        let report = measure_precision(Some(&client), &findings, "snapX", 1)
            .await
            .unwrap();
        assert_eq!(report.judged, 2);
        assert_eq!(report.overall_precision, Some(1.0));
        assert_eq!(report.llm_errors, 0);
    }

    #[tokio::test]
    async fn measure_precision_requires_llm() {
        let findings = vec![finding("a", FindingCategory::Security, "X")];
        let err = measure_precision(None, &findings, "snap", 1).await.unwrap_err();
        assert!(err.to_string().contains("LLM"));
    }
}

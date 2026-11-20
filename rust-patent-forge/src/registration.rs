//! Automatic IP-registration document generation.
//!
//! Emits `docs/IP_REGISTRATION_<slug>_<date>.md` in the workspace's established
//! format — the same shape as the hand-written disclosures in `docs/`.
//! Output is explicitly labeled as an attorney-review draft, never a filing.

use crate::report::PipelineReport;
use anyhow::{Context, Result};
use chrono::Utc;
use std::path::{Path, PathBuf};

/// Sanitize a cluster key into a filename-safe slug.
fn slugify(s: &str) -> String {
    let cleaned: String = s
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect();
    let collapsed = cleaned
        .split('_')
        .filter(|p| !p.is_empty())
        .collect::<Vec<_>>()
        .join("_");
    collapsed.chars().take(48).collect()
}

/// Walk up from `start` looking for the workspace root (a dir containing
/// `.git`), then use its `docs/`. Falls back to the nearest ancestor `docs/`,
/// then to `start/docs`.
fn workspace_docs_dir(start: &Path) -> PathBuf {
    let mut git_root: Option<PathBuf> = None;
    let mut nearest_docs: Option<PathBuf> = None;
    let mut cur = start.to_path_buf();
    for _ in 0..10 {
        if git_root.is_none() && cur.join(".git").exists() {
            git_root = Some(cur.clone());
        }
        if nearest_docs.is_none() && cur.join("docs").is_dir() {
            nearest_docs = Some(cur.join("docs"));
        }
        if git_root.is_some() && nearest_docs.is_some() {
            break;
        }
        if !cur.pop() {
            break;
        }
    }
    if let Some(root) = git_root {
        return root.join("docs");
    }
    nearest_docs.unwrap_or_else(|| start.join("docs"))
}

/// Build the registration document body.
pub fn build_document(report: &PipelineReport, focus: &str) -> String {
    let draft = &report.draft;
    let date = Utc::now().format("%Y-%m-%d");
    let mut md = String::new();
    md.push_str(&format!("# IP Registration — {}\n\n", draft.title));
    md.push_str(&format!("**Date**: {}\n", date));
    md.push_str("**Status**: DRAFT — attorney review required before any filing. \
                 Not a patent application; not legal advice.\n\n");
    if !focus.is_empty() {
        md.push_str(&format!("**Scan focus**: `{}`\n\n", focus));
    }
    md.push_str("## Priority Anchor\n\n");
    md.push_str(&format!(
        "- **Merkle root (SHA-256)**: `{}`\n",
        report.seal.merkle_root
    ));
    md.push_str(&format!("- **Sealed at**: {}\n", report.seal.timestamp.to_rfc3339()));
    md.push_str(&format!(
        "- **Files covered**: {} ({} bytes)\n\n",
        report.seal.file_count, report.seal.total_bytes
    ));
    if let Some(tok) = &report.seal.tsa_token {
        md.push_str(&format!(
            "- **RFC 3161 timestamp token**: present ({} bytes) — third-party time authority attestation\n\n",
            tok.len() / 2
        ));
    } else {
        md.push_str("- **RFC 3161 timestamp token**: absent (local seal only)\n\n");
    }
    md.push_str("## Abstract\n\n");
    md.push_str(&draft.abstract_text);
    md.push_str("\n\n## Summary\n\n");
    md.push_str(&draft.summary);
    md.push_str("\n\n## Claims (draft)\n\n");
    for c in &draft.claims {
        md.push_str(&format!("{}. {}\n\n", c.number, c.render(draft.jurisdiction)));
    }
    md.push_str("## Prior-Art Position (preliminary)\n\n");
    md.push_str(&format!(
        "- Novelty delta (lexical): {:.3}\n",
        report.prior_art.novelty_delta
    ));
    if let Some(sd) = report.prior_art.semantic_novelty_delta {
        md.push_str(&format!(
            "- Novelty delta (semantic): {:.3}\n",
            sd
        ));
    }
    md.push_str(&format!(
        "- FTO risk (preliminary, not legal clearance): {:?}\n",
        report.prior_art.fto_risk
    ));
    if !report.prior_art.top_matches.is_empty() {
        md.push_str("\nTop matches requiring attorney review:\n\n");
        for m in report.prior_art.top_matches.iter().take(5) {
            md.push_str(&format!(
                "- **{}** — {} (overlap {:.0}%)\n",
                m.entry_title,
                m.entry_id,
                m.overlap * 100.0
            ));
        }
    }
    md.push_str("\n## Honesty Notes for Attorney Review\n\n");
    md.push_str(
        "- Novelty/FTO figures are heuristic scores, not legal determinations.\n\
         - The Merkle seal + optional RFC 3161 token evidence existence at a \
         point in time; they are NOT a patent filing and confer no priority.\n\
         - Trade-secret-classified units were excluded from claims by design.\n\
         - Verify every quantitative statement against measured data before filing.\n",
    );
    md
}

/// Determine the cluster slug for the document name (dominant cluster key).
pub fn cluster_slug(report: &PipelineReport) -> String {
    report
        .clusters
        .first()
        .map(|c| slugify(&c.key))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "scan".to_string())
}

/// Write the registration doc into `<workspace>/docs/` next to the repo.
/// Returns the path written.
pub fn write_document(
    report: &PipelineReport,
    base_dir: &Path,
    focus: &str,
) -> Result<PathBuf> {
    let docs_dir = workspace_docs_dir(base_dir);
    std::fs::create_dir_all(&docs_dir)
        .with_context(|| format!("creating {}", docs_dir.display()))?;
    let date = Utc::now().format("%Y-%m-%d");
    // A focused scan names the invention explicitly — prefer it over the
    // auto-detected dominant cluster for the document slug.
    let slug = if focus.trim().is_empty() {
        cluster_slug(report)
    } else {
        slugify(focus)
    };
    let path = docs_dir.join(format!(
        "IP_REGISTRATION_{}_{}.md",
        slug.to_uppercase(),
        date
    ));
    let body = build_document(report, focus);
    std::fs::write(&path, body)
        .with_context(|| format!("writing {}", path.display()))?;
    Ok(path)
}

/// Record the scan into the shared learning battery (domain `patent:scan`).
/// Best-effort: failures are logged, never fatal.
pub fn record_battery(report: &PipelineReport, focus: &str) {
    use rust_shared_modules::learning::battery::{BatteryEntry, BatteryRecorder};
    let query = format!(
        "patent-forge scan {} focus={}",
        report.repo_root,
        if focus.is_empty() { "(all)" } else { focus }
    );
    let output = serde_json::json!({
        "title": report.draft.title,
        "merkle_root": report.seal.merkle_root,
        "novelty_delta": report.prior_art.novelty_delta,
        "semantic_novelty_delta": report.prior_art.semantic_novelty_delta,
        "fto_risk": format!("{:?}", report.prior_art.fto_risk),
        "claims": report.draft.claims.len(),
        "cluster": report.clusters.first().map(|c| c.key.clone()),
    });
    let mut entry = BatteryEntry::new("patent_scans", "patent:scan", &query, output);
    entry.confidence = 0.6;
    entry.source = "agent:patent-forge".to_string();
    entry.dedup_key = Some(format!("{}:{}", report.seal.merkle_root, date_of(report)));
    entry.metadata = serde_json::json!({
        "type": "patent_scan",
        "files": report.files_ingested,
        "invariants": report.invariants_extracted,
    });
    match BatteryRecorder::new().record(&entry) {
        Ok(outcome) => eprintln!(
            "[patent-forge] battery: recorded (dedup={})",
            outcome.deduplicated
        ),
        Err(e) => eprintln!("[patent-forge] battery record skipped: {e}"),
    }
}

fn date_of(report: &PipelineReport) -> String {
    report.generated_at.format("%Y-%m-%d").to_string()
}

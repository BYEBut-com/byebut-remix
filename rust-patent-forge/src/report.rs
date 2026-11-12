//! End-to-end pipeline orchestration and report generation.

use crate::claims::{Jurisdiction, PatentDraft};
use crate::extractor::invariants::Invariant;
use crate::extractor::extract_repo;
use crate::ingest::{ingest_repo, IngestedFile};
use crate::prior_art::corpus;
use crate::prior_art::novelty;
use crate::prior_art::{PriorArtEntry, PriorArtReport};
use crate::vault::{self, SealRecord};
use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::path::Path;

/// Full result of a `scan` run.
#[derive(Debug, Serialize)]
pub struct PipelineReport {
    pub repo_root: String,
    pub generated_at: DateTime<Utc>,
    pub files_ingested: usize,
    pub invariants_extracted: usize,
    pub patent_public_units: usize,
    pub trade_secret_units: usize,
    pub seal: SealRecord,
    pub prior_art: PriorArtReport,
    pub draft: PatentDraft,
}

/// Run the complete pipeline: ingest → extract → prior art → claims → seal.
///
/// Writes `patent-report.md`, `patent-report.json` and `patent-draft.md`
/// into `out_dir` (default: `<root>/.patent-forge/`).
pub fn run_scan(
    root: &Path,
    out_dir: Option<&Path>,
    jurisdiction: Jurisdiction,
    tsa_url: Option<&str>,
    corpus_override: Option<&Path>,
) -> Result<PipelineReport> {
    let root = root.canonicalize().context("canonicalizing repo root")?;
    // When scanning a single file, artifacts/ledger live next to it.
    let base_dir = if root.is_file() {
        root.parent().unwrap_or(&root).to_path_buf()
    } else {
        root.clone()
    };
    let out_dir = out_dir
        .map(Path::to_path_buf)
        .unwrap_or_else(|| base_dir.join(".patent-forge"));
    std::fs::create_dir_all(&out_dir)
        .with_context(|| format!("creating {}", out_dir.display()))?;

    // 1+4 groundwork: sovereign ingest + cryptographic seal of exact state.
    let t0 = std::time::Instant::now();
    let files: Vec<IngestedFile> = ingest_repo(&root)?;
    eprintln!("[patent-forge] ingest: {:?} ({} files)", t0.elapsed(), files.len());
    if files.is_empty() {
        anyhow::bail!("no ingestable source files found under {}", root.display());
    }
    let seal = vault::seal_repo(&files, &base_dir, &base_dir, tsa_url)?;

    // Núcleo 1: invariant extraction.
    let t1 = std::time::Instant::now();
    let invariants: Vec<Invariant> = extract_repo(&files);
    eprintln!("[patent-forge] extract: {:?} ({} invariants)", t1.elapsed(), invariants.len());

    // Núcleo 2: prior-art differential.
    let corpus_entries: Vec<PriorArtEntry> = match corpus_override {
        Some(p) => corpus::load_from_path(p)?,
        None => corpus::load_seed()?,
    };
    let corpus_docs: Vec<String> = corpus_entries
        .iter()
        .map(|e| format!("{} {} {}", e.title, e.keywords.join(" "), e.abstract_text))
        .collect();
    let embedder = crate::prior_art::embeddings::Embedder::detect(&corpus_docs);
    let t2 = std::time::Instant::now();
    let prior = match &embedder {
        Some(e) => novelty::analyze_semantic(&invariants, &corpus_entries, e),
        None => novelty::analyze(&invariants, &corpus_entries),
    };
    eprintln!(
        "[patent-forge] prior_art: {:?} (semantic: {:?})",
        t2.elapsed(),
        prior.semantic_novelty_delta
    );

    // Núcleo 3: claim synthesis (Layer-1 only).
    let (draft, _secret_n) = crate::claims::synthesis::synthesize_full(
        &invariants,
        &prior,
        jurisdiction,
    );

    eprintln!("[patent-forge] claims: {:?}", t2.elapsed());
    let patent_public = invariants
        .iter()
        .filter(|i| i.layer == crate::extractor::invariants::DisclosureLayer::PatentPublic)
        .count();
    let report = PipelineReport {
        repo_root: root.display().to_string(),
        generated_at: Utc::now(),
        files_ingested: files.len(),
        invariants_extracted: invariants.len(),
        patent_public_units: patent_public,
        trade_secret_units: invariants.len() - patent_public,
        seal,
        prior_art: prior,
        draft,
    };

    // Persist artifacts.
    let md = render_markdown(&report);
    std::fs::write(out_dir.join("patent-report.md"), &md)
        .context("writing patent-report.md")?;
    std::fs::write(out_dir.join("patent-draft.md"), report.draft.to_markdown())
        .context("writing patent-draft.md")?;
    std::fs::write(
        out_dir.join("patent-report.json"),
        serde_json::to_string_pretty(&report)?,
    )
    .context("writing patent-report.json")?;

    Ok(report)
}

fn render_markdown(r: &PipelineReport) -> String {
    let mut md = String::new();
    md.push_str("# Patent Forge — Scan Report\n\n");
    md.push_str(&format!("- **Repo**: `{}`\n", r.repo_root));
    md.push_str(&format!("- **Generated**: {}\n", r.generated_at.to_rfc3339()));
    md.push_str(&format!("- **Files ingested**: {}\n", r.files_ingested));
    md.push_str(&format!(
        "- **Invariants extracted**: {} ({} patent-public, {} trade-secret)\n",
        r.invariants_extracted, r.patent_public_units, r.trade_secret_units
    ));
    md.push_str("\n## Cryptographic Seal\n\n");
    md.push_str(&format!("- **Merkle root (SHA-256)**: `{}`\n", r.seal.merkle_root));
    md.push_str(&format!("- **Sealed at**: {}\n", r.seal.timestamp.to_rfc3339()));
    md.push_str(&format!("- **Files covered**: {} ({} bytes)\n", r.seal.file_count, r.seal.total_bytes));
    if let Some(token) = &r.seal.tsa_token {
        md.push_str(&format!("- **RFC 3161 token**: `{}` ({} bytes)\n", &token[..16.min(token.len())], token.len() / 2));
    }
    md.push_str("\n## Prior Art Analysis\n\n");
    md.push_str(&format!("- **Novelty delta (lexical)**: {:.3}\n", r.prior_art.novelty_delta));
    if let Some(sd) = r.prior_art.semantic_novelty_delta {
        md.push_str(&format!(
            "- **Novelty delta (semantic, {}): {:.3}\n",
            r.prior_art.embedder_used.as_deref().unwrap_or("?"),
            sd
        ));
    }
    md.push_str(&format!("- **FTO risk (preliminary)**: {:?}\n", r.prior_art.fto_risk));
    md.push_str(&format!("- **CPC codes**: {}\n", r.prior_art.cpc_codes.join(", ")));
    md.push_str(&format!("- **Top prior-art matches**: {}\n", r.prior_art.top_matches.len()));
    for m in r.prior_art.top_matches.iter().take(5) {
        md.push_str(&format!("  - `{}` overlap {:.2} — {}\n", m.entry_id, m.overlap, m.entry_title));
    }
    md.push_str("\n## Patent Draft\n\n");
    md.push_str(&format!("- **Title**: {}\n", r.draft.title));
    md.push_str(&format!("- **Claims**: {}\n", r.draft.claims.len()));
    md.push_str(&format!(
        "- **Enablement (PHOSITA)**: {}\n",
        if r.draft.enablement.sufficient { "SUFFICIENT" } else { "INSUFFICIENT" }
    ));
    md.push_str(&format!(
        "- **Trade-secret units excluded**: {}\n",
        r.draft.trade_secret_excluded
    ));
    md.push_str("\nSee `patent-draft.md` for the full specification draft.\n");
    md
}

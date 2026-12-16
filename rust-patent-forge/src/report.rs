//! End-to-end pipeline orchestration and report generation.

use crate::claims::invention;
use crate::claims::{Jurisdiction, PatentDraft};
use crate::extractor::extract_repo;
use crate::extractor::invariants::{DisclosureLayer, Invariant};
use crate::ingest::{ingest_repo, IngestedFile};
use crate::prior_art::corpus;
use crate::prior_art::novelty;
use crate::prior_art::{PriorArtEntry, PriorArtReport};
use crate::vault::{self, SealRecord};
use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use serde::Serialize;
use sha2::Digest;
use std::path::{Path, PathBuf};

/// Per-module-cluster novelty summary (Phase 2 metrics).
#[derive(Debug, Serialize)]
pub struct ClusterReport {
    /// Module directory key (e.g. `src/subagents`).
    pub key: String,
    /// Number of patent-public invariants in the cluster.
    pub units: usize,
    /// Mean per-unit novelty score within the cluster.
    pub mean_novelty: f32,
    /// Cluster-level novelty delta vs the prior-art corpus (lexical).
    pub novelty_delta: f32,
    /// Most novel unit name in the cluster (representative anchor).
    pub top_unit: String,
}

/// Options controlling the scan pipeline (Phase 1–3 features).
#[derive(Debug, Clone, Default)]
pub struct ScanOptions {
    /// Restrict the invention surface to files containing this substring.
    pub focus: String,
    /// Polish abstract/summary via a local Ollama model (no egress).
    pub llm: bool,
    /// Write `docs/IP_REGISTRATION_<CLUSTER>_<date>.md`.
    pub registration_doc: bool,
    /// Record the scan into the shared learning battery (`patent:scan`).
    pub battery: bool,
    /// Expand the prior-art corpus with live Google Patents queries
    /// derived from the repo's top keywords (opt-in, rate-limited).
    pub expand_corpus: bool,
    /// Air-gap mode: no ambient egress (no Ollama probe, no corpus
    /// expansion, hashing embedder). Equivalent to
    /// `PATENT_FORGE_OFFLINE=1`.
    pub offline: bool,
    /// Base dir for the append-only seal ledger
    /// (`<dir>/.patent-forge/ledger.jsonl`). Default: the scanned repo
    /// root (writes inside the target repo). Set this when scanning a
    /// foreign repo whose tree must stay pristine — the seal record then
    /// lands in the caller's storage instead.
    pub ledger_dir: Option<PathBuf>,
}

/// Chain-of-custody manifest tying the analysis outputs to the exact repo
/// state, corpus and tool version — the audit anchor for clients.
#[derive(Debug, Serialize)]
pub struct AnalysisManifest {
    /// Merkle root sealing the scanned repository state.
    pub repo_merkle_root: String,
    /// SHA-256 over the sorted prior-art corpus used (id|title per entry).
    pub corpus_sha256: String,
    /// Number of prior-art entries compared against.
    pub corpus_entries: usize,
    /// Patent Forge crate version that produced the report.
    pub forge_version: String,
    /// Whether ambient egress was disabled during the scan.
    pub offline_mode: bool,
}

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
    /// Module clusters ranked by cohesive novelty (dominant first).
    #[serde(default)]
    pub clusters: Vec<ClusterReport>,
    /// Chain-of-custody manifest (repo seal + corpus hash + version).
    pub analysis_manifest: AnalysisManifest,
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
    opts: &ScanOptions,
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
    std::fs::create_dir_all(&out_dir).with_context(|| format!("creating {}", out_dir.display()))?;
    crate::egress::init_log_dir(&out_dir);
    let offline = opts.offline || crate::egress::offline();

    // 1+4 groundwork: sovereign ingest + cryptographic seal of exact state.
    let t0 = std::time::Instant::now();
    let files: Vec<IngestedFile> = ingest_repo(&root)?;
    eprintln!(
        "[patent-forge] ingest: {:?} ({} files)",
        t0.elapsed(),
        files.len()
    );
    if files.is_empty() {
        anyhow::bail!("no ingestable source files found under {}", root.display());
    }
    let ledger_base = opts
        .ledger_dir
        .clone()
        .unwrap_or_else(|| base_dir.clone());
    let seal = vault::seal_repo(&files, &base_dir, &ledger_base, tsa_url)?;

    // Núcleo 1: invariant extraction.
    let t1 = std::time::Instant::now();
    let invariants: Vec<Invariant> = extract_repo(&files);
    eprintln!(
        "[patent-forge] extract: {:?} ({} invariants)",
        t1.elapsed(),
        invariants.len()
    );

    // Núcleo 2: prior-art differential.
    let mut corpus_entries: Vec<PriorArtEntry> = match corpus_override {
        Some(p) => corpus::load_from_path(p)?,
        None => corpus::load_seed()?,
    };

    // Optional corpus expansion: query live Google Patents with the repo's
    // top technical keywords so domain-specific prior art enters the corpus.
    // Disabled in offline mode — derived keywords would leave the machine.
    if opts.expand_corpus && offline {
        eprintln!("[patent-forge] expand-corpus skipped: offline mode");
    }
    if opts.expand_corpus && !offline {
        let public: Vec<&Invariant> = invariants
            .iter()
            .filter(|i| i.layer == DisclosureLayer::PatentPublic)
            .collect();
        let queries = top_corpus_queries(&public, 3);
        if !queries.is_empty() {
            eprintln!("[patent-forge] expand-corpus: queries {queries:?}");
            if let Ok(client) = crate::prior_art::fetch::client() {
                for q in &queries {
                    match crate::prior_art::fetch::search(&client, q, None) {
                        Ok(found) => {
                            eprintln!("[patent-forge]   '{q}' → {} patents", found.len());
                            corpus_entries.extend(found);
                        }
                        Err(e) => eprintln!("[patent-forge]   '{q}' fetch failed: {e}"),
                    }
                    std::thread::sleep(std::time::Duration::from_secs(4));
                }
                corpus_entries.sort_by(|a, b| a.id.cmp(&b.id));
                corpus_entries.dedup_by(|a, b| a.id == b.id);
            }
        }
    }
    let corpus_docs: Vec<String> = corpus_entries
        .iter()
        .map(|e| format!("{} {} {}", e.title, e.keywords.join(" "), e.abstract_text))
        .collect();
    let embedder = crate::prior_art::embeddings::Embedder::detect(&corpus_docs, offline);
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

    // Module clustering (Phase 2): rank clusters and compute a per-cluster
    // lexical novelty delta so scores discriminate between modules instead
    // of saturating at file level.
    let public_invs: Vec<Invariant> = invariants
        .iter()
        .filter(|i| i.layer == DisclosureLayer::PatentPublic)
        .filter(|i| opts.focus.is_empty() || invention::focus_match(&i.file, opts.focus.trim()))
        .cloned()
        .collect();
    let clusters = compute_cluster_reports(&public_invs, &corpus_entries);

    // Núcleo 3: claim synthesis (Layer-1 only, invention-aware).
    let (mut draft, _secret_n) = crate::claims::synthesis::synthesize_full(
        &invariants,
        &prior,
        jurisdiction,
        opts.focus.trim(),
    );

    // Optional local-LLM polish of front matter (no source egress). Skipped
    // in offline mode — the endpoint could be remote.
    if opts.llm && !offline {
        let (url, model) = crate::claims::llm::config();
        if let Ok(client) = crate::claims::llm::client() {
            let kws: Vec<String> = public_invs
                .iter()
                .flat_map(|i| i.keywords.iter().take(4).cloned())
                .collect::<std::collections::BTreeSet<_>>()
                .into_iter()
                .take(8)
                .collect();
            let theme = clusters
                .first()
                .map(|c| c.key.clone())
                .unwrap_or_else(|| "the scanned invention".to_string());
            let (abs, sum) = crate::claims::llm::polish_front_matter(
                &client,
                &url,
                &model,
                &theme,
                &kws,
                &draft.abstract_text,
                &draft.summary,
            );
            draft.abstract_text = abs;
            draft.summary = sum;
            eprintln!("[patent-forge] llm polish via {model} @ {url}");
        }
    }

    eprintln!("[patent-forge] claims: {:?}", t2.elapsed());
    let patent_public = invariants
        .iter()
        .filter(|i| i.layer == crate::extractor::invariants::DisclosureLayer::PatentPublic)
        .count();

    // Chain-of-custody manifest: binds outputs to repo seal + corpus + version.
    let mut corpus_lines: Vec<String> = corpus_entries
        .iter()
        .map(|e| format!("{}|{}", e.id, e.title))
        .collect();
    corpus_lines.sort();
    let corpus_sha256 = hex::encode(sha2::Sha256::digest(corpus_lines.join("\n").as_bytes()));
    let manifest = AnalysisManifest {
        repo_merkle_root: seal.merkle_root.clone(),
        corpus_sha256,
        corpus_entries: corpus_entries.len(),
        forge_version: env!("CARGO_PKG_VERSION").to_string(),
        offline_mode: offline,
    };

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
        clusters,
        analysis_manifest: manifest,
    };

    // Persist artifacts.
    let md = render_markdown(&report);
    std::fs::write(out_dir.join("patent-report.md"), &md).context("writing patent-report.md")?;
    std::fs::write(out_dir.join("patent-draft.md"), report.draft.to_markdown())
        .context("writing patent-draft.md")?;
    std::fs::write(
        out_dir.join("patent-report.json"),
        serde_json::to_string_pretty(&report)?,
    )
    .context("writing patent-report.json")?;

    // Phase 3: optional IP-registration document in docs/.
    if opts.registration_doc {
        match crate::registration::write_document(&report, &base_dir, opts.focus.trim()) {
            Ok(p) => eprintln!("[patent-forge] registration doc: {}", p.display()),
            Err(e) => eprintln!("[patent-forge] registration doc skipped: {e}"),
        }
    }
    if opts.battery {
        crate::registration::record_battery(&report, opts.focus.trim());
    }

    Ok(report)
}

/// Top technical keywords for corpus expansion queries.
fn top_corpus_queries(invariants: &[&Invariant], n: usize) -> Vec<String> {
    let mut scored: std::collections::BTreeMap<String, usize> = Default::default();
    for inv in invariants {
        for kw in &inv.keywords {
            if kw.len() >= 6 && !kw.chars().any(|c| c.is_ascii_digit()) {
                *scored.entry(kw.clone()).or_default() += 1;
            }
        }
    }
    let mut v: Vec<(String, usize)> = scored.into_iter().collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    v.truncate(n);
    v.into_iter().map(|(k, _)| k).collect()
}

/// Compute per-cluster novelty reports (lexical delta per module).
fn compute_cluster_reports(
    invariants: &[Invariant],
    corpus: &[PriorArtEntry],
) -> Vec<ClusterReport> {
    let clusters = invention::cluster_invariants(invariants);
    clusters
        .iter()
        .take(8)
        .map(|c| {
            let subset: Vec<Invariant> = c.members.iter().map(|&i| invariants[i].clone()).collect();
            let sub_prior = novelty::analyze(&subset, corpus);
            let top_unit = subset
                .iter()
                .max_by(|a, b| {
                    a.novelty_score
                        .partial_cmp(&b.novelty_score)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
                .map(|i| i.name.clone())
                .unwrap_or_default();
            ClusterReport {
                key: c.key.clone(),
                units: subset.len(),
                mean_novelty: c.mean_novelty,
                novelty_delta: sub_prior.novelty_delta,
                top_unit,
            }
        })
        .collect()
}

fn render_markdown(r: &PipelineReport) -> String {
    let mut md = String::new();
    md.push_str("# Patent Forge — Scan Report\n\n");
    md.push_str(&format!("- **Repo**: `{}`\n", r.repo_root));
    md.push_str(&format!(
        "- **Generated**: {}\n",
        r.generated_at.to_rfc3339()
    ));
    md.push_str(&format!("- **Files ingested**: {}\n", r.files_ingested));
    md.push_str(&format!(
        "- **Invariants extracted**: {} ({} patent-public, {} trade-secret)\n",
        r.invariants_extracted, r.patent_public_units, r.trade_secret_units
    ));
    md.push_str("\n## Cryptographic Seal\n\n");
    md.push_str(&format!(
        "- **Merkle root (SHA-256)**: `{}`\n",
        r.seal.merkle_root
    ));
    md.push_str(&format!(
        "- **Sealed at**: {}\n",
        r.seal.timestamp.to_rfc3339()
    ));
    md.push_str(&format!(
        "- **Files covered**: {} ({} bytes)\n",
        r.seal.file_count, r.seal.total_bytes
    ));
    if let Some(token) = &r.seal.tsa_token {
        md.push_str(&format!(
            "- **RFC 3161 token**: `{}` ({} bytes)\n",
            &token[..16.min(token.len())],
            token.len() / 2
        ));
    }
    md.push_str("\n## Prior Art Analysis\n\n");
    md.push_str(&format!(
        "- **Novelty delta (lexical)**: {:.3}\n",
        r.prior_art.novelty_delta
    ));
    if let Some(sd) = r.prior_art.semantic_novelty_delta {
        md.push_str(&format!(
            "- **Novelty delta (semantic, {}): {:.3}\n",
            r.prior_art.embedder_used.as_deref().unwrap_or("?"),
            sd
        ));
    }
    md.push_str(&format!(
        "- **FTO risk (preliminary)**: {:?}\n",
        r.prior_art.fto_risk
    ));
    md.push_str(&format!(
        "- **CPC codes**: {}\n",
        r.prior_art.cpc_codes.join(", ")
    ));
    md.push_str(&format!(
        "- **Top prior-art matches**: {}\n",
        r.prior_art.top_matches.len()
    ));
    for m in r.prior_art.top_matches.iter().take(5) {
        md.push_str(&format!(
            "  - `{}` overlap {:.2} — {}\n",
            m.entry_id, m.overlap, m.entry_title
        ));
    }
    if !r.clusters.is_empty() {
        md.push_str("\n## Module Clusters (novelty por módulo)\n\n");
        md.push_str("| Cluster | Units | Mean novelty | Novelty delta | Top unit |\n");
        md.push_str("|---|---|---|---|---|\n");
        for c in &r.clusters {
            md.push_str(&format!(
                "| `{}` | {} | {:.3} | {:.3} | `{}` |\n",
                c.key, c.units, c.mean_novelty, c.novelty_delta, c.top_unit
            ));
        }
    }
    md.push_str("\n## Patent Draft\n\n");
    md.push_str(&format!("- **Title**: {}\n", r.draft.title));
    md.push_str(&format!("- **Claims**: {}\n", r.draft.claims.len()));
    md.push_str(&format!(
        "- **Enablement (PHOSITA)**: {}\n",
        if r.draft.enablement.sufficient {
            "SUFFICIENT"
        } else {
            "INSUFFICIENT"
        }
    ));
    md.push_str(&format!(
        "- **Trade-secret units excluded**: {}\n",
        r.draft.trade_secret_excluded
    ));
    md.push_str("\nSee `patent-draft.md` for the full specification draft.\n");
    md
}

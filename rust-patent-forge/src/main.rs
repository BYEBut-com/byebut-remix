//! Patent Forge CLI — local-first patent documentation pipeline.
//!
//! Usage:
//!   patent-forge scan <path>   Full pipeline → .patent-forge/{report,draft}
//!   patent-forge vault <path>  Cryptographic seal only (merkle + ledger [+ TSA])
//!   patent-forge claims <path> Claim synthesis only
//!   patent-forge ledger [path] List seals recorded in the ledger

use anyhow::Result;
use clap::{Parser, Subcommand, ValueEnum};
use patent_forge::claims::Jurisdiction;
use patent_forge::ingest::ingest_repo;
use patent_forge::report::run_scan;
use patent_forge::vault;
use std::path::PathBuf;

#[derive(Parser)]
#[command(
    name = "patent-forge",
    version,
    about = "Autonomous IP & Patent Forge — local-first"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Run the full pipeline: ingest → extract → prior art → claims → seal.
    Scan {
        /// Repository root to analyze.
        path: PathBuf,
        /// Output directory (default: <path>/.patent-forge).
        #[arg(long)]
        out: Option<PathBuf>,
        /// Target jurisdiction for claim formatting.
        #[arg(long, value_enum, default_value_t = JurArg::Uspto)]
        jurisdiction: JurArg,
        /// Optional RFC 3161 TSA URL (e.g. https://freetsa.org/tsr).
        #[arg(long)]
        tsa_url: Option<String>,
        /// Optional custom prior-art corpus JSON (default: embedded seed).
        #[arg(long)]
        corpus: Option<PathBuf>,
        /// Restrict the invention to files whose path contains this substring
        /// (e.g. `subagents/repair` or `src/vault`).
        #[arg(long)]
        focus: Option<String>,
        /// Polish abstract/summary with a local Ollama model
        /// (PATENT_FORGE_OLLAMA_URL / PATENT_FORGE_LLM_MODEL). No egress.
        #[arg(long)]
        llm: bool,
        /// Write docs/IP_REGISTRATION_<CLUSTER>_<date>.md (attorney-review draft).
        #[arg(long)]
        registration_doc: bool,
        /// Record the scan into the shared learning battery (domain patent:scan).
        #[arg(long)]
        battery: bool,
        /// Expand prior-art corpus via live Google Patents queries from top
        /// repo keywords (opt-in; slow, rate-limited).
        #[arg(long)]
        expand_corpus: bool,
        /// Air-gap mode: no ambient egress — hashing embedder, no Ollama
        /// probe, no corpus expansion, no LLM polish. Same as
        /// PATENT_FORGE_OFFLINE=1. Explicit flags (--tsa-url, --corpus)
        /// still work and are recorded in egress-log.jsonl.
        #[arg(long)]
        offline: bool,
        /// Base dir for the seal ledger (default: scanned repo root —
        /// writes `<repo>/.patent-forge/ledger.jsonl` inside the target).
        /// Point this elsewhere when the scanned repo must stay pristine.
        #[arg(long)]
        ledger_dir: Option<PathBuf>,
    },
    /// Compute the cryptographic seal only (merkle root + ledger [+ TSA]).
    Vault {
        path: PathBuf,
        #[arg(long)]
        tsa_url: Option<String>,
    },
    /// Synthesize patent claims only (no sealing).
    Claims {
        path: PathBuf,
        #[arg(long, value_enum, default_value_t = JurArg::Uspto)]
        jurisdiction: JurArg,
        /// Write the draft Markdown to this file (default: stdout).
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// List cryptographic seals recorded in the ledger.
    Ledger {
        /// Directory containing .patent-forge/ledger.jsonl (default: cwd).
        path: Option<PathBuf>,
    },
    /// Fetch real prior-art entries from Google Patents (USPTO/EPO/WIPO
    /// indexed) into a corpus JSON file usable with `scan --corpus`.
    CorpusFetch {
        /// Search query (repeatable for multiple queries).
        #[arg(long, required = true)]
        query: Vec<String>,
        /// Output corpus JSON file.
        #[arg(long)]
        out: PathBuf,
        /// Merge with entries already present in --out (dedup by id).
        #[arg(long)]
        merge: bool,
        /// Deep paging: also query 3 historical slices per query
        /// (~30 patents/query instead of ~10). Google provider only.
        #[arg(long)]
        deep: bool,
        /// Data source(s), comma-separated: `google` (default, public XHR),
        /// `epo` (official OPS API — needs PATENT_FORGE_EPO_KEY/SECRET),
        /// `s2` (Semantic Scholar, free), `arxiv` (free).
        /// e.g. `--provider google,s2,arxiv`
        #[arg(long, default_value = "google")]
        provider: String,
    },
    /// Start the HTTP API server (POST /api/v1/scan, GET /api/v1/report).
    Serve {
        #[arg(long, default_value = "127.0.0.1")]
        host: String,
        #[arg(long, default_value_t = 8095)]
        port: u16,
    },
    /// Code IP Sentinel: compare a protected codebase against a suspect one.
    Forensic {
        /// Protected (reference) codebase.
        protected: PathBuf,
        /// Suspect codebase to compare against.
        suspect: PathBuf,
        /// Write the forensic report Markdown to this file (default: stdout).
        #[arg(long)]
        out: Option<PathBuf>,
    },
}

#[derive(Clone, Copy, ValueEnum)]
enum JurArg {
    Uspto,
    Epo,
    Inpi,
    Pct,
}

impl From<JurArg> for Jurisdiction {
    fn from(j: JurArg) -> Self {
        match j {
            JurArg::Uspto => Jurisdiction::Uspto,
            JurArg::Epo => Jurisdiction::Epo,
            JurArg::Inpi => Jurisdiction::Inpi,
            JurArg::Pct => Jurisdiction::Pct,
        }
    }
}

fn main() -> Result<()> {
    tracing_subscriber::fmt::init();
    let cli = Cli::parse();

    match cli.command {
        Commands::Scan {
            path,
            out,
            jurisdiction,
            tsa_url,
            corpus,
            focus,
            llm,
            registration_doc,
            battery,
            expand_corpus,
            offline,
            ledger_dir,
        } => {
            let opts = patent_forge::report::ScanOptions {
                focus: focus.unwrap_or_default(),
                llm,
                registration_doc,
                battery,
                expand_corpus,
                offline,
                ledger_dir,
            };
            let report = run_scan(
                &path,
                out.as_deref(),
                jurisdiction.into(),
                tsa_url.as_deref(),
                corpus.as_deref(),
                &opts,
            )?;
            println!(
                "Patent Forge scan complete: {} files, {} invariants, novelty delta {:.3}",
                report.files_ingested, report.invariants_extracted, report.prior_art.novelty_delta
            );
            println!("Merkle root: {}", report.seal.merkle_root);
            let artifact_dir = if path.is_file() {
                path.parent().unwrap_or(&path).join(".patent-forge")
            } else {
                path.join(".patent-forge")
            };
            println!("Artifacts: {}", artifact_dir.display());
        }
        Commands::Vault { path, tsa_url } => {
            let files = ingest_repo(&path)?;
            let root = path.canonicalize()?;
            patent_forge::egress::init_log_dir(&root.join(".patent-forge"));
            let record = vault::seal_repo(&files, &root, &root, tsa_url.as_deref())?;
            println!(
                "Sealed {} files ({} bytes)",
                record.file_count, record.total_bytes
            );
            println!("Merkle root: {}", record.merkle_root);
            println!("Ledger: {}", vault::ledger::ledger_path(&root).display());
        }
        Commands::Claims {
            path,
            jurisdiction,
            out,
        } => {
            let files = ingest_repo(&path)?;
            let invariants = patent_forge::extractor::extract_repo(&files);
            let corpus = patent_forge::prior_art::corpus::load_seed()?;
            let prior = patent_forge::prior_art::novelty::analyze(&invariants, &corpus);
            let (draft, _) = patent_forge::claims::synthesis::synthesize_full(
                &invariants,
                &prior,
                jurisdiction.into(),
                "",
            );
            let md = draft.to_markdown();
            if let Some(out) = out {
                std::fs::write(&out, &md)?;
                println!("Draft written to {}", out.display());
            } else {
                println!("{md}");
            }
        }
        Commands::CorpusFetch {
            query,
            out,
            merge,
            deep,
            provider,
        } => {
            // Egress ledger next to the corpus output — every provider call
            // is recorded with destination + payload hash.
            patent_forge::egress::init_log_dir(
                out.parent().unwrap_or_else(|| std::path::Path::new(".")),
            );
            let client = patent_forge::prior_art::fetch::client()?;
            let mut entries = Vec::new();
            let providers: Vec<&str> = provider.split(',').map(str::trim).collect();

            for prov in &providers {
                if *prov == "epo" {
                    let key = std::env::var("PATENT_FORGE_EPO_KEY").map_err(|_| {
                        anyhow::anyhow!(
                            "EPO provider needs PATENT_FORGE_EPO_KEY and \
                         PATENT_FORGE_EPO_SECRET (free registration at \
                         developers.epo.org)"
                        )
                    })?;
                    let secret = std::env::var("PATENT_FORGE_EPO_SECRET")
                        .map_err(|_| anyhow::anyhow!("PATENT_FORGE_EPO_SECRET not set"))?;
                    let token =
                        patent_forge::prior_art::fetch::epo_access_token(&client, &key, &secret)?;
                    for q in &query {
                        // OPS CQL: bare terms search title/abstract; users can
                        // pass fielded queries like `ti="machine learning"`.
                        let cql = if q.contains('=') {
                            q.clone()
                        } else {
                            format!("ti=\"{}\"", q.replace('"', ""))
                        };
                        let found = patent_forge::prior_art::fetch::search_epo(
                            &client, &token, &cql, "1-25",
                        )?;
                        println!("EPO '{cql}' → {} patents", found.len());
                        entries.extend(found);
                        std::thread::sleep(std::time::Duration::from_millis(1200));
                    }
                } else if *prov == "s2" || *prov == "semantic-scholar" {
                    for q in &query {
                        match patent_forge::prior_art::fetch::search_semantic_scholar(
                            &client, q, 10,
                        ) {
                            Ok(found) => {
                                println!("S2 '{q}' → {} papers", found.len());
                                entries.extend(found);
                            }
                            Err(e) => eprintln!("S2 '{q}' failed: {e}"),
                        }
                        std::thread::sleep(std::time::Duration::from_secs(2));
                    }
                } else if *prov == "arxiv" {
                    for q in &query {
                        match patent_forge::prior_art::fetch::search_arxiv(&client, q, 10) {
                            Ok(found) => {
                                println!("arXiv '{q}' → {} papers", found.len());
                                entries.extend(found);
                            }
                            Err(e) => eprintln!("arXiv '{q}' failed: {e}"),
                        }
                        std::thread::sleep(std::time::Duration::from_secs(3));
                    }
                } else {
                    // Date cursors for historical slices (newest→oldest).
                    const SLICES: &[Option<&str>] =
                        &[None, Some("20220101"), Some("20150101"), Some("20080101")];
                    let slices: &[Option<&str>] = if deep { SLICES } else { &SLICES[..1] };
                    for q in &query {
                        for slice in slices {
                            let found = patent_forge::prior_art::fetch::search(&client, q, *slice)?;
                            println!(
                                "'{q}'{} → {} patents",
                                slice.map(|d| format!(" <{d}")).unwrap_or_default(),
                                found.len()
                            );
                            entries.extend(found);
                            // Jittered politeness delay (3–7s) — fixed intervals are
                            // a bot signature; Google Patents 503s on bursts.
                            let nanos = std::time::SystemTime::now()
                                .duration_since(std::time::UNIX_EPOCH)
                                .map(|d| d.subsec_nanos())
                                .unwrap_or(0);
                            let delay_ms = 3000 + (nanos % 4000) as u64;
                            std::thread::sleep(std::time::Duration::from_millis(delay_ms));
                        }
                    }
                }
            } // end for prov
            if merge && out.exists() {
                if let Ok(mut existing) = patent_forge::prior_art::corpus::load_from_path(&out) {
                    entries.append(&mut existing);
                }
            }
            entries.sort_by(|a, b| a.id.cmp(&b.id));
            entries.dedup_by(|a, b| a.id == b.id);
            std::fs::write(&out, serde_json::to_string_pretty(&entries)?)?;
            println!("Wrote {} entries to {}", entries.len(), out.display());
        }
        Commands::Serve { host, port } => {
            actix_web::rt::System::new()
                .block_on(async move { patent_forge::serve::serve(&host, port).await })?;
        }
        Commands::Forensic {
            protected,
            suspect,
            out,
        } => {
            let fp_of = |dir: &std::path::Path| -> Result<patent_forge::forensic::Fingerprint> {
                let files = ingest_repo(dir)?;
                let inv = patent_forge::extractor::extract_repo(&files);
                let mut flow = std::collections::BTreeSet::new();
                for f in &files {
                    if f.language == patent_forge::ingest::Language::Other {
                        continue;
                    }
                    if let Ok(content) = f.content() {
                        flow.extend(patent_forge::extractor::flow::file_flow_shingles(&content));
                    }
                }
                Ok(patent_forge::forensic::fingerprint(&inv, flow))
            };
            let fp_a = fp_of(&protected)?;
            let fp_b = fp_of(&suspect)?;
            let report = patent_forge::forensic::compare(&fp_a, &fp_b);
            let md = patent_forge::forensic::to_markdown(&report);
            if let Some(out) = out {
                std::fs::write(&out, &md)?;
                println!("Forensic report written to {}", out.display());
            } else {
                println!("{md}");
            }
        }
        Commands::Ledger { path } => {
            let dir = path.unwrap_or_else(|| PathBuf::from("."));
            let records = vault::ledger::read_all(&dir)?;
            if records.is_empty() {
                println!(
                    "No seals found in {}",
                    vault::ledger::ledger_path(&dir).display()
                );
            }
            for r in records {
                println!(
                    "{}  root={}  files={}  bytes={}  tsa={}",
                    r.timestamp.to_rfc3339(),
                    &r.merkle_root[..16],
                    r.file_count,
                    r.total_bytes,
                    if r.tsa_token.is_some() { "yes" } else { "no" }
                );
            }
        }
    }
    Ok(())
}

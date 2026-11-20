//! Claim synthesis engine: builds a structured patent draft from extracted
//! public-layer invariants and the prior-art report.

use super::invention;
use super::templates;
use super::{Claim, ClaimKind, EnablementReport, Jurisdiction, PatentDraft};
use crate::extractor::invariants::{DisclosureLayer, Invariant};
use crate::prior_art::PriorArtReport;

/// Synthesize a patent draft.
///
/// `public_invariants` must already exclude Layer-2 (trade secret) units;
/// `trade_secret_count` records how many were withheld.
pub fn synthesize(
    public_invariants: &[Invariant],
    trade_secret_count: usize,
    prior: &PriorArtReport,
    jurisdiction: Jurisdiction,
    focus: &str,
) -> PatentDraft {
    // Focus filter: restrict the invention surface to files matching `focus`.
    let scoped: Vec<Invariant> = if focus.trim().is_empty() {
        public_invariants.to_vec()
    } else {
        let f = focus.trim();
        public_invariants
            .iter()
            .filter(|i| invention::focus_match(&i.file, f))
            .cloned()
            .collect()
    };
    let base: &[Invariant] = if scoped.is_empty() {
        public_invariants
    } else {
        &scoped
    };

    // Invention path: any non-Forge repo (or an explicit focus) gets claims
    // about the dominant module cluster, not about the Forge pipeline.
    let use_invention = !invention::is_patent_forge_repo(base) || !focus.trim().is_empty();
    if use_invention {
        // An explicit --focus IS the invention boundary: treat all focused
        // units as one cluster instead of re-splitting by directory.
        let focused_members: Option<(Vec<&Invariant>, String)> = if !focus.trim().is_empty() {
            Some((base.iter().collect(), focus.trim().to_string()))
        } else {
            invention::cluster_invariants(base)
                .first()
                .map(|c| (c.members.iter().map(|&i| &base[i]).collect(), c.key.clone()))
        };
        if let Some((members, cluster_key)) = focused_members {
            let (title, abstract_text, summary) =
                invention::invention_front_matter(&members, &cluster_key, prior);
            let claims = invention::invention_claims(&members, prior, jurisdiction);
            let detailed = invention::invention_description(&members, prior);
            let mut draft = PatentDraft {
                title,
                abstract_text,
                background: templates::boilerplate::BACKGROUND.to_string(),
                summary,
                detailed_description: detailed,
                claims,
                enablement: EnablementReport {
                    sufficient: false,
                    checks: vec![],
                    warnings: vec![],
                },
                cpc_codes: prior.cpc_codes.clone(),
                trade_secret_excluded: trade_secret_count,
                jurisdiction,
            };
            draft.enablement = super::enablement::check(&draft, base);
            return draft;
        }
    }

    let title = build_title(base);
    let abstract_text = build_abstract(base, prior);
    let summary = build_summary(base);
    let detailed = build_description(base, prior);
    let claims = build_claims(prior, base);

    let mut draft = PatentDraft {
        title,
        abstract_text,
        background: templates::boilerplate::BACKGROUND.to_string(),
        summary,
        detailed_description: detailed,
        claims,
        enablement: EnablementReport {
            sufficient: false,
            checks: vec![],
            warnings: vec![],
        },
        cpc_codes: prior.cpc_codes.clone(),
        trade_secret_excluded: trade_secret_count,
        jurisdiction,
    };

    draft.enablement = super::enablement::check(&draft, base);
    draft
}

/// Boilerplate identifier fragments that carry no technical meaning and
/// must not leak into titles/keywords.
const KEYWORD_STOPWORDS: &[&str] = &[
    "get", "set", "new", "use", "create", "update", "delete", "config",
    "data", "value", "values", "item", "items", "list", "test", "tests",
    "mock", "spec", "index", "main", "lib", "mod", "module", "default",
    "type", "types", "util", "utils", "helper", "helpers", "common",
    "core", "base", "impl", "self", "this", "that", "with", "from", "for",
    "and", "the", "a", "an", "of", "to", "in", "on", "by", "is", "are",
    "v2", "api", "id", "ids", "url", "uri", "json", "xml", "html", "css",
];

fn top_keywords(invariants: &[Invariant], n: usize) -> Vec<String> {
    let mut scored: Vec<(String, usize)> = Vec::new();
    for inv in invariants {
        for kw in &inv.keywords {
            if kw.len() < 4 || KEYWORD_STOPWORDS.contains(&kw.as_str()) {
                continue;
            }
            match scored.iter_mut().find(|(k, _)| k == kw) {
                Some((_, c)) => *c += 1,
                None => scored.push((kw.clone(), 1)),
            }
        }
    }
    scored.sort_by(|a, b| b.1.cmp(&a.1));
    scored.truncate(n);
    scored.into_iter().map(|(k, _)| k).collect()
}

fn build_title(invariants: &[Invariant]) -> String {
    let kws = top_keywords(invariants, 3);
    if kws.is_empty() {
        return "System and method for autonomous source-code invention extraction and patent claim synthesis".into();
    }
    format!(
        "System and method for autonomous {} processing with prior-art differentiation and cryptographic claim synthesis",
        kws.join("-")
    )
}

fn build_abstract(invariants: &[Invariant], prior: &PriorArtReport) -> String {
    let n = invariants.len();
    let langs = {
        let mut l: Vec<String> = invariants
            .iter()
            .map(|i| format!("{:?}", i.language).to_lowercase())
            .collect();
        l.sort();
        l.dedup();
        l.join(", ")
    };
    format!(
        "A local-first system and method that ingests a source-code repository \
         ({n} technical units across {langs}) without transmitting source code \
         to remote servers, extracts technical invariants, evaluates \
         non-obviousness against a prior-art corpus (novelty delta {:.2}), \
         classifies the subject matter under CPC/IPC ({}), synthesizes \
         hierarchical patent claims under USPTO/EPO conventions, and seals \
         the resulting artifacts with a SHA-256 merkle-tree timestamp anchor.",
        prior.novelty_delta,
        if prior.cpc_codes.is_empty() {
            "unclassified".to_string()
        } else {
            prior.cpc_codes.join(", ")
        }
    )
}

fn build_summary(invariants: &[Invariant]) -> String {
    let mut kinds: std::collections::BTreeMap<String, usize> = Default::default();
    for inv in invariants {
        *kinds.entry(format!("{:?}", inv.kind)).or_default() += 1;
    }
    let breakdown = kinds
        .iter()
        .map(|(k, c)| format!("{c} {k}"))
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "The disclosed system comprises four cooperating engines: (1) a source \
         code heuristic and invariant extractor that decomposes the repository \
         into {breakdown}; (2) an autonomous prior-art differential engine \
         computing a novelty delta against a local corpus; (3) a claim \
         synthesis and enablement compiler producing jurisdiction-formatted \
         claims; and (4) a cryptographic trade-secret anchor and timestamping \
         vault producing a SHA-256 merkle root bound to the exact repository \
         state."
    )
}

fn build_description(invariants: &[Invariant], prior: &PriorArtReport) -> String {
    let mut md = String::new();
    md.push_str("## Exemplary Embodiments\n\n");

    // Top 10 most novel public units become the description anchors.
    let mut sorted: Vec<&Invariant> = invariants.iter().collect();
    sorted.sort_by(|a, b| b.novelty_score.partial_cmp(&a.novelty_score).unwrap_or(std::cmp::Ordering::Equal));
    for inv in sorted.iter().take(10) {
        md.push_str(&format!(
            "### `{}` ({:?}, novelty {:.2})\n\n`{}`\n\nFile: `{}`\n\n",
            inv.name, inv.kind, inv.novelty_score, inv.signature, inv.file
        ));
    }

    md.push_str("## Algorithmic Pipeline\n\n```\n");
    md.push_str("ingest(repo) -> extract_invariants() -> score_novelty()\n");
    md.push_str("    -> classify_cpc() -> prior_art_delta() -> synthesize_claims()\n");
    md.push_str("    -> enablement_check() -> merkle_seal() -> [optional RFC3161 TSA]\n");
    md.push_str("```\n\n");

    md.push_str("## Sequence of Operations\n\n```mermaid\nsequenceDiagram\n");
    md.push_str("    participant U as Operator\n");
    md.push_str("    participant PF as Patent Forge\n");
    md.push_str("    participant FS as Local Filesystem\n");
    md.push_str("    participant PA as Prior-Art Corpus\n");
    md.push_str("    participant TSA as Timestamp Authority\n\n");
    md.push_str("    U->>PF: patent-forge scan <repo>\n");
    md.push_str("    PF->>FS: ingest source files (no egress)\n");
    md.push_str("    PF->>PF: extract invariants + singularity vectors\n");
    md.push_str("    PF->>PA: novelty delta (lexical + embeddings)\n");
    md.push_str("    PF->>PF: synthesize claims + enablement check\n");
    md.push_str("    PF->>FS: write .patent-forge artifacts\n");
    md.push_str("    PF->>PF: SHA-256 Merkle seal + ledger append\n");
    md.push_str("    opt TSA anchoring (--tsa-url)\n");
    md.push_str("        PF->>TSA: RFC 3161 TimeStampReq\n");
    md.push_str("        TSA-->>PF: TimeStampResp (genTime)\n");
    md.push_str("    end\n");
    md.push_str("```\n\n");

    md.push_str(&format!(
        "Prior-art analysis reports novelty delta {:.2} and {} blocking-risk \
         matches; {} unit(s) flagged as potentially obvious.\n",
        prior.novelty_delta,
        prior.top_matches.len(),
        prior.potentially_obvious.len()
    ));

    if !prior.cpc_codes.is_empty() {
        md.push_str("\n## Field of the Invention\n\n");
        md.push_str(&format!(
            "The subject matter is classified under: {}.\n",
            prior.cpc_codes.join(", ")
        ));
    }

    if !prior.top_matches.is_empty() {
        md.push_str("\n## Distinction Over Prior Art\n\n");
        md.push_str(
            "The claimed combination distinguishes over the closest prior-art \
             references identified by the differential engine:\n\n",
        );
        for m in prior.top_matches.iter().take(5) {
            md.push_str(&format!(
                "- **{}** ({:.0}% overlap) — shared terms: {}\n",
                m.entry_title,
                m.overlap * 100.0,
                if m.shared_keywords.is_empty() {
                    "none".to_string()
                } else {
                    m.shared_keywords.join(", ")
                }
            ));
        }
        md.push_str(
            "\nUnlike the references above, the claimed system operates \
             local-first without source-code egress, scores non-obviousness \
             from structural singularity vectors rather than keyword \
             frequency, and binds the resulting claims to a cryptographic \
             repository-state anchor.\n",
        );
    }
    md
}

fn build_claims(prior: &PriorArtReport, public_invariants: &[Invariant]) -> Vec<Claim> {
    let mut claims = Vec::new();

    // Claim 1 — Independent METHOD claim. Anatomy: preamble + transition
    // ("comprising:") + lettered elements (a)–(h).
    claims.push(Claim {
        number: 1,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: templates::independent_preamble(false).to_string(),
        body: "comprising: \
               (a) ingesting, strictly within a local computing environment \
               and without transmitting source code to a remote server, a \
               source-code repository; \
               (b) extracting, from the ingested repository, a plurality of \
               technical invariants representative of inventive concepts; \
               (c) computing for each invariant a non-obviousness score from \
               a singularity vector comprising cryptographic, concurrency, \
               unsafe-operation, trait-implementation and dependency \
               features; \
               (d) classifying the technical subject matter into Cooperative \
               Patent Classification codes; \
               (e) computing a novelty delta between the extracted \
               invariants and a prior-art corpus using semantic similarity; \
               (f) synthesizing at least one independent patent claim and a \
               plurality of dependent claims therefrom; \
               (g) verifying enablement of the synthesized claims against a \
               Person Having Ordinary Skill In The Art criterion; and \
               (h) sealing the synthesized artifacts by computing a SHA-256 \
               hash tree over the repository state and recording the root \
               hash with a trusted timestamp"
            .to_string(),
    });

    // Claim 2 — Independent SYSTEM claim, lettered components (a)–(f).
    claims.push(Claim {
        number: 2,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: "A system for automated intellectual-property document generation".to_string(),
        body: "comprising: \
               (a) a repository ingestor configured to scan a source-code \
               repository locally; \
               (b) an invariant extractor configured to decompose source code \
               into technical invariants with singularity vectors; \
               (c) a prior-art differential engine configured to compute a \
               novelty delta against a local prior-art corpus using semantic \
               embeddings; \
               (d) a claim synthesis engine configured to generate \
               hierarchical patent claims conforming to USPTO or EPO \
               conventions; \
               (e) an enablement validator; and \
               (f) a cryptographic vault configured to produce a SHA-256 \
               merkle-tree root hash bound to the exact repository state and \
               optionally anchored to an RFC 3161 time-stamp authority"
            .to_string(),
    });

    // Claim 3 — Independent CRM claim (non-transitory computer-readable
    // medium) — the standard third independent claim of a US application.
    claims.push(Claim {
        number: 3,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: "A non-transitory computer-readable medium storing \
                   instructions that, when executed by one or more processors, \
                   cause the one or more processors to perform operations \
                   comprising"
            .to_string(),
        body: "(a) ingesting a source-code repository within a local \
               computing environment; (b) extracting technical invariants \
               therefrom; (c) computing non-obviousness scores and a novelty \
               delta against a prior-art corpus; (d) synthesizing hierarchical \
               patent claims; (e) verifying claim enablement; and (f) sealing \
               the artifacts with a cryptographic hash tree and trusted \
               timestamp"
            .to_string(),
    });

    // Claim 4 — Jepson-style independent claim: narrows to the improvement
    // over a known/general system. Useful fallback position; examiners may
    // treat it cautiously under § 112, which is why it sits after the
    // conventional independents.
    claims.push(Claim {
        number: 4,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: "In a general-purpose computing system for source-code \
                   analysis, the improvement comprising"
            .to_string(),
        body: "a local-only invariant extraction stage that decomposes a \
               source-code repository into technical invariants without \
               network egress; a singularity-scoring stage computing \
               non-obviousness from structural feature vectors; a \
               semantic prior-art differential stage computing a novelty \
               delta; a claim synthesis stage emitting jurisdiction-formatted \
               patent claims; and a cryptographic sealing stage anchoring \
               the repository state to a hash-tree root and trusted timestamp"
            .to_string(),
    });

    // Dependent claims on the METHOD claim (claim 1).
    let method_dependents: &[(&str, &str)] = &[
        ("method", "wherein extracting technical invariants comprises \
                    heuristic static analysis and syntax-tree parsing of \
                    Rust, TypeScript, Go, Python, Java, C, C++ and Solidity \
                    source files, identifying public structures, traits, \
                    interfaces, functions and modules"),
        ("method", "wherein the non-obviousness score weights rare-feature \
                    signals including unsafe blocks, cryptographic primitive \
                    references, concurrency primitives and trait \
                    implementations, and saturates the result to the \
                    interval [0,1]"),
        ("method", "wherein the prior-art differential engine maps a \
                    functional graph of the repository to CPC/IPC \
                    classifications and computes embedding-similarity \
                    matches against the local corpus to derive the novelty \
                    delta"),
        ("method", "further comprising classifying each extracted invariant \
                    into a first disclosure layer eligible for patent \
                    publication and a second disclosure layer reserved as a \
                    trade secret, and excluding second-layer invariants from \
                    the synthesized claims"),
        ("method", "wherein sealing comprises constructing a binary Merkle \
                    tree whose leaves are keyed by repository-relative path \
                    and SHA-256 content hash, and appending the root hash to \
                    an append-only ledger"),
        ("method", "wherein the trusted timestamp is obtained by transmitting \
                    a DER-encoded RFC 3161 TimeStampReq to a time-stamp \
                    authority and archiving the returned time-stamp token"),
        ("method", "wherein the synthesized claims are validated such that a \
                    Person Having Ordinary Skill In The Art could implement \
                    the claimed invention without undue experimentation, and \
                    non-conforming claims are flagged"),
    ];

    // Dependent claims on the SYSTEM claim (claim 2).
    let system_dependents: &[(&str, &str)] = &[
        ("system", "wherein the invariant extractor further comprises a \
                    dual-track disclosure classifier that routes units \
                    matching trade-secret markers to a private layer excluded \
                    from claim synthesis"),
        ("system", "wherein the cryptographic vault further comprises a \
                    Merkle-tree constructor hashing each ingested file by \
                    repository-relative path and content digest, and a \
                    JSON-lines append-only ledger persisting each seal \
                    record"),
        ("system", "wherein the prior-art differential engine further \
                    comprises a semantic embedding provider that selects a \
                    neural embedding backend when reachable and otherwise \
                    falls back to a deterministic hashing embedder"),
        // Means-plus-function (§ 112(f) style) — each "means" is tied to the
        // structure that performs it, keeping the claim definite.
        ("system", "wherein the repository ingestor comprises means for \
                    recursively scanning a repository and hashing each \
                    source file by content digest, the means being implemented \
                    by a filesystem walker producing path-keyed leaf nodes of \
                    a Merkle tree; and wherein the cryptographic vault \
                    comprises means for appending seal records to an \
                    append-only JSON-lines ledger, the means being \
                    implemented by an atomic file-append routine"),
    ];

    let mut n = claims.len() + 1;
    for (pre, body) in method_dependents {
        claims.push(Claim {
            number: n,
            kind: ClaimKind::Dependent,
            depends_on: Some(1),
            preamble: pre.to_string(),
            body: body.to_string(),
        });
        n += 1;
    }
    for (pre, body) in system_dependents {
        claims.push(Claim {
            number: n,
            kind: ClaimKind::Dependent,
            depends_on: Some(2),
            preamble: pre.to_string(),
            body: body.to_string(),
        });
        n += 1;
    }

    // Element claims grounded in the actual extracted units — the three most
    // novel public-layer invariants become concrete limitations, which is
    // what makes the draft cite THIS invention rather than a generic template.
    let mut ranked: Vec<&Invariant> = public_invariants.iter().collect();
    ranked.sort_by(|a, b| {
        b.novelty_score
            .partial_cmp(&a.novelty_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for inv in ranked.iter().take(3) {
        let kws: Vec<&str> = inv.keywords.iter().take(3).map(String::as_str).collect();
        let feature_text = if kws.is_empty() {
            "its declared interface and internal data flow".to_string()
        } else {
            format!("operative features including {}", kws.join(", "))
        };
        let kind_str = format!("{:?}", inv.kind).to_lowercase();
        let lang_str = format!("{:?}", inv.language).to_lowercase();
        let article = if matches!(kind_str.as_str(), "impl" | "interface" | "event") {
            "an"
        } else {
            "a"
        };
        claims.push(Claim {
            number: n,
            kind: ClaimKind::Dependent,
            depends_on: Some(1),
            preamble: "method".to_string(),
            body: format!(
                "wherein the extracted technical invariants comprise {article} {} \
                 `{}` implemented in {} source (`{}`) having {}",
                kind_str, inv.name, lang_str, inv.file, feature_text
            ),
        });
        n += 1;
    }

    let _ = prior; // CPC codes already flow via draft.cpc_codes
    claims
}

/// Partition invariants into public vs trade-secret and synthesize.
pub fn synthesize_full(
    invariants: &[Invariant],
    prior: &PriorArtReport,
    jurisdiction: Jurisdiction,
    focus: &str,
) -> (PatentDraft, usize) {
    let (public, secret): (Vec<&Invariant>, Vec<&Invariant>) = invariants
        .iter()
        .partition(|i| i.layer == DisclosureLayer::PatentPublic);
    let public_owned: Vec<Invariant> = public.into_iter().cloned().collect();
    let draft = synthesize(&public_owned, secret.len(), prior, jurisdiction, focus);
    (draft, secret.len())
}

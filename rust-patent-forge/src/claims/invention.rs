//! Invention-aware claim synthesis.
//!
//! The generic pipeline claims describe the Forge itself — correct only when
//! scanning `rust-patent-forge`. For any other repo we cluster invariants by
//! source module, select the dominant inventive cluster, and synthesize
//! claims ABOUT that subject matter: title/abstract from cluster keywords,
//! an independent method claim whose steps are derived from the cluster's
//! most novel public functions, a system claim from its structs/impls, and
//! dependent element claims grounded in concrete units (with doc comments).

use super::{Claim, ClaimKind, Jurisdiction};
use crate::extractor::invariants::{DisclosureLayer, Invariant, ItemKind};
use crate::prior_art::PriorArtReport;
use std::collections::BTreeMap;

/// A cluster of invariants sharing the same source directory.
#[derive(Debug)]
pub struct Cluster {
    /// Directory key (e.g. `src/subagents` or `src/subagents/repair_policy.rs` parent).
    pub key: String,
    /// Indices into the input slice.
    pub members: Vec<usize>,
    /// Aggregate score: mean novelty * sqrt(count) — favors cohesive AND novel clusters.
    pub score: f32,
    pub mean_novelty: f32,
}

/// Module directory key for an invariant's file path.
fn module_key(file: &str) -> String {
    let trimmed = file.trim_end_matches('/');
    match trimmed.rfind('/') {
        Some(pos) => {
            let dir = &trimmed[..pos];
            // Keep last two segments for context (e.g. src/subagents).
            let segs: Vec<&str> = dir.split('/').collect();
            if segs.len() > 2 {
                format!("{}/{}", segs[segs.len() - 2], segs[segs.len() - 1])
            } else {
                dir.to_string()
            }
        }
        None => "(root)".to_string(),
    }
}

/// Cluster public-layer invariants by source module.
pub fn cluster_invariants(invariants: &[Invariant]) -> Vec<Cluster> {
    let mut by_key: BTreeMap<String, Vec<usize>> = BTreeMap::new();
    for (idx, inv) in invariants.iter().enumerate() {
        if inv.layer != DisclosureLayer::PatentPublic {
            continue;
        }
        // Dead/attic code is not patentable subject matter.
        if inv.file.contains("_attic") {
            continue;
        }
        by_key.entry(module_key(&inv.file)).or_default().push(idx);
    }
    let total_public = by_key.values().map(Vec::len).sum::<usize>().max(1);
    let mut clusters: Vec<Cluster> = by_key
        .into_iter()
        .filter(|(_, m)| m.len() >= 4)
        .map(|(key, members)| {
            let mean = members
                .iter()
                .map(|&i| invariants[i].novelty_score)
                .sum::<f32>()
                / members.len() as f32;
            // Cohesion: share of members carrying the cluster's most common
            // keyword. Junk-drawer modules (e.g. `src/` root) score low.
            let mut kw_count: BTreeMap<String, usize> = BTreeMap::new();
            for &i in &members {
                for kw in &invariants[i].keywords {
                    *kw_count.entry(kw.clone()).or_default() += 1;
                }
            }
            let cohesion =
                kw_count.values().max().copied().unwrap_or(0) as f32 / members.len() as f32;
            // Mega-clusters holding >50% of all public units are heterogeneous
            // by construction — halve their score.
            let mega_penalty = if members.len() * 2 > total_public {
                0.5
            } else {
                1.0
            };
            let score = mean * (members.len() as f32).sqrt() * (0.4 + cohesion) * mega_penalty;
            Cluster {
                key,
                members,
                score,
                mean_novelty: mean,
            }
        })
        .collect();
    clusters.sort_by(|a, b| {
        b.score
            .partial_cmp(&a.score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    clusters
}

/// True when the scanned repo looks like `rust-patent-forge` itself
/// (has the four nuclei modules) — only then are pipeline claims correct.
pub fn is_patent_forge_repo(invariants: &[Invariant]) -> bool {
    let has = |needle: &str| invariants.iter().any(|i| i.file.contains(needle));
    has("extractor/") && has("prior_art/") && has("claims/") && has("vault/")
}

/// Does `file` fall under the `focus` spec? Accepts comma/semicolon-separated
/// substrings — ANY match counts. Empty focus = everything.
pub fn focus_match(file: &str, focus: &str) -> bool {
    let f = focus.trim();
    if f.is_empty() {
        return true;
    }
    f.split([',', ';'])
        .map(str::trim)
        .filter(|n| !n.is_empty())
        .any(|needle| file.contains(needle))
}

/// Keywords/names that carry no technical meaning for claim drafting.
const CLAIM_STOPWORDS: &[&str] = &[
    "agent",
    "default",
    "new",
    "get",
    "set",
    "impl",
    "struct",
    "enum",
    "self",
    "this",
    "that",
    "with",
    "from",
    "std",
    "fmt",
    "clone",
    "debug",
    "subagent",
    "mod",
    "test",
    "tests",
    "main",
    "lib",
    "core",
    "base",
    // Generic trait-method / lifecycle boilerplate (Subagent, Agent traits).
    "execute",
    "name",
    "capabilities",
    "priority",
    "description",
    "level",
    "stats",
    "snapshot",
    "init",
    "run",
    "step",
    "handle",
    "box",
    "event",
    "dedup",
    "key",
    "record",
    "publish",
    "completed",
    "execution",
    "fetch",
    "load",
    "save",
    "write",
    "read",
];

/// Trait-impl names that are boilerplate, not invention substance.
const TRAIT_IMPL_NAMES: &[&str] = &[
    "Clone",
    "Debug",
    "Default",
    "PartialEq",
    "Eq",
    "Hash",
    "Ord",
    "PartialOrd",
    "Serialize",
    "Deserialize",
    "Display",
    "From",
    "Into",
    "Iterator",
    "Future",
    "Send",
    "Sync",
    "Drop",
    "AsRef",
    "Deref",
    "Error",
    "Subagent",
];

/// True for units too generic to anchor a claim (trait impls, std paths).
pub fn is_noise_unit(inv: &Invariant) -> bool {
    let n = inv.name.as_str();
    if n.contains("::") || TRAIT_IMPL_NAMES.contains(&n) {
        return true;
    }
    let lower = n.to_lowercase();
    if CLAIM_STOPWORDS.contains(&lower.as_str()) {
        return true;
    }
    // Token-level check: `clone_box`, `record_execution` etc. are noise when
    // EVERY underscore-separated token is a stopword.
    let tokens: Vec<&str> = lower
        .split(|c: char| c == '_' || c == '-' || !c.is_alphanumeric())
        .filter(|t| !t.is_empty())
        .collect();
    !tokens.is_empty()
        && tokens.iter().all(|t| {
            CLAIM_STOPWORDS.contains(t)
                || TRAIT_IMPL_NAMES.iter().any(|x| x.eq_ignore_ascii_case(t))
        })
}

fn top_keywords_of(members: &[&Invariant], n: usize) -> Vec<String> {
    let mut scored: BTreeMap<String, usize> = BTreeMap::new();
    for inv in members {
        // Weight by novelty so high-signal units dominate the theme.
        let w = (inv.novelty_score * 10.0).max(1.0) as usize;
        for kw in &inv.keywords {
            if kw.len() < 4
                || !kw.chars().all(|c| c.is_alphanumeric())
                || CLAIM_STOPWORDS.contains(&kw.as_str())
            {
                continue;
            }
            *scored.entry(kw.clone()).or_default() += w;
        }
    }
    let mut v: Vec<(String, usize)> = scored.into_iter().collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    v.truncate(n);
    v.into_iter().map(|(k, _)| k).collect()
}

/// Turn a snake_case function name into a claim step: "performing X Y".
/// Gerund generation is brittle for arbitrary identifiers, so we use the
/// uniformly grammatical "performing <operation>" form instead.
fn step_phrase(name: &str) -> String {
    let cleaned = name.replace('_', " ");
    if cleaned.trim().is_empty() {
        "performing the requested operation".to_string()
    } else {
        format!("performing {}", cleaned)
    }
}

/// Synthesize invention-scoped claims for the dominant cluster.
pub fn invention_claims(
    cluster_members: &[&Invariant],
    prior: &PriorArtReport,
    _jurisdiction: Jurisdiction,
) -> Vec<Claim> {
    let mut claims = Vec::new();
    let kws = top_keywords_of(cluster_members, 4);
    let theme = if kws.is_empty() {
        "distributed system component".to_string()
    } else {
        kws[..kws.len().min(3)].join("-")
    };

    // Title material for callers.
    let _ = &theme;

    // Independent METHOD claim: steps derived from the cluster's most novel
    // public functions (gerunds), capped at 7 elements.
    // Rank functions by novelty AND relevance to the cluster theme
    // (keyword overlap with the dominant terms).
    let theme_kws: std::collections::BTreeSet<String> =
        top_keywords_of(cluster_members, 8).into_iter().collect();
    let mut funcs: Vec<&Invariant> = cluster_members
        .iter()
        .copied()
        .filter(|i| matches!(i.kind, ItemKind::Function | ItemKind::Method) && !is_noise_unit(i))
        .collect();
    funcs.sort_by(|a, b| {
        let rel =
            |i: &Invariant| i.keywords.iter().filter(|k| theme_kws.contains(*k)).count() as f32;
        (rel(b) * 0.5 + b.novelty_score)
            .partial_cmp(&(rel(a) * 0.5 + a.novelty_score))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let mut steps: Vec<String> = Vec::new();
    for f in funcs.iter().take(7) {
        let g = step_phrase(&f.name);
        if !steps.contains(&g) {
            steps.push(g);
        }
    }
    if steps.is_empty() {
        steps.push("performing the claimed operations".to_string());
    }
    // Thin clusters (few extracted functions): augment steps from the
    // cluster's dominant keywords so the method claim still has elements.
    if steps.len() < 3 {
        for kw in top_keywords_of(cluster_members, 6) {
            if steps.len() >= 6 {
                break;
            }
            let g = format!("{}-related processing", kw.replace('_', " "));
            if !steps.contains(&g) {
                steps.push(g);
            }
        }
    }
    let mut body = String::new();
    for (i, s) in steps.iter().enumerate() {
        let letter = (b'a' + i as u8) as char;
        if i > 0 {
            body.push_str(if i + 1 == steps.len() { "; and " } else { "; " });
        }
        body.push_str(&format!("({}) {}", letter, s));
    }
    claims.push(Claim {
        number: 1,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: format!("A computer-implemented method for {}", theme),
        body,
    });

    // Independent SYSTEM claim: components from the cluster's top structs/enums.
    let mut comps: Vec<&Invariant> = cluster_members
        .iter()
        .copied()
        .filter(|i| {
            matches!(
                i.kind,
                ItemKind::Struct
                    | ItemKind::Class
                    | ItemKind::Enum
                    | ItemKind::Interface
                    | ItemKind::Impl
            ) && !is_noise_unit(i)
        })
        .collect();
    comps.sort_by(|a, b| {
        b.novelty_score
            .partial_cmp(&a.novelty_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let mut sbody = String::new();
    let mut seen = std::collections::BTreeSet::new();
    for (i, c) in comps.iter().take(6).enumerate() {
        if !seen.insert(c.name.clone()) {
            continue;
        }
        let letter = (b'a' + i as u8) as char;
        if !sbody.is_empty() {
            sbody.push_str("; ");
        }
        sbody.push_str(&format!(
            "({}) a {} `{}`",
            letter,
            format!("{:?}", c.kind).to_lowercase(),
            c.name
        ));
    }
    if sbody.is_empty() {
        sbody = "(a) a processing engine".to_string();
    }
    claims.push(Claim {
        number: 2,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: format!("A system for {}", theme),
        body: format!("comprising {}", sbody),
    });

    // CRM independent claim.
    claims.push(Claim {
        number: 3,
        kind: ClaimKind::Independent,
        depends_on: None,
        preamble: "A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising".to_string(),
        body: format!("the method of claim 1 for {}", theme),
    });

    // Dependent element claims grounded in concrete units (doc-aware).
    let mut ranked: Vec<&Invariant> = cluster_members
        .iter()
        .copied()
        .filter(|i| !is_noise_unit(i))
        .collect();
    ranked.sort_by(|a, b| {
        b.novelty_score
            .partial_cmp(&a.novelty_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let mut n = 4;
    for inv in ranked.iter().take(6) {
        let kws3: Vec<&str> = inv.keywords.iter().take(3).map(String::as_str).collect();
        let feature = if let Some(doc) = &inv.doc {
            format!(
                "documented as \"{}\"",
                doc.chars().take(160).collect::<String>()
            )
        } else if kws3.is_empty() {
            "its declared interface and internal data flow".to_string()
        } else {
            format!("operative features including {}", kws3.join(", "))
        };
        claims.push(Claim {
            number: n,
            kind: ClaimKind::Dependent,
            depends_on: Some(1),
            preamble: "method".to_string(),
            body: format!(
                "wherein the method further comprises a {} `{}` implemented in {} source (`{}`), {}",
                format!("{:?}", inv.kind).to_lowercase(),
                inv.name,
                format!("{:?}", inv.language).to_lowercase(),
                inv.file,
                feature
            ),
        });
        n += 1;
    }

    // Dependent system claims on claim 2.
    for inv in ranked
        .iter()
        .filter(|i| {
            matches!(i.kind, ItemKind::Struct | ItemKind::Class | ItemKind::Impl)
                && !is_noise_unit(i)
        })
        .take(3)
    {
        claims.push(Claim {
            number: n,
            kind: ClaimKind::Dependent,
            depends_on: Some(2),
            preamble: "system".to_string(),
            body: format!(
                "wherein the system further comprises a {} `{}` (`{}`)",
                format!("{:?}", inv.kind).to_lowercase(),
                inv.name,
                inv.file
            ),
        });
        n += 1;
    }

    let _ = prior;
    claims
}

/// Build an invention-scoped title/abstract/summary for the draft.
pub fn invention_front_matter(
    cluster_members: &[&Invariant],
    cluster_key: &str,
    prior: &PriorArtReport,
) -> (String, String, String) {
    let kws = top_keywords_of(cluster_members, 4);
    let theme = if kws.is_empty() {
        "distributed system component".to_string()
    } else {
        kws[..kws.len().min(3)].join("-")
    };
    let title = format!(
        "System and method for {} with prior-art differentiation and cryptographic claim synthesis",
        theme
    );
    let n = cluster_members.len();
    let files: std::collections::BTreeSet<&str> =
        cluster_members.iter().map(|i| i.file.as_str()).collect();
    let abstract_text = format!(
        "A computer-implemented system and method directed to {} implemented across {} source units in {} file(s) under `{}`, evaluated for non-obviousness against a prior-art corpus (novelty delta {:.2}) and classified under CPC/IPC ({}), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.",
        theme,
        n,
        files.len(),
        cluster_key,
        prior.novelty_delta,
        if prior.cpc_codes.is_empty() {
            "unclassified".to_string()
        } else {
            prior.cpc_codes.join(", ")
        }
    );
    let summary = format!(
        "The disclosed subject matter comprises the technical units clustered under `{}`: {} public-layer invariants whose aggregate novelty score is {:.2}, including the most novel functions, data structures and interfaces driving the claimed method and system.",
        cluster_key,
        n,
        cluster_members.iter().map(|i| i.novelty_score).sum::<f32>() / n.max(1) as f32
    );
    (title, abstract_text, summary)
}

/// Description section listing the cluster's top units WITH their docs.
pub fn invention_description(cluster_members: &[&Invariant], prior: &PriorArtReport) -> String {
    let mut md = String::from("## Detailed Description — Invention Cluster\n\n");
    let mut sorted: Vec<&Invariant> = cluster_members.to_vec();
    sorted.sort_by(|a, b| {
        b.novelty_score
            .partial_cmp(&a.novelty_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for inv in sorted.iter().take(15) {
        md.push_str(&format!(
            "### `{}` ({:?}, novelty {:.2})\n\n`{}`\n\nFile: `{}`\n\n",
            inv.name, inv.kind, inv.novelty_score, inv.signature, inv.file
        ));
        if let Some(doc) = &inv.doc {
            md.push_str(&format!("Documentation: {}\n\n", doc));
        }
    }
    if !prior.top_matches.is_empty() {
        md.push_str("## Distinction Over Prior Art\n\n");
        for m in prior.top_matches.iter().take(5) {
            md.push_str(&format!(
                "- **{}** ({:.0}% overlap) — {}\n",
                m.entry_title,
                m.overlap * 100.0,
                m.entry_id
            ));
        }
    }
    md
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::extractor::invariants::{ItemKind, SingularityVector};
    use crate::ingest::Language;
    use crate::prior_art::{FtoRisk, PriorArtReport};

    fn inv(name: &str, kind: ItemKind, file: &str, kws: &[&str], novelty: f32) -> Invariant {
        Invariant {
            id: format!("{file}:{name}"),
            name: name.into(),
            kind,
            file: file.into(),
            language: Language::Rust,
            signature: format!("pub fn {name}() {{}}"),
            keywords: kws.iter().map(|s| s.to_string()).collect(),
            vector: SingularityVector::default(),
            novelty_score: novelty,
            layer: DisclosureLayer::PatentPublic,
            doc: Some(format!("{name} performs governed repair")),
        }
    }

    fn repair_fixture() -> Vec<Invariant> {
        // Repair Governance cluster: policy + guardian + observability + bus.
        let mut v = vec![
            inv(
                "classify_repair_risk",
                ItemKind::Function,
                "src/subagents/repair_policy.rs",
                &["repair", "policy", "risk", "approval"],
                0.9,
            ),
            inv(
                "consume_approval",
                ItemKind::Function,
                "src/subagents/repair_policy.rs",
                &["approval", "consume", "fingerprint"],
                0.9,
            ),
            inv(
                "restart_sidecar",
                ItemKind::Method,
                "src/subagents/service_guardian_agent.rs",
                &["restart", "sidecar", "health", "circuit"],
                0.9,
            ),
            inv(
                "verify_post_restart",
                ItemKind::Method,
                "src/subagents/service_guardian_agent.rs",
                &["verify", "restart", "breaker"],
                0.85,
            ),
            inv(
                "dispatch_observability_alert",
                ItemKind::Method,
                "src/subagents/observability_agent.rs",
                &["observability", "alert", "dispatch", "cooldown"],
                0.85,
            ),
            inv(
                "publish_agent_event",
                ItemKind::Function,
                "src/events/mod.rs",
                &["event", "publish", "stream"],
                0.8,
            ),
            inv(
                "check_circuit_breaker",
                ItemKind::Function,
                "src/subagents/service_guardian_agent.rs",
                &["circuit", "breaker", "limit"],
                0.8,
            ),
            inv(
                "build_approval_request",
                ItemKind::Function,
                "src/subagents/repair_policy.rs",
                &["approval", "request", "queue"],
                0.8,
            ),
        ];
        // Noise cluster elsewhere.
        for i in 0..6 {
            v.push(inv(
                &format!("render_widget_{i}"),
                ItemKind::Function,
                "src/ui/widgets.rs",
                &["widget", "render"],
                0.4,
            ));
        }
        v
    }

    fn empty_prior() -> PriorArtReport {
        PriorArtReport {
            cpc_codes: vec![],
            novelty_delta: 0.9,
            fto_risk: FtoRisk::Low,
            top_matches: vec![],
            potentially_obvious: vec![],
            semantic_novelty_delta: None,
            embedder_used: None,
        }
    }

    #[test]
    fn dominant_cluster_is_repair_governance() {
        let invs = repair_fixture();
        let clusters = cluster_invariants(&invs);
        assert!(!clusters.is_empty());
        assert!(clusters[0].key.contains("subagents") || clusters[0].key.contains("events"));
    }

    #[test]
    fn invention_claims_mention_repair_not_forge_pipeline() {
        let invs = repair_fixture();
        let clusters = cluster_invariants(&invs);
        let members: Vec<&Invariant> = clusters[0].members.iter().map(|&i| &invs[i]).collect();
        let claims = invention_claims(&members, &empty_prior(), Jurisdiction::Uspto);
        let all: String = claims
            .iter()
            .map(|c| c.render(Jurisdiction::Uspto))
            .collect::<Vec<_>>()
            .join(" ");
        let lower = all.to_lowercase();
        assert!(
            lower.contains("repair") || lower.contains("approval") || lower.contains("restart"),
            "claims should reference invention units, got: {all}"
        );
        assert!(
            !lower.contains("knowledgeentry") && !lower.contains("ingesting repository"),
            "claims must not describe the Forge pipeline"
        );
    }

    #[test]
    fn forge_repo_detection() {
        let forge = vec![
            inv(
                "extract_items",
                ItemKind::Function,
                "src/extractor/mod.rs",
                &["extract"],
                0.8,
            ),
            inv(
                "analyze",
                ItemKind::Function,
                "src/prior_art/novelty.rs",
                &["novelty"],
                0.8,
            ),
            inv(
                "synthesize",
                ItemKind::Function,
                "src/claims/synthesis.rs",
                &["claim"],
                0.8,
            ),
            inv(
                "seal",
                ItemKind::Function,
                "src/vault/mod.rs",
                &["seal"],
                0.8,
            ),
        ];
        assert!(is_patent_forge_repo(&forge));
        assert!(!is_patent_forge_repo(&repair_fixture()));
    }
}

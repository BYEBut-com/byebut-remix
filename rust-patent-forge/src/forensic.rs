//! Code IP Sentinel (Claim 5) — forensic derivation analysis, MVP.
//!
//! Builds a topological/semantic fingerprint of a codebase from extracted
//! invariants and compares two fingerprints to estimate derivation
//! (copying/plagiarism) confidence — robust to renaming because it relies on
//! keyword shingles and structural signatures rather than exact identifiers.
//!
//! MVP scope: fingerprint = hashed multiset of normalized signatures +
//! keyword shingles + kind/language histograms. CFG-level graph matching is
//! planned for a later phase.

use crate::extractor::invariants::Invariant;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};

fn sha256_str(s: &str) -> [u8; 32] {
    let mut out = [0u8; 32];
    out.copy_from_slice(&Sha256::digest(s.as_bytes()));
    out
}

/// Normalize a signature for comparison: lowercase, collapse whitespace,
/// strip string/char literals (content varies, structure doesn't).
fn normalize_signature(sig: &str) -> String {
    let mut out = String::with_capacity(sig.len());
    let mut in_str = false;
    let mut quote = '\0';
    for c in sig.chars() {
        if in_str {
            if c == quote {
                in_str = false;
            }
            continue;
        }
        match c {
            '"' | '\'' | '`' => {
                in_str = true;
                quote = c;
            }
            c if c.is_whitespace() => {
                if !out.ends_with(' ') {
                    out.push(' ');
                }
            }
            c => out.push(c.to_ascii_lowercase()),
        }
    }
    out.trim().to_string()
}

/// Topological-semantic fingerprint of a codebase.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Fingerprint {
    /// SHA-256 of each normalized signature (multiset as sorted set).
    pub signature_hashes: BTreeSet<String>,
    /// SHA-256 of keyword shingles (sorted keyword pairs per invariant).
    pub keyword_shingles: BTreeSet<String>,
    /// Histogram of item kinds.
    pub kind_counts: BTreeMap<String, usize>,
    /// Histogram of languages.
    pub lang_counts: BTreeMap<String, usize>,
    /// Control-flow shape shingles (rename-proof structural signal).
    #[serde(default)]
    pub flow_shingles: BTreeSet<u64>,
    /// Total invariants fingerprinted.
    pub item_count: usize,
}

/// Build a fingerprint from extracted invariants plus the union of
/// per-file control-flow shingles (`extractor::flow::file_flow_shingles`).
pub fn fingerprint(
    invariants: &[Invariant],
    flow_shingles: BTreeSet<u64>,
) -> Fingerprint {
    let mut fp = Fingerprint::default();
    for inv in invariants {
        fp.item_count += 1;
        let norm = normalize_signature(&inv.signature);
        if !norm.is_empty() {
            fp.signature_hashes.insert(hex::encode(sha256_str(&norm)));
        }
        // Keyword shingles: sorted unique keyword pairs capture local
        // semantics independent of identifier naming.
        let mut kws: Vec<&str> = inv.keywords.iter().map(String::as_str).collect();
        kws.sort();
        kws.dedup();
        for w in &kws {
            fp.keyword_shingles
                .insert(hex::encode(sha256_str(&format!("u:{w}"))));
        }
        for w in kws.windows(2) {
            fp.keyword_shingles
                .insert(hex::encode(sha256_str(&format!("{}|{}", w[0], w[1]))));
        }
        *fp.kind_counts
            .entry(format!("{:?}", inv.kind))
            .or_default() += 1;
        *fp.lang_counts
            .entry(format!("{:?}", inv.language))
            .or_default() += 1;
    }
    fp.flow_shingles = flow_shingles;
    fp
}

/// Forensic comparison verdict.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    /// Strong evidence of derivation.
    HighConfidence,
    /// Suspicious overlap worth expert review.
    Moderate,
    /// No significant derivation signal.
    Low,
}

/// Result of comparing a protected fingerprint against a suspect one.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ForensicReport {
    pub signature_jaccard: f32,
    pub shingle_jaccard: f32,
    pub flow_jaccard: f32,
    pub histogram_similarity: f32,
    /// Weighted derivation confidence in [0,1].
    pub confidence: f32,
    pub verdict: Verdict,
    /// Sample shared signature hashes (evidence for the report).
    pub shared_signatures: Vec<String>,
    pub protected_items: usize,
    pub suspect_items: usize,
}

fn jaccard(a: &BTreeSet<String>, b: &BTreeSet<String>) -> f32 {
    if a.is_empty() && b.is_empty() {
        return 0.0;
    }
    let inter = a.intersection(b).count() as f32;
    let union = a.union(b).count() as f32;
    if union == 0.0 {
        0.0
    } else {
        inter / union
    }
}

fn jaccard_u64(a: &BTreeSet<u64>, b: &BTreeSet<u64>) -> f32 {
    if a.is_empty() && b.is_empty() {
        return 0.0;
    }
    let inter = a.intersection(b).count() as f32;
    let union = a.union(b).count() as f32;
    if union == 0.0 {
        0.0
    } else {
        inter / union
    }
}

/// Histogram similarity: sum of min-counts / sum of max-counts per key.
fn histogram_similarity(a: &BTreeMap<String, usize>, b: &BTreeMap<String, usize>) -> f32 {
    let keys: BTreeSet<&String> = a.keys().chain(b.keys()).collect();
    let mut num = 0usize;
    let mut den = 0usize;
    for k in keys {
        let av = *a.get(k).unwrap_or(&0);
        let bv = *b.get(k).unwrap_or(&0);
        num += av.min(bv);
        den += av.max(bv);
    }
    if den == 0 {
        0.0
    } else {
        num as f32 / den as f32
    }
}

/// Compare a protected fingerprint against a suspect fingerprint.
pub fn compare(protected: &Fingerprint, suspect: &Fingerprint) -> ForensicReport {
    let signature_j = jaccard(&protected.signature_hashes, &suspect.signature_hashes);
    let shingle_j = jaccard(&protected.keyword_shingles, &suspect.keyword_shingles);
    let flow_j = jaccard_u64(&protected.flow_shingles, &suspect.flow_shingles);
    let hist = (histogram_similarity(&protected.kind_counts, &suspect.kind_counts)
        + histogram_similarity(&protected.lang_counts, &suspect.lang_counts))
        / 2.0;

    // Confidence weighting: signatures are strongest evidence (structure),
    // flow shingles add rename-proof control-flow signal, keyword shingles
    // capture semantics, histograms are weak context.
    let confidence =
        (0.40 * signature_j + 0.25 * shingle_j + 0.20 * flow_j + 0.15 * hist).clamp(0.0, 1.0);
    let verdict = if confidence >= 0.6 {
        Verdict::HighConfidence
    } else if confidence >= 0.3 {
        Verdict::Moderate
    } else {
        Verdict::Low
    };

    let shared_signatures: Vec<String> = protected
        .signature_hashes
        .intersection(&suspect.signature_hashes)
        .take(10)
        .cloned()
        .collect();

    ForensicReport {
        signature_jaccard: signature_j,
        shingle_jaccard: shingle_j,
        flow_jaccard: flow_j,
        histogram_similarity: hist,
        confidence,
        verdict,
        shared_signatures,
        protected_items: protected.item_count,
        suspect_items: suspect.item_count,
    }
}

/// Render the forensic report as Markdown (expert-evidence style).
pub fn to_markdown(r: &ForensicReport) -> String {
    let verdict_str = match r.verdict {
        Verdict::HighConfidence => "HIGH — derivación no casual probable",
        Verdict::Moderate => "MODERATE — solapamiento que amerita revisión pericial",
        Verdict::Low => "LOW — sin señal significativa de derivación",
    };
    format!(
        "# Code IP Sentinel — Forensic Report\n\n\
         ## Dictamen\n\n\
         **Veredicto**: {verdict_str}\n\n\
         **Confianza de derivación**: {:.1}%\n\n\
         ## Métricas comparativas\n\n\
         | Métrica | Valor |\n|---|---|\n\
         | Firma estructural (Jaccard) | {:.3} |\n\
         | Shingles semánticos (Jaccard) | {:.3} |\n\
         | Flujo de control (Jaccard) | {:.3} |\n\
         | Histograma estructural | {:.3} |\n\
         | Unidades protegidas | {} |\n\
         | Unidades sospechosas | {} |\n\n\
         ## Evidencia\n\n\
         {} firma(s) normalizada(s) compartida(s) (hashes):\n\n{}\n",
        r.confidence * 100.0,
        r.signature_jaccard,
        r.shingle_jaccard,
        r.flow_jaccard,
        r.histogram_similarity,
        r.protected_items,
        r.suspect_items,
        r.shared_signatures.len(),
        r.shared_signatures
            .iter()
            .map(|h| format!("- `{h}`"))
            .collect::<Vec<_>>()
            .join("\n")
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::extractor::invariants::{ItemKind, SingularityVector};

    fn inv(name: &str, sig: &str, kws: &[&str]) -> Invariant {
        Invariant {
            id: name.into(),
            name: name.into(),
            kind: ItemKind::Function,
            file: "a.rs".into(),
            language: crate::ingest::Language::Rust,
            signature: sig.into(),
            keywords: kws.iter().map(|s| s.to_string()).collect(),
            vector: SingularityVector::default(),
            novelty_score: 0.5,
            layer: crate::extractor::invariants::DisclosureLayer::PatentPublic,
            doc: None,
        }
    }

    #[test]
    fn identical_codebases_score_high() {
        let a = vec![inv("f", "pub fn encrypt(x: u32) -> u32 { x }", &["encrypt"])];
        let b = vec![inv("f", "pub fn encrypt(x: u32) -> u32 { x }", &["encrypt"])];
        let flow = crate::extractor::flow::file_flow_shingles(
            "fn f() { if x { for i in y { call() } } return sha256(d) }",
        );
        let (fa, fb) = (fingerprint(&a, flow.clone()), fingerprint(&b, flow));
        let r = compare(&fa, &fb);
        assert!(r.confidence > 0.9);
        assert_eq!(r.verdict, Verdict::HighConfidence);
    }

    #[test]
    fn unrelated_codebases_score_low() {
        let a = vec![inv("f", "pub fn encrypt(x: u32) -> u32 { x }", &["encrypt", "cipher"])];
        let b = vec![inv("g", "pub fn render_page(y: String) -> Html { y }", &["render", "html"])];
        let (fa, fb) = (fingerprint(&a, Default::default()), fingerprint(&b, Default::default()));
        let r = compare(&fa, &fb);
        assert!(r.confidence < 0.3);
    }

    #[test]
    fn normalization_strips_literals() {
        assert_eq!(
            normalize_signature("fn f() { let s = \"secret\"; }"),
            normalize_signature("fn f() { let s = \"other\"; }")
        );
    }
}

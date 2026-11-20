//! Novelty Delta computation: compares invariant keyword sets against the
//! prior-art corpus and derives a per-repo novelty score and FTO risk.

use super::classifier;
use super::embeddings::Embedder;
use super::{FtoRisk, PriorArtEntry, PriorArtMatch, PriorArtReport};
use anyhow::Result;
use crate::extractor::invariants::{DisclosureLayer, Invariant};
use std::collections::HashSet;

/// Minimum keyword-overlap ratio at which a prior-art entry is reported
/// as a potentially blocking match.
const MATCH_THRESHOLD: f32 = 0.34;
/// Max matches kept in the report.
const MAX_MATCHES: usize = 10;

fn entry_keywords(entry: &PriorArtEntry) -> HashSet<String> {
    let mut set = HashSet::new();
    for kw in &entry.keywords {
        set.insert(kw.to_lowercase());
    }
    for word in entry.abstract_text.split(|c: char| !c.is_alphanumeric()) {
        if word.len() >= 4 {
            set.insert(word.to_lowercase());
        }
    }
    for word in entry.title.split(|c: char| !c.is_alphanumeric()) {
        if word.len() >= 4 {
            set.insert(word.to_lowercase());
        }
    }
    set
}

/// Jaccard-style overlap between an invariant's keywords and a precomputed
/// corpus-entry keyword set.
fn overlap(inv_keywords: &HashSet<String>, ek: &HashSet<String>) -> (f32, Vec<String>) {
    if ek.is_empty() || inv_keywords.is_empty() {
        return (0.0, Vec::new());
    }
    let shared: Vec<String> = inv_keywords
        .intersection(ek)
        .cloned()
        .collect();
    let union = inv_keywords.len() + ek.len() - shared.len();
    let score = if union == 0 {
        0.0
    } else {
        shared.len() as f32 / union as f32
    };
    (score, shared)
}

/// Analyze all invariants against the corpus and produce a report.
///
/// `novelty_delta` is `1 - mean(top-overlap)` bounded to `[0,1]`:
/// a repo whose units match nothing in prior art scores near 1.0.
pub fn analyze(
    invariants: &[Invariant],
    corpus: &[PriorArtEntry],
) -> PriorArtReport {
    let cpc_codes = classifier::classify_invariants(invariants);

    // Precompute corpus keyword sets once — O(corpus) instead of
    // O(invariants × corpus).
    let corpus_kw: Vec<HashSet<String>> = corpus.iter().map(entry_keywords).collect();

    let mut all_matches: Vec<PriorArtMatch> = Vec::new();
    let mut potentially_obvious = Vec::new();
    let mut overlap_sum = 0.0f32;
    let mut overlap_count = 0usize;

    for inv in invariants {
        // Trade-secret-layer units are excluded from the public prior-art
        // comparison (they are not part of the patentable disclosure).
        if inv.layer == DisclosureLayer::TradeSecret {
            continue;
        }
        let inv_kw: HashSet<String> = inv.keywords.iter().cloned().collect();
        let mut best = 0.0f32;
        for (entry, ek) in corpus.iter().zip(corpus_kw.iter()) {
            let (score, shared) = overlap(&inv_kw, ek);
            if score > best {
                best = score;
            }
            if score >= MATCH_THRESHOLD {
                all_matches.push(PriorArtMatch {
                    entry_id: entry.id.clone(),
                    entry_title: entry.title.clone(),
                    overlap: score,
                    shared_keywords: shared,
                });
            }
        }
        overlap_sum += best;
        overlap_count += 1;
        if best >= MATCH_THRESHOLD && inv.novelty_score < 0.5 {
            potentially_obvious.push(inv.id.clone());
        }
    }

    all_matches.sort_by(|a, b| b.overlap.partial_cmp(&a.overlap).unwrap_or(std::cmp::Ordering::Equal));
    all_matches.truncate(MAX_MATCHES);
    potentially_obvious.sort();
    potentially_obvious.dedup();

    let mean_overlap = if overlap_count == 0 {
        0.0
    } else {
        overlap_sum / overlap_count as f32
    };
    let novelty_delta = (1.0 - mean_overlap).clamp(0.0, 1.0);

    // Preliminary FTO risk: driven by worst-case blocking matches.
    let fto_risk = if all_matches.iter().any(|m| m.overlap >= 0.6) {
        FtoRisk::High
    } else if all_matches.iter().any(|m| m.overlap >= MATCH_THRESHOLD) {
        FtoRisk::Medium
    } else {
        FtoRisk::Low
    };

    PriorArtReport {
        cpc_codes,
        novelty_delta,
        fto_risk,
        top_matches: all_matches,
        potentially_obvious,
        semantic_novelty_delta: None,
        embedder_used: None,
    }
}

/// Semantic prior-art pass on top of the lexical analysis.
///
/// Embeds corpus entries and the most novel public-layer invariants, then
/// computes cosine-similarity overlaps. `semantic_novelty_delta` is
/// `1 - mean(max similarity)`; FTO risk escalates on high semantic overlap.
pub fn analyze_semantic(
    invariants: &[Invariant],
    corpus: &[PriorArtEntry],
    embedder: &Embedder,
) -> PriorArtReport {
    let mut report = analyze(invariants, corpus);

    let embedder_name = match embedder {
        super::embeddings::Embedder::Ollama { .. } => "ollama",
        super::embeddings::Embedder::HashingTfidf { .. } => "hashing-tfidf",
    };

    // Corpus texts.
    let corpus_texts: Vec<String> = corpus
        .iter()
        .map(|e| {
            let mut s = format!("{} {} {}", e.title, e.keywords.join(" "), e.abstract_text);
            s.truncate(800);
            s
        })
        .collect();

    // Candidate invariants: public layer, most novel first, capped so Ollama
    // batches stay reasonable (hashing handles more, cap is harmless).
    let mut candidates: Vec<&Invariant> = invariants
        .iter()
        .filter(|i| i.layer == DisclosureLayer::PatentPublic)
        .collect();
    candidates.sort_by(|a, b| {
        b.novelty_score
            .partial_cmp(&a.novelty_score)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    candidates.truncate(2000);

    let inv_texts: Vec<String> = candidates
        .iter()
        .map(|i| {
            let mut s = format!(
                "{} {} {} {} {}",
                i.name,
                format!("{:?}", i.kind).to_lowercase(),
                i.keywords.join(" "),
                i.signature,
                i.doc.as_deref().unwrap_or("")
            );
            s.truncate(800);
            s
        })
        .collect();

    // Embed in chunks (Ollama request size safety).
    let embed_all = |texts: &[String]| -> Result<Vec<Vec<f32>>> {
        let mut out = Vec::with_capacity(texts.len());
        for chunk in texts.chunks(32) {
            out.extend(embedder.embed_batch(chunk)?);
        }
        Ok(out)
    };

    let (corpus_vecs, inv_vecs) = match (embed_all(&corpus_texts), embed_all(&inv_texts)) {
        (Ok(c), Ok(v)) => (c, v),
        _ => {
            // Semantic pass failed (e.g. Ollama dropped mid-scan) — keep lexical.
            return report;
        }
    };

    let mut sum_novelty = 0.0f32;
    let mut max_sim = 0.0f32;
    for v in &inv_vecs {
        let mut best = 0.0f32;
        for cv in &corpus_vecs {
            let s = super::embeddings::cosine(v, cv);
            if s > best {
                best = s;
            }
        }
        if best > max_sim {
            max_sim = best;
        }
        sum_novelty += (1.0 - best).clamp(0.0, 1.0);
    }

    if !inv_vecs.is_empty() {
        report.semantic_novelty_delta = Some(sum_novelty / inv_vecs.len() as f32);
        report.embedder_used = Some(embedder_name.to_string());
    }

    // Escalate FTO risk on strong semantic overlap even when lexical missed.
    if max_sim >= 0.85 {
        report.fto_risk = FtoRisk::High;
    } else if max_sim >= 0.70 && report.fto_risk == FtoRisk::Low {
        report.fto_risk = FtoRisk::Medium;
    }

    report
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::extractor::invariants::{ItemKind, SingularityVector};

    fn inv(keywords: &[&str]) -> Invariant {
        Invariant {
            id: "t".into(),
            name: "X".into(),
            kind: ItemKind::Struct,
            file: "a.rs".into(),
            language: crate::ingest::Language::Rust,
            signature: String::new(),
            keywords: keywords.iter().map(|s| s.to_string()).collect(),
            vector: SingularityVector::default(),
            novelty_score: 0.8,
            layer: DisclosureLayer::PatentPublic,
            doc: None,
        }
    }

    #[test]
    fn novel_keywords_score_high_delta() {
        let corpus = vec![PriorArtEntry {
            id: "US1".into(),
            title: "Unrelated patent".into(),
            cpc_codes: vec![],
            keywords: vec!["semiconductor".into()],
            abstract_text: "chip fabrication".into(),
        }];
        let report = analyze(&[inv(&["quantum_flux_capacitor"])], &corpus);
        assert!(report.novelty_delta > 0.8);
        assert_eq!(report.fto_risk, FtoRisk::Low);
    }

    #[test]
    fn overlapping_keywords_raise_risk() {
        let corpus = vec![PriorArtEntry {
            id: "US2".into(),
            title: "Encryption engine".into(),
            cpc_codes: vec!["H04L 9/14".into()],
            keywords: vec!["encrypt".into(), "payload".into(), "cipher".into()],
            abstract_text: "encrypts payload with cipher".into(),
        }];
        let report = analyze(
            &[inv(&["encrypt", "payload", "cipher", "stream"])],
            &corpus,
        );
        assert!(!report.top_matches.is_empty());
    }
}

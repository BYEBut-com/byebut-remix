//! Núcleo 2 — Autonomous Prior Art Differential Engine.
//!
//! Compares extracted invariants against a local corpus of prior-art
//! references (patents, standards, known techniques) and computes a
//! **Novelty Delta** plus a preliminary Freedom-to-Operate (FTO) risk.
//!
//! MVP: lexical keyword overlap + CPC/IPC classification. Embedding-based
//! vector search against a real USPTO/EPO dataset is planned for Phase 2.

pub mod classifier;
pub mod corpus;
pub mod embeddings;
pub mod fetch;
pub mod novelty;

use serde::{Deserialize, Serialize};

/// A prior-art reference: patent, standard or known technique.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriorArtEntry {
    pub id: String,
    pub title: String,
    /// Cooperative Patent Classification / IPC codes.
    #[serde(default)]
    pub cpc_codes: Vec<String>,
    /// Free-text keywords used for lexical matching.
    #[serde(default)]
    pub keywords: Vec<String>,
    /// Short abstract used for keyword extraction.
    #[serde(default)]
    pub abstract_text: String,
}

/// Result of matching one invariant against the corpus.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriorArtMatch {
    pub entry_id: String,
    pub entry_title: String,
    /// Overlap score in `[0.0, 1.0]`.
    pub overlap: f32,
    pub shared_keywords: Vec<String>,
}

/// Preliminary FTO risk bucket.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FtoRisk {
    Low,
    Medium,
    High,
}

/// Aggregate prior-art analysis for the whole repo.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriorArtReport {
    /// CPC/IPC codes classified from the repo's invariants.
    pub cpc_codes: Vec<String>,
    /// Weighted novelty delta in `[0.0, 1.0]` — higher = more novel.
    pub novelty_delta: f32,
    pub fto_risk: FtoRisk,
    /// Top prior-art matches across all invariants.
    pub top_matches: Vec<PriorArtMatch>,
    /// Invariants whose novelty delta falls below the obviousness threshold.
    pub potentially_obvious: Vec<String>,
    /// Semantic novelty delta from embedding similarity (Ollama or local
    /// hashing TF-IDF). `None` when embeddings are disabled.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub semantic_novelty_delta: Option<f32>,
    /// Which embedding backend produced the semantic delta.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedder_used: Option<String>,
}

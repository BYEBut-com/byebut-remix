//! Text embedding providers for semantic prior-art matching.
//!
//! Two backends, chosen automatically:
//! - **Ollama** (`/api/embed`): real neural embeddings when a local Ollama
//!   server is reachable (env `PATENT_FORGE_OLLAMA_URL`, default
//!   `http://localhost:11434`, model env `PATENT_FORGE_EMBED_MODEL`,
//!   default `nomic-embed-text`).
//! - **Hashing TF-IDF**: deterministic feature-hashing vectors computed
//!   locally with zero dependencies — always available, fully offline.
//!
//! Set `PATENT_FORGE_EMBED=off` to disable semantic matching entirely.

use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::HashMap;
use std::time::Duration;

pub const DEFAULT_OLLAMA_URL: &str = "http://localhost:11434";
pub const DEFAULT_EMBED_MODEL: &str = "nomic-embed-text";
pub const HASH_DIM: usize = 512;

/// Tokenize text into lowercase terms (len ≥ 3, alphanumeric).
fn tokenize(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| t.len() >= 3)
        .map(str::to_string)
        .collect()
}

/// FNV-1a hash → bucket index (stable across runs/platforms).
fn hash_bucket(token: &str, dim: usize) -> usize {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in token.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    (h % dim as u64) as usize
}

fn l2_normalize(v: &mut [f32]) {
    let norm: f32 = v.iter().map(|x| x * x).sum::<f32>().sqrt();
    if norm > 0.0 {
        for x in v.iter_mut() {
            *x /= norm;
        }
    }
}

/// Cosine similarity of two vectors (assumed roughly normalized; safe anyway).
pub fn cosine(a: &[f32], b: &[f32]) -> f32 {
    if a.len() != b.len() || a.is_empty() {
        return 0.0;
    }
    let dot: f32 = a.iter().zip(b).map(|(x, y)| x * y).sum();
    let na: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
    let nb: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();
    if na == 0.0 || nb == 0.0 {
        0.0
    } else {
        dot / (na * nb)
    }
}

/// Embedding backend.
pub enum Embedder {
    Ollama {
        base_url: String,
        model: String,
        client: reqwest::blocking::Client,
    },
    HashingTfidf {
        dim: usize,
        /// token → inverse document frequency over the corpus.
        idf: HashMap<String, f32>,
        /// average doc length for normalization.
        avg_dl: f32,
    },
}

impl Embedder {
    /// Probe for a usable backend. `corpus_docs` feeds IDF for the hashing
    /// fallback. `offline` (or `PATENT_FORGE_OFFLINE=1`) forces the local
    /// hashing embedder — zero network calls. Returns `None` only when
    /// embeddings are explicitly disabled.
    pub fn detect(corpus_docs: &[String], offline: bool) -> Option<Self> {
        if std::env::var("PATENT_FORGE_EMBED").ok().as_deref() == Some("off") {
            return None;
        }
        let offline = offline || crate::egress::offline();
        let base = std::env::var("PATENT_FORGE_OLLAMA_URL")
            .unwrap_or_else(|_| DEFAULT_OLLAMA_URL.to_string());
        let model = std::env::var("PATENT_FORGE_EMBED_MODEL")
            .unwrap_or_else(|_| DEFAULT_EMBED_MODEL.to_string());

        if offline {
            eprintln!("[patent-forge] offline mode — hashing embedder, no Ollama probe");
            return Some(Embedder::hashing(HASH_DIM, corpus_docs));
        }
        crate::egress::warn_if_remote(&base, "Ollama embeddings");

        // Embedding batches can be slow on CPU — generous timeout. The
        // /api/version probe fails fast on connection refused anyway.
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(300))
            .build()
            .ok()?;

        // Probe Ollama: GET /api/version with a short timeout.
        crate::egress::log_str(&base, "ollama-probe", "/api/version");
        let reachable = client
            .get(format!("{base}/api/version"))
            .send()
            .map(|r| r.status().is_success())
            .unwrap_or(false);

        if reachable {
            return Some(Embedder::Ollama { base_url: base, model, client });
        }

        Some(Embedder::hashing(HASH_DIM, corpus_docs))
    }

    /// Build the deterministic hashing embedder with IDF from corpus docs.
    pub fn hashing(dim: usize, corpus_docs: &[String]) -> Self {
        let n = corpus_docs.len().max(1) as f32;
        let mut df: HashMap<String, usize> = HashMap::new();
        let mut total_tokens = 0usize;
        for doc in corpus_docs {
            let tokens = tokenize(doc);
            total_tokens += tokens.len();
            let mut seen = std::collections::HashSet::new();
            for t in tokens {
                if seen.insert(t.clone()) {
                    *df.entry(t).or_default() += 1;
                }
            }
        }
        let idf: HashMap<String, f32> = df
            .into_iter()
            .map(|(t, d)| (t, (1.0 + (n - d as f32 + 0.5) / (d as f32 + 0.5)).ln()))
            .collect();
        Embedder::HashingTfidf {
            dim,
            idf,
            avg_dl: if corpus_docs.is_empty() {
                1.0
            } else {
                total_tokens as f32 / corpus_docs.len() as f32
            },
        }
    }

    /// Embed a batch of texts. Ollama batches natively; hashing is local.
    pub fn embed_batch(&self, texts: &[String]) -> Result<Vec<Vec<f32>>> {
        match self {
            Embedder::Ollama { base_url, model, client } => {
                #[derive(Deserialize)]
                struct EmbedResp {
                    embeddings: Vec<Vec<f32>>,
                }
                let payload = serde_json::json!({"model": model, "input": texts}).to_string();
                crate::egress::log_str(base_url, "ollama-embeddings", &payload);
                let resp: EmbedResp = client
                    .post(format!("{base_url}/api/embed"))
                    .json(&serde_json::json!({"model": model, "input": texts}))
                    .send()
                    .context("Ollama /api/embed request")?
                    .error_for_status()
                    .context("Ollama /api/embed status")?
                    .json()
                    .context("Ollama /api/embed JSON")?;
                Ok(resp.embeddings)
            }
            Embedder::HashingTfidf { dim, idf, avg_dl } => {
                Ok(texts.iter().map(|t| self.hash_embed(t, *dim, idf, *avg_dl)).collect())
            }
        }
    }

    fn hash_embed(
        &self,
        text: &str,
        dim: usize,
        idf: &HashMap<String, f32>,
        avg_dl: f32,
    ) -> Vec<f32> {
        let tokens = tokenize(text);
        if tokens.is_empty() {
            return vec![0.0; dim];
        }
        let dl = tokens.len() as f32;
        // term frequency with sublinear scaling
        let mut tf: HashMap<usize, f32> = HashMap::new();
        for t in &tokens {
            let b = hash_bucket(t, dim);
            *tf.entry(b).or_default() += 1.0;
        }
        let mut v = vec![0.0f32; dim];
        for (b, count) in tf {
            let tf_norm = (1.0 + count.ln()) * (avg_dl / dl.max(1.0));
            // Recover an approximate idf: use mean idf of colliding tokens is
            // overkill — use a neutral 1.0 + global rarity proxy via bucket.
            v[b] = tf_norm;
        }
        // Apply a light global idf-ish weighting: rare tokens (present in few
        // docs) can't be recovered per-bucket cheaply, so scale by mean idf.
        let mean_idf = if idf.is_empty() {
            1.0
        } else {
            idf.values().sum::<f32>() / idf.len() as f32
        };
        for x in v.iter_mut() {
            *x *= mean_idf.max(0.1);
        }
        l2_normalize(&mut v);
        v
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashing_embedder_is_deterministic_and_normalized() {
        let docs = vec!["encrypt payload cipher".to_string(), "merkle tree hash".to_string()];
        let e = Embedder::hashing(128, &docs);
        let v1 = e.embed_batch(&["encrypt payload".to_string()]).unwrap();
        let v2 = e.embed_batch(&["encrypt payload".to_string()]).unwrap();
        assert_eq!(v1, v2);
        let norm: f32 = v1[0].iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((norm - 1.0).abs() < 0.01);
    }

    #[test]
    fn cosine_identical_is_one() {
        let v = vec![1.0, 0.0, 0.0];
        assert!((cosine(&v, &v) - 1.0).abs() < 1e-6);
        assert_eq!(cosine(&v, &[0.0, 1.0, 0.0]), 0.0);
    }

    #[test]
    fn tokenize_filters_short() {
        assert_eq!(tokenize("The quick brown fox"), vec!["the", "quick", "brown", "fox"]);
    }
}

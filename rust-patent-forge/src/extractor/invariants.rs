//! Singularity vectors and non-obviousness scoring.
//!
//! Each extracted code unit is described by a `SingularityVector` — a bag of
//! technical features whose weighted combination estimates how far the unit
//! sits from trivial/standard-library patterns (the "obviousness threshold").

use serde::{Deserialize, Serialize};

/// Kind of code unit an invariant was extracted from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ItemKind {
    Struct,
    Enum,
    Trait,
    Interface,
    Class,
    Function,
    Method,
    Module,
    TypeAlias,
    Impl,
    Other,
}

/// Dual-track disclosure classification (Claim 3 of the patent).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DisclosureLayer {
    /// Layer 1 — Patent Public Track: high-level architecture, interface
    /// protocols, orchestration methods detectable externally.
    PatentPublic,
    /// Layer 2 — Trade Secret Track: internal coefficients, inference
    /// weights, low-level kernel optimizations, anti-cheat heuristics.
    TradeSecret,
}

/// Feature vector describing the technical singularity of a code unit.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SingularityVector {
    /// Number of public items in the containing file.
    pub items_in_file: usize,
    /// Number of trait/interface implementations detected.
    pub trait_impls: usize,
    /// Number of public functions/methods detected.
    pub public_functions: usize,
    /// `unsafe` blocks/keywords in the file.
    pub unsafe_blocks: usize,
    /// `async`/`await` usages in the file.
    pub async_blocks: usize,
    /// References to cryptographic primitives (sha, aes, hmac, sign...).
    pub crypto_refs: usize,
    /// References to concurrency primitives (spawn, mutex, channel, atomic).
    pub concurrency_refs: usize,
    /// External dependencies declared by the repo manifest.
    pub dependency_count: usize,
    /// Lines of code in the file (rough proxy for complexity).
    pub loc: usize,
}

/// A technical invariant extracted from the codebase — the atom that feeds
/// novelty scoring, prior-art matching and claim synthesis.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Invariant {
    /// Stable identifier: `lang:path:name`.
    pub id: String,
    pub name: String,
    pub kind: ItemKind,
    /// Repo-relative file path.
    pub file: String,
    pub language: crate::ingest::Language,
    /// Best-effort signature line (first line of the item).
    pub signature: String,
    /// Keywords derived from the identifier (snake/camel split + substrings).
    pub keywords: Vec<String>,
    pub vector: SingularityVector,
    /// Non-obviousness score in `[0.0, 1.0]` — higher means more novel.
    pub novelty_score: f32,
    /// Dual-track classification.
    pub layer: DisclosureLayer,
    /// Doc-comment text preceding the item (///, //, #, * lines), when present.
    /// Feeds semantic prior-art matching and invention-aware claim drafting.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc: Option<String>,
}

/// Tokens whose presence in a name/file-path marks a unit as trade-secret
/// material (Layer 2): internal coefficients, weights, secrets, heuristics.
pub const SECRET_MARKERS: &[&str] = &[
    "coef", "coeff", "weight", "secret", "token", "password", "passwd", "credential",
    "private_key", "apikey", "api_key", "hmac_key", "salt", "nonce_table",
    "internal", "heuristic", "magic", "obfusc", "anti_cheat", "anticheat",
    "proprietary", "confidential", "kernel", "asm", "intrinsic",
    "encrypt", "decrypt", "cipher", "crypto",
];

/// Classify an item into the dual-track disclosure layers.
pub fn classify_layer(name: &str, file_path: &str, signature: &str) -> DisclosureLayer {
    let haystack = format!("{} {} {}", name, file_path, signature).to_lowercase();
    let underscore = haystack.replace(['-', '.', '/'], "_");
    for marker in SECRET_MARKERS {
        if haystack.contains(marker) || underscore.contains(marker) {
            return DisclosureLayer::TradeSecret;
        }
    }
    DisclosureLayer::PatentPublic
}

/// Estimate non-obviousness in `[0.0, 1.0]` from a singularity vector.
///
/// Weighted sum of rare-feature signals, then squashed with `tanh`-like
/// saturation so a single feature can't max out the score.
pub fn obviousness_score(v: &SingularityVector) -> f32 {
    // Raw weighted signal.
    let mut s = 0.0f32;
    s += (v.trait_impls.min(10) as f32) * 0.06;
    s += (v.public_functions.min(40) as f32) * 0.008;
    s += (v.unsafe_blocks.min(10) as f32) * 0.05;
    s += (v.async_blocks.min(20) as f32) * 0.02;
    s += (v.crypto_refs.min(15) as f32) * 0.05;
    s += (v.concurrency_refs.min(20) as f32) * 0.025;
    s += ((v.dependency_count.min(60) as f32) / 60.0) * 0.15;
    s += ((v.loc.min(3000) as f32) / 3000.0) * 0.10;
    s += (v.items_in_file.min(30) as f32) * 0.01;

    // Saturating squash into [0,1]: 1 - e^-s keeps extremes bounded.
    1.0 - (-s).exp()
}

/// Split an identifier into lowercase keyword tokens, camel/snake aware.
///
/// `parseHTTPResponse_v2` → `["parse", "http", "response", "v2"]`.
pub fn keywords_of(name: &str) -> Vec<String> {
    let chars: Vec<char> = name.chars().collect();
    let len = chars.len();
    let mut out = Vec::new();
    let mut i = 0;
    while i < len {
        let c = chars[i];
        if c == '_' || c == '-' || c == ' ' {
            i += 1;
            continue;
        }
        let start = i;
        if c.is_uppercase() {
            // Consume an uppercase run (acronym).
            while i < len && chars[i].is_uppercase() {
                i += 1;
            }
            let run = i - start;
            if run == 1 {
                // Single capitalized word: also take the lowercase tail.
                while i < len && (chars[i].is_lowercase() || chars[i].is_ascii_digit()) {
                    i += 1;
                }
            } else if i < len && chars[i].is_lowercase() {
                // Acronym followed by a word: last capital starts the next token.
                i -= 1;
            }
        } else {
            // Lowercase/digit/symbol run (e.g. `$`, `jQuery`-style names):
            // consume everything that isn't an uppercase boundary or a
            // word delimiter — must always advance `i`.
            while i < len {
                let ch = chars[i];
                if ch.is_uppercase() || ch == '_' || ch == '-' || ch == ' ' {
                    break;
                }
                i += 1;
            }
        }
        if i > start {
            out.push(chars[start..i].iter().collect::<String>().to_lowercase());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rich_vector_scores_higher_than_poor() {
        let mut rich = SingularityVector::default();
        rich.trait_impls = 8;
        rich.unsafe_blocks = 4;
        rich.crypto_refs = 6;
        rich.concurrency_refs = 10;
        rich.dependency_count = 40;
        rich.loc = 900;

        let mut poor = SingularityVector::default();
        poor.public_functions = 2;
        poor.loc = 40;

        assert!(obviousness_score(&rich) > obviousness_score(&poor));
        assert!(obviousness_score(&rich) <= 1.0);
    }

    #[test]
    fn layer_classification() {
        assert_eq!(
            classify_layer("encrypt_payload", "src/crypto.rs", "fn encrypt_payload"),
            DisclosureLayer::TradeSecret
        );
        assert_eq!(
            classify_layer("PredictionEngine", "src/engine/mod.rs", "pub struct"),
            DisclosureLayer::PatentPublic
        );
    }

    #[test]
    fn keyword_splitting() {
        assert_eq!(
            keywords_of("parseHTTPResponse_v2"),
            vec!["parse", "http", "response", "v2"]
        );
        assert_eq!(keywords_of("foo_bar"), vec!["foo", "bar"]);
    }

    #[test]
    fn keyword_splitting_never_hangs_on_symbols() {
        // `$` is a valid JS/TS identifier char but neither upper/lower/digit —
        // regression test for an infinite loop found in generatorEngine.ts.
        assert_eq!(keywords_of("$"), vec!["$"]);
        assert_eq!(keywords_of("use$Entity"), vec!["use$", "entity"]);
        assert_eq!(keywords_of("jQuery"), vec!["j", "query"]);
    }
}

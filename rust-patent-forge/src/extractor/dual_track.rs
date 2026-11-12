//! Dual-track disclosure classifier (Claim 3).
//!
//! Splits extracted units into:
//! - **Layer 1 / PatentPublic**: externally detectable architecture,
//!   interface protocols, orchestration methods → eligible for the patent
//!   application draft.
//! - **Layer 2 / TradeSecret**: internal coefficients, inference weights,
//!   low-level optimizations, anti-cheat heuristics → sealed under DTSA-style
//!   trade-secret protection, never included in the public claim draft.

use super::invariants::{classify_layer, DisclosureLayer};

/// Classify an extracted item into its disclosure layer.
///
/// Thin wrapper over [`invariants::classify_layer`] kept as a separate module
/// so the dual-track policy can grow (e.g. per-directory overrides) without
/// touching the scoring code.
pub fn classify_layer_pub(name: &str, file_path: &str, signature: &str) -> DisclosureLayer {
    classify_layer(name, file_path, signature)
}

/// Partition a set of items into (patent_public, trade_secret).
pub fn partition<'a, T>(
    items: &'a [T],
    layer_of: impl Fn(&T) -> DisclosureLayer,
) -> (Vec<&'a T>, Vec<&'a T>) {
    let mut public = Vec::new();
    let mut secret = Vec::new();
    for item in items {
        match layer_of(item) {
            DisclosureLayer::PatentPublic => public.push(item),
            DisclosureLayer::TradeSecret => secret.push(item),
        }
    }
    (public, secret)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partitions_correctly() {
        let items = [
            ("Engine", "src/engine.rs", "pub struct Engine"),
            ("model_weights", "src/internal/weights.rs", "static W: [f32; 8]"),
        ];
        let (public, secret) = partition(&items, |(n, f, s)| classify_layer_pub(n, f, s));
        assert_eq!(public.len(), 1);
        assert_eq!(secret.len(), 1);
    }
}

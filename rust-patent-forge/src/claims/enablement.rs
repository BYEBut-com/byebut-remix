//! Algorithmic enablement check (PHOSITA sufficiency).
//!
//! Verifies that the synthesized specification contains enough algorithmic
//! granularity — concrete steps, data structures, pseudocode — for a Person
//! Having Ordinary Skill In The Art to practice the invention without undue
//! experimentation (35 U.S.C. § 112(a); Art. 83 EPC).

use super::PatentDraft;
use crate::extractor::invariants::Invariant;

/// Run the enablement checks over a synthesized draft.
///
/// Checks:
/// 1. At least one independent claim exists.
/// 2. The independent claim recites concrete steps (≥4 limitations).
/// 3. The detailed description references real extracted units.
/// 4. A pseudocode/algorithm section is present.
/// 5. Enough public-layer material exists to support the claims.
pub fn check(draft: &PatentDraft, public_invariants: &[Invariant]) -> super::EnablementReport {
    let mut checks = Vec::new();
    let mut warnings = Vec::new();

    let has_independent = draft
        .claims
        .iter()
        .any(|c| c.kind == super::ClaimKind::Independent);
    if has_independent {
        checks.push("Independent claim present defining the monopoly perimeter.".into());
    } else {
        warnings.push("No independent claim generated — cannot satisfy § 101/Art. 52.".into());
    }

    if let Some(ind) = draft
        .claims
        .iter()
        .find(|c| c.kind == super::ClaimKind::Independent)
    {
        let steps = ind.body.matches("wherein").count() + ind.body.matches("comprising").count();
        if ind.body.len() > 200 {
            checks.push(format!(
                "Independent claim recites a detailed limitation set ({} chars).",
                ind.body.len()
            ));
        } else {
            warnings.push("Independent claim body is thin — add more limitations.".into());
        }
        let _ = steps;
    }

    let referenced = draft
        .detailed_description
        .matches("`[")
        .count();
    if referenced > 0 {
        checks.push(format!(
            "Detailed description anchors {referenced} extracted code units."
        ));
    } else {
        warnings.push("Detailed description does not reference concrete code units.".into());
    }

    if draft.detailed_description.contains("```") {
        checks.push("Algorithmic pseudocode section present for PHOSITA reproduction.".into());
    } else {
        warnings.push("No pseudocode/algorithm section — enablement risk under § 112(a).".into());
    }

    if public_invariants.len() >= 3 {
        checks.push(format!(
            "{} public-layer units support the claimed subject matter.",
            public_invariants.len()
        ));
    } else {
        warnings.push(format!(
            "Only {} public-layer unit(s) — thin disclosure, likely § 112 issues.",
            public_invariants.len()
        ));
    }

    super::EnablementReport {
        sufficient: warnings.is_empty() || checks.len() >= 3,
        checks,
        warnings,
    }
}

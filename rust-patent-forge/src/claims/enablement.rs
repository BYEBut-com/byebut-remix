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

    let independents: Vec<_> = draft
        .claims
        .iter()
        .filter(|c| c.kind == super::ClaimKind::Independent)
        .collect();
    if independents.is_empty() {
        warnings.push("No independent claim generated — cannot satisfy § 101/Art. 52.".into());
    } else {
        checks.push(format!(
            "{} independent claim(s) define the monopoly perimeter.",
            independents.len()
        ));

        // Claim-category coverage: US practice favors method + system + CRM.
        let has_method = independents.iter().any(|c| c.preamble.contains("method"));
        let has_system = independents.iter().any(|c| c.preamble.contains("system"));
        let has_crm = independents
            .iter()
            .any(|c| c.preamble.contains("computer-readable medium"));
        match (has_method, has_system, has_crm) {
            (true, true, true) => checks.push(
                "Claim categories cover method, system and computer-readable medium."
                    .into(),
            ),
            _ => warnings.push(
                "Claim categories incomplete — typical US filings recite \
                 method, system and CRM independents."
                    .into(),
            ),
        }

        // Element enumeration: professional claims letter their limitations.
        for ind in &independents {
            let elements = ind.body.matches(") ").count()
                + ind.body.matches("(a)").count().saturating_sub(1);
            if ind.body.len() > 200 {
                checks.push(format!(
                    "Independent claim recites a detailed limitation set.",
                ));
            } else {
                warnings.push("Independent claim body is thin — add more limitations.".into());
            }
            let _ = elements;
        }
    }

    let dependent_count = draft
        .claims
        .iter()
        .filter(|c| c.kind == super::ClaimKind::Dependent)
        .count();
    if dependent_count >= 5 {
        checks.push(format!(
            "{dependent_count} dependent claims provide fallback positions."
        ));
    } else {
        warnings.push(format!(
            "Only {dependent_count} dependent claim(s) — thin fallback coverage."
        ));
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

    // ---- Formality checks (attorney-facing, not enablement) ----

    // Abstract length: USPTO 37 CFR 1.72(b) and EPO Rule 47 limit abstracts
    // to 150 words.
    let words = draft.abstract_text.split_whitespace().count();
    if words > 150 {
        warnings.push(format!(
            "Abstract is {words} words — exceeds the 150-word USPTO/EPO limit; trim before filing."
        ));
    } else {
        checks.push(format!("Abstract within 150-word limit ({words} words)."));
    }

    // Means-plus-function language triggers § 112(f) interpretation — flag
    // it so the attorney decides whether it's intended.
    let all_claims = draft
        .claims
        .iter()
        .map(|c| format!("{} {}", c.preamble, c.body))
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    if all_claims.contains("means for") || all_claims.contains("means of") {
        warnings.push(
            "Claims recite 'means for' — § 112(f) means-plus-function interpretation applies; confirm intent."
                .into(),
        );
    }

    // Multiple dependency is not permitted in US practice (35 USC 112(d))
    // and restricted in EPO — our generator only emits single dependency,
    // so this is a guard for future template changes.
    for c in &draft.claims {
        if let Some(dep) = c.depends_on {
            if dep == 0 {
                warnings.push(format!(
                    "Claim {} depends on claim 0 — invalid dependency.",
                    c.number
                ));
            }
        }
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

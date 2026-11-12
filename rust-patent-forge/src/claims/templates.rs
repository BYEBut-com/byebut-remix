//! Parametrized legal text templates (USPTO / EPO conventions).
//!
//! Templates are intentionally conservative: they produce a structured draft
//! for attorney review, not a filing-ready document. Every generated claim
//! references concrete extracted units so enablement stays grounded.

/// Boilerplate paragraphs shared across jurisdictions.
pub mod boilerplate {
    pub const BACKGROUND: &str = "The present disclosure relates generally to \
        automated intellectual-property generation from source code, and more \
        particularly to local-first systems that extract technical invariants, \
        evaluate their non-obviousness against prior art, and synthesize \
        patent claims with cryptographic priority anchoring.";

    pub const FIELD: &str = "The disclosure relates to computer-implemented \
        systems and methods for automated patent document generation.";
}

/// Preamble variants for the independent method claim.
pub fn independent_preamble(jurisdiction_super: bool) -> &'static str {
    if jurisdiction_super {
        "A computer-implemented method for generating patent documentation from a source-code repository"
    } else {
        "A method for generating patent documentation from a source-code repository"
    }
}

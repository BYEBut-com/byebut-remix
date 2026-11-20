//! Patent Forge — Autonomous IP & Patent Forge (Meta-Patent Engine)
//!
//! Local-first pipeline that transforms source code repositories into
//! patent-ready documents and cryptographic priority anchors.
//!
//! Four core engines (nuclei):
//! 1. [`extractor`] — Source Code Heuristic & Invariant Extractor
//! 2. [`prior_art`] — Autonomous Prior Art Differential Engine
//! 3. [`claims`] — Patent Claim Synthesis & Enablement Compiler
//! 4. [`vault`] — Cryptographic Trade Secret Anchor & Timestamping Vault
//!
//! Reference: `docs/IP_REGISTRATION_AUTONOMOUS_PATENT_FORGE_2026-10-27.md`

pub mod claims;
pub mod egress;
pub mod extractor;
pub mod forensic;
pub mod ingest;
pub mod prior_art;
pub mod registration;
pub mod report;
pub mod serve;
pub mod vault;

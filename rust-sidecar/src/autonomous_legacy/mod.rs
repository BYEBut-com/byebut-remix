//! Legacy autonomous development suite recovered from git stash@{0} (2026-09-23).
//!
//! Integrated under `autonomous_legacy` to avoid clashing with the newer
//! `crate::autonomous` module. Missing dependencies were rewired to the
//! consolidated engines (`unified_prediction_engine`, `unified_knowledge_engine`).

pub mod autonomous;
pub mod common;

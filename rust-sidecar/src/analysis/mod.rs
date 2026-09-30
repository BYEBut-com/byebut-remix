//! Analysis - SED Evaluation Engine for ByeBut System
//!
//! This module provides Strategic Engineering Design (SED) analysis
//! for validating the current state of the Rust Sidecar and ByeBut system.
//!
//! ## Layers
//! - **Static**: Source code analysis (TODOs, deprecated, patterns)
//! - **Dynamic**: Runtime checks (endpoints, circuit breakers, tests)
//! - **Report**: Consolidated findings with prioritized recommendations

pub mod sed_report;
pub mod analysis_sed;

pub use sed_report::SedAnalysisReport;
pub use analysis_sed::SedAnalysisEngine;

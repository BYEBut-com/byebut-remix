//! Build Verifier
//!
//! Executes compilation and type-check commands across all services in the
//! ByeBut monorepo, collecting results with configurable timeouts and
//! producing structured reports.
//!
//! The verifier runs a build command per service (cargo build, npm run build,
//! tsc --noEmit, pytest, vitest), enforces a per-service timeout, collects the
//! first N compilation errors, and continues verifying remaining services even
//! when one fails or times out.
//!
//! Requirements: 7.4, 7.5, 7.6

pub mod types;

pub use types::{BuildReport, BuildResult, CheckStatus, CheckType, ServiceSpec, VerifierConfig};

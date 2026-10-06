//! Headless Mode - CI/CD automation for ByeBut app generation
//!
//! Provides CLI interface for automated app generation without UI.
//! Usage: rust-sidecar --headless --app-id <id> --template <template> --output <path>
//!
//! Output: JSON with status, diagnostics, download link

pub mod cli;
pub mod executor;

pub use cli::HeadlessArgs;
pub use executor::HeadlessExecutor;

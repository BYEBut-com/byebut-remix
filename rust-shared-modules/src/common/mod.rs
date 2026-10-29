//! Common utilities and shared functionality
//!
//! This module provides shared utilities used across multiple services:
//! - In-memory storage structures
//! - Time-based validation
//! - Validation results
//! - Scoring utilities

pub mod utils;

pub use utils::{InMemoryStorage, ScoringUtils, TimeValidator, ValidationResult};

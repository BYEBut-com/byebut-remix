//! Intelligence Engine - Simplified for shared modules
//!
//! This is a simplified version for initial migration.
//! Full implementation from rust-sidecar/src/modules/intelligence_engine.rs
//! will be migrated in Phase 2.

use serde::{Deserialize, Serialize};

/// Safety classification result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetyClassification {
    pub is_safe: bool,
    pub severity: Severity,
    pub confidence: f64,
    pub reason: Option<String>,
}

impl SafetyClassification {
    pub fn safe() -> Self {
        Self {
            is_safe: true,
            severity: Severity::Low,
            confidence: 1.0,
            reason: None,
        }
    }

    pub fn unsafe_with_reason(reason: String, severity: Severity) -> Self {
        Self {
            is_safe: false,
            severity,
            confidence: 1.0,
            reason: Some(reason),
        }
    }
}

/// Severity levels for safety violations
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

/// Intelligence Engine - placeholder for full implementation
#[derive(Debug, Clone)]
pub struct IntelligenceEngine {
    pub strictness: Severity,
}

impl IntelligenceEngine {
    pub fn new(strictness: Severity) -> Self {
        Self { strictness }
    }

    /// Analyze content for safety (simplified implementation)
    pub fn analyze_content(&self, _content: &str) -> SafetyClassification {
        // Placeholder - full implementation will be migrated
        SafetyClassification::safe()
    }
}

impl Default for IntelligenceEngine {
    fn default() -> Self {
        Self::new(Severity::Medium)
    }
}

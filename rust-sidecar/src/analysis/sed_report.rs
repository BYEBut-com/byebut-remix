//! SED Analysis Report - Data structures for Strategic Engineering Design evaluation
//!
//! Defines the complete report schema that describes the current state of the
//! ByeBut Rust Sidecar and Express Bridge.

use serde::{Deserialize, Serialize};

// ─────────────────────────────────────────────────────────
// Top-level report
// ─────────────────────────────────────────────────────────

/// Complete SED evaluation report for ByeBut system.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SedAnalysisReport {
    /// ISO-8601 timestamp of when the report was generated.
    pub timestamp: String,
    /// Analysis of the Rust Sidecar components.
    pub rust_sidecar: RustSidecarAnalysis,
    /// Analysis of the Express Bridge connectivity.
    pub express_bridge: ExpressBridgeAnalysis,
    /// Overall system health derived from all sub-analyses.
    pub overall_status: OverallStatus,
    /// Prioritized recommendations for next steps.
    pub recommendations: Vec<Recommendation>,
}

// ─────────────────────────────────────────────────────────
// Rust Sidecar analysis
// ─────────────────────────────────────────────────────────

/// Aggregated analysis of all Rust Sidecar components.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RustSidecarAnalysis {
    /// Status of each of the 5 core superpowers.
    pub five_superpowers: Vec<SuperpowerStatus>,
    /// Consolidation status of deprecated modules.
    pub modules_consolidation: Vec<ModuleConsolidationStatus>,
    /// Modules flagged as deprecated.
    pub deprecated_modules: Vec<DeprecatedModule>,
    /// TODO items found in source files.
    pub todo_items: Vec<TodoItem>,
}

/// Status of a single Rust superpower.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuperpowerStatus {
    /// Canonical name of the superpower.
    pub name: SuperpowerName,
    /// Whether the superpower is fully operational, partial, or absent.
    pub status: ComponentStatus,
    /// Confidence score for the status assessment (0.0 – 1.0).
    pub confidence: f64,
    /// Concrete evidence supporting the status (file paths, test names, etc.).
    pub evidence: Vec<String>,
}

/// Canonical identifiers for the 5 Rust superpowers.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SuperpowerName {
    LocalAi,
    CryptoEnvelope,
    RuleEngine,
    Co2Tracker,
    SecuritySentry,
}

/// Generic three-state component health.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ComponentStatus {
    /// Fully implemented and operational.
    Live,
    /// Implemented but missing features or tests.
    Partial,
    /// Not implemented or unreachable.
    Missing,
}

/// Consolidation status for a pair of deprecated → consolidated modules.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleConsolidationStatus {
    /// Name of the new consolidated module (e.g. `wellness_engine`).
    pub consolidated_module: String,
    /// Names of the deprecated source modules (e.g. `["curfew_engine", "habit_tracker"]`).
    pub deprecated_modules: Vec<String>,
    /// How far along the migration is.
    pub migration_status: MigrationStatus,
    /// Evidence supporting the migration assessment.
    pub evidence: Vec<String>,
}

/// Migration completeness for a module consolidation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MigrationStatus {
    Complete,
    Partial,
    Pending,
}

/// A module that has been marked deprecated.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeprecatedModule {
    /// Module name.
    pub name: String,
    /// ISO-8601 date when deprecation was introduced, if known.
    pub deprecation_date: Option<String>,
    /// Name of the replacement module, if any.
    pub replacement: Option<String>,
    /// Number of active usage sites found in source.
    pub usage_count: usize,
}

/// A TODO / FIXME / HACK item found in source files.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TodoItem {
    /// Relative path of the source file.
    pub file: String,
    /// 1-indexed line number.
    pub line: usize,
    /// Semantic category for grouping and filtering.
    pub category: TodoCategory,
    /// Human-readable description of the pending work.
    pub description: String,
    /// Business priority of this item.
    pub priority: Priority,
}

/// Category tags for TODO items.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TodoCategory {
    AutonomousAgent,
    TrainingEngine,
    DeprecatedEngine,
    Other,
}

// ─────────────────────────────────────────────────────────
// Express Bridge analysis
// ─────────────────────────────────────────────────────────

/// Runtime status of the Express Bridge (rustBridge.ts).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpressBridgeAnalysis {
    /// Whether the bridge can reach the Rust Sidecar.
    pub rust_bridge_status: BridgeStatus,
    /// Current circuit breaker state.
    pub circuit_breaker_status: CircuitBreakerState,
    /// Whether the fallback path is currently active.
    pub fallback_status: FallbackStatus,
    /// Whether recent requests completed within the timeout budget.
    pub timeout_status: TimeoutStatus,
}

/// Connectivity state between Express and Rust.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BridgeStatus {
    Connected,
    Disconnected,
    Degraded,
}

/// Circuit breaker state per the Hystrix/Polly pattern.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CircuitBreakerState {
    /// Normal operation – requests flow through.
    Closed,
    /// Sidecar is down – all requests short-circuit to fallback.
    Open,
    /// Probing recovery – one probe request allowed.
    HalfOpen,
}

/// Whether the fallback response path is engaged.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FallbackStatus {
    Active,
    Inactive,
}

/// Whether recent requests completed within configured timeout.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TimeoutStatus {
    WithinLimits,
    TimeoutExceeded,
    Unknown,
}

// ─────────────────────────────────────────────────────────
// Shared enums and recommendations
// ─────────────────────────────────────────────────────────

/// System-wide health summary.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OverallStatus {
    /// All critical components are operational.
    Healthy,
    /// Some components are degraded but the system is functional.
    Degraded,
    /// Critical components are down; immediate action required.
    Critical,
}

/// Priority levels for TODO items and recommendations (P0 = most urgent).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
pub enum Priority {
    P0,
    P1,
    P2,
}

/// An actionable recommendation produced by the SED engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Recommendation {
    /// Business priority.
    pub priority: Priority,
    /// Short title (≤ 80 chars).
    pub title: String,
    /// Detailed explanation of the issue and suggested fix.
    pub description: String,
    /// Rough implementation effort.
    pub effort: EffortLevel,
    /// Expected business/technical impact.
    pub impact: ImpactLevel,
}

/// Rough effort estimate for a recommendation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EffortLevel {
    Low,
    Medium,
    High,
}

/// Expected impact of addressing a recommendation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ImpactLevel {
    High,
    Medium,
    Low,
}

// ─────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    /// Verify that a minimal SedAnalysisReport round-trips through JSON without data loss.
    #[test]
    fn test_sed_report_serialization_round_trip() {
        let report = SedAnalysisReport {
            timestamp: "2026-09-05T00:00:00Z".to_string(),
            rust_sidecar: RustSidecarAnalysis {
                five_superpowers: vec![SuperpowerStatus {
                    name: SuperpowerName::LocalAi,
                    status: ComponentStatus::Live,
                    confidence: 0.95,
                    evidence: vec!["local_ai.rs exists".to_string()],
                }],
                modules_consolidation: vec![],
                deprecated_modules: vec![],
                todo_items: vec![],
            },
            express_bridge: ExpressBridgeAnalysis {
                rust_bridge_status: BridgeStatus::Connected,
                circuit_breaker_status: CircuitBreakerState::Closed,
                fallback_status: FallbackStatus::Inactive,
                timeout_status: TimeoutStatus::WithinLimits,
            },
            overall_status: OverallStatus::Healthy,
            recommendations: vec![],
        };

        let json = serde_json::to_string(&report).expect("serialization must succeed");
        let restored: SedAnalysisReport =
            serde_json::from_str(&json).expect("deserialization must succeed");

        assert_eq!(restored.overall_status, OverallStatus::Healthy);
        assert_eq!(restored.rust_sidecar.five_superpowers.len(), 1);
        assert_eq!(
            restored.rust_sidecar.five_superpowers[0].name,
            SuperpowerName::LocalAi
        );
    }

    /// OverallStatus::Critical is the highest severity level.
    #[test]
    fn test_overall_status_critical_is_distinct() {
        assert_ne!(OverallStatus::Critical, OverallStatus::Healthy);
        assert_ne!(OverallStatus::Critical, OverallStatus::Degraded);
    }

    /// Priority ordering: P0 < P1 < P2 (P0 is most urgent).
    #[test]
    fn test_priority_ordering() {
        assert!(Priority::P0 < Priority::P1);
        assert!(Priority::P1 < Priority::P2);
    }
}

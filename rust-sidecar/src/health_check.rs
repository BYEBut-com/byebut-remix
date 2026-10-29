// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Health Check Module for Autonomous Development Agent Modules
//!
//! Provides trait and utilities for monitoring health and stability of autonomous modules.
//! Each module can report its health status and define stability criteria that must be met
//! before the module is considered production-ready.

use async_trait::async_trait;
use serde::{Deserialize, Serialize};

/// Health status of a module
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum HealthStatus {
    /// Module is healthy and operating normally
    Healthy,
    /// Module is operational but experiencing degradation
    Degraded(String),
    /// Module is unhealthy or non-operational
    Unhealthy(String),
}

/// Stability criteria that a module must meet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum StabilityCriterion {
    /// Code compiles without errors
    CompilationOk,
    /// All tests pass
    AllTestsPassed,
    /// No known panics or crashes
    NoPanicKnown,
    /// Minimum code coverage percentage (0.0-1.0)
    MinimumCoverage(f32),
    /// Performance benchmark name and result
    PerformanceBenchmark(String),
}

/// Health check trait for autonomous development agent modules
#[async_trait]
pub trait HealthCheck: Send + Sync {
    /// Get unique module name
    fn name(&self) -> &str;

    /// Perform health check on the module
    async fn health_check(&self) -> anyhow::Result<HealthStatus>;

    /// Get stability criteria required for this module
    fn stability_criteria(&self) -> Vec<StabilityCriterion>;

    /// Get current stability score (0.0 = unstable, 1.0 = production-ready)
    async fn stability_score(&self) -> f32 {
        0.5 // Default: half stable
    }
}

/// Health check result with metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthCheckResult {
    pub module_name: String,
    pub status: HealthStatus,
    pub stability_score: f32,
    pub criteria_met: usize,
    pub criteria_total: usize,
    pub timestamp: String,
}

impl HealthCheckResult {
    /// Check if module is stable enough for production
    pub fn is_stable_for_production(&self) -> bool {
        self.status == HealthStatus::Healthy && self.stability_score >= 0.8
    }
}

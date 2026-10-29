// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Coverage Graph

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RouteCoverageGraph {
    pub total_declared_routes: usize,
    pub active_routes: usize,
    pub orphan_routes: usize,
    pub coverage_ratio: f64,
}

impl RouteCoverageGraph {
    pub fn calculate(total: usize, active: usize, orphan: usize) -> Self {
        let coverage_ratio = if total > 0 { active as f64 / total as f64 } else { 1.0 };
        Self {
            total_declared_routes: total,
            active_routes: active,
            orphan_routes: orphan,
            coverage_ratio,
        }
    }
}

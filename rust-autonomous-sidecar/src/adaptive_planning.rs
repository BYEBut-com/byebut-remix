//! Adaptive Planning Module
//!
//! Enables agents to adapt their plans in real-time:
//! - Dynamic plan adjustment
//! - Real-time re-evaluation
//! - Resource-aware planning
//! - Multi-path planning
//! - Plan optimization

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Adaptive plan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptivePlan {
    pub plan_id: String,
    pub steps: Vec<PlanStep>,
    pub resource_allocation: ResourceAllocation,
    pub alternatives: Vec<AlternativePlan>,
    pub success_probability: f64,
}

/// Plan step
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanStep {
    pub step_id: String,
    pub action: String,
    pub dependencies: Vec<String>,
    pub estimated_duration_ms: u64,
    pub required_resources: Vec<ResourceRequirement>,
    pub fallback_action: Option<String>,
}

/// Resource allocation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceAllocation {
    pub cpu_alloc: f64,
    pub memory_alloc_mb: u64,
    pub disk_alloc_mb: u64,
    pub network_alloc_mbps: f64,
}

/// Resource requirement
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceRequirement {
    pub resource_type: ResourceType,
    pub amount: f64,
    pub critical: bool,
}

/// Resource type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ResourceType {
    CPU,
    Memory,
    Disk,
    Network,
    GPU,
    TPU,
    Accelerator,
    Storage,
    Bandwidth,
    Latency,
}

/// Alternative plan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlternativePlan {
    pub plan_id: String,
    pub description: String,
    pub tradeoffs: Vec<String>,
    pub success_probability: f64,
}

/// Adaptive planner
pub struct AdaptivePlanner {
    pub plan_history: HashMap<String, Vec<AdaptivePlan>>,
    pub success_tracking: HashMap<String, f64>,
}

impl AdaptivePlanner {
    pub fn new() -> Self {
        Self {
            plan_history: HashMap::new(),
            success_tracking: HashMap::new(),
        }
    }

    pub fn create_plan(
        &self,
        goal: &str,
        constraints: &HashMap<String, String>,
    ) -> AdaptivePlan {
        let steps = self.generate_steps(goal, constraints);
        let resource_allocation = self.allocate_resources(&steps);
        let alternatives = self.generate_alternatives(&steps);
        let success_probability = self.estimate_success(&steps, constraints);

        AdaptivePlan {
            plan_id: format!("plan-{}", chrono::Utc::now().timestamp_millis()),
            steps,
            resource_allocation,
            alternatives,
            success_probability,
        }
    }

    pub fn adapt_plan(
        &mut self,
        plan: AdaptivePlan,
        feedback: &PlanFeedback,
    ) -> AdaptivePlan {
        let mut adapted = plan;
        
        adapted.success_probability = self.adjust_probability(&adapted, feedback);
        
        if feedback.should_replan {
            adapted.steps = self.regenerate_steps(&adapted, feedback);
        }
        
        self.record_plan(adapted.clone(), feedback);
        
        adapted
    }

    fn generate_steps(
        &self,
        goal: &str,
        _constraints: &HashMap<String, String>,
    ) -> Vec<PlanStep> {
        vec![
            PlanStep {
                step_id: "step-1".to_string(),
                action: format!("Analyze: {}", goal),
                dependencies: vec![],
                estimated_duration_ms: 1000,
                required_resources: vec![ResourceRequirement {
                    resource_type: ResourceType::CPU,
                    amount: 10.0,
                    critical: true,
                }],
                fallback_action: Some("Use cached analysis".to_string()),
            },
            PlanStep {
                step_id: "step-2".to_string(),
                action: "Execute action".to_string(),
                dependencies: vec!["step-1".to_string()],
                estimated_duration_ms: 2000,
                required_resources: vec![ResourceRequirement {
                    resource_type: ResourceType::Memory,
                    amount: 512.0,
                    critical: true,
                }],
                fallback_action: Some("Retry with reduced scope".to_string()),
            },
        ]
    }

    fn allocate_resources(&self, steps: &[PlanStep]) -> ResourceAllocation {
        let cpu_req: f64 = steps.iter()
            .flat_map(|s| s.required_resources.iter())
            .filter(|r| r.resource_type == ResourceType::CPU)
            .map(|r| r.amount)
            .sum();
        
        let mem_req: f64 = steps.iter()
            .flat_map(|s| s.required_resources.iter())
            .filter(|r| r.resource_type == ResourceType::Memory)
            .map(|r| r.amount)
            .sum();

        ResourceAllocation {
            cpu_alloc: cpu_req * 1.2,
            memory_alloc_mb: mem_req as u64 * 2,
            disk_alloc_mb: 1024,
            network_alloc_mbps: 100.0,
        }
    }

    fn generate_alternatives(&self, steps: &[PlanStep]) -> Vec<AlternativePlan> {
        vec![
            AlternativePlan {
                plan_id: "alt-1".to_string(),
                description: "Parallel execution".to_string(),
                tradeoffs: vec!["Higher resource usage".to_string(), "Faster completion".to_string()],
                success_probability: 0.85,
            },
        ]
    }

    fn estimate_success(&self, steps: &[PlanStep], _constraints: &HashMap<String, String>) -> f64 {
        let has_fallbacks = steps.iter().any(|s| s.fallback_action.is_some());
        if has_fallbacks {
            0.85
        } else {
            0.70
        }
    }

    fn adjust_probability(&self, plan: &AdaptivePlan, feedback: &PlanFeedback) -> f64 {
        if feedback.success {
            plan.success_probability * 1.05
        } else {
            plan.success_probability * 0.95
        }
    }

    fn regenerate_steps(&self, plan: &AdaptivePlan, feedback: &PlanFeedback) -> Vec<PlanStep> {
        let mut steps = plan.steps.clone();
        
        if let Some(failed_step) = &feedback.failed_step {
            if let Some(step) = steps.iter_mut().find(|s| &s.step_id == failed_step) {
                if let Some(fallback) = &step.fallback_action {
                    step.action = fallback.clone();
                }
            }
        }
        
        steps
    }

    fn record_plan(&mut self, plan: AdaptivePlan, feedback: &PlanFeedback) {
        let success = if feedback.success { 1.0 } else { 0.0 };
        
        let plan_id = plan.plan_id.clone();
        self.plan_history
            .entry(plan_id.clone())
            .or_insert_with(Vec::new)
            .push(plan);

        self.success_tracking
            .entry(plan_id)
            .and_modify(|acc| *acc = (*acc * 0.9) + (success * 0.1))
            .or_insert(success);
    }
}

impl Default for AdaptivePlanner {
    fn default() -> Self {
        Self::new()
    }
}

/// Plan feedback
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanFeedback {
    pub success: bool,
    pub should_replan: bool,
    pub failed_step: Option<String>,
    pub reason: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_adaptive_planner() {
        let planner = AdaptivePlanner::new();
        let constraints = HashMap::new();
        let plan = planner.create_plan("test goal", &constraints);
        assert!(!plan.steps.is_empty());
    }
}

//! Multi-Agent Orchestrator - Orquestación de Agentes con NEXUS
//!
//! Este módulo implementa el orquestador multi-agente que utiliza NEXUS
//! para enrutamiento, balanceo de carga y ejecución de pipelines concurrentes.

use super::{
    AutoRepairAgent, DebtTrackerAgent, DependencyFixAgent, SecurityAgent, Subagent,
    SubagentResult, Task, TestExecutionAgent,
};
use crate::modules::nexus_integration::NexusIntegration;
use std::collections::HashMap;
use std::sync::Arc;

pub struct MultiAgentOrchestrator {
    agents: HashMap<String, Box<dyn Subagent>>,
    nexus: Arc<NexusIntegration>,
}

impl MultiAgentOrchestrator {
    pub fn new() -> Self {
        let mut agents: HashMap<String, Box<dyn Subagent>> = HashMap::new();
        agents.insert("DebtTrackerAgent".to_string(), Box::new(DebtTrackerAgent::new()));
        agents.insert("AutoRepairAgent".to_string(), Box::new(AutoRepairAgent::new()));
        agents.insert("TestExecutionAgent".to_string(), Box::new(TestExecutionAgent::new()));
        agents.insert("DependencyFixAgent".to_string(), Box::new(DependencyFixAgent::new()));
        agents.insert("SecurityAgent".to_string(), Box::new(SecurityAgent::new()));

        Self {
            agents,
            nexus: Arc::new(NexusIntegration::new()),
        }
    }

    pub async fn execute_pipeline(&self, pipeline: Vec<Task>) -> Vec<SubagentResult> {
        let mut results = Vec::new();
        for task in &pipeline {
            let res = self.execute_task(task).await;
            results.push(res);
        }
        results
    }

    pub async fn execute_task(&self, task: &Task) -> SubagentResult {
        let agent_name = self.resolve_agent(task);

        if let Some(agent) = self.agents.get(&agent_name) {
            agent.execute(task).await
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                agent_name,
                "Agent not found or registered in MultiAgentOrchestrator".to_string(),
                0,
            )
        }
    }

    pub fn resolve_agent(&self, task: &Task) -> String {
        let normalized = task.task_type.to_ascii_lowercase();

        // 1. Consultar routing de NEXUS primero si aplica
        if let Some(decision) = self.nexus.route_task(&task.task_id, &normalized) {
            match decision.assigned_agent_id.as_str() {
                "dianaagent" => return "DebtTrackerAgent".to_string(),
                "sparkagent" => return "AutoRepairAgent".to_string(),
                "omnitestagent" => return "TestExecutionAgent".to_string(),
                "securityagent" => return "SecurityAgent".to_string(),
                _ => {}
            }
        }

        // 2. Mapeo heurístico directo
        if normalized.contains("debt") || normalized.contains("tracking") {
            "DebtTrackerAgent".to_string()
        } else if normalized.contains("repair") || normalized.contains("fix") && !normalized.contains("dep") {
            "AutoRepairAgent".to_string()
        } else if normalized.contains("test") || normalized.contains("flaky") || normalized.contains("verify") {
            "TestExecutionAgent".to_string()
        } else if normalized.contains("dep") || normalized.contains("dependency") || normalized.contains("version") {
            "DependencyFixAgent".to_string()
        } else if normalized.contains("security") || normalized.contains("audit") || normalized.contains("compliance") {
            "SecurityAgent".to_string()
        } else {
            "DebtTrackerAgent".to_string()
        }
    }

    pub fn list_registered_agents(&self) -> Vec<String> {
        let mut keys: Vec<String> = self.agents.keys().cloned().collect();
        keys.sort();
        keys
    }
}

impl Default for MultiAgentOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

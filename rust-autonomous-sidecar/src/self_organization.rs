//! Self-Organization Module
//!
//! Enables agents to self-organize:
//! - Emergent behavior
//! - Self-assembly
//! - Dynamic roles
//! - Collective intelligence
//! - Swarm coordination

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Agent role
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AgentRole {
    Leader,
    Worker,
    Specialist,
    Coordinator,
    Observer,
    Validator,
    Optimizer,
    Explorer,
    Reproducer,
    Challenger,
}

/// Agent capability
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCapability {
    pub capability_id: String,
    pub name: String,
    pub proficiency: f64,
    pub applications: Vec<String>,
}

/// Organizational structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrganizationalStructure {
    pub structure_id: String,
    pub hierarchy: Vec<String>,
    pub roles: HashMap<String, AgentRole>,
    pub communication_links: Vec<CommunicationLink>,
    pub cohesion_score: f64,
}

/// Communication link
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommunicationLink {
    pub from_agent: String,
    pub to_agent: String,
    pub link_type: LinkType,
    pub bandwidth: f64,
}

/// Link type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum LinkType {
    Direct,
    Indirect,
    Broadcast,
    Subscribed,
    RequestResponse,
}

/// Self-organizer
pub struct SelfOrganizer {
    pub agents: HashMap<String, AgentInfo>,
    pub structures: HashMap<String, OrganizationalStructure>,
    pub current_structure: Option<String>,
}

/// Agent info
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentInfo {
    pub agent_id: String,
    pub role: AgentRole,
    pub capabilities: Vec<AgentCapability>,
    pub performance_score: f64,
    pub workload: f64,
}

impl SelfOrganizer {
    pub fn new() -> Self {
        Self {
            agents: HashMap::new(),
            structures: HashMap::new(),
            current_structure: None,
        }
    }

    pub fn register_agent(&mut self, agent: AgentInfo) {
        self.agents.insert(agent.agent_id.clone(), agent);
    }

    pub fn organize_agents(&mut self, goal: &str) -> OrganizationalStructure {
        let required_roles = self.determine_required_roles(goal);
        let assignments = self.assign_roles(&required_roles);
        let communication = self.establish_communication(&assignments);
        let cohesion = self.calculate_cohesion(&assignments, &communication);

        let structure = OrganizationalStructure {
            structure_id: format!("structure-{}", chrono::Utc::now().timestamp_millis()),
            hierarchy: self.build_hierarchy(&assignments),
            roles: assignments,
            communication_links: communication,
            cohesion_score: cohesion,
        };

        self.structures.insert(structure.structure_id.clone(), structure.clone());
        self.current_structure = Some(structure.structure_id.clone());

        structure
    }

    pub fn adapt_structure(&mut self, feedback: &StructureFeedback) -> OrganizationalStructure {
        if let Some(current_id) = &self.current_structure {
            if let Some(mut structure) = self.structures.get(current_id).cloned() {
                structure.cohesion_score = self.adjust_cohesion(&structure, feedback);
                structure.communication_links = self.optimize_communication(&structure, feedback);
                
                self.structures.insert(structure.structure_id.clone(), structure.clone());
                return structure;
            }
        }

        self.organize_agents("default")
    }

    fn determine_required_roles(&self, goal: &str) -> Vec<AgentRole> {
        let mut roles = vec![AgentRole::Coordinator];
        
        if goal.contains("analyze") {
            roles.push(AgentRole::Specialist);
            roles.push(AgentRole::Observer);
        }
        if goal.contains("execute") {
            roles.push(AgentRole::Worker);
        }
        if goal.contains("optimize") {
            roles.push(AgentRole::Optimizer);
        }
        if goal.contains("validate") {
            roles.push(AgentRole::Validator);
        }
        
        roles
    }

    fn assign_roles(&self, required: &[AgentRole]) -> HashMap<String, AgentRole> {
        let mut assignments = HashMap::new();
        
        for agent_id in self.agents.keys() {
            let role = self.select_role_for_agent(agent_id, required);
            assignments.insert(agent_id.clone(), role);
        }
        
        assignments
    }

    fn select_role_for_agent(&self, agent_id: &str, required: &[AgentRole]) -> AgentRole {
        if let Some(agent) = self.agents.get(agent_id) {
            let best_match = agent.capabilities
                .iter()
                .max_by(|a, b| a.proficiency.partial_cmp(&b.proficiency).unwrap());
            
            if let Some(cap) = best_match {
                if cap.proficiency > 0.8 {
                    return AgentRole::Specialist;
                }
            }
        }
        
        required.iter().nth(0).cloned().unwrap_or(AgentRole::Worker)
    }

    fn establish_communication(&self, assignments: &HashMap<String, AgentRole>) -> Vec<CommunicationLink> {
        let mut links = Vec::new();
        let agents: Vec<_> = assignments.keys().collect();
        
        for (i, from) in agents.iter().enumerate() {
            for to in agents.iter().skip(i + 1) {
                links.push(CommunicationLink {
                    from_agent: from.to_string(),
                    to_agent: to.to_string(),
                    link_type: LinkType::Direct,
                    bandwidth: 100.0,
                });
            }
        }
        
        links
    }

    fn calculate_cohesion(
        &self,
        assignments: &HashMap<String, AgentRole>,
        communication: &[CommunicationLink],
    ) -> f64 {
        let agent_count = assignments.len() as f64;
        let link_count = communication.len() as f64;
        
        if agent_count == 0.0 {
            return 0.0;
        }
        
        let expected_links = agent_count * (agent_count - 1.0) / 2.0;
        let connectivity = link_count / expected_links;
        
        let role_diversity = assignments.values()
            .map(|r| format!("{:?}", r))
            .collect::<std::collections::HashSet<_>>()
            .len() as f64 / agent_count;
        
        (connectivity * 0.6 + role_diversity * 0.4).min(1.0)
    }

    fn build_hierarchy(&self, assignments: &HashMap<String, AgentRole>) -> Vec<String> {
        let mut hierarchy = vec!["Coordinator".to_string()];
        
        for (agent_id, role) in assignments {
            if *role == AgentRole::Coordinator {
                hierarchy.push(agent_id.clone());
            }
        }
        
        hierarchy
    }

    fn adjust_cohesion(&self, structure: &OrganizationalStructure, feedback: &StructureFeedback) -> f64 {
        if feedback.success {
            (structure.cohesion_score + 0.05).min(1.0)
        } else {
            (structure.cohesion_score - 0.05).max(0.0)
        }
    }

    fn optimize_communication(
        &self,
        structure: &OrganizationalStructure,
        _feedback: &StructureFeedback,
    ) -> Vec<CommunicationLink> {
        structure.communication_links.clone()
    }
}

impl Default for SelfOrganizer {
    fn default() -> Self {
        Self::new()
    }
}

/// Structure feedback
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StructureFeedback {
    pub success: bool,
    pub cohesion_score: f64,
    pub bottlenecks: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_self_organizer() {
        let mut organizer = SelfOrganizer::new();
        let agent = AgentInfo {
            agent_id: "agent-1".to_string(),
            role: AgentRole::Worker,
            capabilities: vec![AgentCapability {
                capability_id: "cap-1".to_string(),
                name: "Test Capability".to_string(),
                proficiency: 0.8,
                applications: vec!["test".to_string()],
            }],
            performance_score: 0.7,
            workload: 0.5,
        };
        organizer.register_agent(agent);
        
        let structure = organizer.organize_agents("analyze and execute");
        assert!(!structure.roles.is_empty());
    }
}

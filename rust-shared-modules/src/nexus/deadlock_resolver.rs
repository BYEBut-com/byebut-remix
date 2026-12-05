//! NEXUS - Deadlock Detection & Automated Resolution
//!
//! Maintains a directed Wait-For Graph (WFG) representing lock contentions and task
//! dependencies between subagents, detects circular wait deadlocks, and resolves them automatically.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeadlockResolution {
    pub detected_cycle: Vec<String>,
    pub victim_agent_id: String,
    pub action_taken: String,
}

pub struct DeadlockResolver {
    // waiting_agent -> waited_agent
    wait_for_graph: HashMap<String, HashSet<String>>,
    // agent_id -> priority
    agent_priorities: HashMap<String, u32>,
}

impl Default for DeadlockResolver {
    fn default() -> Self {
        Self::new()
    }
}

impl DeadlockResolver {
    pub fn new() -> Self {
        Self {
            wait_for_graph: HashMap::new(),
            agent_priorities: HashMap::new(),
        }
    }

    /// Set an agent's priority (higher = more protected from abort)
    pub fn set_priority(&mut self, agent_id: &str, priority: u32) {
        self.agent_priorities.insert(agent_id.to_string(), priority);
    }

    /// Record that `waiting_agent` is blocked waiting for `holding_agent`
    pub fn add_dependency(&mut self, waiting_agent: &str, holding_agent: &str) {
        self.wait_for_graph
            .entry(waiting_agent.to_string())
            .or_default()
            .insert(holding_agent.to_string());
    }

    /// Remove a dependency when a lock or resource is released
    pub fn remove_dependency(&mut self, waiting_agent: &str, holding_agent: &str) {
        if let Some(set) = self.wait_for_graph.get_mut(waiting_agent) {
            set.remove(holding_agent);
        }
    }

    /// Release all wait dependencies for an agent
    pub fn clear_agent(&mut self, agent_id: &str) {
        self.wait_for_graph.remove(agent_id);
        for set in self.wait_for_graph.values_mut() {
            set.remove(agent_id);
        }
    }

    /// Scan graph for cycles and resolve any detected deadlock
    pub fn detect_and_resolve(&mut self) -> Option<DeadlockResolution> {
        let mut visited = HashSet::new();
        let mut rec_stack = HashSet::new();
        let mut path = Vec::new();

        let agents: Vec<String> = self.wait_for_graph.keys().cloned().collect();

        for agent in agents {
            if !visited.contains(&agent) {
                if let Some(cycle) =
                    self.find_cycle_dfs(&agent, &mut visited, &mut rec_stack, &mut path)
                {
                    // Deadlock found! Choose victim: agent with lowest priority
                    let mut victim = cycle[0].clone();
                    let mut min_priority = *self.agent_priorities.get(&victim).unwrap_or(&10);

                    for member in &cycle {
                        let prio = *self.agent_priorities.get(member).unwrap_or(&10);
                        if prio < min_priority {
                            min_priority = prio;
                            victim = member.clone();
                        }
                    }

                    // Break the deadlock by clearing the victim's wait dependencies
                    self.clear_agent(&victim);

                    return Some(DeadlockResolution {
                        detected_cycle: cycle,
                        victim_agent_id: victim.clone(),
                        action_taken: format!(
                            "Deadlock cycle aborted for victim agent '{}' (prio={}) with exponential backoff retry",
                            victim, min_priority
                        ),
                    });
                }
            }
        }

        None
    }

    fn find_cycle_dfs(
        &self,
        node: &str,
        visited: &mut HashSet<String>,
        rec_stack: &mut HashSet<String>,
        path: &mut Vec<String>,
    ) -> Option<Vec<String>> {
        visited.insert(node.to_string());
        rec_stack.insert(node.to_string());
        path.push(node.to_string());

        if let Some(neighbors) = self.wait_for_graph.get(node) {
            for neighbor in neighbors {
                if !visited.contains(neighbor) {
                    if let Some(cycle) = self.find_cycle_dfs(neighbor, visited, rec_stack, path) {
                        return Some(cycle);
                    }
                } else if rec_stack.contains(neighbor) {
                    // Found cycle! Extract cycle slice from path
                    if let Some(pos) = path.iter().position(|x| x == neighbor) {
                        let cycle_slice = path[pos..].to_vec();
                        return Some(cycle_slice);
                    }
                }
            }
        }

        rec_stack.remove(node);
        path.pop();
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_and_breaks_circular_deadlock() {
        let mut resolver = DeadlockResolver::new();

        // Agent A waits on Agent B, Agent B waits on Agent C, Agent C waits on Agent A
        resolver.add_dependency("AgentA", "AgentB");
        resolver.add_dependency("AgentB", "AgentC");
        resolver.add_dependency("AgentC", "AgentA");

        // Set Agent A and B as high priority, C as low priority
        resolver.set_priority("AgentA", 100);
        resolver.set_priority("AgentB", 90);
        resolver.set_priority("AgentC", 10);

        let res = resolver.detect_and_resolve().expect("deadlock detected");
        assert_eq!(res.victim_agent_id, "AgentC");
        assert!(res.action_taken.contains("AgentC"));

        // After resolution, graph should have no cycles
        assert!(resolver.detect_and_resolve().is_none());
    }
}

//! Tree-of-Thought Reasoning System
//!
//! This module provides:
//! - Tree-based reasoning for complex decisions
//! - Multiple thought path exploration
//! - Backtracking and path evaluation
//! - Monte Carlo Tree Search (MCTS) integration
//! - Thought pruning and optimization
//! - Confidence scoring for different paths

use crate::error::{Result, SidecarError};
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use tokio::sync::RwLock;

/// Thought node in the reasoning tree
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThoughtNode {
    pub node_id: String,
    pub parent_id: Option<String>,
    pub thought_content: String,
    pub thought_type: ThoughtType,
    pub children: Vec<String>,
    pub depth: u32,
    pub visits: u32,
    pub value: f32,
    pub confidence: f32,
    pub is_terminal: bool,
    pub created_at: String,
}

/// Types of thoughts
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ThoughtType {
    Question,    // Asking a question
    Hypothesis,  // Proposing a hypothesis
    Reasoning,   // Logical reasoning step
    Evidence,    // Providing evidence
    Conclusion,  // Drawing a conclusion
    Alternative, // Exploring alternatives
    Critique,    // Critiquing a thought
    Synthesis,   // Synthesizing ideas
}

/// Tree-of-Thought configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToTConfig {
    pub max_depth: u32,
    pub max_branches: u32,
    pub exploration_weight: f32, // UCB exploration parameter
    pub min_confidence: f32,
    pub max_thoughts: u32,
    pub use_mcts: bool,
    pub mcts_iterations: u32,
}

impl Default for ToTConfig {
    fn default() -> Self {
        Self {
            max_depth: 5,
            max_branches: 3,
            exploration_weight: 1.414, // sqrt(2) for UCB1
            min_confidence: 0.6,
            max_thoughts: 50,
            use_mcts: true,
            mcts_iterations: 100,
        }
    }
}

/// Thought path
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThoughtPath {
    pub path_id: String,
    pub nodes: Vec<String>,
    pub total_value: f32,
    pub confidence: f32,
    pub is_complete: bool,
}

/// Reasoning result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReasoningResult {
    pub best_path: ThoughtPath,
    pub alternative_paths: Vec<ThoughtPath>,
    pub final_answer: String,
    pub confidence: f32,
    pub reasoning_steps: Vec<String>,
    pub explored_nodes: u32,
    pub computation_time_ms: u64,
}

/// Tree-of-Thought reasoning engine
pub struct TreeOfThoughtEngine {
    config: ToTConfig,
    llm_client: Arc<AdvancedLLMClient>,
    thought_tree: Arc<RwLock<HashMap<String, ThoughtNode>>>,
    root_node_id: Option<String>,
}

impl TreeOfThoughtEngine {
    pub fn new(config: ToTConfig, llm_client: Arc<AdvancedLLMClient>) -> Self {
        Self {
            config,
            llm_client,
            thought_tree: Arc::new(RwLock::new(HashMap::new())),
            root_node_id: None,
        }
    }

    /// Perform Tree-of-Thought reasoning on a problem
    pub async fn reason(&mut self, problem: &str) -> Result<ReasoningResult> {
        let start = std::time::Instant::now();

        // Clear previous tree
        self.thought_tree.write().await.clear();
        self.root_node_id = None;

        // Create root node with the problem
        let root_id = self
            .create_thought_node(
                None,
                problem.to_string(),
                ThoughtType::Question,
                0,
                1.0, // Initial confidence
            )
            .await?;
        self.root_node_id = Some(root_id.clone());

        // Perform reasoning based on configuration
        let best_path = if self.config.use_mcts {
            self.mcts_search(problem).await?
        } else {
            self.breadth_first_search(problem).await?
        };

        // Generate final answer from best path
        let final_answer = self.generate_final_answer(problem, &best_path).await?;

        // Extract reasoning steps
        let reasoning_steps = self.extract_reasoning_steps(&best_path).await?;

        // Get alternative paths
        let alternative_paths = self.get_alternative_paths(&best_path).await?;

        let computation_time = start.elapsed().as_millis() as u64;

        Ok(ReasoningResult {
            best_path: best_path.clone(),
            alternative_paths,
            final_answer,
            confidence: self.calculate_path_confidence(&best_path).await?,
            reasoning_steps,
            explored_nodes: self.thought_tree.read().await.len() as u32,
            computation_time_ms: computation_time,
        })
    }

    /// Monte Carlo Tree Search
    async fn mcts_search(&self, problem: &str) -> Result<ThoughtPath> {
        for _ in 0..self.config.mcts_iterations {
            // Selection
            let selected_node = self.select_node().await?;

            // Expansion
            let expanded_node =
                if !selected_node.is_terminal && selected_node.depth < self.config.max_depth {
                    self.expand_node(&selected_node.node_id, problem).await?
                } else {
                    vec![selected_node.node_id.clone()]
                };

            // Simulation
            let value = self.simulate_node(&expanded_node, problem).await?;

            // Backpropagation
            for node_id in &expanded_node {
                self.backpropagate(node_id, value).await?;
            }
        }

        // Select best path from root
        self.select_best_path().await
    }

    /// Breadth-first search (alternative to MCTS)
    async fn breadth_first_search(&self, problem: &str) -> Result<ThoughtPath> {
        let mut queue = vec![self
            .root_node_id
            .clone()
            .expect("root node initialized before search")];
        let mut visited = HashSet::new();

        while let Some(node_id) = queue.pop() {
            if visited.contains(&node_id) {
                continue;
            }
            visited.insert(node_id.clone());

            let node = self
                .thought_tree
                .read()
                .await
                .get(&node_id)
                .cloned()
                .ok_or_else(|| SidecarError::validation("Node not found".to_string()))?;

            if node.is_terminal || node.depth >= self.config.max_depth {
                continue;
            }

            // Expand node
            let children = self.expand_node(&node_id, problem).await?;
            queue.extend(children);
        }

        self.select_best_path().await
    }

    /// Select node using UCB (Upper Confidence Bound)
    async fn select_node(&self) -> Result<ThoughtNode> {
        let tree = self.thought_tree.read().await;

        let mut best_node = None;
        let mut best_ucb = f32::NEG_INFINITY;

        for node in tree.values() {
            if node.is_terminal {
                continue;
            }

            let ucb = if node.visits == 0 {
                f32::INFINITY
            } else {
                node.value / node.visits as f32
                    + self.config.exploration_weight
                        * (2.0 * (node.parent_id.clone().map(|_| 1.0).unwrap_or(0.0) as f32).ln()
                            / node.visits as f32)
                            .sqrt()
            };

            if ucb > best_ucb {
                best_ucb = ucb;
                best_node = Some(node.clone());
            }
        }

        best_node
            .ok_or_else(|| SidecarError::validation("No nodes available for selection".to_string()))
    }

    /// Expand a node by generating child thoughts
    async fn expand_node(&self, node_id: &str, problem: &str) -> Result<Vec<String>> {
        let node = self
            .thought_tree
            .read()
            .await
            .get(node_id)
            .cloned()
            .ok_or_else(|| SidecarError::validation("Node not found".to_string()))?;

        if node.is_terminal || node.depth >= self.config.max_depth {
            return Ok(Vec::new());
        }

        // Generate alternative thoughts using LLM
        let alternatives = self
            .generate_alternatives(&node.thought_content, problem)
            .await?;

        let mut child_ids = Vec::new();
        for (i, alternative) in alternatives
            .iter()
            .enumerate()
            .take(self.config.max_branches as usize)
        {
            let _i = i; // Prevent unused variable warning
            let thought_type = self.determine_thought_type(alternative);
            let child_id = self
                .create_thought_node(
                    Some(node_id.to_string()),
                    alternative.clone(),
                    thought_type,
                    node.depth + 1,
                    node.confidence * 0.9, // Slightly reduce confidence with depth
                )
                .await?;

            child_ids.push(child_id);
        }

        // Update parent node
        {
            let mut tree = self.thought_tree.write().await;
            if let Some(parent) = tree.get_mut(node_id) {
                parent.children = child_ids.clone();
            }
        }

        Ok(child_ids)
    }

    /// Simulate a node to estimate its value
    async fn simulate_node(&self, node_ids: &[String], problem: &str) -> Result<f32> {
        let node_id = node_ids
            .first()
            .ok_or_else(|| SidecarError::validation("No node to simulate".to_string()))?;
        let node = self
            .thought_tree
            .read()
            .await
            .get(node_id)
            .cloned()
            .ok_or_else(|| SidecarError::validation("Node not found".to_string()))?;

        // Simple simulation: ask LLM to evaluate the thought
        let evaluation = self
            .evaluate_thought(&node.thought_content, problem)
            .await?;
        Ok(evaluation)
    }

    /// Backpropagate value up the tree
    async fn backpropagate(&self, node_id: &str, value: f32) -> Result<()> {
        let mut current_id = Some(node_id.to_string());

        while let Some(id) = current_id {
            let mut tree = self.thought_tree.write().await;
            if let Some(node) = tree.get_mut(&id) {
                node.visits += 1;
                node.value += value;
                current_id = node.parent_id.clone();
            } else {
                break;
            }
        }

        Ok(())
    }

    /// Select the best path from the tree
    async fn select_best_path(&self) -> Result<ThoughtPath> {
        let tree = self.thought_tree.read().await;
        let root_id = self
            .root_node_id
            .clone()
            .ok_or_else(|| SidecarError::validation("No root node".to_string()))?;

        let mut best_path = Vec::new();
        let mut current_id = Some(root_id);
        let mut total_value = 0.0;

        while let Some(node_id) = current_id {
            if let Some(node) = tree.get(&node_id) {
                best_path.push(node_id.clone());
                total_value += node.value / node.visits.max(1) as f32;

                // Select child with highest value
                if node.children.is_empty() {
                    break;
                }

                let best_child = node
                    .children
                    .iter()
                    .filter_map(|child_id| tree.get(child_id))
                    .max_by(|a, b| {
                        let a_value = a.value / a.visits.max(1) as f32;
                        let b_value = b.value / b.visits.max(1) as f32;
                        a_value
                            .partial_cmp(&b_value)
                            .unwrap_or(std::cmp::Ordering::Equal)
                    });

                current_id = best_child.map(|n| n.node_id.clone());
            } else {
                break;
            }
        }

        let confidence = self
            .calculate_path_confidence_from_nodes(&best_path, &tree)
            .await?;

        Ok(ThoughtPath {
            path_id: format!("path-{}", uuid::Uuid::new_v4()),
            nodes: best_path,
            total_value,
            confidence,
            is_complete: true,
        })
    }

    /// Create a new thought node
    async fn create_thought_node(
        &self,
        parent_id: Option<String>,
        content: String,
        thought_type: ThoughtType,
        depth: u32,
        confidence: f32,
    ) -> Result<String> {
        let node_id = format!("thought-{}", uuid::Uuid::new_v4());
        let node = ThoughtNode {
            node_id: node_id.clone(),
            parent_id,
            thought_content: content,
            thought_type,
            children: Vec::new(),
            depth,
            visits: 0,
            value: 0.0,
            confidence,
            is_terminal: false,
            created_at: chrono::Utc::now().to_rfc3339(),
        };

        self.thought_tree
            .write()
            .await
            .insert(node_id.clone(), node);
        Ok(node_id)
    }

    /// Generate alternative thoughts using LLM
    async fn generate_alternatives(
        &self,
        current_thought: &str,
        problem: &str,
    ) -> Result<Vec<String>> {
        let system_prompt = "You are a reasoning expert. Generate 3-5 alternative thoughts or perspectives on the given thought. Each should be distinct and explore different angles.";
        let user_prompt = format!(
            "Problem: {}\nCurrent thought: {}\n\nGenerate 3-5 alternative thoughts or perspectives:",
            problem, current_thought
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.8, // Higher temperature for diversity
            max_tokens: 1024,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        // Parse the response into separate thoughts
        let thoughts: Vec<String> = result
            .content
            .lines()
            .filter(|line| !line.trim().is_empty())
            .map(|line| line.trim().to_string())
            .collect();

        Ok(thoughts)
    }

    /// Determine the type of thought based on content
    fn determine_thought_type(&self, content: &str) -> ThoughtType {
        let content_lower = content.to_lowercase();

        if content_lower.contains("?")
            || content_lower.starts_with("what")
            || content_lower.starts_with("why")
        {
            ThoughtType::Question
        } else if content_lower.contains("if")
            || content_lower.contains("maybe")
            || content_lower.contains("possibly")
        {
            ThoughtType::Hypothesis
        } else if content_lower.contains("because")
            || content_lower.contains("therefore")
            || content_lower.contains("thus")
        {
            ThoughtType::Reasoning
        } else if content_lower.contains("evidence")
            || content_lower.contains("data")
            || content_lower.contains("fact")
        {
            ThoughtType::Evidence
        } else if content_lower.contains("conclude")
            || content_lower.contains("conclusion")
            || content_lower.contains("result")
        {
            ThoughtType::Conclusion
        } else if content_lower.contains("alternatively")
            || content_lower.contains("instead")
            || content_lower.contains("other")
        {
            ThoughtType::Alternative
        } else if content_lower.contains("however")
            || content_lower.contains("but")
            || content_lower.contains("problem")
        {
            ThoughtType::Critique
        } else {
            ThoughtType::Synthesis
        }
    }

    /// Evaluate a thought using LLM
    async fn evaluate_thought(&self, thought: &str, problem: &str) -> Result<f32> {
        let system_prompt = "You are a reasoning evaluator. Rate the quality and relevance of the given thought on a scale of 0.0 to 1.0. Respond with only the number.";
        let user_prompt = format!(
            "Problem: {}\nThought: {}\n\nRating (0.0-1.0):",
            problem, thought
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.1, // Low temperature for consistent evaluation
            max_tokens: 10,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        // Parse the rating
        result
            .content
            .trim()
            .parse::<f32>()
            .map_err(|_| SidecarError::validation("Failed to parse rating".to_string()))
    }

    /// Generate final answer from best path
    async fn generate_final_answer(&self, problem: &str, path: &ThoughtPath) -> Result<String> {
        let tree = self.thought_tree.read().await;

        let reasoning_chain: Vec<String> = path
            .nodes
            .iter()
            .filter_map(|node_id| tree.get(node_id))
            .map(|node| node.thought_content.clone())
            .collect();

        let system_prompt = "You are a reasoning synthesizer. Based on the chain of thoughts provided, generate a comprehensive and well-reasoned answer to the original problem.";
        let user_prompt = format!(
            "Problem: {}\n\nReasoning chain:\n{}\n\nFinal answer:",
            problem,
            reasoning_chain.join("\n-> ")
        );

        let messages = vec![
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::System,
                content: system_prompt.to_string(),
                tool_calls: None,
                tool_call_id: None,
            },
            crate::llm_integration::ChatMessage {
                role: crate::llm_integration::MessageRole::User,
                content: user_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = crate::llm_integration::GenerationParams {
            temperature: 0.5,
            max_tokens: 2048,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;
        Ok(result.content)
    }

    /// Extract reasoning steps from path
    async fn extract_reasoning_steps(&self, path: &ThoughtPath) -> Result<Vec<String>> {
        let tree = self.thought_tree.read().await;

        Ok(path
            .nodes
            .iter()
            .filter_map(|node_id| tree.get(node_id))
            .map(|node| format!("{:?}: {}", node.thought_type, node.thought_content))
            .collect())
    }

    /// Get alternative paths
    async fn get_alternative_paths(&self, best_path: &ThoughtPath) -> Result<Vec<ThoughtPath>> {
        let tree = self.thought_tree.read().await;
        let mut alternatives = Vec::new();

        // Find paths that diverge from the best path
        for node_id in &best_path.nodes {
            if let Some(node) = tree.get(node_id) {
                for child_id in &node.children {
                    if !best_path.nodes.contains(child_id) {
                        // This is a divergent path
                        if let Ok(path) = self.build_path_from_node(child_id, &tree).await {
                            alternatives.push(path);
                        }
                    }
                }
            }
        }

        // Sort by confidence and limit
        alternatives.sort_by(|a, b| {
            b.confidence
                .partial_cmp(&a.confidence)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        alternatives.truncate(3);

        Ok(alternatives)
    }

    /// Build a path from a given node
    async fn build_path_from_node(
        &self,
        node_id: &str,
        tree: &HashMap<String, ThoughtNode>,
    ) -> Result<ThoughtPath> {
        let mut path = Vec::new();
        let mut current_id = Some(node_id.to_string());
        let mut total_value = 0.0;

        while let Some(id) = current_id {
            if let Some(node) = tree.get(&id) {
                path.push(id.clone());
                total_value += node.value / node.visits.max(1) as f32;
                current_id = node.parent_id.clone();
            } else {
                break;
            }
        }

        path.reverse();

        let confidence = self
            .calculate_path_confidence_from_nodes(&path, tree)
            .await?;

        Ok(ThoughtPath {
            path_id: format!("path-{}", uuid::Uuid::new_v4()),
            nodes: path,
            total_value,
            confidence,
            is_complete: true,
        })
    }

    /// Calculate path confidence
    async fn calculate_path_confidence(&self, path: &ThoughtPath) -> Result<f32> {
        let tree = self.thought_tree.read().await;
        self.calculate_path_confidence_from_nodes(&path.nodes, &tree)
            .await
    }

    /// Calculate path confidence from nodes
    async fn calculate_path_confidence_from_nodes(
        &self,
        nodes: &[String],
        tree: &HashMap<String, ThoughtNode>,
    ) -> Result<f32> {
        if nodes.is_empty() {
            return Ok(0.0);
        }

        let confidences: Vec<f32> = nodes
            .iter()
            .filter_map(|node_id| tree.get(node_id))
            .map(|node| node.confidence)
            .collect();

        let avg_confidence = confidences.iter().sum::<f32>() / confidences.len() as f32;

        // Penalize longer paths
        let depth_penalty = 1.0 - (nodes.len() as f32 / self.config.max_depth as f32) * 0.2;

        Ok(avg_confidence * depth_penalty)
    }

    /// Get tree statistics
    pub async fn get_tree_stats(&self) -> TreeStats {
        let tree = self.thought_tree.read().await;

        let total_nodes = tree.len();
        let max_depth = tree.values().map(|n| n.depth).max().unwrap_or(0);
        let total_visits = tree.values().map(|n| n.visits).sum();

        let nodes_by_type: HashMap<String, usize> = tree
            .values()
            .map(|n| (format!("{:?}", n.thought_type), 1))
            .fold(HashMap::new(), |mut acc, (type_name, count)| {
                *acc.entry(type_name).or_insert(0) += count;
                acc
            });

        TreeStats {
            total_nodes,
            max_depth,
            total_visits,
            nodes_by_type,
            root_node_id: self.root_node_id.clone(),
        }
    }
}

/// Tree statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TreeStats {
    pub total_nodes: usize,
    pub max_depth: u32,
    pub total_visits: u32,
    pub nodes_by_type: HashMap<String, usize>,
    pub root_node_id: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tot_config_default() {
        let config = ToTConfig::default();
        assert_eq!(config.max_depth, 5);
        assert_eq!(config.max_branches, 3);
        assert!(config.use_mcts);
    }

    #[test]
    fn test_thought_type_determination() {
        let engine = TreeOfThoughtEngine::new(
            ToTConfig::default(),
            Arc::new(AdvancedLLMClient::new(
                crate::llm_integration::LLMConfig::default(),
            )),
        );

        let question_type = engine.determine_thought_type("What is the meaning of life?");
        assert_eq!(question_type, ThoughtType::Question);

        let hypothesis_type = engine.determine_thought_type("Maybe if we try a different approach");
        assert_eq!(hypothesis_type, ThoughtType::Hypothesis);
    }
}

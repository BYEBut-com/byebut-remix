//! Long-term Memory System - Persistent knowledge graph and memory management
//!
//! This system implements:
//! - Persistent memory storage with knowledge graph
//! - Memory consolidation and retrieval
//! - Forgetting curve optimization
//! - Cross-session memory persistence
//! - Integration with project knowledge base

use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

/// Memory node in the knowledge graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryNode {
    pub id: String,
    pub content: String,
    pub node_type: NodeType,
    pub importance: f64,
    pub access_count: u32,
    pub last_accessed: String,
    pub created_at: String,
    pub associations: Vec<String>, // IDs of associated nodes
    pub context_tags: Vec<String>,
}

/// Types of memory nodes
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum NodeType {
    Fact,
    Concept,
    Procedure,
    Decision,
    Observation,
    UserInteraction,
    CodePattern,
    ArchitectureDecision,
    BusinessRule,
}

/// Memory association between nodes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryAssociation {
    pub source_id: String,
    pub target_id: String,
    pub association_type: AssociationType,
    pub strength: f64,
    pub created_at: String,
    pub last_reinforced: String,
}

/// Types of associations
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AssociationType {
    Causal,
    Sequential,
    Hierarchical,
    Semantic,
    Temporal,
    Spatial,
    Functional,
}

/// Memory consolidation parameters
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsolidationParams {
    pub base_decay_rate: f64,
    pub importance_boost: f64,
    pub repetition_boost: f64,
    pub recency_weight: f64,
    pub consolidation_threshold: f64,
}

/// Memory retrieval result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryRetrievalResult {
    pub nodes: Vec<MemoryNode>,
    pub associations: Vec<MemoryAssociation>,
    pub confidence: f64,
    pub retrieval_strategy: RetrievalStrategy,
}

/// Retrieval strategies
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RetrievalStrategy {
    Associative,
    Semantic,
    Temporal,
    Contextual,
    Hybrid,
}

/// Long-term memory system
pub struct LongTermMemory {
    nodes: HashMap<String, MemoryNode>,
    associations: Vec<MemoryAssociation>,
    memory_path: PathBuf,
    consolidation_params: ConsolidationParams,
    access_log: Vec<AccessLog>,
}

/// Access log entry
#[derive(Debug, Clone, Serialize, Deserialize)]
struct AccessLog {
    pub node_id: String,
    pub timestamp: String,
    pub access_type: String,
    pub context: String,
}

impl LongTermMemory {
    pub fn new(memory_path: PathBuf) -> Self {
        let memory_dir = memory_path.parent().unwrap_or(Path::new("."));
        let _ = fs::create_dir_all(memory_dir);

        let mut memory = Self {
            nodes: HashMap::new(),
            associations: Vec::new(),
            memory_path,
            consolidation_params: ConsolidationParams {
                base_decay_rate: 0.1,
                importance_boost: 0.3,
                repetition_boost: 0.2,
                recency_weight: 0.4,
                consolidation_threshold: 0.3,
            },
            access_log: Vec::new(),
        };

        memory.load_memory();
        memory
    }

    /// Store a new memory
    pub fn store_memory(
        &mut self,
        content: String,
        node_type: NodeType,
        context_tags: Vec<String>,
    ) -> Result<String> {
        let node_id = format!("mem-{}", uuid::Uuid::new_v4());
        let now = chrono::Utc::now().to_rfc3339();

        let importance = self.calculate_initial_importance(&content, &node_type, &context_tags);

        let node = MemoryNode {
            id: node_id.clone(),
            content,
            node_type,
            importance,
            access_count: 0,
            last_accessed: now.clone(),
            created_at: now,
            associations: Vec::new(),
            context_tags,
        };

        self.nodes.insert(node_id.clone(), node);
        self.persist_memory();

        Ok(node_id)
    }

    /// Associate two memories
    pub fn associate_memories(
        &mut self,
        source_id: &str,
        target_id: &str,
        association_type: AssociationType,
        strength: f64,
    ) -> Result<()> {
        if !self.nodes.contains_key(source_id) || !self.nodes.contains_key(target_id) {
            return Err(SidecarError::validation(
                "One or both memory nodes not found".to_string(),
            ));
        }

        let now = chrono::Utc::now().to_rfc3339();
        let association = MemoryAssociation {
            source_id: source_id.to_string(),
            target_id: target_id.to_string(),
            association_type,
            strength,
            created_at: now.clone(),
            last_reinforced: now,
        };

        self.associations.push(association);

        // Update node associations
        if let Some(node) = self.nodes.get_mut(source_id) {
            node.associations.push(target_id.to_string());
        }

        self.persist_memory();
        Ok(())
    }

    /// Retrieve memories by query
    pub async fn retrieve_memories(
        &mut self,
        query: &str,
        strategy: RetrievalStrategy,
        limit: usize,
    ) -> Result<MemoryRetrievalResult> {
        let query_lower = query.to_lowercase();
        let mut scored_nodes: Vec<(String, f64)> = Vec::new();

        for (node_id, node) in &self.nodes {
            let score = match strategy {
                RetrievalStrategy::Associative => {
                    // Score based on association strength and content similarity
                    self.calculate_associative_score(node, &query_lower)
                }
                RetrievalStrategy::Semantic => {
                    // Score based on semantic content similarity
                    self.calculate_semantic_score(node, &query_lower)
                }
                RetrievalStrategy::Temporal => {
                    // Score based on recency and temporal patterns
                    self.calculate_temporal_score(node)
                }
                RetrievalStrategy::Contextual => {
                    // Score based on context tags
                    self.calculate_contextual_score(node, &query_lower)
                }
                RetrievalStrategy::Hybrid => {
                    // Combine all strategies
                    self.calculate_associative_score(node, &query_lower) * 0.3
                        + self.calculate_semantic_score(node, &query_lower) * 0.3
                        + self.calculate_temporal_score(node) * 0.2
                        + self.calculate_contextual_score(node, &query_lower) * 0.2
                }
            };

            // Boost by importance and access frequency
            let score = score * (1.0 + node.importance) * (1.0 + (node.access_count as f64 * 0.1));

            if score > 0.1 {
                scored_nodes.push((node_id.clone(), score));
            }
        }

        // Sort by score and limit results
        scored_nodes.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        scored_nodes.truncate(limit);

        let retrieved_nodes: Vec<MemoryNode> = scored_nodes
            .iter()
            .filter_map(|(id, _)| self.nodes.get(id).cloned())
            .collect();

        // Get relevant associations
        let retrieved_ids: HashSet<String> = retrieved_nodes.iter().map(|n| n.id.clone()).collect();
        let relevant_associations: Vec<MemoryAssociation> = self
            .associations
            .iter()
            .filter(|assoc| {
                retrieved_ids.contains(&assoc.source_id) || retrieved_ids.contains(&assoc.target_id)
            })
            .cloned()
            .collect();

        // Update access counts
        for node_id in scored_nodes.iter().map(|(id, _)| id) {
            if let Some(node) = self.nodes.get_mut(node_id) {
                node.access_count += 1;
                node.last_accessed = chrono::Utc::now().to_rfc3339();
            }

            self.access_log.push(AccessLog {
                node_id: node_id.clone(),
                timestamp: chrono::Utc::now().to_rfc3339(),
                access_type: format!("{:?}", strategy),
                context: query.to_string(),
            });
        }

        let confidence = if retrieved_nodes.is_empty() {
            0.0
        } else {
            scored_nodes.first().map(|(_, score)| *score).unwrap_or(0.0)
        };

        self.persist_memory();

        Ok(MemoryRetrievalResult {
            nodes: retrieved_nodes,
            associations: relevant_associations,
            confidence,
            retrieval_strategy: strategy,
        })
    }

    /// Consolidate memory (apply forgetting curve)
    pub fn consolidate_memory(&mut self) -> Result<usize> {
        let now = chrono::Utc::now();
        let mut removed_count = 0;

        let mut nodes_to_remove = Vec::new();
        let mut nodes_to_update: Vec<(String, f64)> = Vec::new();

        for (node_id, node) in &self.nodes {
            let last_accessed = chrono::DateTime::parse_from_rfc3339(&node.last_accessed)
                .unwrap_or_else(|_| chrono::Utc::now().into());

            let days_since_access =
                (now - last_accessed.with_timezone(&chrono::Utc)).num_days() as f64;

            // Calculate decay based on forgetting curve
            let decay = self.consolidation_params.base_decay_rate * days_since_access;

            // Apply importance boost
            let adjusted_importance =
                node.importance * (1.0 + self.consolidation_params.importance_boost);

            // Apply repetition boost
            let repetition_boost =
                (node.access_count as f64 * self.consolidation_params.repetition_boost).min(0.5);

            // Calculate final importance
            let final_importance = adjusted_importance * (1.0 - decay) + repetition_boost;

            if final_importance < self.consolidation_params.consolidation_threshold {
                nodes_to_remove.push(node_id.clone());
            } else {
                nodes_to_update.push((node_id.clone(), final_importance.min(1.0)));
            }
        }

        // Remove weak memories
        for node_id in nodes_to_remove {
            self.nodes.remove(&node_id);
            self.associations
                .retain(|assoc| assoc.source_id != node_id && assoc.target_id != node_id);
            removed_count += 1;
        }

        // Update importance values
        for (node_id, new_importance) in nodes_to_update {
            if let Some(node) = self.nodes.get_mut(&node_id) {
                node.importance = new_importance;
            }
        }

        self.persist_memory();
        Ok(removed_count)
    }

    /// Get memory statistics
    pub fn get_statistics(&self) -> MemoryStatistics {
        let nodes_by_type: HashMap<String, usize> = self
            .nodes
            .values()
            .map(|node| (format!("{:?}", node.node_type), 1))
            .fold(HashMap::new(), |mut acc, (type_name, count)| {
                *acc.entry(type_name).or_insert(0) += count;
                acc
            });

        let total_importance: f64 = self.nodes.values().map(|n| n.importance).sum();
        let avg_importance = if self.nodes.is_empty() {
            0.0
        } else {
            total_importance / self.nodes.len() as f64
        };

        MemoryStatistics {
            total_nodes: self.nodes.len(),
            total_associations: self.associations.len(),
            nodes_by_type,
            average_importance: avg_importance,
            total_accesses: self.access_log.len(),
            memory_size_bytes: self.calculate_memory_size(),
        }
    }

    /// Calculate initial importance of a memory
    fn calculate_initial_importance(
        &self,
        content: &str,
        node_type: &NodeType,
        context_tags: &[String],
    ) -> f64 {
        let mut importance = 0.5;

        // Boost based on node type
        importance += match node_type {
            NodeType::ArchitectureDecision => 0.3,
            NodeType::BusinessRule => 0.25,
            NodeType::Procedure => 0.2,
            NodeType::Decision => 0.25,
            NodeType::Fact => 0.15,
            _ => 0.1,
        };

        // Boost based on content length (longer = more important)
        importance += (content.len() as f64 / 1000.0).min(0.1);

        // Boost based on context tags
        importance += (context_tags.len() as f64 * 0.05).min(0.15);

        importance.min(1.0)
    }

    /// Calculate associative score
    fn calculate_associative_score(&self, node: &MemoryNode, query: &str) -> f64 {
        let mut score = 0.0;

        // Check direct content match
        if node.content.to_lowercase().contains(query) {
            score += 0.5;
        }

        // Check associations
        for assoc_id in &node.associations {
            if let Some(associated_node) = self.nodes.get(assoc_id) {
                if associated_node.content.to_lowercase().contains(query) {
                    score += 0.3;
                }
            }
        }

        score
    }

    /// Calculate semantic score
    fn calculate_semantic_score(&self, node: &MemoryNode, query: &str) -> f64 {
        let content_lower = node.content.to_lowercase();
        let query_words: Vec<&str> = query.split_whitespace().collect();

        let mut matches = 0;
        for word in &query_words {
            if content_lower.contains(word) {
                matches += 1;
            }
        }

        matches as f64 / query_words.len().max(1) as f64
    }

    /// Calculate temporal score
    fn calculate_temporal_score(&self, node: &MemoryNode) -> f64 {
        let last_accessed = chrono::DateTime::parse_from_rfc3339(&node.last_accessed)
            .unwrap_or_else(|_| chrono::Utc::now().into());

        let hours_since_access =
            (chrono::Utc::now() - last_accessed.with_timezone(&chrono::Utc)).num_hours() as f64;

        // Decay over time, but boost by access frequency
        let recency_score = 1.0 / (1.0 + hours_since_access / 24.0); // Decay over days
        let frequency_boost = (node.access_count as f64 * 0.1).min(0.5);

        recency_score + frequency_boost
    }

    /// Calculate contextual score
    fn calculate_contextual_score(&self, node: &MemoryNode, query: &str) -> f64 {
        let mut score: f64 = 0.0;

        for tag in &node.context_tags {
            if tag.to_lowercase().contains(query) {
                score += 0.5;
            }
        }

        score.min(1.0)
    }

    /// Load memory from disk
    fn load_memory(&mut self) {
        if let Ok(content) = fs::read_to_string(&self.memory_path) {
            if let Ok(loaded) = serde_json::from_str::<(
                HashMap<String, MemoryNode>,
                Vec<MemoryAssociation>,
            )>(&content)
            {
                self.nodes = loaded.0;
                self.associations = loaded.1;
            }
        }
    }

    /// Persist memory to disk
    fn persist_memory(&self) {
        let data = (&self.nodes, &self.associations);
        if let Ok(json) = serde_json::to_string_pretty(&data) {
            let _ = fs::write(&self.memory_path, json);
        }
    }

    /// Calculate memory size in bytes
    fn calculate_memory_size(&self) -> usize {
        let data = (&self.nodes, &self.associations);
        serde_json::to_string(&data).map(|s| s.len()).unwrap_or(0)
    }
}

/// Memory statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryStatistics {
    pub total_nodes: usize,
    pub total_associations: usize,
    pub nodes_by_type: HashMap<String, usize>,
    pub average_importance: f64,
    pub total_accesses: usize,
    pub memory_size_bytes: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_memory_creation() {
        let test_path = PathBuf::from(format!("test_memory_{}.json", uuid::Uuid::new_v4()));
        let _ = fs::remove_file(&test_path); // Clean up if exists
        let memory = LongTermMemory::new(test_path.clone());
        assert_eq!(memory.nodes.len(), 0);
        let _ = fs::remove_file(&test_path); // Clean up after test
    }

    #[test]
    fn test_store_memory() {
        let test_path = PathBuf::from(format!("test_memory_{}.json", uuid::Uuid::new_v4()));
        let _ = fs::remove_file(&test_path); // Clean up if exists
        let mut memory = LongTermMemory::new(test_path.clone());

        let node_id = memory
            .store_memory(
                "Test memory content".to_string(),
                NodeType::Fact,
                vec!["test".to_string()],
            )
            .unwrap();

        assert!(memory.nodes.contains_key(&node_id));
        let _ = fs::remove_file(&test_path); // Clean up after test
    }
}

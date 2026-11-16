//! Distributed Systems Patterns Module
//! 
//! Comprehensive distributed systems patterns and best practices.
//! Covers consensus, replication, partitioning, and distributed computing.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Distributed systems pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DistributedPatternCategory {
    Consensus,
    Replication,
    Partitioning,
    Sharding,
    LoadBalancing,
    FaultTolerance,
    DisasterRecovery,
    Backup,
    Restore,
    Migration,
    Upgrade,
    Downgrade,
    Rollback,
    Versioning,
    Release,
    Deployment,
    Rollout,
    Canary,
    BlueGreen,
    ABlueGreen,
    FeatureFlag,
    AFeatureFlag,
    Experiment,
    AExperiment,
    ABTesting,
    MultivariateTesting,
    UserResearch,
    AUserResearch,
    UsabilityTesting,
    AccessibilityTesting,
    PerformanceTesting,
    LoadTesting,
    StressTesting,
    SpikeTesting,
    EnduranceTesting,
    VolumeTesting,
    ScalabilityTesting,
    ReliabilityTesting,
    AvailabilityTesting,
    SecurityTesting,
    PenetrationTesting,
    VulnerabilityScanning,
    CodeReview,
    StaticAnalysis,
    DynamicAnalysis,
    Fuzzing,
    MutationTesting,
    PropertyBasedTesting,
    SnapshotTesting,
    VisualRegressionTesting,
    UserAcceptanceTesting,
    IntegrationTesting,
    SystemTesting,
    AcceptanceTesting,
    RegressionTesting,
    SmokeTesting,
    SanityTesting,
    ExploratoryTesting,
    AdHocTesting,
    MonkeyTesting,
    GorillaTesting,
    ChaosEngineering,
    ResilienceTesting,
    FaultToleranceTesting,
    FailoverTesting,
    DisasterRecoveryTesting,
    BackupRestoreTesting,
}

/// Distributed systems pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DistributedPattern {
    pub id: String,
    pub name: String,
    pub category: DistributedPatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<DistributedExample>,
    pub trade_offs: Vec<String>,
}

/// Distributed example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DistributedExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Distributed systems patterns registry
#[derive(Clone)]
pub struct DistributedPatternsRegistry {
    patterns: HashMap<String, DistributedPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl DistributedPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Consensus Pattern
        patterns.insert("consensus".to_string(), DistributedPattern {
            id: "consensus".to_string(),
            name: "Consensus Algorithm".to_string(),
            category: DistributedPatternCategory::Consensus,
            description: "Reach agreement among distributed nodes".to_string(),
            purpose: "Ensure consistency across nodes".to_string(),
            when_to_use: vec![
                "Distributed databases".to_string(),
                "Leader election".to_string(),
                "State machine replication".to_string(),
            ],
            prerequisites: vec![
                "Distributed system".to_string(),
                "Network communication".to_string(),
            ],
            steps: vec![
                "Propose value".to_string(),
                "Collect votes".to_string(),
                "Reach consensus".to_string(),
                "Commit value".to_string(),
            ],
            tools: vec![
                "Raft".to_string(),
                "Paxos".to_string(),
                "Zab".to_string(),
                "Viewstamped Replication".to_string(),
            ],
            best_practices: vec![
                "Use proven algorithms".to_string(),
                "Handle network partitions".to_string(),
                "Implement timeouts".to_string(),
                "Monitor consensus".to_string(),
            ],
            anti_patterns: vec![
                "No fault tolerance".to_string(),
                "Blocking operations".to_string(),
                "No timeout handling".to_string(),
            ],
            examples: vec![
                DistributedExample {
                    title: "Raft Consensus".to_string(),
                    language: "rust".to_string(),
                    framework: "raft".to_string(),
                    code: r#"
// Simplified Raft consensus
use std::collections::HashMap;

struct RaftNode {
    id: u64,
    state: NodeState,
    log: Vec<LogEntry>,
    commit_index: usize,
    last_applied: usize,
}

impl RaftNode {
    fn become_candidate(&mut self) {
        self.state = NodeState::Candidate;
        // Request votes from other nodes
    }
    
    fn become_leader(&mut self) {
        self.state = NodeState::Leader;
        // Start heartbeat
    }
    
    fn append_entries(&mut self, entries: Vec<LogEntry>) {
        // Append entries to log
        self.log.extend(entries);
        // Update commit index
    }
}
"#.to_string(),
                    explanation: "Raft consensus implementation".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Network overhead".to_string(),
            ],
        });
        
        // Replication Pattern
        patterns.insert("replication".to_string(), DistributedPattern {
            id: "replication".to_string(),
            name: "Replication".to_string(),
            category: DistributedPatternCategory::Replication,
            description: "Replicate data across nodes".to_string(),
            purpose: "Improve availability and fault tolerance".to_string(),
            when_to_use: vec![
                "High availability".to_string(),
                "Data redundancy".to_string(),
                "Read scaling".to_string(),
            ],
            prerequisites: vec![
                "Distributed system".to_string(),
                "Data consistency model".to_string(),
            ],
            steps: vec![
                "Choose replication strategy".to_string(),
                "Implement replication".to_string(),
                "Handle conflicts".to_string(),
                "Monitor replication".to_string(),
            ],
            tools: vec![
                "MongoDB".to_string(),
                "Cassandra".to_string(),
                "Redis".to_string(),
                "PostgreSQL".to_string(),
            ],
            best_practices: vec![
                "Choose appropriate consistency".to_string(),
                "Handle network partitions".to_string(),
                "Implement conflict resolution".to_string(),
                "Monitor replication".to_string(),
            ],
            anti_patterns: vec![
                "No conflict resolution".to_string(),
                "No monitoring".to_string(),
                "No fault tolerance".to_string(),
            ],
            examples: vec![
                DistributedExample {
                    title: "Data Replication".to_string(),
                    language: "python".to_string(),
                    framework: "pymongo".to_string(),
                    code: r#"
from pymongo import MongoClient

# Connect to MongoDB replica set
client = MongoClient('mongodb://localhost:27017/?replicaSet=rs0')
db = client['mydb']

# Write to primary
collection = db['users']
collection.insert_one({'name': 'John', 'email': 'john@example.com'})

# Read from secondary (with read preference)
client = MongoClient('mongodb://localhost:27017/?replicaSet=rs0')
db = client['mydb']
collection = db.get_collection('users', read_preference=ReadPreference.SECONDARY)
users = collection.find()
"#.to_string(),
                    explanation: "MongoDB replication".to_string(),
                },
            ],
            trade_offs: vec![
                "Consistency vs availability".to_string(),
                "Storage overhead".to_string(),
            ],
        });
        
        // Partitioning Pattern
        patterns.insert("partitioning".to_string(), DistributedPattern {
            id: "partitioning".to_string(),
            name: "Partitioning".to_string(),
            category: DistributedPatternCategory::Partitioning,
            description: "Divide data across nodes".to_string(),
            purpose: "Scale horizontally".to_string(),
            when_to_use: vec![
                "Large datasets".to_string(),
                "Horizontal scaling".to_string(),
                "Data distribution".to_string(),
            ],
            prerequisites: vec![
                "Distributed system".to_string(),
                "Partition key".to_string(),
            ],
            steps: vec![
                "Choose partition key".to_string(),
                "Implement partitioning".to_string(),
                "Handle rebalancing".to_string(),
                "Monitor partitions".to_string(),
            ],
            tools: vec![
                "Cassandra".to_string(),
                "MongoDB".to_string(),
                "Redis Cluster".to_string(),
                "Elasticsearch".to_string(),
            ],
            best_practices: vec![
                "Choose good partition key".to_string(),
                "Handle hot partitions".to_string(),
                "Implement rebalancing".to_string(),
                "Monitor partitions".to_string(),
            ],
            anti_patterns: vec![
                "Bad partition key".to_string(),
                "No rebalancing".to_string(),
                "No monitoring".to_string(),
            ],
            examples: vec![
                DistributedExample {
                    title: "Hash Partitioning".to_string(),
                    language: "python".to_string(),
                    framework: "hashlib".to_string(),
                    code: r#"
import hashlib

def get_partition_key(key):
    return int(hashlib.md5(key.encode()).hexdigest(), 16)

def get_node(key, num_nodes):
    partition = get_partition_key(key) % num_nodes
    return f'node{partition}'

# Example usage
key = 'user123'
node = get_node(key, 3)
print(f'Key {key} goes to {node}')
"#.to_string(),
                    explanation: "Hash-based partitioning".to_string(),
                },
            ],
            trade_offs: vec![
                "Partition key choice".to_string(),
                "Rebalancing complexity".to_string(),
            ],
        });
        
        // Index entries
        for (id, pattern) in &patterns {
            let category_key = format!("{:?}", pattern.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            patterns,
            by_category,
        }
    }
    
    pub fn get_pattern(&self, id: &str) -> Option<&DistributedPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&DistributedPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DistributedPattern> {
        let query_lower = query.to_lowercase();
        self.patterns
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for DistributedPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_distributed_patterns_registry() {
        let registry = DistributedPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Consensus".to_string()));
        assert!(categories.contains(&"Replication".to_string()));
        assert!(categories.contains(&"Partitioning".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = DistributedPatternsRegistry::new();
        let pattern = registry.get_pattern("consensus");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Consensus Algorithm");
    }

    #[test]
    fn test_search() {
        let registry = DistributedPatternsRegistry::new();
        let results = registry.search("replication");
        assert!(!results.is_empty());
    }
}

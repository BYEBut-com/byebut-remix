//! Algorithms Module
//! 
//! Comprehensive algorithms knowledge for agents.
//! Covers sorting, searching, graph algorithms, dynamic programming, and more.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Algorithm category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AlgorithmCategory {
    Sorting,
    Searching,
    Graph,
    DynamicProgramming,
    Greedy,
    DivideAndConquer,
    Backtracking,
    Recursion,
    Iteration,
    Hashing,
    StringAlgorithms,
    NumberTheory,
    Geometry,
    Combinatorics,
    Probability,
    Statistics,
    MachineLearning,
    DataStructures,
    ComplexityAnalysis,
    Optimization,
    Cryptography,
    Compression,
    Parsing,
    Serialization,
    Internationalization,
    Accessibility,
    Testing,
    Debugging,
    Profiling,
    Monitoring,
    Logging,
    Caching,
    Indexing,
    Filtering,
    Aggregation,
    Transformation,
    Validation,
    Sanitization,
    Encoding,
    Decoding,
    Decompression,
    Encryption,
    Decryption,
    Signing,
    Verification,
    Authentication,
    Authorization,
    SessionManagement,
    TokenManagement,
    API,
    GraphQL,
    REST,
    gRPC,
    WebSocket,
    ServerSentEvents,
    LongPolling,
    ShortPolling,
    Webhook,
    EventDriven,
    MessageQueue,
    PubSub,
    StreamProcessing,
    BatchProcessing,
    RealTimeProcessing,
    OfflineProcessing,
    Sync,
    Async,
    Parallel,
    Sequential,
    Concurrent,
    Distributed,
    Centralized,
    Decentralized,
    PeerToPeer,
    ClientServer,
    Microservices,
    Monolith,
    Serverless,
    Container,
    VirtualMachine,
    BareMetal,
    Cloud,
    Edge,
    IoT,
    Embedded,
    Mobile,
    Desktop,
    Web,
    CLI,
    GUI,
    TUI,
    Library,
    Framework,
    SDK,
    Plugin,
    Extension,
    Addon,
    Module,
    Package,
}

/// Algorithm definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Algorithm {
    pub id: String,
    pub name: String,
    pub category: AlgorithmCategory,
    pub description: String,
    pub purpose: String,
    pub complexity: AlgorithmComplexity,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub implementation: AlgorithmImplementation,
    pub variations: Vec<AlgorithmVariation>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<AlgorithmExample>,
    pub trade_offs: Vec<String>,
}

/// Algorithm complexity
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlgorithmComplexity {
    pub time: String,
    pub space: String,
    pub best_case: Option<String>,
    pub average_case: Option<String>,
    pub worst_case: Option<String>,
}

/// Algorithm implementation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlgorithmImplementation {
    pub language: String,
    pub code: String,
    pub explanation: String,
    pub pseudocode: Option<String>,
}

/// Algorithm variation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlgorithmVariation {
    pub name: String,
    pub description: String,
    pub code: String,
    pub when_to_use: String,
    pub trade_offs: Vec<String>,
}

/// Algorithm example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlgorithmExample {
    pub title: String,
    pub language: String,
    pub code: String,
    pub explanation: String,
}

/// Algorithms registry
#[derive(Clone)]
pub struct AlgorithmsRegistry {
    algorithms: HashMap<String, Algorithm>,
    by_category: HashMap<String, Vec<String>>,
}

impl AlgorithmsRegistry {
    pub fn new() -> Self {
        let mut algorithms = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Sorting Algorithms
        algorithms.insert("bubble_sort".to_string(), Algorithm {
            id: "bubble_sort".to_string(),
            name: "Bubble Sort".to_string(),
            category: AlgorithmCategory::Sorting,
            description: "Simple sorting algorithm that repeatedly steps through the list".to_string(),
            purpose: "Sort elements in ascending or descending order".to_string(),
            complexity: AlgorithmComplexity {
                time: "O(n²)".to_string(),
                space: "O(1)".to_string(),
                best_case: Some("O(n)".to_string()),
                average_case: Some("O(n²)".to_string()),
                worst_case: Some("O(n²)".to_string()),
            },
            when_to_use: vec![
                "Small datasets".to_string(),
                "Educational purposes".to_string(),
                "Nearly sorted data".to_string(),
            ],
            prerequisites: vec![
                "Array or list".to_string(),
                "Comparison function".to_string(),
            ],
            steps: vec![
                "Compare adjacent elements".to_string(),
                "Swap if in wrong order".to_string(),
                "Repeat until sorted".to_string(),
            ],
            implementation: AlgorithmImplementation {
                language: "rust".to_string(),
                code: r#"
pub fn bubble_sort(arr: &mut [i32]) {
    let n = arr.len();
    for i in 0..n {
        for j in 0..n-i-1 {
            if arr[j] > arr[j+1] {
                arr.swap(j, j+1);
            }
        }
    }
}
"#.to_string(),
                explanation: "Bubble sort implementation in Rust".to_string(),
                pseudocode: Some("for i in 0..n { for j in 0..n-i-1 { if arr[j] > arr[j+1] { swap } } }".to_string()),
            },
            variations: vec![
                AlgorithmVariation {
                    name: "Optimized Bubble Sort".to_string(),
                    description: "Stop early if no swaps".to_string(),
                    code: "// Add flag to detect if any swaps occurred".to_string(),
                    when_to_use: "Nearly sorted data".to_string(),
                    trade_offs: vec!["Slightly more complex".to_string()],
                },
            ],
            best_practices: vec![
                "Use for small datasets".to_string(),
                "Add early termination".to_string(),
                "Consider better algorithms".to_string(),
            ],
            anti_patterns: vec![
                "Using for large datasets".to_string(),
                "Not optimizing".to_string(),
            ],
            examples: vec![
                AlgorithmExample {
                    title: "Bubble Sort Example".to_string(),
                    language: "rust".to_string(),
                    code: "let mut arr = [5, 3, 8, 1, 9];\nbubble_sort(&mut arr);\n// arr = [1, 3, 5, 8, 9]".to_string(),
                    explanation: "Sorting array with bubble sort".to_string(),
                },
            ],
            trade_offs: vec![
                "Simple to understand".to_string(),
                "Inefficient for large datasets".to_string(),
            ],
        });
        
        // Searching Algorithms
        algorithms.insert("binary_search".to_string(), Algorithm {
            id: "binary_search".to_string(),
            name: "Binary Search".to_string(),
            category: AlgorithmCategory::Searching,
            description: "Efficient search algorithm for sorted arrays".to_string(),
            purpose: "Find element in sorted array".to_string(),
            complexity: AlgorithmComplexity {
                time: "O(log n)".to_string(),
                space: "O(1)".to_string(),
                best_case: Some("O(1)".to_string()),
                average_case: Some("O(log n)".to_string()),
                worst_case: Some("O(log n)".to_string()),
            },
            when_to_use: vec![
                "Sorted arrays".to_string(),
                "Large datasets".to_string(),
                "Frequent searches".to_string(),
            ],
            prerequisites: vec![
                "Sorted array".to_string(),
                "Random access".to_string(),
            ],
            steps: vec![
                "Set low and high pointers".to_string(),
                "Calculate mid point".to_string(),
                "Compare target with mid".to_string(),
                "Adjust pointers".to_string(),
                "Repeat until found".to_string(),
            ],
            implementation: AlgorithmImplementation {
                language: "rust".to_string(),
                code: r#"
pub fn binary_search(arr: &[i32], target: i32) -> Option<usize> {
    let mut left = 0;
    let mut right = arr.len();
    
    while left < right {
        let mid = left + (right - left) / 2;
        
        if arr[mid] == target {
            return Some(mid);
        } else if arr[mid] < target {
            left = mid + 1;
        } else {
            right = mid;
        }
    }
    
    None
}
"#.to_string(),
                explanation: "Binary search implementation in Rust".to_string(),
                pseudocode: Some("while left < right { mid = (left + right) / 2; if arr[mid] == target return mid; if arr[mid] < target left = mid + 1; else right = mid; }".to_string()),
            },
            variations: vec![
                AlgorithmVariation {
                    name: "Lower Bound".to_string(),
                    description: "Find first element >= target".to_string(),
                    code: "// Returns index of first element >= target".to_string(),
                    when_to_use: "Range queries".to_string(),
                    trade_offs: vec!["Doesn't find exact match".to_string()],
                },
                AlgorithmVariation {
                    name: "Upper Bound".to_string(),
                    description: "Find first element > target".to_string(),
                    code: "// Returns index of first element > target".to_string(),
                    when_to_use: "Range queries".to_string(),
                    trade_offs: vec!["Doesn't find exact match".to_string()],
                },
            ],
            best_practices: vec![
                "Ensure array is sorted".to_string(),
                "Use usize for indices".to_string(),
                "Handle edge cases".to_string(),
                "Consider overflow in mid calculation".to_string(),
            ],
            anti_patterns: vec![
                "Using on unsorted arrays".to_string(),
                "Not handling empty arrays".to_string(),
                "Using recursion (stack overflow)".to_string(),
            ],
            examples: vec![
                AlgorithmExample {
                    title: "Binary Search Example".to_string(),
                    language: "rust".to_string(),
                    code: "let arr = [1, 3, 5, 7, 9, 11];\nlet result = binary_search(&arr, 7);\n// result = Some(3)".to_string(),
                    explanation: "Searching in sorted array".to_string(),
                },
            ],
            trade_offs: vec![
                "Requires sorted array".to_string(),
                "O(log n) time complexity".to_string(),
            ],
        });
        
        // Graph Algorithms
        algorithms.insert("bfs".to_string(), Algorithm {
            id: "bfs".to_string(),
            name: "Breadth-First Search".to_string(),
            category: AlgorithmCategory::Graph,
            description: "Traverse graph level by level".to_string(),
            purpose: "Find shortest path in unweighted graph".to_string(),
            complexity: AlgorithmComplexity {
                time: "O(V + E)".to_string(),
                space: "O(V)".to_string(),
                best_case: Some("O(V + E)".to_string()),
                average_case: Some("O(V + E)".to_string()),
                worst_case: Some("O(V + E)".to_string()),
            },
            when_to_use: vec![
                "Shortest path in unweighted graph".to_string(),
                "Level-order traversal".to_string(),
                "Connected components".to_string(),
            ],
            prerequisites: vec![
                "Graph representation".to_string(),
                "Queue data structure".to_string(),
            ],
            steps: vec![
                "Initialize queue with start node".to_string(),
                "Mark start node as visited".to_string(),
                "While queue not empty".to_string(),
                "Dequeue node".to_string(),
                "Visit neighbors".to_string(),
                "Enqueue unvisited neighbors".to_string(),
            ],
            implementation: AlgorithmImplementation {
                language: "rust".to_string(),
                code: r#"
use std::collections::{HashMap, VecDeque};

pub fn bfs(graph: &HashMap<usize, Vec<usize>>, start: usize) -> Vec<usize> {
    let mut visited = vec![false; graph.len()];
    let mut queue = VecDeque::new();
    let mut result = Vec::new();
    
    visited[start] = true;
    queue.push_back(start);
    
    while let Some(node) = queue.pop_front() {
        result.push(node);
        
        if let Some(neighbors) = graph.get(&node) {
            for &neighbor in neighbors {
                if !visited[neighbor] {
                    visited[neighbor] = true;
                    queue.push_back(neighbor);
                }
            }
        }
    }
    
    result
}
"#.to_string(),
                explanation: "BFS implementation in Rust".to_string(),
                pseudocode: Some("queue = [start]; visited[start] = true; while queue not empty { node = queue.dequeue(); visit(node); for neighbor in neighbors(node) { if not visited[neighbor] { visited[neighbor] = true; queue.enqueue(neighbor); } } }".to_string()),
            },
            variations: vec![
                AlgorithmVariation {
                    name: "Bidirectional BFS".to_string(),
                    description: "Search from both ends".to_string(),
                    code: "// More efficient for shortest path".to_string(),
                    when_to_use: "Shortest path finding".to_string(),
                    trade_offs: vec!["More complex".to_string()],
                },
            ],
            best_practices: vec![
                "Use for shortest path".to_string(),
                "Mark nodes as visited".to_string(),
                "Use appropriate data structures".to_string(),
            ],
            anti_patterns: vec![
                "Not marking visited".to_string(),
                "Using recursion (stack overflow)".to_string(),
            ],
            examples: vec![
                AlgorithmExample {
                    title: "BFS Example".to_string(),
                    language: "rust".to_string(),
                    code: "let mut graph = HashMap::new();\ngraph.insert(0, vec![1, 2]);\ngraph.insert(1, vec![0, 3, 4]);\ngraph.insert(2, vec![0]);\ngraph.insert(3, vec![1]);\ngraph.insert(4, vec![1]);\nlet result = bfs(&graph, 0);\n// result = [0, 1, 2, 3, 4]".to_string(),
                    explanation: "BFS traversal".to_string(),
                },
            ],
            trade_offs: vec![
                "O(V + E) time complexity".to_string(),
                "O(V) space complexity".to_string(),
            ],
        });
        
        // Index entries
        for (id, algorithm) in &algorithms {
            let category_key = format!("{:?}", algorithm.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            algorithms,
            by_category,
        }
    }
    
    pub fn get_algorithm(&self, id: &str) -> Option<&Algorithm> {
        self.algorithms.get(id)
    }
    
    pub fn get_algorithms_by_category(&self, category: &str) -> Vec<&Algorithm> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.algorithms.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&Algorithm> {
        let query_lower = query.to_lowercase();
        self.algorithms
            .values()
            .filter(|a| {
                a.name.to_lowercase().contains(&query_lower)
                    || a.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for AlgorithmsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_algorithms_registry() {
        let registry = AlgorithmsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Sorting".to_string()));
        assert!(categories.contains(&"Searching".to_string()));
        assert!(categories.contains(&"Graph".to_string()));
    }

    #[test]
    fn test_get_algorithm() {
        let registry = AlgorithmsRegistry::new();
        let algorithm = registry.get_algorithm("binary_search");
        assert!(algorithm.is_some());
        assert_eq!(algorithm.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Binary Search");
    }

    #[test]
    fn test_search() {
        let registry = AlgorithmsRegistry::new();
        let results = registry.search("search");
        assert!(!results.is_empty());
    }
}

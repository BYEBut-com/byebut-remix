//! Data Structures Module
//! 
//! Comprehensive data structures knowledge for agents.
//! Covers arrays, linked lists, trees, graphs, hash tables, and more.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Data structure category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DataStructureCategory {
    Linear,
    NonLinear,
    Hash,
    Tree,
    Graph,
    Heap,
    Stack,
    Queue,
    Deque,
    LinkedList,
    Array,
    Vector,
    DynamicArray,
    StaticArray,
    SparseMatrix,
    BitArray,
    BitVector,
    BitSet,
    BloomFilter,
    CountMinSketch,
    HyperLogLog,
    CuckooFilter,
    QuotientFilter,
    XORFilter,
    BinaryTree,
    BinarySearchTree,
    AVLTree,
    RedBlackTree,
    BTree,
    BPlusTree,
    Trie,
    RadixTree,
    SuffixTree,
    SegmentTree,
    FenwickTree,
    CartesianTree,
    Treap,
    ScapegoatTree,
    SplayTree,
    WeightBalancedTree,
    AATree,
    SkipList,
    AATree2,
    HashTable,
    HashMap,
    HashSet,
    LinkedHashMap,
    TreeMap,
    TreeSet,
    ConcurrentHashMap,
    ConcurrentHashSet,
    WeakHashMap,
    IdentityHashMap,
    EnumMap,
    EnumSet,
    DirectedGraph,
    UndirectedGraph,
    WeightedGraph,
    UnweightedGraph,
    CyclicGraph,
    AcyclicGraph,
    DAG,
    BipartiteGraph,
    CompleteGraph,
    ConnectedGraph,
    DisconnectedGraph,
    EulerianGraph,
    HamiltonianGraph,
    PlanarGraph,
    NonPlanarGraph,
    SparseGraph,
    DenseGraph,
    AdjacencyList,
    AdjacencyMatrix,
    IncidenceList,
    IncidenceMatrix,
    EdgeList,
    VertexList,
    EdgeSet,
    VertexSet,
    Path,
    Cycle,
    Forest,
    SpanningTree,
    MinimumSpanningTree,
    MaximumSpanningTree,
    ShortestPath,
    LongestPath,
    AllPairsShortestPath,
    SingleSourceShortestPath,
    SingleDestinationShortestPath,
    kShortestPaths,
    kDisjointPaths,
    FlowNetwork,
    MaximumFlow,
    MinimumCut,
    BipartiteMatching,
    StableMarriage,
    NetworkFlow,
    MinCostFlow,
    TransportationProblem,
    AssignmentProblem,
    TravelingSalesman,
    VehicleRouting,
    ChinesePostman,
    EulerianPath,
    HamiltonianPath,
    GraphColoring,
    Clique,
    IndependentSet,
    VertexCover,
    EdgeCover,
    DominatingSet,
    FeedbackVertexSet,
    FeedbackEdgeSet,
    GraphIsomorphism,
    SubgraphIsomorphism,
    GraphHomomorphism,
    GraphEmbedding,
    GraphDrawing,
    GraphLayout,
    GraphVisualization,
    GraphAnalysis,
    GraphMining,
    GraphLearning,
    GraphNeuralNetwork,
    GraphConvolutionalNetwork,
    GraphAttentionNetwork,
    GraphAutoencoder,
    GraphGenerativeModel,
    GraphAdversarialNetwork,
    GraphReinforcementLearning,
    GraphBandit,
    GraphMetaLearning,
    GraphTransferLearning,
    GraphFewShotLearning,
    GraphZeroShotLearning,
    GraphSelfSupervisedLearning,
    GraphSemiSupervisedLearning,
    GraphSupervisedLearning,
    GraphUnsupervisedLearning,
    GraphDeepReinforcementLearning,
    GraphQLearning,
    GraphSARSA,
    GraphDQN,
    GraphPPO,
    GraphA2C,
    GraphTRPO,
    GraphSAC,
    GraphTD3,
    GraphDDPG,
    GraphRainbow,
    GraphMuZero,
    GraphAlphaZero,
    GraphMCTS,
    GraphMonteCarlo,
    GraphContextualBandit,
    GraphMultiArmedBandit,
    GraphThompsonSampling,
    GraphUCB,
    GraphEpsilonGreedy,
    GraphSoftmax,
    GraphBoltzmann,
    GraphGibbsSampling,
    GraphMetropolisHastings,
    GraphHamiltonianMonteCarlo,
    GraphNoUturnSampler,
    GraphVariationalInference,
    GraphExpectationMaximization,
    GraphMarkovChainMonteCarlo,
    GraphBayesianInference,
    GraphProbabilisticProgramming,
    GraphGaussianProcess,
    GraphKernelMethods,
    GraphSupportVectorMachines,
    GraphDecisionTrees,
    GraphRandomForests,
    GraphGradientBoosting,
    GraphXGBoost,
    GraphLightGBM,
    GraphCatBoost,
    GraphNeuralNetworks,
    GraphDeepLearning,
    GraphAutoML,
    GraphNeuralArchitectureSearch,
    GraphHyperparameterOptimization,
    GraphModelSelection,
    GraphFeatureEngineering,
    GraphFeatureSelection,
    GraphDimensionalityReduction,
    GraphPCA,
    GraphtSNE,
    GraphUMAP,
    GraphLDA,
    GraphNMF,
    GraphICA,
    GraphFactorAnalysis,
    GraphClusterAnalysis,
    GraphKMeans,
    GraphDBSCAN,
    GraphHierarchicalClustering,
    GraphGaussianMixtureModels,
    GraphSpectralClustering,
    GraphAgglomerativeClustering,
    GraphBirch,
    GraphMeanShift,
    GraphOPTICS,
    GraphAffinityPropagation,
    GraphLASSO,
    GraphElasticNet,
    GraphRidge,
    GraphFeatureExtraction,
    GraphFeatureTransformation,
    GraphFeatureScaling,
    GraphNormalization,
    GraphStandardization,
    GraphMinMaxScaling,
    GraphRobustScaling,
    GraphPowerTransform,
    GraphQuantileTransform,
    GraphPolynomialFeatures,
    GraphSplineTransformer,
    GraphKBinsDiscretizer,
    GraphBinarizer,
    GraphFunctionTransformer,
    GraphOneHotEncoder,
    GraphLabelEncoder,
    GraphOrdinalEncoder,
    GraphTargetEncoder,
    GraphCountEncoder,
    GraphFrequencyEncoder,
    GraphHashEncoder,
    GraphCategoryEncoder,
    GraphEntityEncoder,
    GraphBinaryEncoder,
    GraphBaseNEncoder,
    GraphHelmertEncoder,
    GraphSumEncoder,
    GraphBackwardDifferenceEncoder,
    GraphPolynomialEncoder,
    GraphContrastEncoder,
    GraphDummyEncoder,
}

/// Data structure definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataStructure {
    pub id: String,
    pub name: String,
    pub category: DataStructureCategory,
    pub description: String,
    pub purpose: String,
    pub complexity: DataStructureComplexity,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub implementation: DataStructureImplementation,
    pub variations: Vec<DataStructureVariation>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<DataStructureExample>,
    pub trade_offs: Vec<String>,
}

/// Data structure complexity
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataStructureComplexity {
    pub time: String,
    pub space: String,
    pub operations: HashMap<String, String>,
}

/// Data structure implementation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataStructureImplementation {
    pub language: String,
    pub code: String,
    pub explanation: String,
    pub pseudocode: Option<String>,
}

/// Data structure variation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataStructureVariation {
    pub name: String,
    pub description: String,
    pub code: String,
    pub when_to_use: String,
    pub trade_offs: Vec<String>,
}

/// Data structure example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataStructureExample {
    pub title: String,
    pub language: String,
    pub code: String,
    pub explanation: String,
}

/// Data structures registry
#[derive(Clone)]
pub struct DataStructuresRegistry {
    structures: HashMap<String, DataStructure>,
    by_category: HashMap<String, Vec<String>>,
}

impl DataStructuresRegistry {
    pub fn new() -> Self {
        let mut structures = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Array
        structures.insert("array".to_string(), DataStructure {
            id: "array".to_string(),
            name: "Array".to_string(),
            category: DataStructureCategory::Array,
            description: "Contiguous memory allocation for elements".to_string(),
            purpose: "Store elements in contiguous memory".to_string(),
            complexity: DataStructureComplexity {
                time: "O(1) access".to_string(),
                space: "O(n)".to_string(),
                operations: HashMap::from([
                    ("access".to_string(), "O(1)".to_string()),
                    ("search".to_string(), "O(n)".to_string()),
                    ("insert".to_string(), "O(n)".to_string()),
                    ("delete".to_string(), "O(n)".to_string()),
                ]),
            },
            when_to_use: vec![
                "Random access needed".to_string(),
                "Fixed size".to_string(),
                "Cache-friendly".to_string(),
            ],
            prerequisites: vec![
                "Contiguous memory".to_string(),
                "Fixed size".to_string(),
            ],
            steps: vec![
                "Allocate memory".to_string(),
                "Store elements".to_string(),
                "Access by index".to_string(),
            ],
            implementation: DataStructureImplementation {
                language: "rust".to_string(),
                code: r#"
pub struct Array<T> {
    data: Vec<T>,
    size: usize,
}

impl<T> Array<T> {
    pub fn new(size: usize) -> Self {
        Self {
            data: Vec::with_capacity(size),
            size,
        }
    }
    
    pub fn get(&self, index: usize) -> Option<&T> {
        if index < self.size {
            Some(&self.data[index])
        } else {
            None
        }
    }
    
    pub fn set(&mut self, index: usize, value: T) -> Result<(), String> {
        if index < self.size {
            self.data[index] = value;
            Ok(())
        } else {
            Err("Index out of bounds".to_string())
        }
    }
}
"#.to_string(),
                explanation: "Array implementation in Rust".to_string(),
                pseudocode: Some("struct Array { data: Vec<T>, size: usize }".to_string()),
            },
            variations: vec![
                DataStructureVariation {
                    name: "Dynamic Array".to_string(),
                    description: "Resizable array".to_string(),
                    code: "// Vec<T> in Rust".to_string(),
                    when_to_use: "Variable size".to_string(),
                    trade_offs: vec!["Reallocation overhead".to_string()],
                },
            ],
            best_practices: vec![
                "Use for random access".to_string(),
                "Consider cache locality".to_string(),
                "Use appropriate size".to_string(),
            ],
            anti_patterns: vec![
                "Using for frequent insertions".to_string(),
                "Not handling bounds".to_string(),
            ],
            examples: vec![
                DataStructureExample {
                    title: "Array Example".to_string(),
                    language: "rust".to_string(),
                    code: "let mut arr = Array::new(5);\narr.set(0, 10).unwrap();\nlet val = arr.get(0);\n// val = Some(10)".to_string(),
                    explanation: "Using array".to_string(),
                },
            ],
            trade_offs: vec![
                "O(1) access time".to_string(),
                "O(n) insertion/deletion".to_string(),
            ],
        });
        
        // Linked List
        structures.insert("linked_list".to_string(), DataStructure {
            id: "linked_list".to_string(),
            name: "Linked List".to_string(),
            category: DataStructureCategory::LinkedList,
            description: "Nodes connected by pointers".to_string(),
            purpose: "Dynamic size with efficient insertion/deletion".to_string(),
            complexity: DataStructureComplexity {
                time: "O(n) access".to_string(),
                space: "O(n)".to_string(),
                operations: HashMap::from([
                    ("access".to_string(), "O(n)".to_string()),
                    ("search".to_string(), "O(n)".to_string()),
                    ("insert".to_string(), "O(1)".to_string()),
                    ("delete".to_string(), "O(1)".to_string()),
                ]),
            },
            when_to_use: vec![
                "Frequent insertions/deletions".to_string(),
                "Unknown size".to_string(),
                "Memory efficiency".to_string(),
            ],
            prerequisites: vec![
                "Pointer/reference".to_string(),
                "Node structure".to_string(),
            ],
            steps: vec![
                "Create node".to_string(),
                "Link nodes".to_string(),
                "Traverse list".to_string(),
            ],
            implementation: DataStructureImplementation {
                language: "rust".to_string(),
                code: r#"
pub struct Node<T> {
    pub data: T,
    pub next: Option<Box<Node<T>>>,
}

pub struct LinkedList<T> {
    head: Option<Box<Node<T>>>,
    size: usize,
}

impl<T> LinkedList<T> {
    pub fn new() -> Self {
        Self {
            head: None,
            size: 0,
        }
    }
    
    pub fn push_front(&mut self, data: T) {
        let node = Node {
            data,
            next: self.head.take(),
        };
        self.head = Some(Box::new(node));
        self.size += 1;
    }
    
    pub fn pop_front(&mut self) -> Option<T> {
        self.head.take().map(|node| {
            self.head = node.next;
            self.size -= 1;
            node.data
        })
    }
}
"#.to_string(),
                explanation: "Linked list implementation in Rust".to_string(),
                pseudocode: Some("struct Node { data: T, next: Option<Box<Node>> }".to_string()),
            },
            variations: vec![
                DataStructureVariation {
                    name: "Doubly Linked List".to_string(),
                    description: "Nodes with prev and next pointers".to_string(),
                    code: "// More complex but allows backward traversal".to_string(),
                    when_to_use: "Need backward traversal".to_string(),
                    trade_offs: vec!["More memory".to_string()],
                },
            ],
            best_practices: vec![
                "Use for frequent insertions/deletions".to_string(),
                "Consider cache misses".to_string(),
                "Handle memory management".to_string(),
            ],
            anti_patterns: vec![
                "Using for random access".to_string(),
                "Not handling null pointers".to_string(),
            ],
            examples: vec![
                DataStructureExample {
                    title: "Linked List Example".to_string(),
                    language: "rust".to_string(),
                    code: "let mut list = LinkedList::new();\nlist.push_front(10);\nlist.push_front(20);\nlet val = list.pop_front();\n// val = Some(20)".to_string(),
                    explanation: "Using linked list".to_string(),
                },
            ],
            trade_offs: vec![
                "O(1) insertion/deletion".to_string(),
                "O(n) access time".to_string(),
            ],
        });
        
        // Hash Table
        structures.insert("hash_table".to_string(), DataStructure {
            id: "hash_table".to_string(),
            name: "Hash Table".to_string(),
            category: DataStructureCategory::Hash,
            description: "Key-value pairs with hash function".to_string(),
            purpose: "Fast key-value lookup".to_string(),
            complexity: DataStructureComplexity {
                time: "O(1) average".to_string(),
                space: "O(n)".to_string(),
                operations: HashMap::from([
                    ("access".to_string(), "O(1)".to_string()),
                    ("search".to_string(), "O(1)".to_string()),
                    ("insert".to_string(), "O(1)".to_string()),
                    ("delete".to_string(), "O(1)".to_string()),
                ]),
            },
            when_to_use: vec![
                "Fast lookups".to_string(),
                "Key-value storage".to_string(),
                "Deduplication".to_string(),
            ],
            prerequisites: vec![
                "Hash function".to_string(),
                "Collision resolution".to_string(),
            ],
            steps: vec![
                "Hash key".to_string(),
                "Find bucket".to_string(),
                "Handle collisions".to_string(),
                "Store value".to_string(),
            ],
            implementation: DataStructureImplementation {
                language: "rust".to_string(),
                code: r#"
use std::collections::HashMap;

pub struct HashTable<K, V> {
    map: HashMap<K, V>,
}

impl<K: Eq + std::hash::Hash, V> HashTable<K, V> {
    pub fn new() -> Self {
        Self {
            map: HashMap::new(),
        }
    }
    
    pub fn insert(&mut self, key: K, value: V) -> Option<V> {
        self.map.insert(key, value)
    }
    
    pub fn get(&self, key: &K) -> Option<&V> {
        self.map.get(key)
    }
    
    pub fn remove(&mut self, key: &K) -> Option<V> {
        self.map.remove(key)
    }
}
"#.to_string(),
                explanation: "Hash table using HashMap".to_string(),
                pseudocode: Some("struct HashTable { map: HashMap<K, V> }".to_string()),
            },
            variations: vec![
                DataStructureVariation {
                    name: "Concurrent Hash Map".to_string(),
                    description: "Thread-safe hash map".to_string(),
                    code: "// std::collections::HashMap with Mutex".to_string(),
                    when_to_use: "Concurrent access".to_string(),
                    trade_offs: vec!["Synchronization overhead".to_string()],
                },
            ],
            best_practices: vec![
                "Use good hash function".to_string(),
                "Handle collisions".to_string(),
                "Resize appropriately".to_string(),
            ],
            anti_patterns: vec![
                "Poor hash function".to_string(),
                "Not handling collisions".to_string(),
            ],
            examples: vec![
                DataStructureExample {
                    title: "Hash Table Example".to_string(),
                    language: "rust".to_string(),
                    code: "let mut table = HashTable::new();\ntable.insert(\"key1\", 100);\nlet val = table.get(&\"key1\");\n// val = Some(100)".to_string(),
                    explanation: "Using hash table".to_string(),
                },
            ],
            trade_offs: vec![
                "O(1) average operations".to_string(),
                "O(n) worst case".to_string(),
            ],
        });
        
        // Index entries
        for (id, structure) in &structures {
            let category_key = format!("{:?}", structure.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            structures,
            by_category,
        }
    }
    
    pub fn get_structure(&self, id: &str) -> Option<&DataStructure> {
        self.structures.get(id)
    }
    
    pub fn get_structures_by_category(&self, category: &str) -> Vec<&DataStructure> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.structures.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DataStructure> {
        let query_lower = query.to_lowercase();
        self.structures
            .values()
            .filter(|s| {
                s.name.to_lowercase().contains(&query_lower)
                    || s.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for DataStructuresRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_data_structures_registry() {
        let registry = DataStructuresRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Array".to_string()));
        assert!(categories.contains(&"LinkedList".to_string()));
        assert!(categories.contains(&"Hash".to_string()));
    }

    #[test]
    fn test_get_structure() {
        let registry = DataStructuresRegistry::new();
        let structure = registry.get_structure("array");
        assert!(structure.is_some());
        assert_eq!(structure.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Array");
    }

    #[test]
    fn test_search() {
        let registry = DataStructuresRegistry::new();
        let results = registry.search("hash");
        assert!(!results.is_empty());
    }
}

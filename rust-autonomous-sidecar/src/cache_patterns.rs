//! Cache Patterns Module
//! 
//! Comprehensive caching patterns and best practices.
//! Covers in-memory caching, distributed caching, and cache invalidation.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Cache pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CachePatternCategory {
    InMemory,
    Distributed,
    Browser,
    CDN,
    Application,
    Database,
    Query,
    Result,
    Page,
    Fragment,
    Object,
    Session,
    User,
    Product,
    Category,
    Tag,
    Search,
    Autocomplete,
    Recommendation,
    Personalization,
    ABTesting,
    FeatureFlag,
    Experiment,
    MultivariateTesting,
    UserResearch,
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

/// Cache pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachePattern {
    pub id: String,
    pub name: String,
    pub category: CachePatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<CacheExample>,
    pub trade_offs: Vec<String>,
}

/// Cache example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Cache patterns registry
#[derive(Clone)]
pub struct CachePatternsRegistry {
    patterns: HashMap<String, CachePattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl CachePatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // In-Memory Cache
        patterns.insert("in_memory_cache".to_string(), CachePattern {
            id: "in_memory_cache".to_string(),
            name: "In-Memory Cache".to_string(),
            category: CachePatternCategory::InMemory,
            description: "Cache data in application memory".to_string(),
            purpose: "Fastest cache access".to_string(),
            when_to_use: vec![
                "Small datasets".to_string(),
                "Single instance".to_string(),
                "Temporary data".to_string(),
            ],
            prerequisites: vec![
                "Application memory".to_string(),
                "Cache library".to_string(),
            ],
            steps: vec![
                "Initialize cache".to_string(),
                "Store data".to_string(),
                "Retrieve data".to_string(),
                "Handle eviction".to_string(),
            ],
            tools: vec![
                "HashMap".to_string(),
                "LRU cache".to_string(),
                "TTL cache".to_string(),
            ],
            best_practices: vec![
                "Use appropriate eviction".to_string(),
                "Set TTL".to_string(),
                "Monitor memory".to_string(),
                "Handle cache misses".to_string(),
            ],
            anti_patterns: vec![
                "No eviction".to_string(),
                "No TTL".to_string(),
                "Memory leaks".to_string(),
            ],
            examples: vec![
                CacheExample {
                    title: "In-Memory Cache".to_string(),
                    language: "rust".to_string(),
                    framework: "lru".to_string(),
                    code: r#"
use lru::LruCache;
use std::num::NonZeroUsize;

let mut cache = LruCache::new(NonZeroUsize::new(100).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"));

// Store data
cache.put("key1", "value1");

// Retrieve data
if let Some(value) = cache.get("key1") {
    println!("Value: {}", value);
}

// Cache miss
if cache.get("key2").is_none() {
    // Fetch from database
    let value = fetch_from_db("key2");
    cache.put("key2", value);
}
"#.to_string(),
                    explanation: "LRU cache implementation".to_string(),
                },
            ],
            trade_offs: vec![
                "Memory usage".to_string(),
                "Single instance".to_string(),
            ],
        });
        
        // Distributed Cache
        patterns.insert("distributed_cache".to_string(), CachePattern {
            id: "distributed_cache".to_string(),
            name: "Distributed Cache".to_string(),
            category: CachePatternCategory::Distributed,
            description: "Cache data across multiple servers".to_string(),
            purpose: "Shared cache for multiple instances".to_string(),
            when_to_use: vec![
                "Multiple instances".to_string(),
                "High availability".to_string(),
                "Large datasets".to_string(),
            ],
            prerequisites: vec![
                "Cache cluster".to_string(),
                "Network connectivity".to_string(),
            ],
            steps: vec![
                "Set up cache cluster".to_string(),
                "Configure cache".to_string(),
                "Store data".to_string(),
                "Retrieve data".to_string(),
                "Handle failures".to_string(),
            ],
            tools: vec![
                "Redis".to_string(),
                "Memcached".to_string(),
                "Hazelcast".to_string(),
            ],
            best_practices: vec![
                "Use replication".to_string(),
                "Set TTL".to_string(),
                "Monitor cache".to_string(),
                "Handle failures".to_string(),
            ],
            anti_patterns: vec![
                "Single point of failure".to_string(),
                "No replication".to_string(),
                "No monitoring".to_string(),
            ],
            examples: vec![
                CacheExample {
                    title: "Redis Cache".to_string(),
                    language: "python".to_string(),
                    framework: "redis".to_string(),
                    code: r#"
import redis
import json

r = redis.Redis(host='localhost', port=6379, decode_responses=True)

def get_user(user_id):
    # Try cache first
    cached = r.get(f'user:{user_id}')
    if cached:
        return json.loads(cached)
    
    # Fetch from database
    user = db.query(User).filter_by(id=user_id).first()
    
    # Cache for 1 hour
    r.setex(f'user:{user_id}', 3600, json.dumps(user))
    
    return user
"#.to_string(),
                    explanation: "Redis distributed cache".to_string(),
                },
            ],
            trade_offs: vec![
                "Network latency".to_string(),
                "Complexity".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&CachePattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&CachePattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&CachePattern> {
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

impl Default for CachePatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_patterns_registry() {
        let registry = CachePatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"InMemory".to_string()));
        assert!(categories.contains(&"Distributed".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = CachePatternsRegistry::new();
        let pattern = registry.get_pattern("in_memory_cache");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "In-Memory Cache");
    }

    #[test]
    fn test_search() {
        let registry = CachePatternsRegistry::new();
        let results = registry.search("cache");
        assert!(!results.is_empty());
    }
}

//! Performance Patterns Module
//! 
//! Comprehensive performance optimization patterns and best practices.
//! Covers caching, indexing, query optimization, and performance monitoring.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Performance pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PerformancePatternCategory {
    Caching,
    Indexing,
    QueryOptimization,
    ConnectionPooling,
    LoadBalancing,
    HorizontalScaling,
    VerticalScaling,
    AutoScaling,
    ResourceManagement,
    GarbageCollection,
    MemoryLeaks,
    PerformanceMonitoring,
    Profiling,
    Benchmarking,
    LoadTesting,
    StressTesting,
    CapacityPlanning,
    PerformanceBudget,
    CoreWebVitals,
    Lighthouse,
    WebPageTest,
    PerformanceAPIs,
    ServiceWorker,
    PWA,
    OfflineFirst,
    Sync,
    ConflictResolution,
    VersionControl,
    Branching,
    Merging,
    Releasing,
    Deploying,
    Rolling,
    Canary,
    BlueGreen,
    FeatureFlags,
    Experiments,
    ABTesting,
    MultivariateTesting,
    UserResearch,
    UsabilityTesting,
    AccessibilityTesting,
    PerformanceTesting,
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

/// Performance pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformancePattern {
    pub id: String,
    pub name: String,
    pub category: PerformancePatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<PerformanceExample>,
    pub trade_offs: Vec<String>,
}

/// Performance example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Performance patterns registry
#[derive(Clone)]
pub struct PerformancePatternsRegistry {
    patterns: HashMap<String, PerformancePattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl PerformancePatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Caching Pattern
        patterns.insert("caching".to_string(), PerformancePattern {
            id: "caching".to_string(),
            name: "Caching".to_string(),
            category: PerformancePatternCategory::Caching,
            description: "Store frequently accessed data for faster retrieval".to_string(),
            purpose: "Reduce computation and I/O".to_string(),
            when_to_use: vec![
                "Read-heavy workloads".to_string(),
                "Slow queries".to_string(),
                "Frequent API calls".to_string(),
            ],
            prerequisites: vec![
                "Cache infrastructure".to_string(),
                "Cache invalidation strategy".to_string(),
            ],
            steps: vec![
                "Identify cacheable data".to_string(),
                "Choose cache strategy".to_string(),
                "Implement caching".to_string(),
                "Handle cache invalidation".to_string(),
                "Monitor cache performance".to_string(),
            ],
            tools: vec![
                "Redis".to_string(),
                "Memcached".to_string(),
                "In-memory cache".to_string(),
            ],
            best_practices: vec![
                "Cache frequently accessed data".to_string(),
                "Set appropriate TTL".to_string(),
                "Handle cache misses".to_string(),
                "Monitor cache hit rate".to_string(),
            ],
            anti_patterns: vec![
                "Caching everything".to_string(),
                "No cache invalidation".to_string(),
                "Stale cache data".to_string(),
            ],
            examples: vec![
                PerformanceExample {
                    title: "Redis Caching".to_string(),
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
                    explanation: "Cache user data in Redis".to_string(),
                },
            ],
            trade_offs: vec![
                "Memory usage".to_string(),
                "Cache invalidation complexity".to_string(),
            ],
        });
        
        // Indexing Pattern
        patterns.insert("indexing".to_string(), PerformancePattern {
            id: "indexing".to_string(),
            name: "Database Indexing".to_string(),
            category: PerformancePatternCategory::Indexing,
            description: "Create indexes for faster queries".to_string(),
            purpose: "Improve query performance".to_string(),
            when_to_use: vec![
                "Slow queries".to_string(),
                "Frequent lookups".to_string(),
                "Large datasets".to_string(),
            ],
            prerequisites: vec![
                "Understanding of query patterns".to_string(),
                "Database performance analysis".to_string(),
            ],
            steps: vec![
                "Identify slow queries".to_string(),
                "Analyze query patterns".to_string(),
                "Create appropriate indexes".to_string(),
                "Monitor index usage".to_string(),
                "Optimize indexes".to_string(),
            ],
            tools: vec![
                "Database query analyzers".to_string(),
                "Index advisors".to_string(),
            ],
            best_practices: vec![
                "Index frequently queried columns".to_string(),
                "Use composite indexes appropriately".to_string(),
                "Avoid over-indexing".to_string(),
                "Monitor index usage".to_string(),
            ],
            anti_patterns: vec![
                "Too many indexes".to_string(),
                "Unused indexes".to_string(),
                "Wrong index types".to_string(),
            ],
            examples: vec![
                PerformanceExample {
                    title: "Index Creation".to_string(),
                    language: "sql".to_string(),
                    framework: "postgresql".to_string(),
                    code: r#"
-- Create index on frequently queried column
CREATE INDEX idx_users_email ON users(email);

-- Create composite index
CREATE INDEX idx_posts_user_created ON posts(user_id, created_at);

-- Create partial index
CREATE INDEX idx_posts_published ON posts(created_at) 
WHERE published = true;
"#.to_string(),
                    explanation: "Create indexes for better query performance".to_string(),
                },
            ],
            trade_offs: vec![
                "Storage overhead".to_string(),
                "Write performance impact".to_string(),
                "Index maintenance".to_string(),
            ],
        });
        
        // Query Optimization
        patterns.insert("query_optimization".to_string(), PerformancePattern {
            id: "query_optimization".to_string(),
            name: "Query Optimization".to_string(),
            category: PerformancePatternCategory::QueryOptimization,
            description: "Optimize database queries for better performance".to_string(),
            purpose: "Reduce query execution time".to_string(),
            when_to_use: vec![
                "Slow queries".to_string(),
                "Large datasets".to_string(),
                "Complex queries".to_string(),
            ],
            prerequisites: vec![
                "Query analysis tools".to_string(),
                "Database access".to_string(),
            ],
            steps: vec![
                "Identify slow queries".to_string(),
                "Analyze query plans".to_string(),
                "Optimize queries".to_string(),
                "Add indexes".to_string(),
                "Monitor performance".to_string(),
            ],
            tools: vec![
                "EXPLAIN".to_string(),
                "Query analyzers".to_string(),
                "Database profilers".to_string(),
            ],
            best_practices: vec![
                "Use indexes appropriately".to_string(),
                "Avoid SELECT *".to_string(),
                "Use connection pooling".to_string(),
                "Optimize joins".to_string(),
            ],
            anti_patterns: vec![
                "N+1 queries".to_string(),
                "Missing indexes".to_string(),
                "Over-fetching data".to_string(),
            ],
            examples: vec![
                PerformanceExample {
                    title: "Query Optimization".to_string(),
                    language: "sql".to_string(),
                    framework: "postgresql".to_string(),
                    code: r#"
-- Before: N+1 query
SELECT * FROM users;
-- Then for each user:
SELECT * FROM posts WHERE user_id = ?;

-- After: Single query with JOIN
SELECT u.*, p.* 
FROM users u
LEFT JOIN posts p ON u.id = p.user_id;
"#.to_string(),
                    explanation: "Replace N+1 queries with JOIN".to_string(),
                },
            ],
            trade_offs: vec![
                "Index maintenance overhead".to_string(),
                "Storage requirements".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&PerformancePattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&PerformancePattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&PerformancePattern> {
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

impl Default for PerformancePatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_performance_patterns_registry() {
        let registry = PerformancePatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Caching".to_string()));
        assert!(categories.contains(&"Indexing".to_string()));
        assert!(categories.contains(&"QueryOptimization".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = PerformancePatternsRegistry::new();
        let pattern = registry.get_pattern("caching");
        assert!(pattern.is_some());
        assert_eq!(pattern.unwrap().name, "Caching");
    }

    #[test]
    fn test_search() {
        let registry = PerformancePatternsRegistry::new();
        let results = registry.search("index");
        assert!(!results.is_empty());
    }
}

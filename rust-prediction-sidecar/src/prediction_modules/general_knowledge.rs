//! General Knowledge Base - Conocimiento general de Rust, arquitectura y mejores prácticas
//!
//! Este módulo contiene conocimiento que NO está limitado al código base:
//! - Best practices de Rust (ownership, borrowing, lifetimes)
//! - Patrones de arquitectura (hexagonal, clean, microservices)
//! - Patrones de diseño (singleton, factory, builder, observer)
//! - Métricas de performance (latency, throughput, p99)
//! - Security best practices (OWASP Top 10, secure coding)
//! - Database optimization (indexing, query optimization, sharding)
//! - DevOps practices (CI/CD, monitoring, observability)
//! - Cloud architecture (serverless, containers, k8s)

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Categoría de conocimiento general
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum KnowledgeCategory {
    RustBestPractices,
    ArchitecturePatterns,
    DesignPatterns,
    PerformanceOptimization,
    SecurityBestPractices,
    DatabaseOptimization,
    DevOpsPractices,
    CloudArchitecture,
    APIDesign,
    TestingStrategies,
    MonitoringObservability,
    ScalabilityPatterns,
    // Variantes adicionales para compatibilidad con unified_prediction_engine
    Performance,
    Security,
    Cost,
    UserExperience,
    General,
}

/// Chunk de conocimiento general
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneralKnowledgeChunk {
    pub id: String,
    pub category: KnowledgeCategory,
    pub title: String,
    pub content: String,
    pub code_example: Option<String>,
    pub anti_pattern: Option<String>,
    pub best_practice: String,
    pub applicability: Vec<String>,
    pub sources: Vec<String>,
    pub confidence: f64,
}

/// Conocimiento de framework específico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkKnowledge {
    pub name: String,
    pub version: String,
    pub common_issues: Vec<String>,
    pub best_practices: Vec<String>,
    pub performance_bottlenecks: Vec<String>,
    pub security_concerns: Vec<String>,
    pub anti_patterns: Vec<String>,
}

/// Conocimiento de base de datos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseKnowledge {
    pub name: String,
    pub common_patterns: Vec<String>,
    pub optimization_strategies: Vec<String>,
    pub scaling_approaches: Vec<String>,
}

/// Conocimiento de integración
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntegrationKnowledge {
    pub name: String,
    pub patterns: Vec<String>,
}

/// Patrón de arquitectura
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitecturePattern {
    pub name: String,
    pub description: String,
    pub when_to_use: String,
}

/// Stack Knowledge - Conocimiento específico del stack ByeBut
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StackKnowledge {
    pub frameworks: Vec<FrameworkKnowledge>,
    pub databases: Vec<DatabaseKnowledge>,
    pub integrations: Vec<IntegrationKnowledge>,
    pub patterns: Vec<ArchitecturePattern>,
}

/// General Knowledge Engine
pub struct GeneralKnowledgeEngine {
    knowledge_base: HashMap<String, GeneralKnowledgeChunk>,
    stack_knowledge: StackKnowledge,
}

impl GeneralKnowledgeEngine {
    pub fn new() -> Self {
        let knowledge_base = Self::load_builtin_knowledge();
        let stack_knowledge = Self::load_stack_knowledge();

        Self {
            knowledge_base,
            stack_knowledge,
        }
    }

    /// Cargar conocimiento builtin (hardcoded, actualizable via knowledge_ingester)
    fn load_builtin_knowledge() -> HashMap<String, GeneralKnowledgeChunk> {
        let mut kb = HashMap::new();

        // Rust Best Practices
        kb.insert("rust-ownership-001".to_string(), GeneralKnowledgeChunk {
            id: "rust-ownership-001".to_string(),
            category: KnowledgeCategory::RustBestPractices,
            title: "Ownership patterns for shared state".to_string(),
            content: "Use Arc<Mutex<T> for shared mutable state across threads. Avoid Rc<RefCell<T> in async contexts due to runtime borrow checking overhead.".to_string(),
            code_example: Some("let shared_state = Arc::new(Mutex::new(MyState::new()));".to_string()),
            anti_pattern: Some("Rc<RefCell<T> in async code causes runtime panics".to_string()),
            best_practice: "Arc<Mutex<T> or Arc<RwLock<T> for thread-safe shared state".to_string(),
            applicability: vec!["Shared state across threads".to_string(), "Async Rust".to_string()],
            sources: vec!["Rust Book".to_string(), "Rust Async Book".to_string()],
            confidence: 95.0,
        });

        kb.insert("rust-borrowing-001".to_string(), GeneralKnowledgeChunk {
            id: "rust-borrowing-001".to_string(),
            category: KnowledgeCategory::RustBestPractices,
            title: "Prefer borrowing over cloning".to_string(),
            content: "Borrowing is zero-cost in Rust. Cloning copies data and has performance overhead. Use references (&T, &mut T) instead of cloning when possible.".to_string(),
            code_example: Some("fn process(data: &MyData) instead of fn process(data: MyData)".to_string()),
            anti_pattern: Some("Cloning large structures unnecessarily".to_string()),
            best_practice: "Use references (&T, &mut T) for read/write access without copying".to_string(),
            applicability: vec!["Function parameters".to_string(), "Struct fields".to_string()],
            sources: vec!["Rust Book".to_string()],
            confidence: 98.0,
        });

        kb.insert("rust-lifetimes-001".to_string(), GeneralKnowledgeChunk {
            id: "rust-lifetimes-001".to_string(),
            category: KnowledgeCategory::RustBestPractices,
            title: "Use lifetime elision rules".to_string(),
            content: "Rust can infer lifetimes in many cases. Don't annotate lifetimes explicitly unless necessary. The three elision rules cover most common cases.".to_string(),
            code_example: Some("fn foo(s: &str) -> &str instead of fn foo<'a>(s: &'a str) -> &'a str".to_string()),
            anti_pattern: Some("Explicit lifetime annotations where not needed".to_string()),
            best_practice: "Let Rust infer lifetimes using elision rules".to_string(),
            applicability: vec!["Function signatures".to_string(), "Struct definitions".to_string()],
            sources: vec!["Rust Book".to_string()],
            confidence: 90.0,
        });

        // Architecture Patterns
        kb.insert("arch-hexagonal-001".to_string(), GeneralKnowledgeChunk {
            id: "arch-hexagonal-001".to_string(),
            category: KnowledgeCategory::ArchitecturePatterns,
            title: "Hexagonal Architecture for testability".to_string(),
            content: "Separate core business logic from infrastructure concerns. Use ports and adapters to decouple from frameworks and databases.".to_string(),
            code_example: Some("trait UserRepository { fn save(&self, user: User) -> Result<()>; }".to_string()),
            anti_pattern: Some("Coupling business logic directly to HTTP frameworks".to_string()),
            best_practice: "Define interfaces (ports) for external dependencies".to_string(),
            applicability: vec!["Domain-driven design".to_string(), "Testable architecture".to_string()],
            sources: vec!["Hexagonal Architecture - Alistair Cockburn".to_string()],
            confidence: 90.0,
        });

        kb.insert("arch-clean-001".to_string(), GeneralKnowledgeChunk {
            id: "arch-clean-001".to_string(),
            category: KnowledgeCategory::ArchitecturePatterns,
            title: "Clean Architecture dependency rule".to_string(),
            content: "Dependencies should only point inward. Outer layers (UI, DB, web) depend on inner layers (entities, use cases), never the reverse.".to_string(),
            code_example: Some("use cases -> entities; UI -> use cases; DB -> use cases".to_string()),
            anti_pattern: Some("Business logic depending on frameworks or DB schemas".to_string()),
            best_practice: "Business logic in inner layers with no external dependencies".to_string(),
            applicability: vec!["Large applications".to_string(), "Long-term maintainability".to_string()],
            sources: vec!["Clean Architecture - Robert C. Martin".to_string()],
            confidence: 88.0,
        });

        // Performance Optimization
        kb.insert("perf-allocation-001".to_string(), GeneralKnowledgeChunk {
            id: "perf-allocation-001".to_string(),
            category: KnowledgeCategory::PerformanceOptimization,
            title: "Pre-allocate collections when size is known".to_string(),
            content: "Pre-allocating Vec with capacity reduces reallocations and improves performance by avoiding repeated allocations.".to_string(),
            code_example: Some("let mut vec = Vec::with_capacity(1000);".to_string()),
            anti_pattern: Some("Using Vec::new() when size is known".to_string()),
            best_practice: "Use Vec::with_capacity() when final size is predictable".to_string(),
            applicability: vec!["Large data processing".to_string(), "Hot paths".to_string()],
            sources: vec!["Rust Performance Book".to_string()],
            confidence: 95.0,
        });

        kb.insert("perf-copy-001".to_string(), GeneralKnowledgeChunk {
            id: "perf-copy-001".to_string(),
            category: KnowledgeCategory::PerformanceOptimization,
            title: "Avoid unnecessary copies in loops".to_string(),
            content: "Iterating with references (&item) instead of moving or cloning items significantly improves performance in loops.".to_string(),
            code_example: Some("for item in &items instead of for item in items".to_string()),
            anti_pattern: Some("Moving or cloning items in loops unnecessarily".to_string()),
            best_practice: "Use references (&item) in loops when you only need read access".to_string(),
            applicability: vec!["Iterating collections".to_string(), "Hot paths".to_string()],
            sources: vec!["Rust Performance Book".to_string()],
            confidence: 97.0,
        });

        // Security Best Practices
        kb.insert("sec-input-001".to_string(), GeneralKnowledgeChunk {
            id: "sec-input-001".to_string(),
            category: KnowledgeCategory::SecurityBestPractices,
            title: "Validate and sanitize all user input".to_string(),
            content: "Never trust user input. Validate types, lengths, and content before processing. Sanitize to prevent injection attacks.".to_string(),
            code_example: Some("input.chars().take(100).collect::<String>()".to_string()),
            anti_pattern: Some("Using raw user input without validation".to_string()),
            best_practice: "Validate input at the boundary (API endpoints, file inputs)".to_string(),
            applicability: vec!["API endpoints".to_string(), "File uploads".to_string(), "Command execution".to_string()],
            sources: vec!["OWASP Top 10".to_string(), "Rust Security Best Practices".to_string()],
            confidence: 99.0,
        });

        kb.insert("sec-secrets-001".to_string(), GeneralKnowledgeChunk {
            id: "sec-secrets-001".to_string(),
            category: KnowledgeCategory::SecurityBestPractices,
            title: "Never hardcode secrets in source code".to_string(),
            content: "Secrets (API keys, passwords, tokens) should be loaded from environment variables or secret management systems, never committed to code.".to_string(),
            code_example: Some("std::env::var(\"API_KEY\")".to_string()),
            anti_pattern: Some("Hardcoding API keys or passwords in source files".to_string()),
            best_practice: "Use environment variables or secret managers for all secrets".to_string(),
            applicability: vec!["All applications".to_string(), "CI/CD pipelines".to_string()],
            sources: vec!["OWASP Top 10".to_string(), "12-Factor App".to_string()],
            confidence: 100.0,
        });

        // Database Optimization
        kb.insert("db-index-001".to_string(), GeneralKnowledgeChunk {
            id: "db-index-001".to_string(),
            category: KnowledgeCategory::DatabaseOptimization,
            title: "Index frequently queried columns".to_string(),
            content: "Add indexes to columns used in WHERE, JOIN, and ORDER BY clauses. This dramatically improves query performance at the cost of write speed.".to_string(),
            code_example: Some("CREATE INDEX idx_user_email ON users(email);".to_string()),
            anti_pattern: Some("Querying without indexes on large tables".to_string()),
            best_practice: "Analyze query patterns and add appropriate indexes".to_string(),
            applicability: vec!["PostgreSQL".to_string(), "MySQL".to_string(), "Large datasets".to_string()],
            sources: vec!["PostgreSQL Documentation".to_string()],
            confidence: 92.0,
        });

        kb.insert("db-n-plus-one-001".to_string(), GeneralKnowledgeChunk {
            id: "db-n-plus-one-001".to_string(),
            category: KnowledgeCategory::DatabaseOptimization,
            title: "Avoid N+1 query problems".to_string(),
            content: "N+1 queries occur when you execute a separate query for each item in a loop. Use JOIN or batch queries instead.".to_string(),
            code_example: Some("SELECT * FROM posts JOIN comments ON posts.id = comments.post_id".to_string()),
            anti_pattern: Some("Querying related data in a loop".to_string()),
            best_practice: "Use JOINs or batch queries to fetch related data in single query".to_string(),
            applicability: vec!["ORM queries".to_string(), "Relational databases".to_string()],
            sources: vec!["PostgreSQL Documentation".to_string()],
            confidence: 95.0,
        });

        // DevOps Practices
        kb.insert("devops-ci-cd-001".to_string(), GeneralKnowledgeChunk {
            id: "devops-ci-cd-001".to_string(),
            category: KnowledgeCategory::DevOpsPractices,
            title: "Automate testing in CI pipeline".to_string(),
            content: "Run unit tests, integration tests, and linting on every commit. Catch issues early before they reach production.".to_string(),
            code_example: Some("CI: cargo test && cargo clippy".to_string()),
            anti_pattern: Some("Only running tests manually before deployment".to_string()),
            best_practice: "Automated testing pipeline with branch protection rules".to_string(),
            applicability: vec!["All projects".to_string(), "Git workflows".to_string()],
            sources: vec!["Continuous Delivery".to_string()],
            confidence: 95.0,
        });

        kb.insert("devops-immutable-001".to_string(), GeneralKnowledgeChunk {
            id: "devops-immutable-001".to_string(),
            category: KnowledgeCategory::DevOpsPractices,
            title: "Use immutable infrastructure".to_string(),
            content: "Deploy immutable artifacts (Docker images, compiled binaries) instead of modifying servers in place. Enables rollback and consistency.".to_string(),
            code_example: Some("docker build -t app:v1.0.0".to_string()),
            anti_pattern: Some("Modifying servers in place after deployment".to_string()),
            best_practice: "Build once, deploy the same artifact everywhere".to_string(),
            applicability: vec!["Container orchestration".to_string(), "Cloud deployments".to_string()],
            sources: vec!["12-Factor App".to_string()],
            confidence: 93.0,
        });

        // Cloud Architecture
        kb.insert("cloud-serverless-001".to_string(), GeneralKnowledgeChunk {
            id: "cloud-serverless-001".to_string(),
            category: KnowledgeCategory::CloudArchitecture,
            title: "Serverless for variable workloads".to_string(),
            content: "Serverless functions scale automatically and only charge for actual usage. Ideal for event-driven workloads with variable traffic.".to_string(),
            code_example: Some("AWS Lambda / Cloud Functions".to_string()),
            anti_pattern: Some("Running full servers for sporadic workloads".to_string()),
            best_practice: "Use serverless for event-driven, variable workloads".to_string(),
            applicability: vec!["APIs".to_string(), "Event processing".to_string(), "Variable traffic".to_string()],
            sources: vec!["AWS Well-Architected Framework".to_string()],
            confidence: 88.0,
        });

        kb.insert("cloud-microservices-001".to_string(), GeneralKnowledgeChunk {
            id: "cloud-microservices-001".to_string(),
            category: KnowledgeCategory::CloudArchitecture,
            title: "Microservices for independent scaling".to_string(),
            content: "Split into microservices when different components have different scaling needs or deployment cycles. Not everything needs to be microservices.".to_string(),
            code_example: Some("Separate services for auth, billing, core business logic".to_string()),
            anti_pattern: Some("Splitting into microservices without clear boundaries".to_string()),
            best_practice: "Microservices only when there's a clear business reason".to_string(),
            applicability: vec!["Large teams".to_string(), "Different scaling needs".to_string()],
            sources: vec!["Microservices Patterns".to_string()],
            confidence: 85.0,
        });

        kb
    }

    /// Cargar conocimiento específico del stack ByeBut
    fn load_stack_knowledge() -> StackKnowledge {
        StackKnowledge {
            frameworks: vec![
                FrameworkKnowledge {
                    name: "Next.js".to_string(),
                    version: "14+".to_string(),
                    common_issues: vec![
                        "Server actions without proper error handling".to_string(),
                        "Client components causing unnecessary server roundtrips".to_string(),
                        "Large bundle sizes impacting initial load".to_string(),
                    ],
                    best_practices: vec![
                        "Use server components by default".to_string(),
                        "Dynamic imports for code splitting".to_string(),
                        "Image optimization with next/image".to_string(),
                        "App router for better performance".to_string(),
                    ],
                    performance_bottlenecks: vec![
                        "Large bundle sizes".to_string(),
                        "Unnecessary re-renders".to_string(),
                        "Client-side rendering for static content".to_string(),
                    ],
                    security_concerns: vec![
                        "XSS in untrusted content".to_string(),
                        "CSRF in form submissions".to_string(),
                        "Server action authentication".to_string(),
                    ],
                    anti_patterns: vec![
                        "useEffect for data fetching".to_string(),
                        "Prop drilling across many levels".to_string(),
                        "Styling inline instead of CSS modules".to_string(),
                    ],
                },
                FrameworkKnowledge {
                    name: "Actix Web".to_string(),
                    version: "4.x".to_string(),
                    common_issues: vec![
                        "Blocking handlers in async routes".to_string(),
                        "Incorrect state extraction".to_string(),
                        "Thread safety issues with shared state".to_string(),
                    ],
                    best_practices: vec![
                        "Use extractors for request parsing".to_string(),
                        "Leverage async handlers for I/O operations".to_string(),
                        "Use Arc<Mutex<T>> for shared state".to_string(),
                    ],
                    performance_bottlenecks: vec![
                        "Synchronous database operations".to_string(),
                        "Inefficient JSON serialization".to_string(),
                        "Unnecessary cloning of AppData".to_string(),
                    ],
                    security_concerns: vec![
                        "SQL injection in raw queries".to_string(),
                        "Missing CSRF protection".to_string(),
                        "Missing rate limiting".to_string(),
                    ],
                    anti_patterns: vec![
                        "Clone AppData excessively".to_string(),
                        "Blocking async operations".to_string(),
                        "Using .unwrap() without proper error handling".to_string(),
                    ],
                },
                FrameworkKnowledge {
                    name: "Express".to_string(),
                    version: "4.x".to_string(),
                    common_issues: vec![
                        "Uncaught promise rejections".to_string(),
                        "Memory leaks from event listeners".to_string(),
                        "Synchronous middleware blocking event loop".to_string(),
                    ],
                    best_practices: vec![
                        "Use async/await for async operations".to_string(),
                        "Implement proper error handling middleware".to_string(),
                        "Use helmet for security headers".to_string(),
                    ],
                    performance_bottlenecks: vec![
                        "Synchronous file operations".to_string(),
                        "Blocking database queries".to_string(),
                        "Unnecessary middleware chains".to_string(),
                    ],
                    security_concerns: vec![
                        "Missing rate limiting".to_string(),
                        "Input validation not enforced".to_string(),
                        "CORS misconfiguration".to_string(),
                    ],
                    anti_patterns: vec![
                        "Nested callbacks instead of async/await".to_string(),
                        "Global state without scoping".to_string(),
                        "Express sessions without secure cookies".to_string(),
                    ],
                },
            ],
            databases: vec![
                DatabaseKnowledge {
                    name: "PostgreSQL".to_string(),
                    common_patterns: vec![
                        "Use indexes for frequent query columns".to_string(),
                        "Partition large tables by date".to_string(),
                        "Use connection pooling".to_string(),
                    ],
                    optimization_strategies: vec![
                        "Use EXPLAIN ANALYZE for query optimization".to_string(),
                        "Implement proper foreign key constraints".to_string(),
                        "Use JSONB for flexible schemas when needed".to_string(),
                    ],
                    scaling_approaches: vec![
                        "Read replicas for read-heavy workloads".to_string(),
                        "Logical sharding by tenant ID".to_string(),
                        "Connection pooling with PgBouncer".to_string(),
                    ],
                },
                DatabaseKnowledge {
                    name: "Supabase".to_string(),
                    common_patterns: vec![
                        "Use RLS for row-level security".to_string(),
                        "Leverage real-time subscriptions".to_string(),
                        "Use auth hooks for custom logic".to_string(),
                    ],
                    optimization_strategies: vec![
                        "Use database functions for complex logic".to_string(),
                        "Implement proper caching strategies".to_string(),
                        "Use edge functions for geolocation".to_string(),
                    ],
                    scaling_approaches: vec![
                        "Supabase automatic scaling".to_string(),
                        "Edge functions for global distribution".to_string(),
                        "Backup and restore for disaster recovery".to_string(),
                    ],
                },
            ],
            integrations: vec![
                IntegrationKnowledge {
                    name: "Supabase Auth".to_string(),
                    patterns: vec![
                        "Use JWT tokens for authentication".to_string(),
                        "Implement RLS policies for data access".to_string(),
                        "Use auth hooks for custom user management".to_string(),
                    ],
                },
                IntegrationKnowledge {
                    name: "Rust Sidecar".to_string(),
                    patterns: vec![
                        "Local-first processing for zero egress".to_string(),
                        "WebSocket for real-time communication".to_string(),
                        "REST API for external integration".to_string(),
                    ],
                },
            ],
            patterns: vec![
                ArchitecturePattern {
                    name: "Repository Pattern".to_string(),
                    description: "Abstract data access logic behind interfaces".to_string(),
                    when_to_use:
                        "When you need to swap data sources or test business logic independently"
                            .to_string(),
                },
                ArchitecturePattern {
                    name: "Service Layer Pattern".to_string(),
                    description: "Separate business logic from controllers and data access"
                        .to_string(),
                    when_to_use:
                        "When business logic is complex and reused across multiple endpoints"
                            .to_string(),
                },
                ArchitecturePattern {
                    name: "Event Sourcing".to_string(),
                    description: "Store state changes as events instead of current state"
                        .to_string(),
                    when_to_use: "When you need audit trails or need to replay events".to_string(),
                },
            ],
        }
    }

    /// Buscar conocimiento por categoría
    pub fn search_by_category(&self, category: KnowledgeCategory) -> Vec<&GeneralKnowledgeChunk> {
        self.knowledge_base
            .values()
            .filter(|k| k.category == category)
            .collect()
    }

    /// Buscar conocimiento por keywords
    pub fn search_by_keywords(&self, keywords: &[String]) -> Vec<&GeneralKnowledgeChunk> {
        self.knowledge_base
            .values()
            .filter(|k| {
                let content = k.content.to_lowercase();
                let title = k.title.to_lowercase();
                keywords.iter().any(|kw| {
                    let kw_lower = kw.to_lowercase();
                    content.contains(&kw_lower) || title.contains(&kw_lower)
                })
            })
            .collect()
    }

    /// Query method para compatibilidad con unified_prediction_engine
    pub fn query(
        &self,
        category: KnowledgeCategory,
        _query: &str,
    ) -> Result<Vec<GeneralKnowledgeChunk>, String> {
        Ok(self
            .search_by_category(category)
            .into_iter()
            .cloned()
            .collect())
    }

    /// Obtener stack knowledge
    pub fn get_stack_knowledge(&self) -> &StackKnowledge {
        &self.stack_knowledge
    }
}

impl Default for GeneralKnowledgeEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_general_knowledge_engine_creation() {
        let engine = GeneralKnowledgeEngine::new();
        assert!(!engine.knowledge_base.is_empty());
        assert!(!engine.stack_knowledge.frameworks.is_empty());
    }

    #[test]
    fn test_search_by_category() {
        let engine = GeneralKnowledgeEngine::new();
        let rust_practices = engine.search_by_category(KnowledgeCategory::RustBestPractices);
        assert!(!rust_practices.is_empty());
    }

    #[test]
    fn test_search_by_keywords() {
        let engine = GeneralKnowledgeEngine::new();
        let results = engine.search_by_keywords(&["ownership".to_string(), "Arc".to_string()]);
        assert!(!results.is_empty());
    }

    #[test]
    fn test_stack_knowledge() {
        let engine = GeneralKnowledgeEngine::new();
        let stack = engine.get_stack_knowledge();
        assert!(!stack.frameworks.is_empty());
        assert!(!stack.databases.is_empty());
    }
}

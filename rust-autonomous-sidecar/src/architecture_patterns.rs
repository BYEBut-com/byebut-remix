//! Architecture Patterns Module
//! 
//! Comprehensive architecture patterns and best practices.
//! Covers microservices, monoliths, event-driven, and distributed systems.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Architecture pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ArchitecturePatternCategory {
    Monolith,
    Microservices,
    Serverless,
    EventDriven,
    CQRS,
    EventSourcing,
    DomainDrivenDesign,
    Hexagonal,
    Onion,
    CleanArchitecture,
    Layered,
    NTier,
    ClientServer,
    PeerToPeer,
    Distributed,
    Centralized,
    Decentralized,
    EdgeComputing,
    IoT,
    EmbeddedSystems,
    MobileDevelopment,
    DesktopDevelopment,
    WebDevelopment,
    API,
    Database,
    Cache,
    Queue,
    Stream,
    Batch,
    RealTime,
    Offline,
    Sync,
    Conflict,
    Merge,
    Version,
    Branch,
    Tag,
    Release,
    Deploy,
    Rollback,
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

/// Architecture pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitecturePattern {
    pub id: String,
    pub name: String,
    pub category: ArchitecturePatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<ArchitectureExample>,
    pub trade_offs: Vec<String>,
}

/// Architecture example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Architecture patterns registry
#[derive(Clone)]
pub struct ArchitecturePatternsRegistry {
    patterns: HashMap<String, ArchitecturePattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl ArchitecturePatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Microservices Architecture
        patterns.insert("microservices".to_string(), ArchitecturePattern {
            id: "microservices".to_string(),
            name: "Microservices Architecture".to_string(),
            category: ArchitecturePatternCategory::Microservices,
            description: "Build applications as small, independent services".to_string(),
            purpose: "Enable independent deployment and scaling".to_string(),
            when_to_use: vec![
                "Large applications".to_string(),
                "Team autonomy".to_string(),
                "Independent scaling".to_string(),
            ],
            prerequisites: vec![
                "Service discovery".to_string(),
                "API gateway".to_string(),
                "Container orchestration".to_string(),
            ],
            steps: vec![
                "Identify bounded contexts".to_string(),
                "Design service boundaries".to_string(),
                "Implement services".to_string(),
                "Set up communication".to_string(),
                "Implement monitoring".to_string(),
            ],
            tools: vec![
                "Kubernetes".to_string(),
                "Docker".to_string(),
                "Istio".to_string(),
                "Envoy".to_string(),
            ],
            best_practices: vec![
                "Single responsibility".to_string(),
                "Loose coupling".to_string(),
                "High cohesion".to_string(),
                "API-first design".to_string(),
            ],
            anti_patterns: vec![
                "Distributed monolith".to_string(),
                "Shared database".to_string(),
                "Synchronous communication".to_string(),
            ],
            examples: vec![
                ArchitectureExample {
                    title: "Microservice".to_string(),
                    language: "rust".to_string(),
                    framework: "axum".to_string(),
                    code: r#"
use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct UserResponse {
    id: String,
    name: String,
    email: String,
}

async fn get_user() -> Json<UserResponse> {
    Json(UserResponse {
        id: "123".to_string(),
        name: "John Doe".to_string(),
        email: "john@example.com".to_string(),
    })
}

pub fn router() -> Router {
    Router::new().route("/users/:id", get(get_user))
}
"#.to_string(),
                    explanation: "Microservice endpoint".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Network latency".to_string(),
                "Operational overhead".to_string(),
            ],
        });
        
        // Monolith Architecture
        patterns.insert("monolith".to_string(), ArchitecturePattern {
            id: "monolith".to_string(),
            name: "Monolith Architecture".to_string(),
            category: ArchitecturePatternCategory::Monolith,
            description: "Single application with all components".to_string(),
            purpose: "Simple deployment and development".to_string(),
            when_to_use: vec![
                "Small applications".to_string(),
                "Simple requirements".to_string(),
                "Early stages".to_string(),
            ],
            prerequisites: vec![
                "Single codebase".to_string(),
                "Single deployment".to_string(),
            ],
            steps: vec![
                "Design monolith".to_string(),
                "Implement components".to_string(),
                "Deploy monolith".to_string(),
                "Monitor monolith".to_string(),
            ],
            tools: vec![
                "Single codebase".to_string(),
                "Single deployment".to_string(),
            ],
            best_practices: vec![
                "Keep it simple".to_string(),
                "Modularize code".to_string(),
                "Plan for future".to_string(),
            ],
            anti_patterns: vec![
                "God objects".to_string(),
                "Tight coupling".to_string(),
                "No modularity".to_string(),
            ],
            examples: vec![
                ArchitectureExample {
                    title: "Monolith".to_string(),
                    language: "rust".to_string(),
                    framework: "axum".to_string(),
                    code: r#"
use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct UserResponse {
    id: String,
    name: String,
    email: String,
}

async fn get_user() -> Json<UserResponse> {
    Json(UserResponse {
        id: "123".to_string(),
        name: "John Doe".to_string(),
        email: "john@example.com".to_string(),
    })
}

pub fn router() -> Router {
    Router::new()
        .route("/users/:id", get(get_user))
        .route("/posts", get(get_posts))
        .route("/comments", get(get_comments))
}
"#.to_string(),
                    explanation: "Monolith with multiple routes".to_string(),
                },
            ],
            trade_offs: vec![
                "Scaling limitations".to_string(),
                "Deployment risk".to_string(),
            ],
        });
        
        // Event-Driven Architecture
        patterns.insert("event_driven".to_string(), ArchitecturePattern {
            id: "event_driven".to_string(),
            name: "Event-Driven Architecture".to_string(),
            category: ArchitecturePatternCategory::EventDriven,
            description: "Build applications around events".to_string(),
            purpose: "Enable loose coupling and scalability".to_string(),
            when_to_use: vec![
                "Asynchronous processing".to_string(),
                "Real-time updates".to_string(),
                "Scalable systems".to_string(),
            ],
            prerequisites: vec![
                "Message broker".to_string(),
                "Event schema".to_string(),
                "Event handlers".to_string(),
            ],
            steps: vec![
                "Identify events".to_string(),
                "Design event schema".to_string(),
                "Implement event producers".to_string(),
                "Implement event consumers".to_string(),
                "Monitor events".to_string(),
            ],
            tools: vec![
                "Kafka".to_string(),
                "RabbitMQ".to_string(),
                "AWS SNS/SQS".to_string(),
                "Azure Service Bus".to_string(),
            ],
            best_practices: vec![
                "Use idempotent consumers".to_string(),
                "Handle failures".to_string(),
                "Use dead letter queues".to_string(),
                "Monitor events".to_string(),
            ],
            anti_patterns: vec![
                "Synchronous event processing".to_string(),
                "No error handling".to_string(),
                "No monitoring".to_string(),
            ],
            examples: vec![
                ArchitectureExample {
                    title: "Event-Driven".to_string(),
                    language: "rust".to_string(),
                    framework: "tokio".to_string(),
                    code: r#"
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
struct UserCreated {
    user_id: String,
    email: String,
}

async fn handle_user_created(event: UserCreated) {
    // Handle user created event
    println!("User created: {:?}", event);
}

async fn process_events(mut rx: mpsc::Receiver<UserCreated>) {
    while let Some(event) = rx.recv().await {
        handle_user_created(event).await;
    }
}
"#.to_string(),
                    explanation: "Event-driven pattern".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Eventual consistency".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&ArchitecturePattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&ArchitecturePattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&ArchitecturePattern> {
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

impl Default for ArchitecturePatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_architecture_patterns_registry() {
        let registry = ArchitecturePatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Microservices".to_string()));
        assert!(categories.contains(&"Monolith".to_string()));
        assert!(categories.contains(&"EventDriven".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = ArchitecturePatternsRegistry::new();
        let pattern = registry.get_pattern("microservices");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Microservices Architecture");
    }

    #[test]
    fn test_search() {
        let registry = ArchitecturePatternsRegistry::new();
        let results = registry.search("microservices");
        assert!(!results.is_empty());
    }
}

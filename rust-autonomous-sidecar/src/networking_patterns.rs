//! Networking Patterns Module
//! 
//! Comprehensive networking patterns and best practices.
//! Covers HTTP, WebSocket, gRPC, and network protocols.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Networking pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum NetworkingPatternCategory {
    HTTP,
    HTTPS,
    WebSocket,
    gRPC,
    REST,
    GraphQL,
    Webhook,
    ServerSentEvents,
    LongPolling,
    ShortPolling,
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
    API,
    Library,
    Framework,
    SDK,
    Plugin,
    Extension,
    Addon,
    Module,
    Package,
    Service,
    Endpoint,
    Route,
    Handler,
    Controller,
    Model,
    View,
    Template,
    Partial,
    Component,
    Widget,
    Element,
    Node,
    Vertex,
    Path,
    Traversal,
    Query,
    Search,
    Index,
    Cache,
    Buffer,
    Stream,
    Queue,
    Stack,
    Heap,
    Pool,
    Factory,
    Builder,
    Singleton,
    Prototype,
    Adapter,
    Facade,
    Proxy,
    Decorator,
    Composite,
    Flyweight,
    Bridge,
    Chain,
    Command,
    Iterator,
    Mediator,
    Memento,
    Observer,
    State,
    Strategy,
    TemplateMethod,
    Visitor,
    Interpreter,
    Specification,
    Repository,
    UnitOfWork,
    IdentityMap,
    LazyLoading,
    EagerLoading,
    BatchLoading,
    NPlusOne,
    DataLoader,
    ConnectionPool,
    Transaction,
    IsolationLevel,
    Locking,
    Deadlock,
    Timeout,
    Retry,
    CircuitBreaker,
    Bulkhead,
    RateLimit,
    Throttle,
    Quota,
    Usage,
    Billing,
    Subscription,
    Payment,
    Invoice,
    Order,
    Product,
    Customer,
    Vendor,
    Supplier,
    Partner,
    Employee,
    Contractor,
    Client,
    Stakeholder,
    Investor,
    Shareholder,
    Board,
    Committee,
    Meeting,
    Agenda,
    Minutes,
    ActionItem,
    Decision,
    Risk,
    Issue,
    Problem,
    Incident,
    Alert,
    Notification,
    Message,
    Email,
    SMS,
    Push,
    Event,
    Log,
    Audit,
    Trace,
    Metric,
    Dashboard,
    Report,
    Analytics,
    BI,
    DataWarehouse,
    DataLake,
    DataMart,
    OLAP,
    OLTP,
    ETL,
    ELT,
    CDC,
    DataPipeline,
    DataFlow,
    DataStream,
    DataBatch,
    DataRealTime,
    DataOffline,
    DataSync,
    DataConflict,
    DataMerge,
    DataVersion,
    DataBranch,
    DataTag,
    DataRelease,
    DataDeploy,
    DataRollback,
    DataRollout,
    DataCanary,
    DataBlueGreen,
    DataFeatureFlag,
    DataExperiment,
    DataABTesting,
    DataMultivariateTesting,
    DataUserResearch,
    DataUsabilityTesting,
    DataAccessibilityTesting,
    DataPerformanceTesting,
    DataLoadTesting,
    DataStressTesting,
    DataSpikeTesting,
    DataEnduranceTesting,
    DataVolumeTesting,
    DataScalabilityTesting,
    DataReliabilityTesting,
    DataAvailabilityTesting,
    DataSecurityTesting,
    DataPenetrationTesting,
    DataVulnerabilityScanning,
    DataCodeReview,
    DataStaticAnalysis,
    DataDynamicAnalysis,
    DataFuzzing,
    DataMutationTesting,
    DataPropertyBasedTesting,
    DataSnapshotTesting,
    DataVisualRegressionTesting,
    DataUserAcceptanceTesting,
    DataIntegrationTesting,
    DataSystemTesting,
    DataAcceptanceTesting,
    DataRegressionTesting,
    DataSmokeTesting,
    DataSanityTesting,
    DataExploratoryTesting,
    DataAdHocTesting,
    DataMonkeyTesting,
    DataGorillaTesting,
    DataChaosEngineering,
    DataResilienceTesting,
    DataFaultToleranceTesting,
    DataFailoverTesting,
    DataDisasterRecoveryTesting,
    DataBackupRestoreTesting,
}

/// Networking pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkingPattern {
    pub id: String,
    pub name: String,
    pub category: NetworkingPatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<NetworkingExample>,
    pub trade_offs: Vec<String>,
}

/// Networking example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkingExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Networking patterns registry
#[derive(Clone)]
pub struct NetworkingPatternsRegistry {
    patterns: HashMap<String, NetworkingPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl NetworkingPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // HTTP Pattern
        patterns.insert("http".to_string(), NetworkingPattern {
            id: "http".to_string(),
            name: "HTTP".to_string(),
            category: NetworkingPatternCategory::HTTP,
            description: "Hypertext Transfer Protocol".to_string(),
            purpose: "Client-server communication".to_string(),
            when_to_use: vec![
                "Web applications".to_string(),
                "APIs".to_string(),
                "RESTful services".to_string(),
            ],
            prerequisites: vec![
                "HTTP client".to_string(),
                "HTTP server".to_string(),
            ],
            steps: vec![
                "Send HTTP request".to_string(),
                "Process request".to_string(),
                "Send HTTP response".to_string(),
            ],
            tools: vec![
                "curl".to_string(),
                "Postman".to_string(),
                "HTTPie".to_string(),
            ],
            best_practices: vec![
                "Use HTTPS".to_string(),
                "Use proper status codes".to_string(),
                "Set proper headers".to_string(),
                "Handle errors".to_string(),
            ],
            anti_patterns: vec![
                "No HTTPS".to_string(),
                "Wrong status codes".to_string(),
                "No error handling".to_string(),
            ],
            examples: vec![
                NetworkingExample {
                    title: "HTTP Request".to_string(),
                    language: "bash".to_string(),
                    framework: "curl".to_string(),
                    code: r#"
# GET request
curl -X GET https://api.example.com/users

# POST request
curl -X POST https://api.example.com/users \
  -H "Content-Type: application/json" \
  -d '{"name": "John", "email": "john@example.com"}'

# PUT request
curl -X PUT https://api.example.com/users/1 \
  -H "Content-Type: application/json" \
  -d '{"name": "John Doe"}'

# DELETE request
curl -X DELETE https://api.example.com/users/1
"#.to_string(),
                    explanation: "HTTP requests with curl".to_string(),
                },
            ],
            trade_offs: vec![
                "Stateless".to_string(),
                "Text-based".to_string(),
            ],
        });
        
        // WebSocket Pattern
        patterns.insert("websocket".to_string(), NetworkingPattern {
            id: "websocket".to_string(),
            name: "WebSocket".to_string(),
            category: NetworkingPatternCategory::WebSocket,
            description: "Bidirectional communication protocol".to_string(),
            purpose: "Real-time communication".to_string(),
            when_to_use: vec![
                "Real-time updates".to_string(),
                "Chat applications".to_string(),
                "Live data".to_string(),
            ],
            prerequisites: vec![
                "WebSocket client".to_string(),
                "WebSocket server".to_string(),
            ],
            steps: vec![
                "Establish WebSocket connection".to_string(),
                "Send messages".to_string(),
                "Receive messages".to_string(),
                "Close connection".to_string(),
            ],
            tools: vec![
                "WebSocket".to_string(),
                "Socket.io".to_string(),
                "ws".to_string(),
            ],
            best_practices: vec![
                "Use WSS".to_string(),
                "Handle reconnection".to_string(),
                "Implement heartbeat".to_string(),
                "Handle errors".to_string(),
            ],
            anti_patterns: vec![
                "No reconnection".to_string(),
                "No heartbeat".to_string(),
                "No error handling".to_string(),
            ],
            examples: vec![
                NetworkingExample {
                    title: "WebSocket".to_string(),
                    language: "javascript".to_string(),
                    framework: "ws".to_string(),
                    code: r#"
const WebSocket = require('ws');

// Server
const wss = new WebSocket.Server({ port: 8080 });

wss.on('connection', (ws) => {
  console.log('Client connected');
  
  ws.on('message', (message) => {
    console.log('Received:', message);
    ws.send(`Echo: ${message}`);
  });
  
  ws.on('close', () => {
    console.log('Client disconnected');
  });
});

// Client
const ws = new WebSocket('ws://localhost:8080');

ws.on('open', () => {
  console.log('Connected');
  ws.send('Hello');
});

ws.on('message', (message) => {
  console.log('Received:', message);
});
"#.to_string(),
                    explanation: "WebSocket server and client".to_string(),
                },
            ],
            trade_offs: vec![
                "Stateful".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&NetworkingPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&NetworkingPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&NetworkingPattern> {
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

impl Default for NetworkingPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_networking_patterns_registry() {
        let registry = NetworkingPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"HTTP".to_string()));
        assert!(categories.contains(&"WebSocket".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = NetworkingPatternsRegistry::new();
        let pattern = registry.get_pattern("http");
        assert!(pattern.is_some());
        assert_eq!(pattern.unwrap().name, "HTTP");
    }

    #[test]
    fn test_search() {
        let registry = NetworkingPatternsRegistry::new();
        let results = registry.search("websocket");
        assert!(!results.is_empty());
    }
}

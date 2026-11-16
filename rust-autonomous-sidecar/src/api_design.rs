//! API Design Module
//! 
//! Comprehensive API design principles and best practices.
//! Covers REST, GraphQL, gRPC, and API documentation.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// API design category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum APICategory {
    REST,
    GraphQL,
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
    API,
    Library,
    Framework,
    SDK,
    Plugin,
    Extension,
    Addon,
    Module,
    Package,
}

/// API design principle
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct APIDesign {
    pub id: String,
    pub name: String,
    pub category: APICategory,
    pub description: String,
    pub purpose: String,
    pub principles: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<APIExample>,
    pub tools: Vec<String>,
    pub versioning: Vec<String>,
    pub documentation: Vec<String>,
    pub security: Vec<String>,
    pub performance: Vec<String>,
    pub scalability: Vec<String>,
    pub reliability: Vec<String>,
    pub maintainability: Vec<String>,
}

/// API example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct APIExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// API designs registry
#[derive(Clone)]
pub struct APIDesignsRegistry {
    designs: HashMap<String, APIDesign>,
    by_category: HashMap<String, Vec<String>>,
}

impl APIDesignsRegistry {
    pub fn new() -> Self {
        let mut designs = HashMap::new();
        let mut by_category = HashMap::new();
        
        // REST API Design
        designs.insert("rest_api".to_string(), APIDesign {
            id: "rest_api".to_string(),
            name: "REST API Design".to_string(),
            category: APICategory::REST,
            description: "Design RESTful APIs following REST principles".to_string(),
            purpose: "Create scalable and maintainable APIs".to_string(),
            principles: vec![
                "Use HTTP methods correctly".to_string(),
                "Use proper status codes".to_string(),
                "Use resource-oriented URLs".to_string(),
                "Use JSON for data exchange".to_string(),
                "Be stateless".to_string(),
                "Use proper HTTP headers".to_string(),
            ],
            best_practices: vec![
                "Use plural nouns for resources".to_string(),
                "Use nested resources appropriately".to_string(),
                "Use proper HTTP status codes".to_string(),
                "Implement pagination".to_string(),
                "Implement filtering and sorting".to_string(),
                "Use versioning".to_string(),
                "Document API thoroughly".to_string(),
            ],
            anti_patterns: vec![
                "Using GET for state changes".to_string(),
                "Not using proper status codes".to_string(),
                "Exposing internal implementation".to_string(),
                "Not handling errors properly".to_string(),
            ],
            examples: vec![
                APIExample {
                    title: "REST API Endpoint".to_string(),
                    language: "typescript".to_string(),
                    framework: "express".to_string(),
                    code: r#"
import express from 'express';
import { Router } from 'express';

const router = Router();

// GET /api/users
router.get('/users', async (req, res) => {
  const users = await getUsers();
  res.json({ data: users });
});

// GET /api/users/:id
router.get('/users/:id', async (req, res) => {
  const user = await getUser(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({ data: user });
});

// POST /api/users
router.post('/users', async (req, res) => {
  const user = await createUser(req.body);
  res.status(201).json({ data: user });
});

// PUT /api/users/:id
router.put('/users/:id', async (req, res) => {
  const user = await updateUser(req.params.id, req.body);
  res.json({ data: user });
});

// DELETE /api/users/:id
router.delete('/users/:id', async (req, res) => {
  await deleteUser(req.params.id);
  res.status(204).send();
});
"#.to_string(),
                    explanation: "REST API with proper HTTP methods and status codes".to_string(),
                },
            ],
            tools: vec![
                "Postman".to_string(),
                "Swagger".to_string(),
                "OpenAPI".to_string(),
            ],
            versioning: vec![
                "URL versioning (/v1/users)".to_string(),
                "Header versioning".to_string(),
                "Query parameter versioning".to_string(),
            ],
            documentation: vec![
                "OpenAPI/Swagger".to_string(),
                "API documentation".to_string(),
                "Code examples".to_string(),
            ],
            security: vec![
                "Authentication".to_string(),
                "Authorization".to_string(),
                "Rate limiting".to_string(),
                "Input validation".to_string(),
                "HTTPS".to_string(),
            ],
            performance: vec![
                "Caching".to_string(),
                "Pagination".to_string(),
                "Compression".to_string(),
                "CDN".to_string(),
            ],
            scalability: vec![
                "Stateless design".to_string(),
                "Horizontal scaling".to_string(),
                "Load balancing".to_string(),
            ],
            reliability: vec![
                "Error handling".to_string(),
                "Retry logic".to_string(),
                "Circuit breakers".to_string(),
            ],
            maintainability: vec![
                "Consistent naming".to_string(),
                "Clear documentation".to_string(),
                "Version control".to_string(),
            ],
        });
        
        // GraphQL API Design
        designs.insert("graphql_api".to_string(), APIDesign {
            id: "graphql_api".to_string(),
            name: "GraphQL API Design".to_string(),
            category: APICategory::GraphQL,
            description: "Design GraphQL APIs for flexible data fetching".to_string(),
            purpose: "Allow clients to request exactly the data they need".to_string(),
            principles: vec![
                "Single endpoint".to_string(),
                "Strongly typed schema".to_string(),
                "Client-driven queries".to_string(),
                "Introspection".to_string(),
            ],
            best_practices: vec![
                "Design schema carefully".to_string(),
                "Use fragments".to_string(),
                "Implement pagination".to_string(),
                "Use DataLoader for N+1".to_string(),
                "Implement caching".to_string(),
            ],
            anti_patterns: vec![
                "Over-fetching".to_string(),
                "Under-fetching".to_string(),
                "No schema design".to_string(),
                "N+1 queries".to_string(),
            ],
            examples: vec![
                APIExample {
                    title: "GraphQL Schema".to_string(),
                    language: "graphql".to_string(),
                    framework: "apollo".to_string(),
                    code: r#"
type User {
  id: ID!
  name: String!
  email: String!
  posts: [Post!]!
}

type Post {
  id: ID!
  title: String!
  content: String!
  author: User!
}

type Query {
  user(id: ID!): User
  users: [User!]!
}

type Mutation {
  createUser(input: CreateUserInput!): User!
  updateUser(id: ID!, input: UpdateUserInput!): User!
}
"#.to_string(),
                    explanation: "GraphQL schema definition".to_string(),
                },
            ],
            tools: vec![
                "Apollo Server".to_string(),
                "GraphQL Yoga".to_string(),
                "GraphQL Playground".to_string(),
            ],
            versioning: vec![
                "Schema versioning".to_string(),
                "Field deprecation".to_string(),
            ],
            documentation: vec![
                "GraphQL Playground".to_string(),
                "Schema documentation".to_string(),
            ],
            security: vec![
                "Authentication".to_string(),
                "Authorization".to_string(),
                "Query complexity limits".to_string(),
                "Rate limiting".to_string(),
            ],
            performance: vec![
                "DataLoader".to_string(),
                "Query batching".to_string(),
                "Caching".to_string(),
            ],
            scalability: vec![
                "Horizontal scaling".to_string(),
                "Load balancing".to_string(),
            ],
            reliability: vec![
                "Error handling".to_string(),
                "Retry logic".to_string(),
            ],
            maintainability: vec![
                "Schema design".to_string(),
                "Version control".to_string(),
            ],
        });
        
        // Index entries
        for (id, design) in &designs {
            let category_key = format!("{:?}", design.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            designs,
            by_category,
        }
    }
    
    pub fn get_design(&self, id: &str) -> Option<&APIDesign> {
        self.designs.get(id)
    }
    
    pub fn get_designs_by_category(&self, category: &str) -> Vec<&APIDesign> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.designs.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&APIDesign> {
        let query_lower = query.to_lowercase();
        self.designs
            .values()
            .filter(|d| {
                d.name.to_lowercase().contains(&query_lower)
                    || d.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for APIDesignsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_api_designs_registry() {
        let registry = APIDesignsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"REST".to_string()));
        assert!(categories.contains(&"GraphQL".to_string()));
    }

    #[test]
    fn test_get_design() {
        let registry = APIDesignsRegistry::new();
        let design = registry.get_design("rest_api");
        assert!(design.is_some());
        assert_eq!(design.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "REST API Design");
    }

    #[test]
    fn test_search() {
        let registry = APIDesignsRegistry::new();
        let results = registry.search("graphql");
        assert!(!results.is_empty());
    }
}

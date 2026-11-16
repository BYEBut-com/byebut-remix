//! Knowledge Base Module
//! 
//! Comprehensive knowledge base for agents covering:
//! - Programming language best practices
//! - Framework patterns and conventions
//! - Architecture patterns
//! - Design patterns
//! - Anti-patterns and common mistakes
//! - Performance optimization
//! - Security best practices
//! - Testing strategies
//! - DevOps practices
//! - Documentation standards

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Knowledge category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum KnowledgeCategory {
    LanguageBestPractices,
    FrameworkPatterns,
    ArchitecturePatterns,
    DesignPatterns,
    AntiPatterns,
    PerformanceOptimization,
    SecurityBestPractices,
    TestingStrategies,
    DevOpsPractices,
    DocumentationStandards,
    CodeReview,
    Debugging,
    Refactoring,
    LegacyCode,
    Microservices,
    CloudNative,
    APIDesign,
    DatabaseDesign,
    UI_UX,
    Accessibility,
    Internationalization,
    Monitoring,
    Logging,
    ErrorHandling,
    DataStructures,
    Algorithms,
    Concurrency,
    MemoryManagement,
    Networking,
    Cryptography,
    Compliance,
    Licensing,
    ProjectManagement,
    Agile,
    Scrum,
    Kanban,
    DevOpsCulture,
    SiteReliability,
    IncidentResponse,
    CapacityPlanning,
    DisasterRecovery,
    BackupRestore,
    Migration,
    Upgrade,
    Deprecation,
    Versioning,
    SemanticVersioning,
    Changelog,
    ReleaseNotes,
    Documentation,
    Training,
    Onboarding,
    KnowledgeTransfer,
    Mentoring,
    PairProgramming,
    MobProgramming,
    RemoteWork,
    AsyncCommunication,
    TimeManagement,
    Productivity,
    Focus,
    DeepWork,
    FlowState,
    Mindfulness,
    StressManagement,
    BurnoutPrevention,
    WorkLifeBalance,
    CareerGrowth,
    SkillDevelopment,
    Learning,
    Teaching,
    Leadership,
    Management,
    Communication,
    Negotiation,
    ConflictResolution,
    TeamBuilding,
    Collaboration,
    Diversity,
    Inclusion,
    Equity,
    Sustainability,
    Ethics,
    Privacy,
    Security,
    Legal,
    IntellectualProperty,
    OpenSource,
    Community,
    Innovation,
    Research,
    Development,
    Testing,
    Deployment,
    Operations,
    Maintenance,
    Support,
    CustomerSuccess,
    UserExperience,
    ProductManagement,
    BusinessAnalysis,
    RequirementsGathering,
    StakeholderManagement,
    ProjectPlanning,
    RiskManagement,
    QualityAssurance,
    ContinuousImprovement,
    Lean,
    XP,
    DevOps,
}

/// Knowledge entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeEntry {
    pub id: String,
    pub title: String,
    pub category: KnowledgeCategory,
    pub description: String,
    pub content: String,
    pub language: Option<String>,
    pub framework: Option<String>,
    pub difficulty: DifficultyLevel,
    pub tags: Vec<String>,
    pub examples: Vec<KnowledgeExample>,
    pub related: Vec<String>,
    pub version: String,
    pub last_updated: String,
}

/// Difficulty levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum DifficultyLevel {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
}

/// Knowledge example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeExample {
    pub title: String,
    pub description: String,
    pub code: String,
    pub language: String,
    pub output: Option<String>,
    pub explanation: String,
}

/// Knowledge base registry
#[derive(Clone)]
pub struct KnowledgeBase {
    entries: HashMap<String, KnowledgeEntry>,
    by_category: HashMap<String, Vec<String>>,
    by_language: HashMap<String, Vec<String>>,
    by_framework: HashMap<String, Vec<String>>,
    by_tag: HashMap<String, Vec<String>>,
}

impl KnowledgeBase {
    pub fn new() -> Self {
        let mut entries = HashMap::new();
        let mut by_category = HashMap::new();
        let mut by_language = HashMap::new();
        let mut by_framework = HashMap::new();
        let mut by_tag = HashMap::new();
        
        // Programming Language Best Practices
        entries.insert("typescript-best-practices".to_string(), KnowledgeEntry {
            id: "typescript-best-practices".to_string(),
            title: "TypeScript Best Practices".to_string(),
            category: KnowledgeCategory::LanguageBestPractices,
            description: "Comprehensive guide to TypeScript best practices".to_string(),
            content: r#"
# TypeScript Best Practices

## Type System
- Use strict mode: `"strict": true` in tsconfig.json
- Prefer `interface` over `type` for object shapes
- Use `type` for unions and intersections
- Use `readonly` for immutable properties
- Use `as const` for literal types
- Use `satisfies` for type checking without widening

## Functions
- Use arrow functions for callbacks
- Use function declarations for hoisting
- Use async/await over promises
- Use proper error handling with try/catch
- Use type guards for type narrowing

## Classes
- Use classes for complex objects with behavior
- Use private fields with `#`
- Use readonly properties
- Use getters/setters for computed properties
- Use static methods for utility functions

## Modules
- Use ES modules (import/export)
- Use named exports for multiple exports
- Use default exports for single exports
- Use barrel files for cleaner imports
- Use dynamic imports for code splitting

## Error Handling
- Use custom error classes
- Use Result type pattern
- Use try/catch for error handling
- Use never type for exhaustive checks
- Use type guards for error types

## Performance
- Use lazy loading for large modules
- Use tree shaking for unused code
- Use memoization for expensive computations
- Use caching for repeated operations
- Use streaming for large data

## Testing
- Use Vitest for unit tests
- Use Testing Library for component tests
- Use Playwright for E2E tests
- Use mocks for dependencies
- Use snapshots for UI testing

## Security
- Validate all inputs
- Sanitize user data
- Use proper authentication
- Use HTTPS in production
- Use Content Security Policy
- Use rate limiting
"#.to_string(),
            language: Some("typescript".to_string()),
            framework: None,
            difficulty: DifficultyLevel::Intermediate,
            tags: vec!["typescript".to_string(), "best-practices".to_string(), "type-safety".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Type Guard".to_string(),
                    description: "Type guard for narrowing types".to_string(),
                    code: r#"
function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function processValue(value: unknown) {
  if (isString(value)) {
    // value is now typed as string
    console.log(value.toUpperCase());
  }
}
"#.to_string(),
                    language: "typescript".to_string(),
                    output: None,
                    explanation: "Type guard narrows the type for type-safe operations".to_string(),
                },
            ],
            related: vec!["typescript-advanced".to_string(), "react-best-practices".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Python Best Practices
        entries.insert("python-best-practices".to_string(), KnowledgeEntry {
            id: "python-best-practices".to_string(),
            title: "Python Best Practices".to_string(),
            category: KnowledgeCategory::LanguageBestPractices,
            description: "Comprehensive guide to Python best practices".to_string(),
            content: r#"
# Python Best Practices

## Code Style
- Follow PEP 8
- Use 4 spaces for indentation
- Use snake_case for variables and functions
- Use PascalCase for classes
- Use UPPER_SNAKE_CASE for constants
- Use double quotes for strings
- Max line length: 88 characters (Black)

## Type Hints
- Use type hints for all functions
- Use Optional for nullable values
- Use Union for multiple types
- Use Literal for specific values
- Use Protocol for structural typing
- Use Generic for generic types

## Data Structures
- Use dataclasses for data structures
- Use NamedTuple for immutable data
- Use Enum for constants
- Use defaultdict for missing keys
- Use Counter for counting
- Use deque for queues

## Error Handling
- Use specific exceptions
- Use try/except/finally
- Use context managers
- Use custom exceptions
- Use logging for errors

## Performance
- Use list comprehensions
- Use generators for large data
- Use itertools for efficient iteration
- Use functools for function tools
- Use multiprocessing for CPU-bound tasks
- Use asyncio for I/O-bound tasks

## Testing
- Use pytest for testing
- Use fixtures for setup
- Use parametrize for multiple test cases
- Use mocks for dependencies
- Use coverage for code coverage

## Security
- Validate all inputs
- Sanitize user data
- Use parameterized queries
- Use proper authentication
- Use HTTPS in production
- Use rate limiting
"#.to_string(),
            language: Some("python".to_string()),
            framework: None,
            difficulty: DifficultyLevel::Intermediate,
            tags: vec!["python".to_string(), "best-practices".to_string(), "type-hints".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Dataclass".to_string(),
                    description: "Using dataclasses for data structures".to_string(),
                    code: r#"
from dataclasses import dataclass, field
from typing import Optional, List

@dataclass
class User:
    id: int
    name: str
    email: str
    age: Optional[int] = None
    tags: List[str] = field(default_factory=list)
    
    def __post_init__(self):
        if self.age is not None and self.age < 0:
            raise ValueError("Age cannot be negative")
"#.to_string(),
                    language: "python".to_string(),
                    output: None,
                    explanation: "Dataclass provides automatic __init__, __repr__, and __eq__ methods".to_string(),
                },
            ],
            related: vec!["python-advanced".to_string(), "fastapi-best-practices".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Rust Best Practices
        entries.insert("rust-best-practices".to_string(), KnowledgeEntry {
            id: "rust-best-practices".to_string(),
            title: "Rust Best Practices".to_string(),
            category: KnowledgeCategory::LanguageBestPractices,
            description: "Comprehensive guide to Rust best practices".to_string(),
            content: r#"
# Rust Best Practices

## Ownership and Borrowing
- Understand ownership rules
- Use references to avoid moves
- Use lifetimes for borrowed data
- Use Rc/Arc for shared ownership
- Use RefCell for interior mutability

## Error Handling
- Use Result<T, E> for fallible operations
- Use Option<T> for nullable values
- Use ? operator for error propagation
- Use thiserror for custom errors
- Use anyhow for application errors

## Iterators
- Prefer iterators over loops
- Use iterator combinators
- Use collect() for collections
- Use lazy evaluation
- Use parallel iterators (rayon)

## Memory Management
- Use Box for heap allocation
- Use Vec for dynamic arrays
- Use String for owned strings
- Use &str for borrowed strings
- Use slices for borrowed arrays

## Concurrency
- Use async/await for I/O
- Use threads for CPU-bound tasks
- Use channels for communication
- Use Arc<Mutex> for shared state
- Use tokio for async runtime

## Testing
- Use #[cfg(test)] for test modules
- Use #[test] for unit tests
- Use #[tokio::test] for async tests
- Use mockall for mocking
- Use proptest for property testing

## Performance
- Use zero-cost abstractions
- Use inline for small functions
- Use Vec::with_capacity
- Use iterators for efficiency
- Use unsafe sparingly

## Safety
- Avoid unsafe code
- Use safe abstractions
- Use bounds checking
- Use overflow checking
- Use linting (clippy)
"#.to_string(),
            language: Some("rust".to_string()),
            framework: None,
            difficulty: DifficultyLevel::Advanced,
            tags: vec!["rust".to_string(), "best-practices".to_string(), "ownership".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Error Handling".to_string(),
                    description: "Proper error handling with Result".to_string(),
                    code: r#"
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),
    
    #[error("Not found: {0}")]
    NotFound(String),
    
    #[error("Validation error: {0}")]
    Validation(String),
}

async fn get_user(id: &str) -> Result<User, AppError> {
    let user = fetch_user(id).await
        .map_err(AppError::Database)?
        .ok_or_else(|| AppError::NotFound(format!("User {} not found", id)))?;
    
    validate_user(&user)?;
    Ok(user)
}
"#.to_string(),
                    language: "rust".to_string(),
                    output: None,
                    explanation: "Custom error types with proper error propagation".to_string(),
                },
            ],
            related: vec!["rust-advanced".to_string(), "axum-best-practices".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Architecture Patterns
        entries.insert("microservices-patterns".to_string(), KnowledgeEntry {
            id: "microservices-patterns".to_string(),
            title: "Microservices Architecture Patterns".to_string(),
            category: KnowledgeCategory::ArchitecturePatterns,
            description: "Patterns for building microservices architectures".to_string(),
            content: r#"
# Microservices Architecture Patterns

## Service Decomposition
- Decompose by business capability
- Decompose by subdomain
- Decompose by data ownership
- Avoid distributed monolith
- Keep services cohesive

## Communication Patterns
- Synchronous: REST, gRPC
- Asynchronous: Message queues, Event streaming
- API Gateway pattern
- Service mesh
- Circuit breaker

## Data Management
- Database per service
- Shared database (anti-pattern)
- Event sourcing
- CQRS
- Saga pattern

## Resilience Patterns
- Circuit breaker
- Retry with backoff
- Timeout handling
- Bulkhead pattern
- Rate limiting

## Observability
- Distributed tracing
- Centralized logging
- Metrics collection
- Health checks
- Alerting

## Deployment
- Container orchestration
- Service discovery
- Load balancing
- Auto-scaling
- Blue-green deployment

## Security
- API authentication
- Service-to-service auth
- Secrets management
- Network policies
- Encryption
"#.to_string(),
            language: None,
            framework: None,
            difficulty: DifficultyLevel::Expert,
            tags: vec!["microservices".to_string(), "architecture".to_string(), "patterns".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Circuit Breaker".to_string(),
                    description: "Circuit breaker pattern implementation".to_string(),
                    code: r#"
// Using resilience4j for Java
@CircuitBreaker(name = "userService", fallbackMethod = "fallbackMethod")
public User getUser(String userId) {
    return userService.findById(userId);
}

public User fallbackMethod(String userId, Exception e) {
    return new User("default", "Default User");
}
"#.to_string(),
                    language: "java".to_string(),
                    output: None,
                    explanation: "Circuit breaker prevents cascading failures".to_string(),
                },
            ],
            related: vec!["distributed-systems".to_string(), "cloud-native".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Security Best Practices
        entries.insert("security-best-practices".to_string(), KnowledgeEntry {
            id: "security-best-practices".to_string(),
            title: "Security Best Practices".to_string(),
            category: KnowledgeCategory::SecurityBestPractices,
            description: "Comprehensive security best practices for applications".to_string(),
            content: r#"
# Security Best Practices

## Input Validation
- Validate all inputs
- Sanitize user data
- Use parameterized queries
- Use allowlists over denylists
- Implement rate limiting

## Authentication
- Use strong password hashing (bcrypt, Argon2)
- Implement MFA
- Use JWT with proper expiration
- Use secure session management
- Implement account lockout

## Authorization
- Implement RBAC/ABAC
- Use principle of least privilege
- Validate permissions on every request
- Use secure defaults
- Audit access logs

## Data Protection
- Encrypt sensitive data at rest
- Encrypt data in transit (TLS)
- Use secure key management
- Implement data masking
- Regular security audits

## API Security
- Use HTTPS only
- Implement API authentication
- Use API keys or OAuth
- Rate limiting
- Input validation
- Output encoding

## Infrastructure
- Secure configuration
- Regular updates
- Network segmentation
- Firewall rules
- Intrusion detection

## Monitoring
- Log security events
- Monitor for anomalies
- Alert on suspicious activity
- Regular security scans
- Penetration testing
"#.to_string(),
            language: None,
            framework: None,
            difficulty: DifficultyLevel::Advanced,
            tags: vec!["security".to_string(), "best-practices".to_string(), "owasp".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Password Hashing".to_string(),
                    description: "Secure password hashing with bcrypt".to_string(),
                    code: r#"
import bcrypt

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))
"#.to_string(),
                    language: "python".to_string(),
                    output: None,
                    explanation: "Bcrypt provides secure password hashing with salt".to_string(),
                },
            ],
            related: vec!["owasp-top-10".to_string(), "penetration-testing".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Testing Strategies
        entries.insert("testing-strategies".to_string(), KnowledgeEntry {
            id: "testing-strategies".to_string(),
            title: "Testing Strategies".to_string(),
            category: KnowledgeCategory::TestingStrategies,
            description: "Comprehensive testing strategies and best practices".to_string(),
            content: r#"
# Testing Strategies

## Test Pyramid
- Unit tests (70%)
- Integration tests (20%)
- E2E tests (10%)

## Unit Testing
- Test individual functions
- Mock dependencies
- Fast execution
- High coverage
- Isolated tests

## Integration Testing
- Test component interactions
- Test API endpoints
- Test database operations
- Test external services
- Medium execution time

## E2E Testing
- Test user workflows
- Test complete features
- Slow execution
- High confidence
- Real browser testing

## Performance Testing
- Load testing
- Stress testing
- Spike testing
- Endurance testing
- Volume testing

## Security Testing
- Penetration testing
- Vulnerability scanning
- Security audits
- Compliance testing
- Code review

## Test Automation
- CI/CD integration
- Automated test execution
- Test reporting
- Test data management
- Environment management

## Best Practices
- Write tests first (TDD)
- Keep tests simple
- Use descriptive names
- Avoid test interdependence
- Clean up test data
- Use test doubles appropriately
"#.to_string(),
            language: None,
            framework: None,
            difficulty: DifficultyLevel::Intermediate,
            tags: vec!["testing".to_string(), "strategies".to_string(), "automation".to_string()],
            examples: vec![
                KnowledgeExample {
                    title: "Unit Test Example".to_string(),
                    description: "Unit test with mocking".to_string(),
                    code: r#"
// Jest test example
import { sum } from './math';

describe('sum', () => {
  it('should add two numbers', () => {
    expect(sum(1, 2)).toBe(3);
  });
  
  it('should handle negative numbers', () => {
    expect(sum(-1, 1)).toBe(0);
  });
});
"#.to_string(),
                    language: "typescript".to_string(),
                    output: None,
                    explanation: "Unit tests are fast, isolated, and focused".to_string(),
                },
            ],
            related: vec!["test-driven-development".to_string(), "continuous-integration".to_string()],
            version: "1.0".to_string(),
            last_updated: "2025-01-01".to_string(),
        });
        
        // Index entries
        for (id, entry) in &entries {
            let category_key = format!("{:?}", entry.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            if let Some(lang) = &entry.language {
                by_language
                    .entry(lang.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
            
            if let Some(framework) = &entry.framework {
                by_framework
                    .entry(framework.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
            
            for tag in &entry.tags {
                by_tag
                    .entry(tag.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
        }
        
        Self {
            entries,
            by_category,
            by_language,
            by_framework,
            by_tag,
        }
    }
    
    pub fn get_entry(&self, id: &str) -> Option<&KnowledgeEntry> {
        self.entries.get(id)
    }
    
    pub fn get_entries_by_category(&self, category: &str) -> Vec<&KnowledgeEntry> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_language(&self, language: &str) -> Vec<&KnowledgeEntry> {
        self.by_language
            .get(language)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_framework(&self, framework: &str) -> Vec<&KnowledgeEntry> {
        self.by_framework
            .get(framework)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_tag(&self, tag: &str) -> Vec<&KnowledgeEntry> {
        self.by_tag
            .get(tag)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&KnowledgeEntry> {
        let query_lower = query.to_lowercase();
        self.entries
            .values()
            .filter(|entry| {
                entry.title.to_lowercase().contains(&query_lower)
                    || entry.description.to_lowercase().contains(&query_lower)
                    || entry.content.to_lowercase().contains(&query_lower)
                    || entry.tags.iter().any(|tag| tag.to_lowercase().contains(&query_lower))
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
    
    pub fn list_languages(&self) -> Vec<String> {
        self.by_language.keys().cloned().collect()
    }
    
    pub fn list_frameworks(&self) -> Vec<String> {
        self.by_framework.keys().cloned().collect()
    }
    
    pub fn list_tags(&self) -> Vec<String> {
        self.by_tag.keys().cloned().collect()
    }
}

impl Default for KnowledgeBase {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_knowledge_base() {
        let kb = KnowledgeBase::new();
        let categories = kb.list_categories();
        assert!(categories.contains(&"LanguageBestPractices".to_string()));
        assert!(categories.contains(&"SecurityBestPractices".to_string()));
    }

    #[test]
    fn test_get_entry() {
        let kb = KnowledgeBase::new();
        let entry = kb.get_entry("typescript-best-practices");
        assert!(entry.is_some());
        assert_eq!(entry.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").title, "TypeScript Best Practices");
    }

    #[test]
    fn test_search() {
        let kb = KnowledgeBase::new();
        let results = kb.search("security");
        assert!(!results.is_empty());
    }
}

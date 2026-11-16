//! Advanced Code Patterns Module
//! 
//! Comprehensive patterns and examples for professional code generation
//! across all supported languages and frameworks.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Advanced code pattern with full implementation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdvancedCodePattern {
    pub name: String,
    pub category: PatternCategory,
    pub description: String,
    pub languages: Vec<String>,
    pub complexity: ComplexityLevel,
    pub performance_impact: PerformanceImpact,
    pub security_level: SecurityLevel,
    pub example: PatternExample,
    pub variations: Vec<PatternVariation>,
    pub when_to_use: Vec<String>,
    pub anti_patterns: Vec<String>,
}

/// Pattern categories
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PatternCategory {
    Architecture,
    Design,
    Concurrency,
    ErrorHandling,
    Performance,
    Security,
    Testing,
    DevOps,
    DataAccess,
    API,
    UI,
    Algorithm,
}

/// Complexity levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum ComplexityLevel {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
}

/// Performance impact levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PerformanceImpact {
    None,
    Low,
    Medium,
    High,
    Critical,
}

/// Security levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum SecurityLevel {
    None,
    Low,
    Medium,
    High,
    Critical,
}

/// Pattern example with code
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternExample {
    pub language: String,
    pub code: String,
    pub explanation: String,
    pub output: Option<String>,
}

/// Pattern variation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternVariation {
    pub name: String,
    pub description: String,
    pub code: String,
    pub when_to_use: String,
}

/// Advanced pattern registry
#[derive(Clone)]
pub struct AdvancedPatternRegistry {
    patterns: HashMap<String, Vec<AdvancedCodePattern>>,
}

impl AdvancedPatternRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        
        // Architecture patterns
        patterns.insert("architecture".to_string(), vec![
            AdvancedCodePattern {
                name: "Microservices Architecture".to_string(),
                category: PatternCategory::Architecture,
                description: "Distributed system architecture with independent services".to_string(),
                languages: vec!["rust".to_string(), "go".to_string(), "python".to_string(), "typescript".to_string()],
                complexity: ComplexityLevel::Expert,
                performance_impact: PerformanceImpact::High,
                security_level: SecurityLevel::High,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use axum::{routing::get, Router, Json};
use serde::Serialize;
use std::sync::Arc;

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    service: String,
    timestamp: String,
}

async fn health_check() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "healthy".to_string(),
        service: "user-service".to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    })
}

pub fn create_router() -> Router {
    Router::new()
        .route("/health", get(health_check))
        .route("/api/v1/users", get(get_users))
        .route("/api/v1/users/:id", get(get_user))
        .layer(axum::middleware::from_fn(auth_middleware))
}
"#.to_string(),
                    explanation: "Microservice with health check and authentication".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Event-Driven".to_string(),
                        description: "Services communicate via events".to_string(),
                        code: "// Using message queue for async communication".to_string(),
                        when_to_use: "High scalability requirements".to_string(),
                    },
                    PatternVariation {
                        name: "CQRS".to_string(),
                        description: "Command Query Responsibility Segregation".to_string(),
                        code: "// Separate read and write models".to_string(),
                        when_to_use: "Complex domain logic".to_string(),
                    },
                ],
                when_to_use: vec![
                    "Large-scale applications".to_string(),
                    "Independent deployment requirements".to_string(),
                    "Different technology stacks per service".to_string(),
                ],
                anti_patterns: vec![
                    "Over-engineering for small apps".to_string(),
                    "Shared databases between services".to_string(),
                    "Synchronous communication chains".to_string(),
                ],
            },
            AdvancedCodePattern {
                name: "Clean Architecture".to_string(),
                category: PatternCategory::Architecture,
                description: "Layered architecture with dependency inversion".to_string(),
                languages: vec!["typescript".to_string(), "python".to_string(), "java".to_string(), "csharp".to_string()],
                complexity: ComplexityLevel::Advanced,
                performance_impact: PerformanceImpact::Medium,
                security_level: SecurityLevel::Medium,
                example: PatternExample {
                    language: "typescript".to_string(),
                    code: r#"
// Domain Layer
interface User {
  id: string;
  name: string;
  email: string;
}

interface UserRepository {
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<User>;
}

// Application Layer
class UserService {
  constructor(private userRepository: UserRepository) {}
  
  async getUser(id: string): Promise<User | null> {
    return this.userRepository.findById(id);
  }
  
  async createUser(userData: Omit<User, 'id'>): Promise<User> {
    const user = { ...userData, id: generateId() };
    return this.userRepository.save(user);
  }
}

// Infrastructure Layer
class PostgresUserRepository implements UserRepository {
  async findById(id: string): Promise<User | null> {
    // Database implementation
  }
  
  async save(user: User): Promise<User> {
    // Database implementation
  }
}
"#.to_string(),
                    explanation: "Clean architecture with dependency injection".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Hexagonal".to_string(),
                        description: "Ports and adapters pattern".to_string(),
                        code: "// Ports define interfaces, adapters implement them".to_string(),
                        when_to_use: "External system integration".to_string(),
                    },
                ],
                when_to_use: vec![
                    "Complex business logic".to_string(),
                    "Multiple external dependencies".to_string(),
                    "Long-term maintainability".to_string(),
                ],
                anti_patterns: vec![
                    "Circular dependencies".to_string(),
                    "Leaking infrastructure details".to_string(),
                    "Over-abstraction".to_string(),
                ],
            },
        ]);
        
        // Concurrency patterns
        patterns.insert("concurrency".to_string(), vec![
            AdvancedCodePattern {
                name: "Async/Await Pattern".to_string(),
                category: PatternCategory::Concurrency,
                description: "Non-blocking asynchronous operations".to_string(),
                languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string()],
                complexity: ComplexityLevel::Intermediate,
                performance_impact: PerformanceImpact::High,
                security_level: SecurityLevel::Low,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use tokio::time::{sleep, Duration};

async fn fetch_data(url: &str) -> Result<String, reqwest::Error> {
    let response = reqwest::get(url).await?;
    response.text().await
}

async fn process_data() -> Result<(), Box<dyn std::error::Error>> {
    // Concurrent execution
    let (result1, result2) = tokio::join!(
        fetch_data("https://api1.example.com"),
        fetch_data("https://api2.example.com")
    );
    
    println!("Result 1: {:?}", result1?);
    println!("Result 2: {:?}", result2?);
    Ok(())
}
"#.to_string(),
                    explanation: "Concurrent async operations with error handling".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Parallel Streams".to_string(),
                        description: "Process data in parallel".to_string(),
                        code: "// Using rayon for parallel processing".to_string(),
                        when_to_use: "CPU-bound tasks".to_string(),
                    },
                ],
                when_to_use: vec![
                    "I/O bound operations".to_string(),
                    "Network requests".to_string(),
                    "Database queries".to_string(),
                ],
                anti_patterns: vec![
                    "Blocking async runtime".to_string(),
                    "Unbounded concurrency".to_string(),
                    "Ignoring cancellation".to_string(),
                ],
            },
            AdvancedCodePattern {
                name: "Actor Model".to_string(),
                category: PatternCategory::Concurrency,
                description: "Message-passing concurrency model".to_string(),
                languages: vec!["rust".to_string(), "elixir".to_string(), "erlang".to_string()],
                complexity: ComplexityLevel::Expert,
                performance_impact: PerformanceImpact::High,
                security_level: SecurityLevel::Medium,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use tokio::sync::mpsc;
use tokio::time::{sleep, Duration};

#[derive(Debug)]
enum Message {
    ProcessData(String),
    GetStatus,
    Shutdown,
}

struct Actor {
    receiver: mpsc::Receiver<Message>,
    state: ActorState,
}

struct ActorState {
    processed_count: u64,
    last_update: chrono::DateTime<chrono::Utc>,
}

impl Actor {
    async fn handle_message(&mut self, msg: Message) {
        match msg {
            Message::ProcessData(data) => {
                self.state.processed_count += 1;
                self.state.last_update = chrono::Utc::now();
                println!("Processing: {}", data);
                // Simulate work
                sleep(Duration::from_millis(100)).await;
            }
            Message::GetStatus => {
                println!("Status: {} processed", self.state.processed_count);
            }
            Message::Shutdown => {
                println!("Shutting down actor");
                break;
            }
        }
    }
}

async fn spawn_actor() -> mpsc::Sender<Message> {
    let (tx, rx) = mpsc::channel(100);
    let mut actor = Actor {
        receiver: rx,
        state: ActorState {
            processed_count: 0,
            last_update: chrono::Utc::now(),
        },
    };
    
    tokio::spawn(async move {
        while let Some(msg) = actor.receiver.recv().await {
            actor.handle_message(msg).await;
        }
    });
    
    tx
}
"#.to_string(),
                    explanation: "Actor pattern with message passing".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Supervision Tree".to_string(),
                        description: "Hierarchical actor supervision".to_string(),
                        code: "// Erlang/Elixir supervision trees".to_string(),
                        when_to_use: "Fault-tolerant systems".to_string(),
                    },
                ],
                when_to_use: vec![
                    "Highly concurrent systems".to_string(),
                    "Fault-tolerant applications".to_string(),
                    "Distributed systems".to_string(),
                ],
                anti_patterns: vec![
                    "Shared mutable state".to_string(),
                    "Blocking operations".to_string(),
                    "Unbounded message queues".to_string(),
                ],
            },
        ]);
        
        // Error handling patterns
        patterns.insert("error_handling".to_string(), vec![
            AdvancedCodePattern {
                name: "Result Pattern".to_string(),
                category: PatternCategory::ErrorHandling,
                description: "Explicit error handling with Result type".to_string(),
                languages: vec!["rust".to_string(), "go".to_string(), "typescript".to_string(), "python".to_string()],
                complexity: ComplexityLevel::Intermediate,
                performance_impact: PerformanceImpact::Low,
                security_level: SecurityLevel::High,
                example: PatternExample {
                    language: "rust".to_string(),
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
    
    #[error("Internal error: {0}")]
    Internal(String),
}

async fn get_user(id: &str) -> Result<User, AppError> {
    let user = fetch_user_from_db(id).await
        .map_err(AppError::Database)?
        .ok_or_else(|| AppError::NotFound(format!("User {} not found", id)))?;
    
    validate_user(&user)?;
    Ok(user)
}

fn validate_user(user: &User) -> Result<(), AppError> {
    if user.email.is_empty() {
        return Err(AppError::Validation("Email is required".to_string()));
    }
    Ok(())
}
"#.to_string(),
                    explanation: "Comprehensive error handling with custom error types".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Error Propagation".to_string(),
                        description: "Propagate errors up the call stack".to_string(),
                        code: "// Using ? operator in Rust or throw in other languages".to_string(),
                        when_to_use: "Deep call stacks".to_string(),
                    },
                ],
                when_to_use: vec![
                    "Critical operations".to_string(),
                    "External API calls".to_string(),
                    "Database operations".to_string(),
                ],
                anti_patterns: vec![
                    "Swallowing errors".to_string(),
                    "Generic error types".to_string(),
                    "Losing error context".to_string(),
                ],
            },
            AdvancedCodePattern {
                name: "Circuit Breaker".to_string(),
                category: PatternCategory::ErrorHandling,
                description: "Prevent cascading failures in distributed systems".to_string(),
                languages: vec!["rust".to_string(), "go".to_string(), "typescript".to_string(), "python".to_string()],
                complexity: ComplexityLevel::Advanced,
                performance_impact: PerformanceImpact::Medium,
                security_level: SecurityLevel::High,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use std::sync::Arc;
use std::sync::atomic::{AtomicU32, AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tokio::time::sleep;

#[derive(Clone)]
pub struct CircuitBreaker {
    state: Arc<CircuitBreakerState>,
    failure_threshold: u32,
    success_threshold: u32,
    timeout: Duration,
}

struct CircuitBreakerState {
    failure_count: AtomicU32,
    success_count: AtomicU32,
    last_failure_time: parking_lot::Mutex<Option<Instant>>,
    is_open: AtomicBool,
}

impl CircuitBreaker {
    pub fn new(failure_threshold: u32, success_threshold: u32, timeout: Duration) -> Self {
        Self {
            state: Arc::new(CircuitBreakerState {
                failure_count: AtomicU32::new(0),
                success_count: AtomicU32::new(0),
                last_failure_time: parking_lot::Mutex::new(None),
                is_open: AtomicBool::new(false),
            }),
            failure_threshold,
            success_threshold,
            timeout,
        }
    }
    
    pub async fn call<F, Fut, T, E>(&self, f: F) -> Result<T, E>
    where
        F: FnOnce() -> Fut,
        Fut: std::future::Future<Output = Result<T, E>>,
    {
        if self.state.is_open.load(Ordering::Relaxed) {
            if let Some(last_failure) = *self.state.last_failure_time.lock() {
                if last_failure.elapsed() < self.timeout {
                    return Err("Circuit breaker is open".into());
                }
            }
            // Try to close the circuit
            self.state.is_open.store(false, Ordering::Relaxed);
        }
        
        match f().await {
            Ok(result) => {
                self.on_success();
                Ok(result)
            }
            Err(e) => {
                self.on_failure();
                Err(e)
            }
        }
    }
    
    fn on_success(&self) {
        let success_count = self.state.success_count.fetch_add(1, Ordering::Relaxed) + 1;
        self.state.failure_count.store(0, Ordering::Relaxed);
        
        if success_count >= self.success_threshold {
            self.state.is_open.store(false, Ordering::Relaxed);
            self.state.success_count.store(0, Ordering::Relaxed);
        }
    }
    
    fn on_failure(&self) {
        let failure_count = self.state.failure_count.fetch_add(1, Ordering::Relaxed) + 1;
        *self.state.last_failure_time.lock() = Some(Instant::now());
        
        if failure_count >= self.failure_threshold {
            self.state.is_open.store(true, Ordering::Relaxed);
            self.state.failure_count.store(0, Ordering::Relaxed);
        }
    }
}
"#.to_string(),
                    explanation: "Circuit breaker pattern for resilience".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Retry with Backoff".to_string(),
                        description: "Exponential backoff for retries".to_string(),
                        code: "// Retry logic with exponential backoff".to_string(),
                        when_to_use: "Transient failures".to_string(),
                    },
                ],
                when_to_use: vec![
                    "External service calls".to_string(),
                    "Database connections".to_string(),
                    "Microservice communication".to_string(),
                ],
                anti_patterns: vec![
                    "No timeout handling".to_string(),
                    "Infinite retries".to_string(),
                    "Ignoring error types".to_string(),
                ],
            },
        ]);
        
        // Performance patterns
        patterns.insert("performance".to_string(), vec![
            AdvancedCodePattern {
                name: "Connection Pooling".to_string(),
                category: PatternCategory::Performance,
                description: "Reuse database connections for better performance".to_string(),
                languages: vec!["rust".to_string(), "go".to_string(), "python".to_string(), "typescript".to_string(), "java".to_string()],
                complexity: ComplexityLevel::Intermediate,
                performance_impact: PerformanceImpact::Critical,
                security_level: SecurityLevel::Medium,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use sqlx::postgres::PgPoolOptions;
use std::time::Duration;

pub async fn create_pool(database_url: &str) -> Result<sqlx::PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(20)
        .min_connections(5)
        .acquire_timeout(Duration::from_secs(30))
        .idle_timeout(Duration::from_secs(600))
        .max_lifetime(Duration::from_secs(1800))
        .connect(database_url)
        .await
}

pub async fn get_user(pool: &sqlx::PgPool, id: &str) -> Result<Option<User>, sqlx::Error> {
    sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await
}
"#.to_string(),
                    explanation: "Database connection pooling with sqlx".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "HTTP Connection Pool".to_string(),
                        description: "Reuse HTTP connections".to_string(),
                        code: "// Using reqwest::Client with connection pooling".to_string(),
                        when_to_use: "Multiple API calls".to_string(),
                    },
                ],
                when_to_use: vec![
                    "Database-heavy applications".to_string(),
                    "High-traffic APIs".to_string(),
                    "Microservice architectures".to_string(),
                ],
                anti_patterns: vec![
                    "Creating new connections per request".to_string(),
                    "Not setting timeouts".to_string(),
                    "Not monitoring pool usage".to_string(),
                ],
            },
            AdvancedCodePattern {
                name: "Caching Strategy".to_string(),
                category: PatternCategory::Performance,
                description: "Multi-level caching for optimal performance".to_string(),
                languages: vec!["rust".to_string(), "go".to_string(), "typescript".to_string(), "python".to_string()],
                complexity: ComplexityLevel::Advanced,
                performance_impact: PerformanceImpact::Critical,
                security_level: SecurityLevel::Medium,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use std::sync::Arc;
use std::time::{Duration, Instant};
use dashmap::DashMap;

#[derive(Clone)]
pub struct CacheManager {
    l1_cache: Arc<DashMap<String, CacheEntry>>,
    l2_cache: Arc<redis::Client>,
    ttl: Duration,
}

#[derive(Clone)]
struct CacheEntry {
    data: Vec<u8>,
    expires_at: Instant,
}

impl CacheManager {
    pub fn new(redis_url: &str, ttl: Duration) -> Result<Self, redis::RedisError> {
        let client = redis::Client::open(redis_url)?;
        Ok(Self {
            l1_cache: Arc::new(DashMap::new()),
            l2_cache: Arc::new(client),
            ttl,
        })
    }
    
    pub async fn get(&self, key: &str) -> Option<Vec<u8>> {
        // Check L1 cache first
        if let Some(entry) = self.l1_cache.get(key) {
            if entry.expires_at > Instant::now() {
                return Some(entry.data.clone());
            }
            self.l1_cache.remove(key);
        }
        
        // Check L2 cache (Redis)
        if let Ok(mut conn) = self.l2_cache.get_async_connection().await {
            if let Ok(Some(data)) = redis::cmd("GET").arg(key).query_async::<Option<Vec<u8>>>(&mut conn).await {
                // Populate L1 cache
                self.l1_cache.insert(key.to_string(), CacheEntry {
                    data: data.clone(),
                    expires_at: Instant::now() + self.ttl,
                });
                return Some(data);
            }
        }
        
        None
    }
    
    pub async fn set(&self, key: &str, data: Vec<u8>) {
        // Set in L1 cache
        self.l1_cache.insert(key.to_string(), CacheEntry {
            data: data.clone(),
            expires_at: Instant::now() + self.ttl,
        });
        
        // Set in L2 cache (Redis)
        if let Ok(mut conn) = self.l2_cache.get_async_connection().await {
            let _: Result<(), _> = redis::cmd("SETEX")
                .arg(key)
                .arg(self.ttl.as_secs())
                .arg(data)
                .query_async(&mut conn)
                .await;
        }
    }
    
    pub async fn invalidate(&self, key: &str) {
        self.l1_cache.remove(key);
        if let Ok(mut conn) = self.l2_cache.get_async_connection().await {
            let _: Result<(), _> = redis::cmd("DEL").arg(key).query_async(&mut conn).await;
        }
    }
}
"#.to_string(),
                    explanation: "Multi-level caching with L1 (memory) and L2 (Redis)".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Cache-Aside".to_string(),
                        description: "Application manages cache".to_string(),
                        code: "// Cache-aside pattern implementation".to_string(),
                        when_to_use: "Read-heavy workloads".to_string(),
                    },
                    PatternVariation {
                        name: "Write-Through".to_string(),
                        description: "Write to both cache and database".to_string(),
                        code: "// Write-through caching".to_string(),
                        when_to_use: "Data consistency critical".to_string(),
                    },
                ],
                when_to_use: vec![
                    "High-traffic applications".to_string(),
                    "Read-heavy workloads".to_string(),
                    "Expensive computations".to_string(),
                ],
                anti_patterns: vec![
                    "Caching everything".to_string(),
                    "No cache invalidation strategy".to_string(),
                    "Ignoring cache stampede".to_string(),
                ],
            },
        ]);
        
        // Security patterns
        patterns.insert("security".to_string(), vec![
            AdvancedCodePattern {
                name: "Input Validation".to_string(),
                category: PatternCategory::Security,
                description: "Comprehensive input validation and sanitization".to_string(),
                languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string(), "java".to_string()],
                complexity: ComplexityLevel::Intermediate,
                performance_impact: PerformanceImpact::Low,
                security_level: SecurityLevel::Critical,
                example: PatternExample {
                    language: "typescript".to_string(),
                    code: r#"
import { z } from 'zod';

// Schema validation
const UserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100),
  age: z.number().int().min(0).max(150),
  role: z.enum(['user', 'admin', 'moderator']),
});

// Sanitization
function sanitizeInput(input: string): string {
  return input
    .replace(/[<>"'&]/g, '')
    .trim()
    .substring(0, 1000); // Limit length
}

// Validation middleware
export function validateRequest(schema: z.ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = await req.json();
      const validated = schema.parse(body);
      req.body = validated;
      next();
    } catch (error) {
      res.status(400).json({
        error: 'Validation failed',
        details: error.errors,
      });
    }
  };
}

// Usage
app.post('/users', validateRequest(UserSchema), async (req, res) => {
  const user = await createUser(req.body);
  res.status(201).json(user);
});
"#.to_string(),
                    explanation: "Input validation with Zod and sanitization".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "SQL Injection Prevention".to_string(),
                        description: "Parameterized queries".to_string(),
                        code: "// Using parameterized queries instead of string concatenation".to_string(),
                        when_to_use: "Database operations".to_string(),
                    },
                    PatternVariation {
                        name: "XSS Prevention".to_string(),
                        description: "Output encoding".to_string(),
                        code: "// Encoding output to prevent XSS".to_string(),
                        when_to_use: "User-generated content".to_string(),
                    },
                ],
                when_to_use: vec![
                    "All user inputs".to_string(),
                    "External API calls".to_string(),
                    "File uploads".to_string(),
                    "Database queries".to_string(),
                ],
                anti_patterns: vec![
                    "Trusting user input".to_string(),
                    "String concatenation for SQL".to_string(),
                    "Missing input length limits".to_string(),
                ],
            },
            AdvancedCodePattern {
                name: "Authentication & Authorization".to_string(),
                category: PatternCategory::Security,
                description: "Secure authentication and authorization patterns".to_string(),
                languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string(), "java".to_string()],
                complexity: ComplexityLevel::Advanced,
                performance_impact: PerformanceImpact::Medium,
                security_level: SecurityLevel::Critical,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String, // User ID
    pub exp: usize,  // Expiration time
    pub iat: usize,  // Issued at
    pub role: String,
    pub permissions: Vec<String>,
}

pub struct AuthService {
    secret_key: String,
}

impl AuthService {
    pub fn new(secret_key: String) -> Self {
        Self { secret_key }
    }
    
    pub fn generate_token(&self, user_id: &str, role: &str, permissions: Vec<String>) -> Result<String, jsonwebtoken::errors::Error> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .as_secs() as usize;
        
        let claims = Claims {
            sub: user_id.to_string(),
            exp: now + 3600, // 1 hour
            iat: now,
            role: role.to_string(),
            permissions,
        };
        
        encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(self.secret_key.as_ref()),
        )
    }
    
    pub fn validate_token(&self, token: &str) -> Result<Claims, jsonwebtoken::errors::Error> {
        let token_data = decode::<Claims>(
            token,
            &DecodingKey::from_secret(self.secret_key.as_ref()),
            &Validation::default(),
        )?;
        
        Ok(token_data.claims)
    }
    
    pub fn authorize(&self, claims: &Claims, required_permission: &str) -> bool {
        claims.permissions.contains(&required_permission.to_string())
            || claims.role == "admin"
    }
}

// Middleware for authentication
pub async fn auth_middleware(
    State(auth_service): State<Arc<AuthService>>,
    headers: HeaderMap,
    request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let token = headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .ok_or(StatusCode::UNAUTHORIZED)?;
    
    let claims = auth_service
        .validate_token(token)
        .map_err(|_| StatusCode::UNAUTHORIZED)?;
    
    // Add claims to request extensions
    let mut req = request;
    req.extensions_mut().insert(claims);
    
    Ok(next.run(req).await)
}
"#.to_string(),
                    explanation: "JWT-based authentication with authorization".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "OAuth2".to_string(),
                        description: "OAuth2 authorization flow".to_string(),
                        code: "// OAuth2 implementation".to_string(),
                        when_to_use: "Third-party integrations".to_string(),
                    },
                    PatternVariation {
                        name: "API Key".to_string(),
                        description: "Simple API key authentication".to_string(),
                        code: "// API key validation".to_string(),
                        when_to_use: "Simple API access".to_string(),
                    },
                ],
                when_to_use: vec![
                    "User authentication".to_string(),
                    "API security".to_string(),
                    "Microservice communication".to_string(),
                ],
                anti_patterns: vec![
                    "Storing passwords in plain text".to_string(),
                    "Long-lived tokens".to_string(),
                    "Missing authorization checks".to_string(),
                ],
            },
        ]);
        
        // Testing patterns
        patterns.insert("testing".to_string(), vec![
            AdvancedCodePattern {
                name: "Unit Testing".to_string(),
                category: PatternCategory::Testing,
                description: "Comprehensive unit testing patterns".to_string(),
                languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string(), "java".to_string()],
                complexity: ComplexityLevel::Intermediate,
                performance_impact: PerformanceImpact::None,
                security_level: SecurityLevel::None,
                example: PatternExample {
                    language: "rust".to_string(),
                    code: r#"
#[cfg(test)]
mod tests {
    use super::*;
    use mockall::predicate::*;
    use mockall::mock;
    
    // Mock trait
    mock! {
        pub Database {}
        impl Database for Database {
            fn get_user(&self, id: &str) -> Result<Option<User>, AppError>;
            fn save_user(&self, user: &User) -> Result<(), AppError>;
        }
    }
    
    #[test]
    fn test_user_service_get_user() {
        let mut mock_db = MockDatabase::new();
        mock_db.expect_get_user()
            .with(eq("123"))
            .times(1)
            .returning(|_| Ok(Some(User {
                id: "123".to_string(),
                name: "Test User".to_string(),
                email: "test@example.com".to_string(),
            })));
        
        let service = UserService::new(Arc::new(mock_db));
        let result = service.get_user("123").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        
        assert_eq!(result.name, "Test User");
    }
    
    #[test]
    fn test_user_service_create_user() {
        let mut mock_db = MockDatabase::new();
        mock_db.expect_save_user()
            .with(always())
            .times(1)
            .returning(|_| Ok(()));
        
        let service = UserService::new(Arc::new(mock_db));
        let user_data = UserData {
            name: "New User".to_string(),
            email: "new@example.com".to_string(),
        };
        
        let result = service.create_user(user_data).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(result.name, "New User");
    }
    
    #[tokio::test]
    async fn test_async_operation() {
        let mock_db = MockDatabase::new();
        let service = UserService::new(Arc::new(mock_db));
        
        let result = service.get_user_async("123").await;
        assert!(result.is_ok());
    }
}
"#.to_string(),
                    explanation: "Unit testing with mocks and async tests".to_string(),
                    output: None,
                },
                variations: vec![
                    PatternVariation {
                        name: "Integration Testing".to_string(),
                        description: "Test with real dependencies".to_string(),
                        code: "// Integration tests with test database".to_string(),
                        when_to_use: "Database operations".to_string(),
                    },
                    PatternVariation {
                        name: "E2E Testing".to_string(),
                        description: "End-to-end testing".to_string(),
                        code: "// E2E tests with Playwright/Cypress".to_string(),
                        when_to_use: "User workflows".to_string(),
                    },
                ],
                when_to_use: vec![
                    "All code modules".to_string(),
                    "Critical business logic".to_string(),
                    "API endpoints".to_string(),
                ],
                anti_patterns: vec![
                    "Testing implementation details".to_string(),
                    "Not testing edge cases".to_string(),
                    "Ignoring async operations".to_string(),
                ],
            },
        ]);
        
        Self { patterns }
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&AdvancedCodePattern> {
        self.patterns
            .get(category)
            .map(|patterns| patterns.iter().collect())
            .unwrap_or_default()
    }
    
    pub fn get_pattern_by_name(&self, name: &str) -> Option<&AdvancedCodePattern> {
        self.patterns
            .values()
            .flat_map(|patterns| patterns.iter())
            .find(|p| p.name == name)
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.patterns.keys().cloned().collect()
    }
    
    pub fn get_patterns_for_language(&self, language: &str) -> Vec<&AdvancedCodePattern> {
        self.patterns
            .values()
            .flat_map(|patterns| patterns.iter())
            .filter(|p| p.languages.contains(&language.to_string()))
            .collect()
    }
}

impl Default for AdvancedPatternRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pattern_registry() {
        let registry = AdvancedPatternRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"architecture".to_string()));
        assert!(categories.contains(&"concurrency".to_string()));
        assert!(categories.contains(&"error_handling".to_string()));
    }

    #[test]
    fn test_get_patterns_by_category() {
        let registry = AdvancedPatternRegistry::new();
        let arch_patterns = registry.get_patterns_by_category("architecture");
        assert!(!arch_patterns.is_empty());
    }

    #[test]
    fn test_get_pattern_by_name() {
        let registry = AdvancedPatternRegistry::new();
        let pattern = registry.get_pattern_by_name("Async/Await Pattern");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").category, PatternCategory::Concurrency);
    }

    #[test]
    fn test_get_patterns_for_language() {
        let registry = AdvancedPatternRegistry::new();
        let rust_patterns = registry.get_patterns_for_language("rust");
        assert!(!rust_patterns.is_empty());
    }
}

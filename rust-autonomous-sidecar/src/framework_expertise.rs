//! Framework Expertise Module
//! 
//! Deep knowledge of popular frameworks and libraries across all languages.
//! Provides comprehensive guides, patterns, and best practices.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Framework expertise level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum ExpertiseLevel {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
    Master,
}

/// Framework category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FrameworkCategory {
    WebFramework,
    UIFramework,
    ORM,
    Testing,
    DevOps,
    DataProcessing,
    ML_AILibrary,
    GameEngine,
    MobileFramework,
    DesktopFramework,
    CLI_Tool,
    Library,
}

/// Framework expertise data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkExpertise {
    pub name: String,
    pub category: FrameworkCategory,
    pub language: String,
    pub version: String,
    pub expertise_level: ExpertiseLevel,
    pub description: String,
    pub use_cases: Vec<String>,
    pub key_features: Vec<String>,
    pub patterns: Vec<FrameworkPattern>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub common_mistakes: Vec<String>,
    pub performance_tips: Vec<String>,
    pub security_considerations: Vec<String>,
    pub ecosystem: Vec<String>,
    pub alternatives: Vec<String>,
    pub learning_resources: Vec<String>,
}

/// Framework-specific pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkPattern {
    pub name: String,
    pub description: String,
    pub code: String,
    pub when_to_use: String,
    pub complexity: ExpertiseLevel,
}

/// Framework expertise registry
#[derive(Clone)]
pub struct FrameworkExpertiseRegistry {
    frameworks: HashMap<String, FrameworkExpertise>,
    by_language: HashMap<String, Vec<String>>,
    by_category: HashMap<String, Vec<String>>,
}

impl FrameworkExpertiseRegistry {
    pub fn new() -> Self {
        let mut frameworks = HashMap::new();
        let mut by_language = HashMap::new();
        let mut by_category = HashMap::new();
        
        // React expertise
        frameworks.insert("react".to_string(), FrameworkExpertise {
            name: "React".to_string(),
            category: FrameworkCategory::UIFramework,
            language: "typescript".to_string(),
            version: "18+".to_string(),
            expertise_level: ExpertiseLevel::Expert,
            description: "JavaScript library for building user interfaces".to_string(),
            use_cases: vec![
                "Single-page applications".to_string(),
                "Complex UI components".to_string(),
                "Real-time applications".to_string(),
                "Mobile apps (React Native)".to_string(),
            ],
            key_features: vec![
                "Virtual DOM".to_string(),
                "Component-based architecture".to_string(),
                "Hooks for state management".to_string(),
                "Context API for global state".to_string(),
                "Concurrent features".to_string(),
            ],
            patterns: vec![
                FrameworkPattern {
                    name: "Functional Component".to_string(),
                    description: "Modern React component pattern".to_string(),
                    code: r#"
import { useState, useEffect } from 'react';

interface Props {
  title: string;
  onClick: () => void;
}

export function MyComponent({ title, onClick }: Props) {
  const [count, setCount] = useState(0);
  
  useEffect(() => {
    console.log('Component mounted');
    return () => console.log('Component unmounted');
  }, []);
  
  return (
    <div>
      <h1>{title}</h1>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count + 1)}>Increment</button>
      <button onClick={onClick}>Action</button>
    </div>
  );
}
"#.to_string(),
                    when_to_use: "All React components".to_string(),
                    complexity: ExpertiseLevel::Beginner,
                },
                FrameworkPattern {
                    name: "Custom Hook".to_string(),
                    description: "Reusable stateful logic".to_string(),
                    code: r#"
import { useState, useEffect, useCallback } from 'react';

export function useFetch<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(url);
      const json = await response.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
"#.to_string(),
                    when_to_use: "Reusable data fetching logic".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "Context Provider".to_string(),
                    description: "Global state management".to_string(),
                    code: r#"
import { createContext, useContext, useState, ReactNode } from 'react';

interface ThemeContextType {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  
  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };
  
  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
"#.to_string(),
                    when_to_use: "Global state that changes frequently".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
            ],
            best_practices: vec![
                "Use functional components with hooks".to_string(),
                "Keep components small and focused".to_string(),
                "Use TypeScript for type safety".to_string(),
                "Use React.memo for performance optimization".to_string(),
                "Use useCallback and useMemo appropriately".to_string(),
                "Follow React naming conventions".to_string(),
                "Use keys properly in lists".to_string(),
                "Avoid inline styles".to_string(),
            ],
            anti_patterns: vec![
                "Using class components".to_string(),
                "Mutating props directly".to_string(),
                "Using index as key".to_string(),
                "Not cleaning up effects".to_string(),
                "Over-using Context".to_string(),
                "Inline function definitions in JSX".to_string(),
            ],
            common_mistakes: vec![
                "Not handling loading states".to_string(),
                "Not handling error states".to_string(),
                "Missing dependency arrays in useEffect".to_string(),
                "Not using cleanup functions".to_string(),
                "Creating new objects in render".to_string(),
            ],
            performance_tips: vec![
                "Use React.memo for expensive components".to_string(),
                "Use useMemo for expensive calculations".to_string(),
                "Use useCallback for functions passed to children".to_string(),
                "Implement virtualization for long lists".to_string(),
                "Use code splitting with React.lazy".to_string(),
                "Optimize images and assets".to_string(),
            ],
            security_considerations: vec![
                "Sanitize user inputs".to_string(),
                "Use HTTPS for all requests".to_string(),
                "Implement proper authentication".to_string(),
                "Use Content Security Policy".to_string(),
                "Validate all API responses".to_string(),
            ],
            ecosystem: vec![
                "Next.js".to_string(),
                "Redux".to_string(),
                "React Query".to_string(),
                "React Router".to_string(),
                "Styled Components".to_string(),
                "Tailwind CSS".to_string(),
                "React Native".to_string(),
            ],
            alternatives: vec![
                "Vue.js".to_string(),
                "Angular".to_string(),
                "Svelte".to_string(),
                "Preact".to_string(),
            ],
            learning_resources: vec![
                "React Documentation".to_string(),
                "React Patterns".to_string(),
                "Epic React by Kent C. Dodds".to_string(),
                "React TypeScript Cheatsheet".to_string(),
            ],
        });
        
        // Next.js expertise
        frameworks.insert("nextjs".to_string(), FrameworkExpertise {
            name: "Next.js".to_string(),
            category: FrameworkCategory::WebFramework,
            language: "typescript".to_string(),
            version: "14+".to_string(),
            expertise_level: ExpertiseLevel::Expert,
            description: "React framework for production".to_string(),
            use_cases: vec![
                "Production React applications".to_string(),
                "SSR/SSG applications".to_string(),
                "Full-stack applications".to_string(),
                "E-commerce sites".to_string(),
            ],
            key_features: vec![
                "App Router".to_string(),
                "Server Components".to_string(),
                "Server Actions".to_string(),
                "API Routes".to_string(),
                "Image Optimization".to_string(),
                "Internationalization".to_string(),
            ],
            patterns: vec![
                FrameworkPattern {
                    name: "App Router Page".to_string(),
                    description: "Next.js 13+ App Router page".to_string(),
                    code: r#"
// app/dashboard/page.tsx
import { Suspense } from 'react';

async function DashboardData() {
  const data = await fetch('https://api.example.com/data');
  const json = await data.json();
  return <div>{json.title}</div>;
}

export default function DashboardPage() {
  return (
    <div>
      <h1>Dashboard</h1>
      <Suspense fallback={<div>Loading...</div>}>
        <DashboardData />
      </Suspense>
    </div>
  );
}
"#.to_string(),
                    when_to_use: "Next.js 13+ projects".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "Server Action".to_string(),
                    description: "Server-side mutations".to_string(),
                    code: r#"
'use server';

import { revalidatePath } from 'next/cache';

export async function createPost(formData: FormData) {
  const title = formData.get('title') as string;
  const content = formData.get('content') as string;
  
  // Create post in database
  await db.post.create({
    data: { title, content },
  });
  
  revalidatePath('/posts');
}
"#.to_string(),
                    when_to_use: "Form submissions and mutations".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "API Route".to_string(),
                    description: "Next.js API route handler".to_string(),
                    code: r#"
// app/api/users/route.ts
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const users = await db.user.findMany();
    return NextResponse.json({ users });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch users' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const user = await db.user.create({ data: body });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create user' },
      { status: 400 }
    );
  }
}
"#.to_string(),
                    when_to_use: "External API endpoints".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
            ],
            best_practices: vec![
                "Use App Router for new projects".to_string(),
                "Use Server Components by default".to_string(),
                "Use 'use client' only when needed".to_string(),
                "Use Server Actions for mutations".to_string(),
                "Use API routes for external integrations".to_string(),
                "Optimize images with next/image".to_string(),
                "Use next/font for fonts".to_string(),
                "Implement proper error boundaries".to_string(),
            ],
            anti_patterns: vec![
                "Using Pages Router for new projects".to_string(),
                "Over-using 'use client'".to_string(),
                "Not handling loading states".to_string(),
                "Not using Suspense boundaries".to_string(),
                "Ignoring TypeScript types".to_string(),
            ],
            common_mistakes: vec![
                "Not understanding Server vs Client Components".to_string(),
                "Using useEffect for data fetching in Server Components".to_string(),
                "Not handling async operations properly".to_string(),
                "Missing error boundaries".to_string(),
                "Not optimizing images".to_string(),
            ],
            performance_tips: vec![
                "Use Server Components for better performance".to_string(),
                "Implement streaming with Suspense".to_string(),
                "Use next/image for image optimization".to_string(),
                "Use next/font for font optimization".to_string(),
                "Implement code splitting".to_string(),
                "Use ISR for static pages".to_string(),
            ],
            security_considerations: vec![
                "Validate all inputs".to_string(),
                "Use environment variables for secrets".to_string(),
                "Implement proper authentication".to_string(),
                "Use HTTPS in production".to_string(),
                "Implement CSRF protection".to_string(),
            ],
            ecosystem: vec![
                "Vercel".to_string(),
                "Prisma".to_string(),
                "Tailwind CSS".to_string(),
                "tRPC".to_string(),
                "NextAuth.js".to_string(),
                "Storybook".to_string(),
            ],
            alternatives: vec![
                "Remix".to_string(),
                "Gatsby".to_string(),
                "Nuxt.js".to_string(),
                "SvelteKit".to_string(),
            ],
            learning_resources: vec![
                "Next.js Documentation".to_string(),
                "Next.js Learn".to_string(),
                "Vercel Templates".to_string(),
                "Next.js Examples".to_string(),
            ],
        });
        
        // FastAPI expertise
        frameworks.insert("fastapi".to_string(), FrameworkExpertise {
            name: "FastAPI".to_string(),
            category: FrameworkCategory::WebFramework,
            language: "python".to_string(),
            version: "0.100+".to_string(),
            expertise_level: ExpertiseLevel::Expert,
            description: "Modern, fast web framework for building APIs".to_string(),
            use_cases: vec![
                "REST APIs".to_string(),
                "Microservices".to_string(),
                "Data science applications".to_string(),
                "Machine learning APIs".to_string(),
            ],
            key_features: vec![
                "Automatic API documentation".to_string(),
                "Type hints and validation".to_string(),
                "Async support".to_string(),
                "Dependency injection".to_string(),
                "WebSocket support".to_string(),
                "Background tasks".to_string(),
            ],
            patterns: vec![
                FrameworkPattern {
                    name: "Basic Endpoint".to_string(),
                    description: "Simple FastAPI endpoint".to_string(),
                    code: r#"
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    price: float
    is_active: bool = True

@app.get("/items/{item_id}")
async def read_item(item_id: int):
    return {"item_id": item_id, "name": "Item Name"}

@app.post("/items/")
async def create_item(item: Item):
    return {"message": "Item created", "item": item}

@app.put("/items/{item_id}")
async def update_item(item_id: int, item: Item):
    return {"message": "Item updated", "item_id": item_id, "item": item}

@app.delete("/items/{item_id}")
async def delete_item(item_id: int):
    return {"message": "Item deleted", "item_id": item_id}
"#.to_string(),
                    when_to_use: "Basic CRUD operations".to_string(),
                    complexity: ExpertiseLevel::Beginner,
                },
                FrameworkPattern {
                    name: "Dependency Injection".to_string(),
                    description: "FastAPI dependency injection".to_string(),
                    code: r#"
from fastapi import Depends, FastAPI
from sqlalchemy.orm import Session
from database import SessionLocal, get_db

app = FastAPI()

@app.get("/users/")
async def read_users(db: Session = Depends(get_db)):
    users = db.query(User).all()
    return users

@app.get("/users/{user_id}")
async def read_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user
"#.to_string(),
                    when_to_use: "Database sessions and dependencies".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "Background Tasks".to_string(),
                    description: "Background task execution".to_string(),
                    code: r#"
from fastapi import BackgroundTasks

async def send_email(email: str, message: str):
    # Send email logic
    pass

@app.post("/send-email/")
async def send_email_endpoint(email: str, message: str, background_tasks: BackgroundTasks):
    background_tasks.add_task(send_email, email, message)
    return {"message": "Email will be sent in background"}
"#.to_string(),
                    when_to_use: "Long-running operations".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
            ],
            best_practices: vec![
                "Use type hints for all parameters".to_string(),
                "Use Pydantic models for validation".to_string(),
                "Use dependency injection for shared resources".to_string(),
                "Use async/await for I/O operations".to_string(),
                "Use HTTPException for error handling".to_string(),
                "Use background tasks for long operations".to_string(),
                "Use middleware for cross-cutting concerns".to_string(),
                "Use WebSocket for real-time features".to_string(),
            ],
            anti_patterns: vec![
                "Not using type hints".to_string(),
                "Not handling errors properly".to_string(),
                "Blocking operations in async endpoints".to_string(),
                "Not using dependency injection".to_string(),
                "Ignoring Pydantic validation".to_string(),
            ],
            common_mistakes: vec![
                "Not understanding async/await".to_string(),
                "Not using Pydantic models correctly".to_string(),
                "Not handling HTTP exceptions".to_string(),
                "Not using dependency injection".to_string(),
                "Not optimizing database queries".to_string(),
            ],
            performance_tips: vec![
                "Use async/await for I/O operations".to_string(),
                "Use connection pooling for databases".to_string(),
                "Use caching for expensive operations".to_string(),
                "Use background tasks for long operations".to_string(),
                "Use gzip compression for responses".to_string(),
                "Use uvicorn with multiple workers".to_string(),
            ],
            security_considerations: vec![
                "Validate all inputs".to_string(),
                "Use HTTPS in production".to_string(),
                "Implement proper authentication".to_string(),
                "Use rate limiting".to_string(),
                "Sanitize user inputs".to_string(),
                "Use CORS properly".to_string(),
            ],
            ecosystem: vec![
                "SQLAlchemy".to_string(),
                "Pydantic".to_string(),
                "Uvicorn".to_string(),
                "Gunicorn".to_string(),
                "Redis".to_string(),
                "Celery".to_string(),
            ],
            alternatives: vec![
                "Django REST Framework".to_string(),
                "Flask".to_string(),
                "Tornado".to_string(),
                "Sanic".to_string(),
            ],
            learning_resources: vec![
                "FastAPI Documentation".to_string(),
                "FastAPI Tutorial".to_string(),
                "Real Python FastAPI".to_string(),
                "FastAPI Best Practices".to_string(),
            ],
        });
        
        // Axum expertise
        frameworks.insert("axum".to_string(), FrameworkExpertise {
            name: "Axum".to_string(),
            category: FrameworkCategory::WebFramework,
            language: "rust".to_string(),
            version: "0.7+".to_string(),
            expertise_level: ExpertiseLevel::Expert,
            description: "Web framework for Rust".to_string(),
            use_cases: vec![
                "High-performance APIs".to_string(),
                "Microservices".to_string(),
                "Web applications".to_string(),
                "Real-time applications".to_string(),
            ],
            key_features: vec![
                "Ergonomic and modular".to_string(),
                "Tower middleware support".to_string(),
                "Type-safe extractors".to_string(),
                "Async/await support".to_string(),
                "WebSocket support".to_string(),
            ],
            patterns: vec![
                FrameworkPattern {
                    name: "Basic Router".to_string(),
                    description: "Axum router setup".to_string(),
                    code: r#"
use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct Response {
    message: String,
}

async fn handler() -> Json<Response> {
    Json(Response {
        message: "Hello, World!".to_string(),
    })
}

pub fn router() -> Router {
    Router::new()
        .route("/", get(handler))
        .route("/api/v1/users", get(get_users))
        .route("/api/v1/users/:id", get(get_user))
}
"#.to_string(),
                    when_to_use: "Basic API setup".to_string(),
                    complexity: ExpertiseLevel::Beginner,
                },
                FrameworkPattern {
                    name: "Extractor".to_string(),
                    description: "Type-safe request extractors".to_string(),
                    code: r#"
use axum::{extract::{Path, Query, Json}, http::StatusCode};
use serde::Deserialize;

#[derive(Deserialize)]
struct UserParams {
    page: Option<u32>,
    limit: Option<u32>,
}

async fn get_users(
    Query(params): Query<UserParams>,
    Json(body): Json<UserRequest>,
) -> Result<Json<UserResponse>, StatusCode> {
    let page = params.page.unwrap_or(1);
    let limit = params.limit.unwrap_or(10);
    
    // Process request
    Ok(Json(UserResponse {
        users: vec![],
        page,
        limit,
    }))
}
"#.to_string(),
                    when_to_use: "Extracting request data".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "State Management".to_string(),
                    description: "Shared application state".to_string(),
                    code: r#"
use axum::{extract::State, Router};
use std::sync::Arc;

#[derive(Clone)]
struct AppState {
    db_pool: sqlx::PgPool,
    cache: redis::Client,
}

async fn get_users(State(state): State<Arc<AppState>>) -> Json<Vec<User>> {
    let users = sqlx::query_as::<_, User>("SELECT * FROM users")
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();
    
    Json(users)
}

pub fn router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/users", get(get_users))
        .with_state(state)
}
"#.to_string(),
                    when_to_use: "Shared state across handlers".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
            ],
            best_practices: vec![
                "Use extractors for request data".to_string(),
                "Use State for shared application state".to_string(),
                "Use middleware for cross-cutting concerns".to_string(),
                "Use proper error handling with IntoResponse".to_string(),
                "Use async/await for I/O operations".to_string(),
                "Use Tower middleware ecosystem".to_string(),
                "Use type-safe routing".to_string(),
            ],
            anti_patterns: vec![
                "Blocking operations in async handlers".to_string(),
                "Not handling errors properly".to_string(),
                "Over-using global state".to_string(),
                "Not using extractors correctly".to_string(),
                "Ignoring middleware ordering".to_string(),
            ],
            common_mistakes: vec![
                "Not understanding extractors".to_string(),
                "Not handling async properly".to_string(),
                "Not using State correctly".to_string(),
                "Not handling errors with IntoResponse".to_string(),
                "Not using middleware effectively".to_string(),
            ],
            performance_tips: vec![
                "Use connection pooling for databases".to_string(),
                "Use caching for expensive operations".to_string(),
                "Use compression middleware".to_string(),
                "Use proper timeout handling".to_string(),
                "Use load balancing".to_string(),
                "Monitor performance metrics".to_string(),
            ],
            security_considerations: vec![
                "Validate all inputs".to_string(),
                "Use HTTPS in production".to_string(),
                "Implement proper authentication".to_string(),
                "Use rate limiting".to_string(),
                "Sanitize user inputs".to_string(),
                "Use CORS properly".to_string(),
            ],
            ecosystem: vec![
                "Tokio".to_string(),
                "Tower".to_string(),
                "Serde".to_string(),
                "SQLx".to_string(),
                "Redis".to_string(),
                "Tracing".to_string(),
            ],
            alternatives: vec![
                "Actix-web".to_string(),
                "Rocket".to_string(),
                "Warp".to_string(),
                "Hyper".to_string(),
            ],
            learning_resources: vec![
                "Axum Documentation".to_string(),
                "Rust Web Programming".to_string(),
                "Axum Examples".to_string(),
                "Rust Async Book".to_string(),
            ],
        });
        
        // Spring Boot expertise
        frameworks.insert("spring_boot".to_string(), FrameworkExpertise {
            name: "Spring Boot".to_string(),
            category: FrameworkCategory::WebFramework,
            language: "java".to_string(),
            version: "3.0+".to_string(),
            expertise_level: ExpertiseLevel::Expert,
            description: "Java framework for building enterprise applications".to_string(),
            use_cases: vec![
                "Enterprise applications".to_string(),
                "Microservices".to_string(),
                "REST APIs".to_string(),
                "Batch processing".to_string(),
            ],
            key_features: vec![
                "Auto-configuration".to_string(),
                "Embedded servers".to_string(),
                "Production-ready features".to_string(),
                "Spring ecosystem".to_string(),
                "Java 17+ support".to_string(),
            ],
            patterns: vec![
                FrameworkPattern {
                    name: "REST Controller".to_string(),
                    description: "Spring Boot REST controller".to_string(),
                    code: r#"
@RestController
@RequestMapping("/api/users")
public class UserController {
    
    @Autowired
    private UserService userService;
    
    @GetMapping
    public ResponseEntity<List<User>> getAllUsers() {
        List<User> users = userService.findAll();
        return ResponseEntity.ok(users);
    }
    
    @GetMapping("/{id}")
    public ResponseEntity<User> getUserById(@PathVariable Long id) {
        return userService.findById(id)
            .map(user -> ResponseEntity.ok(user))
            .orElse(ResponseEntity.notFound().build());
    }
    
    @PostMapping
    public ResponseEntity<User> createUser(@RequestBody @Valid User user) {
        User savedUser = userService.save(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(savedUser);
    }
    
    @PutMapping("/{id}")
    public ResponseEntity<User> updateUser(@PathVariable Long id, @RequestBody @Valid User user) {
        return userService.update(id, user)
            .map(updatedUser -> ResponseEntity.ok(updatedUser))
            .orElse(ResponseEntity.notFound().build());
    }
    
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id) {
        if (userService.delete(id)) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.notFound().build();
    }
}
"#.to_string(),
                    when_to_use: "REST API endpoints".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "Service Layer".to_string(),
                    description: "Business logic layer".to_string(),
                    code: r#"
@Service
public class UserService {
    
    @Autowired
    private UserRepository userRepository;
    
    public List<User> findAll() {
        return userRepository.findAll();
    }
    
    public Optional<User> findById(Long id) {
        return userRepository.findById(id);
    }
    
    public User save(User user) {
        return userRepository.save(user);
    }
    
    public Optional<User> update(Long id, User user) {
        return userRepository.findById(id).map(existingUser -> {
            existingUser.setName(user.getName());
            existingUser.setEmail(user.getEmail());
            return userRepository.save(existingUser);
        });
    }
    
    public boolean delete(Long id) {
        if (userRepository.existsById(id)) {
            userRepository.deleteById(id);
            return true;
        }
        return false;
    }
}
"#.to_string(),
                    when_to_use: "Business logic separation".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
                FrameworkPattern {
                    name: "Dependency Injection".to_string(),
                    description: "Spring dependency injection".to_string(),
                    code: r#"
@Service
public class EmailService {
    
    @Autowired
    private JavaMailSender mailSender;
    
    public void sendEmail(String to, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setTo(to);
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
    }
}

@Component
public class UserRegistrationService {
    
    @Autowired
    private UserRepository userRepository;
    
    @Autowired
    private EmailService emailService;
    
    public User registerUser(UserRegistrationDto dto) {
        User user = new User();
        user.setName(dto.getName());
        user.setEmail(dto.getEmail());
        user.setPassword(passwordEncoder.encode(dto.getPassword()));
        
        User savedUser = userRepository.save(user);
        
        // Send welcome email
        emailService.sendEmail(
            savedUser.getEmail(),
            "Welcome!",
            "Welcome to our platform, " + savedUser.getName()
        );
        
        return savedUser;
    }
}
"#.to_string(),
                    when_to_use: "Loose coupling and testability".to_string(),
                    complexity: ExpertiseLevel::Intermediate,
                },
            ],
            best_practices: vec![
                "Use Spring Boot 3.x with Java 17+".to_string(),
                "Use dependency injection".to_string(),
                "Use @RestController for REST APIs".to_string(),
                "Use @Service for business logic".to_string(),
                "Use @Repository for data access".to_string(),
                "Use @Configuration for beans".to_string(),
                "Use @Transactional for database operations".to_string(),
                "Use validation annotations".to_string(),
                "Use exception handling with @ControllerAdvice".to_string(),
            ],
            anti_patterns: vec![
                "Using field injection".to_string(),
                "Not handling exceptions".to_string(),
                "Business logic in controllers".to_string(),
                "Not using transactions".to_string(),
                "Not validating inputs".to_string(),
            ],
            common_mistakes: vec![
                "Not understanding Spring lifecycle".to_string(),
                "Not using dependency injection properly".to_string(),
                "Not handling transactions".to_string(),
                "Not validating inputs".to_string(),
                "Not handling exceptions".to_string(),
            ],
            performance_tips: vec![
                "Use connection pooling".to_string(),
                "Use caching".to_string(),
                "Use lazy loading".to_string(),
                "Use pagination for large datasets".to_string(),
                "Use async processing for long operations".to_string(),
                "Monitor performance metrics".to_string(),
            ],
            security_considerations: vec![
                "Use Spring Security".to_string(),
                "Validate all inputs".to_string(),
                "Use HTTPS in production".to_string(),
                "Implement proper authentication".to_string(),
                "Use CSRF protection".to_string(),
                "Sanitize user inputs".to_string(),
            ],
            ecosystem: vec![
                "Spring Data JPA".to_string(),
                "Spring Security".to_string(),
                "Spring Cloud".to_string(),
                "Spring Batch".to_string(),
                "Spring Integration".to_string(),
                "Spring Boot Actuator".to_string(),
            ],
            alternatives: vec![
                "Quarkus".to_string(),
                "Micronaut".to_string(),
                "Helidon".to_string(),
                "Vert.x".to_string(),
            ],
            learning_resources: vec![
                "Spring Boot Documentation".to_string(),
                "Spring Guides".to_string(),
                "Baeldung Spring Tutorials".to_string(),
                "Spring Boot Best Practices".to_string(),
            ],
        });
        
        // Build language and category indexes
        for (name, expertise) in &frameworks {
            by_language
                .entry(expertise.language.clone())
                .or_insert_with(Vec::new)
                .push(name.clone());
            
            let category_key = format!("{:?}", expertise.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(name.clone());
        }
        
        Self { frameworks, by_language, by_category }
    }
    
    pub fn get_framework(&self, name: &str) -> Option<&FrameworkExpertise> {
        self.frameworks.get(name)
    }
    
    pub fn get_frameworks_by_language(&self, language: &str) -> Vec<&FrameworkExpertise> {
        self.by_language
            .get(language)
            .map(|names| names.iter().filter_map(|n| self.frameworks.get(n)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_frameworks_by_category(&self, category: &str) -> Vec<&FrameworkExpertise> {
        self.by_category
            .get(category)
            .map(|names| names.iter().filter_map(|n| self.frameworks.get(n)).collect())
            .unwrap_or_default()
    }
    
    pub fn list_frameworks(&self) -> Vec<String> {
        self.frameworks.keys().cloned().collect()
    }
    
    pub fn list_languages(&self) -> Vec<String> {
        self.by_language.keys().cloned().collect()
    }
    
    pub fn get_patterns_for_framework(&self, name: &str) -> Vec<&FrameworkPattern> {
        self.frameworks
            .get(name)
            .map(|f| f.patterns.iter().collect())
            .unwrap_or_default()
    }
    
    pub fn search_frameworks(&self, query: &str) -> Vec<&FrameworkExpertise> {
        let query_lower = query.to_lowercase();
        self.frameworks
            .values()
            .filter(|f| {
                f.name.to_lowercase().contains(&query_lower)
                    || f.description.to_lowercase().contains(&query_lower)
                    || f.use_cases.iter().any(|uc| uc.to_lowercase().contains(&query_lower))
            })
            .collect()
    }
}

impl Default for FrameworkExpertiseRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_framework_registry() {
        let registry = FrameworkExpertiseRegistry::new();
        let frameworks = registry.list_frameworks();
        assert!(frameworks.contains(&"react".to_string()));
        assert!(frameworks.contains(&"nextjs".to_string()));
        assert!(frameworks.contains(&"fastapi".to_string()));
    }

    #[test]
    fn test_get_framework_by_language() {
        let registry = FrameworkExpertiseRegistry::new();
        let ts_frameworks = registry.get_frameworks_by_language("typescript");
        assert!(!ts_frameworks.is_empty());
    }

    #[test]
    fn test_search_frameworks() {
        let registry = FrameworkExpertiseRegistry::new();
        let results = registry.search_frameworks("react");
        assert!(!results.is_empty());
    }
}

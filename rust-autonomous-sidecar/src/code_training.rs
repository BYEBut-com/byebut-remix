//! Code Training Module
//! 
//! Comprehensive training data and best practices for multi-language code generation.
//! This module provides agents with the knowledge needed to write professional code
//! in any supported programming language.

use crate::language_templates::{NaturalLanguage, ProgrammingLanguage};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Code style guide for a specific language
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeStyleGuide {
    pub language: ProgrammingLanguage,
    pub naming_conventions: NamingConventions,
    pub formatting_rules: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub common_libraries: Vec<String>,
    pub testing_framework: String,
    pub documentation_style: String,
}

/// Naming conventions for a language
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NamingConventions {
    pub variables: String,
    pub constants: String,
    pub functions: String,
    pub classes: String,
    pub interfaces: String,
    pub files: String,
    pub packages: String,
}

/// Language-specific training data
#[derive(Debug, Clone)]
pub struct LanguageTraining {
    pub language: ProgrammingLanguage,
    pub style_guide: CodeStyleGuide,
    pub common_patterns: Vec<CodePattern>,
    pub framework_guides: Vec<FrameworkGuide>,
}

/// Common code pattern for a language
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub name: String,
    pub description: String,
    pub example: String,
    pub when_to_use: String,
}

/// Framework-specific guide
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameworkGuide {
    pub framework: String,
    pub version: String,
    pub patterns: Vec<CodePattern>,
    pub gotchas: Vec<String>,
}

/// Natural language translation support
#[derive(Debug, Clone)]
pub struct NaturalLanguageSupport {
    pub language: NaturalLanguage,
    pub comment_style: String,
    pub documentation_style: String,
    pub common_phrases: HashMap<String, String>,
}

/// Training registry for all languages
#[derive(Clone)]
pub struct CodeTrainingRegistry {
    language_training: HashMap<ProgrammingLanguage, LanguageTraining>,
    natural_language_support: HashMap<NaturalLanguage, NaturalLanguageSupport>,
}

impl CodeTrainingRegistry {
    pub fn new() -> Self {
        let mut language_training = HashMap::new();
        let mut natural_language_support = HashMap::new();

        // TypeScript/JavaScript training
        language_training.insert(
            ProgrammingLanguage::TypeScript,
            LanguageTraining {
                language: ProgrammingLanguage::TypeScript,
                style_guide: CodeStyleGuide {
                    language: ProgrammingLanguage::TypeScript,
                    naming_conventions: NamingConventions {
                        variables: "camelCase".to_string(),
                        constants: "UPPER_SNAKE_CASE".to_string(),
                        functions: "camelCase".to_string(),
                        classes: "PascalCase".to_string(),
                        interfaces: "PascalCase".to_string(),
                        files: "kebab-case.ts/tsx".to_string(),
                        packages: "@scope/package-name".to_string(),
                    },
                    formatting_rules: vec![
                        "Use 2 spaces for indentation".to_string(),
                        "Use single quotes for strings".to_string(),
                        "Use semicolons".to_string(),
                        "Max line length: 100 characters".to_string(),
                        "Use trailing commas in multiline".to_string(),
                    ],
                    best_practices: vec![
                        "Use strict TypeScript mode".to_string(),
                        "Prefer const over let".to_string(),
                        "Use async/await over promises".to_string(),
                        "Use functional components in React".to_string(),
                        "Use custom hooks for reusable logic".to_string(),
                        "Use Zod for runtime validation".to_string(),
                        "Use proper error handling with try/catch".to_string(),
                    ],
                    anti_patterns: vec![
                        "Avoid any type".to_string(),
                        "Avoid console.log in production".to_string(),
                        "Avoid mutating props".to_string(),
                        "Avoid inline styles in React".to_string(),
                        "Avoid useEffect for data fetching (use SWR/React Query)".to_string(),
                    ],
                    common_libraries: vec![
                        "React".to_string(),
                        "Next.js".to_string(),
                        "Zod".to_string(),
                        "SWR".to_string(),
                        "Tailwind CSS".to_string(),
                        "Framer Motion".to_string(),
                        "Lucide React".to_string(),
                    ],
                    testing_framework: "Vitest + Testing Library".to_string(),
                    documentation_style: "JSDoc/TSDoc".to_string(),
                },
                common_patterns: vec![
                    CodePattern {
                        name: "API Route Handler".to_string(),
                        description: "Next.js API route with error handling".to_string(),
                        example: r#"import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const data = await fetchData();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}"#.to_string(),
                        when_to_use: "Creating API endpoints in Next.js".to_string(),
                    },
                    CodePattern {
                        name: "Custom Hook".to_string(),
                        description: "Reusable React hook with loading/error states".to_string(),
                        example: r#"import { useState, useEffect, useCallback } from 'react';

export function useData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(url);
      const json = await res.json();
      setData(json.data);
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
}"#.to_string(),
                        when_to_use: "Reusable data fetching logic".to_string(),
                    },
                    CodePattern {
                        name: "Server Component".to_string(),
                        description: "Next.js server component with async data".to_string(),
                        example: r#"import { Suspense } from 'react';

async function DataComponent() {
  const data = await fetch('https://api.example.com/data');
  const json = await data.json();
  return <div>{json.title}</div>;
}

export default function Page() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <DataComponent />
    </Suspense>
  );
}"#.to_string(),
                        when_to_use: "Server-side rendering with data fetching".to_string(),
                    },
                ],
                framework_guides: vec![
                    FrameworkGuide {
                        framework: "Next.js".to_string(),
                        version: "14+".to_string(),
                        patterns: vec![
                            CodePattern {
                                name: "App Router".to_string(),
                                description: "File-based routing with app directory".to_string(),
                                example: "// app/dashboard/page.tsx\nexport default function Dashboard() {\n  return <div>Dashboard</div>;\n}".to_string(),
                                when_to_use: "Next.js 13+ projects".to_string(),
                            },
                            CodePattern {
                                name: "Server Actions".to_string(),
                                description: "Mutations without API routes".to_string(),
                                example: "'use server';\nexport async function createPost(formData: FormData) {\n  // mutation logic\n}".to_string(),
                                when_to_use: "Form submissions and mutations".to_string(),
                            },
                        ],
                        gotchas: vec![
                            "Server components cannot use hooks".to_string(),
                            "Client components need 'use client' directive".to_string(),
                            "API routes are serverless functions".to_string(),
                        ],
                    },
                    FrameworkGuide {
                        framework: "React".to_string(),
                        version: "18+".to_string(),
                        patterns: vec![
                            CodePattern {
                                name: "Context Provider".to_string(),
                                description: "Global state with Context API".to_string(),
                                example: "const ThemeContext = createContext<Theme>('light');\nexport function ThemeProvider({ children }) {\n  const [theme, setTheme] = useState('light');\n  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;\n}".to_string(),
                                when_to_use: "Global state management".to_string(),
                            },
                        ],
                        gotchas: vec![
                            "useEffect dependencies must be complete".to_string(),
                            "Keys should be stable and unique".to_string(),
                            "Avoid inline function definitions in JSX".to_string(),
                        ],
                    },
                ],
            },
        );

        // Python training
        language_training.insert(
            ProgrammingLanguage::Python,
            LanguageTraining {
                language: ProgrammingLanguage::Python,
                style_guide: CodeStyleGuide {
                    language: ProgrammingLanguage::Python,
                    naming_conventions: NamingConventions {
                        variables: "snake_case".to_string(),
                        constants: "UPPER_SNAKE_CASE".to_string(),
                        functions: "snake_case".to_string(),
                        classes: "PascalCase".to_string(),
                        interfaces: "PascalCase (Protocol)".to_string(),
                        files: "snake_case.py".to_string(),
                        packages: "snake_case".to_string(),
                    },
                    formatting_rules: vec![
                        "Use 4 spaces for indentation".to_string(),
                        "Use double quotes for strings".to_string(),
                        "Max line length: 88 characters (Black)".to_string(),
                        "Two blank lines between top-level definitions".to_string(),
                        "One blank line between methods".to_string(),
                    ],
                    best_practices: vec![
                        "Use type hints".to_string(),
                        "Use dataclasses for data structures".to_string(),
                        "Use context managers (with statement)".to_string(),
                        "Use list comprehensions for simple transformations".to_string(),
                        "Use f-strings for string formatting".to_string(),
                        "Use virtual environments".to_string(),
                        "Follow PEP 8".to_string(),
                    ],
                    anti_patterns: vec![
                        "Avoid mutable default arguments".to_string(),
                        "Avoid bare except clauses".to_string(),
                        "Avoid global variables".to_string(),
                        "Avoid importing *".to_string(),
                        "Avoid deep nesting".to_string(),
                    ],
                    common_libraries: vec![
                        "FastAPI".to_string(),
                        "Pydantic".to_string(),
                        "SQLAlchemy".to_string(),
                        "Pandas".to_string(),
                        "NumPy".to_string(),
                        "Requests".to_string(),
                        "pytest".to_string(),
                    ],
                    testing_framework: "pytest".to_string(),
                    documentation_style: "Google/NumPy style docstrings".to_string(),
                },
                common_patterns: vec![
                    CodePattern {
                        name: "FastAPI Route".to_string(),
                        description: "FastAPI endpoint with Pydantic validation".to_string(),
                        example: r#"from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

class ItemCreate(BaseModel):
    name: str
    price: float

@router.post("/items")
async def create_item(item: ItemCreate):
    try:
        # Create item logic
        return {"success": True, "data": item}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))"#.to_string(),
                        when_to_use: "Creating API endpoints in FastAPI".to_string(),
                    },
                    CodePattern {
                        name: "Async Context Manager".to_string(),
                        description: "Resource management with async with".to_string(),
                        example: r#"async with database.connect() as conn:
    result = await conn.execute(query)
    return result"#.to_string(),
                        when_to_use: "Managing async resources".to_string(),
                    },
                ],
                framework_guides: vec![
                    FrameworkGuide {
                        framework: "FastAPI".to_string(),
                        version: "0.100+".to_string(),
                        patterns: vec![
                            CodePattern {
                                name: "Dependency Injection".to_string(),
                                description: "FastAPI dependency injection".to_string(),
                                example: "async def get_db():\n    db = SessionLocal()\n    try:\n        yield db\n    finally:\n        db.close()\n\n@router.get('/items')\nasync def read_items(db: Session = Depends(get_db)):\n    return db.query(Item).all()".to_string(),
                                when_to_use: "Database sessions and dependencies".to_string(),
                            },
                        ],
                        gotchas: vec![
                            "Use async def for async endpoints".to_string(),
                            "Pydantic models for request/response validation".to_string(),
                            "HTTPException for error handling".to_string(),
                        ],
                    },
                ],
            },
        );

        // Rust training
        language_training.insert(
            ProgrammingLanguage::Rust,
            LanguageTraining {
                language: ProgrammingLanguage::Rust,
                style_guide: CodeStyleGuide {
                    language: ProgrammingLanguage::Rust,
                    naming_conventions: NamingConventions {
                        variables: "snake_case".to_string(),
                        constants: "SCREAMING_SNAKE_CASE".to_string(),
                        functions: "snake_case".to_string(),
                        classes: "PascalCase (structs/enums)".to_string(),
                        interfaces: "PascalCase (traits)".to_string(),
                        files: "snake_case.rs".to_string(),
                        packages: "snake_case".to_string(),
                    },
                    formatting_rules: vec![
                        "Use rustfmt for formatting".to_string(),
                        "Use 4 spaces for indentation".to_string(),
                        "Max line length: 100 characters".to_string(),
                        "Use trailing commas in multiline".to_string(),
                    ],
                    best_practices: vec![
                        "Use ownership and borrowing correctly".to_string(),
                        "Use Result<T, E> for error handling".to_string(),
                        "Use Option<T> for nullable values".to_string(),
                        "Use iterators instead of loops when possible".to_string(),
                        "Use derive macros for common traits".to_string(),
                        "Use cargo clippy for linting".to_string(),
                        "Use cargo fmt for formatting".to_string(),
                    ],
                    anti_patterns: vec![
                        "Avoid unwrap() in production code".to_string(),
                        "Avoid clone() when borrowing is possible".to_string(),
                        "Avoid String when &str is sufficient".to_string(),
                        "Avoid Vec when slices are sufficient".to_string(),
                        "Avoid Box<dyn Trait> when generics work".to_string(),
                    ],
                    common_libraries: vec![
                        "serde".to_string(),
                        "tokio".to_string(),
                        "axum".to_string(),
                        "actix-web".to_string(),
                        "tracing".to_string(),
                        "anyhow".to_string(),
                        "thiserror".to_string(),
                    ],
                    testing_framework: "cargo test".to_string(),
                    documentation_style: "/// doc comments".to_string(),
                },
                common_patterns: vec![
                    CodePattern {
                        name: "Async Handler".to_string(),
                        description: "Axum async route handler".to_string(),
                        example: r#"use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct Response {
    success: bool,
    data: Vec<String>,
}

async fn handler() -> Json<Response> {
    Json(Response {
        success: true,
        data: vec![],
    })
}

pub fn router() -> Router {
    Router::new().route("/", get(handler))
}"#.to_string(),
                        when_to_use: "Creating API endpoints in Axum".to_string(),
                    },
                    CodePattern {
                        name: "Error Handling".to_string(),
                        description: "Proper error handling with Result".to_string(),
                        example: r#"use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("Not found: {0}")]
    NotFound(String),
}

async fn fallible_function() -> Result<Data, AppError> {
    let data = fetch_data().await?;
    Ok(data)
}"#.to_string(),
                        when_to_use: "Error handling in Rust".to_string(),
                    },
                ],
                framework_guides: vec![
                    FrameworkGuide {
                        framework: "Axum".to_string(),
                        version: "0.7+".to_string(),
                        patterns: vec![
                            CodePattern {
                                name: "Router Composition".to_string(),
                                description: "Composing routers with nested routes".to_string(),
                                example: "let app = Router::new()\n    .nest(\"/api\", api_router)\n    .nest(\"/admin\", admin_router);".to_string(),
                                when_to_use: "Organizing routes in Axum".to_string(),
                            },
                        ],
                        gotchas: vec![
                            "Use extractors for request data".to_string(),
                            "Use middleware for cross-cutting concerns".to_string(),
                            "Use State for shared application state".to_string(),
                        ],
                    },
                ],
            },
        );

        // Natural language support
        natural_language_support.insert(
            NaturalLanguage::Spanish,
            NaturalLanguageSupport {
                language: NaturalLanguage::Spanish,
                comment_style: "// Comentario".to_string(),
                documentation_style: "/// Documentación".to_string(),
                common_phrases: HashMap::from([
                    ("TODO".to_string(), "TODO: Implementar".to_string()),
                    ("FIXME".to_string(), "FIXME: Corregir".to_string()),
                    ("NOTE".to_string(), "NOTA:".to_string()),
                    ("WARNING".to_string(), "ADVERTENCIA:".to_string()),
                ]),
            },
        );

        natural_language_support.insert(
            NaturalLanguage::English,
            NaturalLanguageSupport {
                language: NaturalLanguage::English,
                comment_style: "// Comment".to_string(),
                documentation_style: "/// Documentation".to_string(),
                common_phrases: HashMap::from([
                    ("TODO".to_string(), "TODO: Implement".to_string()),
                    ("FIXME".to_string(), "FIXME: Fix".to_string()),
                    ("NOTE".to_string(), "NOTE:".to_string()),
                    ("WARNING".to_string(), "WARNING:".to_string()),
                ]),
            },
        );

        natural_language_support.insert(
            NaturalLanguage::Japanese,
            NaturalLanguageSupport {
                language: NaturalLanguage::Japanese,
                comment_style: "// コメント".to_string(),
                documentation_style: "/// ドキュメント".to_string(),
                common_phrases: HashMap::from([
                    ("TODO".to_string(), "TODO: ".to_string()),
                    ("FIXME".to_string(), "FIXME: ".to_string()),
                    ("NOTE".to_string(), ":".to_string()),
                    ("WARNING".to_string(), ":".to_string()),
                ]),
            },
        );

        natural_language_support.insert(
            NaturalLanguage::Chinese,
            NaturalLanguageSupport {
                language: NaturalLanguage::Chinese,
                comment_style: "// ".to_string(),
                documentation_style: "/// ".to_string(),
                common_phrases: HashMap::from([
                    ("TODO".to_string(), "TODO: ".to_string()),
                    ("FIXME".to_string(), "FIXME: ".to_string()),
                    ("NOTE".to_string(), ":".to_string()),
                    ("WARNING".to_string(), ":".to_string()),
                ]),
            },
        );

        Self {
            language_training,
            natural_language_support,
        }
    }

    pub fn get_language_training(&self, language: &ProgrammingLanguage) -> Option<&LanguageTraining> {
        self.language_training.get(language)
    }

    pub fn get_natural_language_support(&self, language: &NaturalLanguage) -> Option<&NaturalLanguageSupport> {
        self.natural_language_support.get(language)
    }

    pub fn get_style_guide(&self, language: &ProgrammingLanguage) -> Option<&CodeStyleGuide> {
        self.language_training.get(language).map(|t| &t.style_guide)
    }

    pub fn get_common_patterns(&self, language: &ProgrammingLanguage) -> Vec<&CodePattern> {
        self.language_training
            .get(language)
            .map(|t| t.common_patterns.iter().collect())
            .unwrap_or_default()
    }

    pub fn list_supported_languages(&self) -> Vec<ProgrammingLanguage> {
        self.language_training.keys().cloned().collect()
    }

    pub fn list_natural_languages(&self) -> Vec<NaturalLanguage> {
        self.natural_language_support.keys().cloned().collect()
    }
}

impl Default for CodeTrainingRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_training_registry() {
        let registry = CodeTrainingRegistry::new();
        
        let ts_training = registry.get_language_training(&ProgrammingLanguage::TypeScript);
        assert!(ts_training.is_some());
        assert_eq!(ts_training.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").style_guide.naming_conventions.variables, "camelCase");
        
        let es_support = registry.get_natural_language_support(&NaturalLanguage::Spanish);
        assert!(es_support.is_some());
    }

    #[test]
    fn test_common_patterns() {
        let registry = CodeTrainingRegistry::new();
        let patterns = registry.get_common_patterns(&ProgrammingLanguage::TypeScript);
        assert!(!patterns.is_empty());
    }
}

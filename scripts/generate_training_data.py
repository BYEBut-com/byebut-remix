#!/usr/bin/env python3
"""
Training Data Generator for ByeBut Agents
Generates comprehensive training data for multi-language code generation.
"""

import json
import os
from datetime import datetime
from pathlib import Path

class TrainingDataGenerator:
    def __init__(self, output_dir: str = "docs/training_data"):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
    def generate_language_templates(self):
        """Generate templates for all programming languages"""
        languages = {
            "typescript": {
                "extensions": [".ts", ".tsx"],
                "frameworks": ["React", "Next.js", "Vue", "Angular"],
                "patterns": [
                    "component", "hook", "context", "api_route", "server_action",
                    "middleware", "layout", "page", "loading", "error"
                ],
                "best_practices": [
                    "Use strict mode", "Prefer const", "Use async/await",
                    "Use functional components", "Use custom hooks",
                    "Use TypeScript types", "Use Zod for validation"
                ]
            },
            "python": {
                "extensions": [".py", ".pyi"],
                "frameworks": ["Django", "Flask", "FastAPI", "Tornado"],
                "patterns": [
                    "class", "function", "decorator", "context_manager",
                    "generator", "async_function", "dataclass", "protocol"
                ],
                "best_practices": [
                    "Use type hints", "Use dataclasses", "Use context managers",
                    "Use f-strings", "Follow PEP 8", "Use virtual environments"
                ]
            },
            "rust": {
                "extensions": [".rs"],
                "frameworks": ["Axum", "Actix", "Rocket", "Warp"],
                "patterns": [
                    "struct", "enum", "trait", "impl", "async_fn",
                    "error_handling", "iterator", "closure", "macro"
                ],
                "best_practices": [
                    "Use ownership correctly", "Use Result<T, E>",
                    "Use Option<T>", "Use iterators", "Use derive macros"
                ]
            },
            "go": {
                "extensions": [".go"],
                "frameworks": ["Gin", "Echo", "Fiber", "Chi"],
                "patterns": [
                    "function", "method", "interface", "struct",
                    "goroutine", "channel", "select", "defer"
                ],
                "best_practices": [
                    "Use gofmt", "Use goroutines", "Use channels",
                    "Use interfaces", "Handle errors properly"
                ]
            },
            "java": {
                "extensions": [".java"],
                "frameworks": ["Spring Boot", "Quarkus", "Micronaut"],
                "patterns": [
                    "class", "interface", "enum", "annotation",
                    "generic", "lambda", "stream", "optional"
                ],
                "best_practices": [
                    "Use Java 17+ features", "Use records", "Use sealed classes",
                    "Use pattern matching", "Use Optional"
                ]
            },
            "cpp": {
                "extensions": [".cpp", ".cc", ".cxx", ".hpp"],
                "frameworks": ["Qt", "Boost", "STL"],
                "patterns": [
                    "class", "template", "namespace", "lambda",
                    "smart_pointer", "iterator", "algorithm"
                ],
                "best_practices": [
                    "Use smart pointers", "Use RAII", "Use STL",
                    "Use modern C++", "Avoid raw pointers"
                ]
            },
            "csharp": {
                "extensions": [".cs"],
                "frameworks": ["ASP.NET Core", "Entity Framework", "Xamarin"],
                "patterns": [
                    "class", "interface", "struct", "enum",
                    "delegate", "event", "lambda", "async_await"
                ],
                "best_practices": [
                    "Use C# 12 features", "Use records", "Use pattern matching",
                    "Use nullable reference types", "Use async/await"
                ]
            },
            "php": {
                "extensions": [".php"],
                "frameworks": ["Laravel", "Symfony", "WordPress"],
                "patterns": [
                    "class", "function", "trait", "interface",
                    "namespace", "autoload", "mvc"
                ],
                "best_practices": [
                    "Use PHP 8.2+", "Use type declarations", "Use enums",
                    "Use PSR standards", "Use Laravel best practices"
                ]
            },
            "ruby": {
                "extensions": [".rb"],
                "frameworks": ["Rails", "Sinatra"],
                "patterns": [
                    "class", "module", "method", "block",
                    "proc", "lambda", "metaprogramming"
                ],
                "best_practices": [
                    "Use Ruby 3.2+", "Use blocks", "Use gems",
                    "Follow Ruby style guide", "Use Rails conventions"
                ]
            },
            "swift": {
                "extensions": [".swift"],
                "frameworks": ["SwiftUI", "UIKit", "Combine"],
                "patterns": [
                    "struct", "class", "enum", "protocol",
                    "extension", "async_await", "actor"
                ],
                "best_practices": [
                    "Use Swift 5.9+", "Use async/await", "Use actors",
                    "Use property wrappers", "Follow Swift style guide"
                ]
            },
            "kotlin": {
                "extensions": [".kt", ".kts"],
                "frameworks": ["Spring", "Ktor", "Android"],
                "patterns": [
                    "class", "object", "interface", "enum",
                    "sealed_class", "extension_function", "coroutine"
                ],
                "best_practices": [
                    "Use Kotlin 1.9+", "Use coroutines", "Use sealed classes",
                    "Use extension functions", "Follow Kotlin style guide"
                ]
            },
            "scala": {
                "extensions": [".scala", ".sc"],
                "frameworks": ["Play", "Akka", "Lagom"],
                "patterns": [
                    "class", "object", "trait", "case_class",
                    "implicit", "type_class", "functional"
                ],
                "best_practices": [
                    "Use Scala 3", "Use implicits", "Use type classes",
                    "Use functional programming", "Follow Scala style guide"
                ]
            },
            "haskell": {
                "extensions": [".hs", ".lhs"],
                "frameworks": ["Yesod", "Servant", "Scotty"],
                "patterns": [
                    "function", "type", "data", "class",
                    "instance", "monad", "functor", "applicative"
                ],
                "best_practices": [
                    "Use Haskell 2010", "Use monads", "Use typeclasses",
                    "Use lazy evaluation", "Follow Haskell style guide"
                ]
            },
            "elixir": {
                "extensions": [".ex", ".exs"],
                "frameworks": ["Phoenix", "Nerves"],
                "patterns": [
                    "module", "function", "macro", "protocol",
                    "supervisor", "agent", "gen_server"
                ],
                "best_practices": [
                    "Use Elixir 1.15+", "Use pattern matching", "Use pipes",
                    "Use supervision trees", "Follow Elixir style guide"
                ]
            },
            "dart": {
                "extensions": [".dart"],
                "frameworks": ["Flutter", "AngularDart"],
                "patterns": [
                    "class", "mixin", "extension", "enum",
                    "async_await", "stream", "future"
                ],
                "best_practices": [
                    "Use Dart 3.0+", "Use null safety", "Use async/await",
                    "Use mixins", "Follow Dart style guide"
                ]
            },
            "lua": {
                "extensions": [".lua"],
                "frameworks": ["Love2D", "Redis", "Nginx"],
                "patterns": [
                    "function", "table", "metatable", "coroutine",
                    "module", "require", "closure"
                ],
                "best_practices": [
                    "Use Lua 5.4", "Use tables", "Use metatables",
                    "Use coroutines", "Follow Lua style guide"
                ]
            },
            "perl": {
                "extensions": [".pl", ".pm"],
                "frameworks": ["CGI", "Mojolicious"],
                "patterns": [
                    "sub", "package", "use", "require",
                    "regex", "hash", "array", "reference"
                ],
                "best_practices": [
                    "Use Perl 5.36+", "Use strict", "Use warnings",
                    "Use regex", "Follow Perl style guide"
                ]
            },
            "r": {
                "extensions": [".r", ".R"],
                "frameworks": ["Shiny", "plumber", "tidyverse"],
                "patterns": [
                    "function", "vector", "dataframe", "list",
                    "factor", "apply", "lapply", "sapply"
                ],
                "best_practices": [
                    "Use R 4.3+", "Use tidyverse", "Use data.table",
                    "Use ggplot2", "Follow R style guide"
                ]
            },
            "julia": {
                "extensions": [".jl"],
                "frameworks": ["DataFrames", "Plots", "Flux"],
                "patterns": [
                    "function", "type", "struct", "module",
                    "macro", "multiple_dispatch", "comprehension"
                ],
                "best_practices": [
                    "Use Julia 1.9+", "Use multiple dispatch", "Use metaprogramming",
                    "Use DataFrames", "Follow Julia style guide"
                ]
            }
        }
        
        # Save language templates
        output_file = self.output_dir / "language_templates.json"
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(languages, f, indent=2, ensure_ascii=False)
        print(f"Generated language templates: {output_file}")
        
        return languages
    
    def generate_natural_language_data(self):
        """Generate data for natural languages"""
        languages = {
            "english": {
                "code": "en",
                "name": "English",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implement",
                    "FIXME": "FIXME: Fix",
                    "NOTE": "NOTE:",
                    "WARNING": "WARNING:"
                }
            },
            "spanish": {
                "code": "es",
                "name": "Spanish",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implementar",
                    "FIXME": "FIXME: Corregir",
                    "NOTE": "NOTA:",
                    "WARNING": "ADVERTENCIA:"
                }
            },
            "french": {
                "code": "fr",
                "name": "French",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implémenter",
                    "FIXME": "FIXME: Corriger",
                    "NOTE": "NOTE:",
                    "WARNING": "ATTENTION:"
                }
            },
            "german": {
                "code": "de",
                "name": "German",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implementieren",
                    "FIXME": "FIXME: Beheben",
                    "NOTE": "HINWEIS:",
                    "WARNING": "WARNUNG:"
                }
            },
            "italian": {
                "code": "it",
                "name": "Italian",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implementare",
                    "FIXME": "FIXME: Correggere",
                    "NOTE": "NOTA:",
                    "WARNING": "ATTENZIONE:"
                }
            },
            "portuguese": {
                "code": "pt",
                "name": "Portuguese",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Implementar",
                    "FIXME": "FIXME: Corrigir",
                    "NOTE": "NOTA:",
                    "WARNING": "AVISO:"
                }
            },
            "russian": {
                "code": "ru",
                "name": "Russian",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: Реализовать",
                    "FIXME": "FIXME: Исправить",
                    "NOTE": "ПРИМЕЧАНИЕ:",
                    "WARNING": "ПРЕДУПРЕЖДЕНИЕ:"
                }
            },
            "chinese": {
                "code": "zh",
                "name": "Chinese",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: ",
                    "FIXME": "FIXME: ",
                    "NOTE": ":",
                    "WARNING": ":"
                }
            },
            "japanese": {
                "code": "ja",
                "name": "Japanese",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: ",
                    "FIXME": "FIXME: ",
                    "NOTE": ":",
                    "WARNING": ":"
                }
            },
            "korean": {
                "code": "ko",
                "name": "Korean",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: ",
                    "FIXME": "FIXME: ",
                    "NOTE": ":",
                    "WARNING": ":"
                }
            },
            "arabic": {
                "code": "ar",
                "name": "Arabic",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: ",
                    "FIXME": "FIXME: ",
                    "NOTE": ":",
                    "WARNING": ":"
                }
            },
            "hindi": {
                "code": "hi",
                "name": "Hindi",
                "comment_style": "//",
                "doc_style": "///",
                "phrases": {
                    "TODO": "TODO: ",
                    "FIXME": "FIXME: ",
                    "NOTE": ":",
                    "WARNING": ":"
                }
            }
        }
        
        # Save natural language data
        output_file = self.output_dir / "natural_languages.json"
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(languages, f, indent=2, ensure_ascii=False)
        print(f"Generated natural language data: {output_file}")
        
        return languages
    
    def generate_code_patterns(self):
        """Generate common code patterns for each language"""
        patterns = {
            "api_endpoint": {
                "typescript": """
import { NextResponse } from 'next/server';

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
}
""",
                "python": """
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

@router.get("/")
async def get_items():
    try:
        data = await fetch_data()
        return {"success": True, "data": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
""",
                "rust": """
use axum::{routing::get, Router, Json};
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
}
""",
                "go": """
package main

import (
    "encoding/json"
    "net/http"
)

func handler(w http.ResponseWriter, r *http.Request) {
    response := map[string]interface{}{
        "success": true,
        "data": []string{},
    }
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(response)
}

func main() {
    http.HandleFunc("/", handler)
    http.ListenAndServe(":8080", nil)
}
"""
            },
            "custom_hook": {
                "typescript": """
import { useState, useEffect, useCallback } from 'react';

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
}
""",
                "python": """
from typing import Optional, TypeVar, Generic
from dataclasses import dataclass

T = TypeVar('T')

@dataclass
class DataState(Generic[T]):
    data: Optional[T]
    loading: bool
    error: Optional[str]

def use_data(url: str) -> DataState:
    # Implementation would go here
    pass
"""
            },
            "class_definition": {
                "typescript": """
export class User {
  private id: string;
  private name: string;
  private email: string;

  constructor(id: string, name: string, email: string) {
    this.id = id;
    this.name = name;
    this.email = email;
  }

  getId(): string {
    return this.id;
  }

  getName(): string {
    return this.name;
  }

  getEmail(): string {
    return this.email;
  }
}
""",
                "python": """
from dataclasses import dataclass
from typing import Optional

@dataclass
class User:
    id: str
    name: str
    email: str
    
    def get_id(self) -> str:
        return self.id
    
    def get_name(self) -> str:
        return self.name
    
    def get_email(self) -> str:
        return self.email
""",
                "rust": """
#[derive(Debug, Clone)]
pub struct User {
    id: String,
    name: String,
    email: String,
}

impl User {
    pub fn new(id: String, name: String, email: String) -> Self {
        Self { id, name, email }
    }
    
    pub fn id(&self) -> &str {
        &self.id
    }
    
    pub fn name(&self) -> &str {
        &self.name
    }
    
    pub fn email(&self) -> &str {
        &self.email
    }
}
"""
            }
        }
        
        # Save code patterns
        output_file = self.output_dir / "code_patterns.json"
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(patterns, f, indent=2, ensure_ascii=False)
        print(f"Generated code patterns: {output_file}")
        
        return patterns
    
    def generate_framework_guides(self):
        """Generate framework-specific guides"""
        frameworks = {
            "react": {
                "version": "18+",
                "language": "typescript",
                "patterns": [
                    "functional_component",
                    "custom_hook",
                    "context_provider",
                    "higher_order_component",
                    "render_props"
                ],
                "best_practices": [
                    "Use functional components",
                    "Use hooks for state",
                    "Use Context for global state",
                    "Use memo for optimization",
                    "Use useCallback for functions"
                ],
                "anti_patterns": [
                    "Avoid class components",
                    "Avoid inline styles",
                    "Avoid mutating props",
                    "Avoid useEffect for data fetching"
                ]
            },
            "nextjs": {
                "version": "14+",
                "language": "typescript",
                "patterns": [
                    "app_router",
                    "server_component",
                    "client_component",
                    "api_route",
                    "server_action",
                    "middleware"
                ],
                "best_practices": [
                    "Use App Router",
                    "Use Server Components",
                    "Use Server Actions",
                    "Use API routes for external APIs",
                    "Use middleware for auth"
                ],
                "gotchas": [
                    "Server components cannot use hooks",
                    "Client components need 'use client'",
                    "API routes are serverless functions"
                ]
            },
            "fastapi": {
                "version": "0.100+",
                "language": "python",
                "patterns": [
                    "dependency_injection",
                    "pydantic_model",
                    "async_endpoint",
                    "websocket",
                    "background_task"
                ],
                "best_practices": [
                    "Use async/await",
                    "Use Pydantic for validation",
                    "Use dependency injection",
                    "Use HTTPException for errors",
                    "Use background tasks"
                ],
                "gotchas": [
                    "Use async def for async endpoints",
                    "Pydantic models for request/response",
                    "HTTPException for error handling"
                ]
            },
            "axum": {
                "version": "0.7+",
                "language": "rust",
                "patterns": [
                    "router_composition",
                    "extractor",
                    "middleware",
                    "state_management",
                    "error_handling"
                ],
                "best_practices": [
                    "Use extractors for request data",
                    "Use middleware for cross-cutting concerns",
                    "Use State for shared state",
                    "Use proper error handling",
                    "Use async/await"
                ],
                "gotchas": [
                    "Use extractors for request data",
                    "Use middleware for cross-cutting concerns",
                    "Use State for shared application state"
                ]
            },
            "spring_boot": {
                "version": "3.0+",
                "language": "java",
                "patterns": [
                    "rest_controller",
                    "service_layer",
                    "repository_pattern",
                    "dependency_injection",
                    "configuration"
                ],
                "best_practices": [
                    "Use Spring Boot 3.x",
                    "Use Java 17+ features",
                    "Use records for DTOs",
                    "Use dependency injection",
                    "Use JPA for persistence"
                ],
                "gotchas": [
                    "Use @RestController for REST APIs",
                    "Use @Service for business logic",
                    "Use @Repository for data access"
                ]
            }
        }
        
        # Save framework guides
        output_file = self.output_dir / "framework_guides.json"
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(frameworks, f, indent=2, ensure_ascii=False)
        print(f"Generated framework guides: {output_file}")
        
        return frameworks
    
    def generate_all(self):
        """Generate all training data"""
        print("Generating comprehensive training data...")
        print(f"Output directory: {self.output_dir}")
        print("=" * 60)
        
        self.generate_language_templates()
        self.generate_natural_language_data()
        self.generate_code_patterns()
        self.generate_framework_guides()
        
        print("=" * 60)
        print("Training data generation complete!")
        print(f"Files generated in: {self.output_dir}")
        
        # List generated files
        for file in self.output_dir.glob("*.json"):
            print(f"  - {file.name}")


def main():
    generator = TrainingDataGenerator()
    generator.generate_all()


if __name__ == "__main__":
    main()

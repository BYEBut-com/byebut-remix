//! Language Templates Module
//! 
//! Provides templates for code generation in multiple programming languages.
//! Supports TypeScript, JavaScript, Python, Rust, Go, Java, C++, C#, PHP, Ruby, Swift, Kotlin.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Supported programming languages
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum ProgrammingLanguage {
    TypeScript,
    JavaScript,
    Python,
    Rust,
    Go,
    Java,
    Cpp,
    CSharp,
    PHP,
    Ruby,
    Swift,
    Kotlin,
    Scala,
    Haskell,
    Elixir,
    Dart,
    Lua,
    Perl,
    R,
    Julia,
}

/// Natural languages for documentation and comments
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum NaturalLanguage {
    English,
    Spanish,
    French,
    German,
    Italian,
    Portuguese,
    Russian,
    Chinese,
    Japanese,
    Korean,
    Arabic,
    Hindi,
    Dutch,
    Polish,
    Turkish,
    Swedish,
    Norwegian,
    Danish,
    Finnish,
    Greek,
    Hebrew,
    Thai,
    Vietnamese,
    Indonesian,
    Malay,
    Catalan,
    Basque,
    Galician,
    Asturian,
}

/// Code template for different contexts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeTemplate {
    pub name: String,
    pub description: String,
    pub template: String,
    pub placeholders: Vec<String>,
}

/// Language-specific templates
#[derive(Debug, Clone)]
pub struct LanguageTemplates {
    pub language: ProgrammingLanguage,
    pub api_route: CodeTemplate,
    pub component: CodeTemplate,
    pub hook: CodeTemplate,
    pub utility: CodeTemplate,
    pub class: CodeTemplate,
    pub interface: CodeTemplate,
    pub test: CodeTemplate,
}

impl ProgrammingLanguage {
    /// Get file extension for the language
    pub fn extension(&self) -> &'static str {
        match self {
            ProgrammingLanguage::TypeScript => "ts",
            ProgrammingLanguage::JavaScript => "js",
            ProgrammingLanguage::Python => "py",
            ProgrammingLanguage::Rust => "rs",
            ProgrammingLanguage::Go => "go",
            ProgrammingLanguage::Java => "java",
            ProgrammingLanguage::Cpp => "cpp",
            ProgrammingLanguage::CSharp => "cs",
            ProgrammingLanguage::PHP => "php",
            ProgrammingLanguage::Ruby => "rb",
            ProgrammingLanguage::Swift => "swift",
            ProgrammingLanguage::Kotlin => "kt",
            ProgrammingLanguage::Scala => "scala",
            ProgrammingLanguage::Haskell => "hs",
            ProgrammingLanguage::Elixir => "ex",
            ProgrammingLanguage::Dart => "dart",
            ProgrammingLanguage::Lua => "lua",
            ProgrammingLanguage::Perl => "pl",
            ProgrammingLanguage::R => "r",
            ProgrammingLanguage::Julia => "jl",
        }
    }

    /// Get default file name for the language
    pub fn default_filename(&self) -> &'static str {
        match self {
            ProgrammingLanguage::TypeScript => "index.ts",
            ProgrammingLanguage::JavaScript => "index.js",
            ProgrammingLanguage::Python => "__init__.py",
            ProgrammingLanguage::Rust => "lib.rs",
            ProgrammingLanguage::Go => "main.go",
            ProgrammingLanguage::Java => "Main.java",
            ProgrammingLanguage::Cpp => "main.cpp",
            ProgrammingLanguage::CSharp => "Program.cs",
            ProgrammingLanguage::PHP => "index.php",
            ProgrammingLanguage::Ruby => "main.rb",
            ProgrammingLanguage::Swift => "main.swift",
            ProgrammingLanguage::Kotlin => "Main.kt",
            ProgrammingLanguage::Scala => "Main.scala",
            ProgrammingLanguage::Haskell => "Main.hs",
            ProgrammingLanguage::Elixir => "lib.ex",
            ProgrammingLanguage::Dart => "main.dart",
            ProgrammingLanguage::Lua => "main.lua",
            ProgrammingLanguage::Perl => "main.pl",
            ProgrammingLanguage::R => "main.R",
            ProgrammingLanguage::Julia => "main.jl",
        }
    }

    /// Get comment syntax for the language
    pub fn comment_syntax(&self) -> &'static str {
        match self {
            ProgrammingLanguage::TypeScript | ProgrammingLanguage::JavaScript => "//",
            ProgrammingLanguage::Python => "#",
            ProgrammingLanguage::Rust => "//",
            ProgrammingLanguage::Go => "//",
            ProgrammingLanguage::Java => "//",
            ProgrammingLanguage::Cpp => "//",
            ProgrammingLanguage::CSharp => "//",
            ProgrammingLanguage::PHP => "//",
            ProgrammingLanguage::Ruby => "#",
            ProgrammingLanguage::Swift => "//",
            ProgrammingLanguage::Kotlin => "//",
            ProgrammingLanguage::Scala => "//",
            ProgrammingLanguage::Haskell => "--",
            ProgrammingLanguage::Elixir => "#",
            ProgrammingLanguage::Dart => "//",
            ProgrammingLanguage::Lua => "--",
            ProgrammingLanguage::Perl => "#",
            ProgrammingLanguage::R => "#",
            ProgrammingLanguage::Julia => "#",
        }
    }

    /// Get string quote style for the language
    pub fn string_quote(&self) -> &'static str {
        match self {
            ProgrammingLanguage::TypeScript | ProgrammingLanguage::JavaScript => "\"",
            ProgrammingLanguage::Python => "\"",
            ProgrammingLanguage::Rust => "\"",
            ProgrammingLanguage::Go => "\"",
            ProgrammingLanguage::Java => "\"",
            ProgrammingLanguage::Cpp => "\"",
            ProgrammingLanguage::CSharp => "\"",
            ProgrammingLanguage::PHP => "\"",
            ProgrammingLanguage::Ruby => "\"",
            ProgrammingLanguage::Swift => "\"",
            ProgrammingLanguage::Kotlin => "\"",
            ProgrammingLanguage::Scala => "\"",
            ProgrammingLanguage::Haskell => "\"",
            ProgrammingLanguage::Elixir => "\"",
            ProgrammingLanguage::Dart => "\"",
            ProgrammingLanguage::Lua => "\"",
            ProgrammingLanguage::Perl => "\"",
            ProgrammingLanguage::R => "\"",
            ProgrammingLanguage::Julia => "\"",
        }
    }
}

impl NaturalLanguage {
    /// Get language code (ISO 639-1)
    pub fn code(&self) -> &'static str {
        match self {
            NaturalLanguage::English => "en",
            NaturalLanguage::Spanish => "es",
            NaturalLanguage::French => "fr",
            NaturalLanguage::German => "de",
            NaturalLanguage::Italian => "it",
            NaturalLanguage::Portuguese => "pt",
            NaturalLanguage::Russian => "ru",
            NaturalLanguage::Chinese => "zh",
            NaturalLanguage::Japanese => "ja",
            NaturalLanguage::Korean => "ko",
            NaturalLanguage::Arabic => "ar",
            NaturalLanguage::Hindi => "hi",
            NaturalLanguage::Dutch => "nl",
            NaturalLanguage::Polish => "pl",
            NaturalLanguage::Turkish => "tr",
            NaturalLanguage::Swedish => "sv",
            NaturalLanguage::Norwegian => "no",
            NaturalLanguage::Danish => "da",
            NaturalLanguage::Finnish => "fi",
            NaturalLanguage::Greek => "el",
            NaturalLanguage::Hebrew => "he",
            NaturalLanguage::Thai => "th",
            NaturalLanguage::Vietnamese => "vi",
            NaturalLanguage::Indonesian => "id",
            NaturalLanguage::Malay => "ms",
            NaturalLanguage::Catalan => "ca",
            NaturalLanguage::Basque => "eu",
            NaturalLanguage::Galician => "gl",
            NaturalLanguage::Asturian => "ast",
        }
    }

    /// Get language name in English
    pub fn name(&self) -> &'static str {
        match self {
            NaturalLanguage::English => "English",
            NaturalLanguage::Spanish => "Spanish",
            NaturalLanguage::French => "French",
            NaturalLanguage::German => "German",
            NaturalLanguage::Italian => "Italian",
            NaturalLanguage::Portuguese => "Portuguese",
            NaturalLanguage::Russian => "Russian",
            NaturalLanguage::Chinese => "Chinese",
            NaturalLanguage::Japanese => "Japanese",
            NaturalLanguage::Korean => "Korean",
            NaturalLanguage::Arabic => "Arabic",
            NaturalLanguage::Hindi => "Hindi",
            NaturalLanguage::Dutch => "Dutch",
            NaturalLanguage::Polish => "Polish",
            NaturalLanguage::Turkish => "Turkish",
            NaturalLanguage::Swedish => "Swedish",
            NaturalLanguage::Norwegian => "Norwegian",
            NaturalLanguage::Danish => "Danish",
            NaturalLanguage::Finnish => "Finnish",
            NaturalLanguage::Greek => "Greek",
            NaturalLanguage::Hebrew => "Hebrew",
            NaturalLanguage::Thai => "Thai",
            NaturalLanguage::Vietnamese => "Vietnamese",
            NaturalLanguage::Indonesian => "Indonesian",
            NaturalLanguage::Malay => "Malay",
            NaturalLanguage::Catalan => "Catalan",
            NaturalLanguage::Basque => "Basque",
            NaturalLanguage::Galician => "Galician",
            NaturalLanguage::Asturian => "Asturian",
        }
    }
}

/// Template registry for all supported languages
#[derive(Clone)]
pub struct TemplateRegistry {
    templates: HashMap<ProgrammingLanguage, LanguageTemplates>,
}

impl TemplateRegistry {
    pub fn new() -> Self {
        let mut templates = HashMap::new();
        
        // TypeScript templates
        templates.insert(
            ProgrammingLanguage::TypeScript,
            LanguageTemplates {
                language: ProgrammingLanguage::TypeScript,
                api_route: CodeTemplate {
                    name: "Next.js API Route".to_string(),
                    description: "Template for Next.js API routes".to_string(),
                    template: r#"import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    // TODO: Implement GET logic
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    // TODO: Implement POST logic
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
"#.to_string(),
                    placeholders: vec!["endpoint".to_string(), "method".to_string(), "logic".to_string()],
                },
                component: CodeTemplate {
                    name: "React Component".to_string(),
                    description: "Template for React components".to_string(),
                    template: r#"'use client';

import { useState, useEffect } from 'react';

interface ComponentNameProps {
  // TODO: Define props
}

export default function ComponentName({ /* props */ }: ComponentNameProps) {
  const [state, setState] = useState();
  
  useEffect(() => {
    // TODO: Implement effect logic
  }, []);
  
  return (
    <div className="">
      {/* TODO: Implement JSX */}
    </div>
  );
}
"#.to_string(),
                    placeholders: vec!["component_name".to_string(), "props".to_string(), "jsx".to_string()],
                },
                hook: CodeTemplate {
                    name: "Custom Hook".to_string(),
                    description: "Template for custom React hooks".to_string(),
                    template: r#"'use client';

import { useState, useEffect, useCallback } from 'react';

export function useCustomHook() {
  const [data, setData] = useState();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      // TODO: Implement fetch logic
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);
  
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  return { data, loading, error, refetch: fetchData };
}
"#.to_string(),
                    placeholders: vec!["hook_name".to_string(), "data_type".to_string(), "fetch_logic".to_string()],
                },
                utility: CodeTemplate {
                    name: "Utility Function".to_string(),
                    description: "Template for utility functions".to_string(),
                    template: r#"// TODO: Add JSDoc comment
export function utilityFunction(param: string): string {
  // TODO: Implement logic
  return param;
}
"#.to_string(),
                    placeholders: vec!["function_name".to_string(), "params".to_string(), "return_type".to_string()],
                },
                class: CodeTemplate {
                    name: "Class".to_string(),
                    description: "Template for TypeScript classes".to_string(),
                    template: r#"export class ClassName {
  private property: string;
  
  constructor(param: string) {
    this.property = param;
  }
  
  // TODO: Implement methods
  public method(): string {
    return this.property;
  }
}
"#.to_string(),
                    placeholders: vec!["class_name".to_string(), "properties".to_string(), "methods".to_string()],
                },
                interface: CodeTemplate {
                    name: "Interface".to_string(),
                    description: "Template for TypeScript interfaces".to_string(),
                    template: r#"export interface InterfaceName {
  // TODO: Define properties
  property: string;
  optionalProperty?: number;
}
"#.to_string(),
                    placeholders: vec!["interface_name".to_string(), "properties".to_string()],
                },
                test: CodeTemplate {
                    name: "Unit Test".to_string(),
                    description: "Template for unit tests".to_string(),
                    template: r#"import { describe, it, expect } from 'vitest';
import { functionToTest } from './module';

describe('functionToTest', () => {
  it('should work correctly', () => {
    const result = functionToTest('input');
    expect(result).toBe('expected');
  });
});
"#.to_string(),
                    placeholders: vec!["test_name".to_string(), "function_name".to_string(), "expected".to_string()],
                },
            },
        );

        // Python templates
        templates.insert(
            ProgrammingLanguage::Python,
            LanguageTemplates {
                language: ProgrammingLanguage::Python,
                api_route: CodeTemplate {
                    name: "FastAPI Route".to_string(),
                    description: "Template for FastAPI routes".to_string(),
                    template: r#"from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

class RequestModel(BaseModel):
    # TODO: Define fields
    pass

@router.get("/")
async def get_items():
    try:
        # TODO: Implement GET logic
        return {"success": True, "data": []}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/")
async def create_item(item: RequestModel):
    try:
        # TODO: Implement POST logic
        return {"success": True, "data": item}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
"#.to_string(),
                    placeholders: vec!["endpoint".to_string(), "method".to_string(), "model".to_string()],
                },
                component: CodeTemplate {
                    name: "Python Class".to_string(),
                    description: "Template for Python classes".to_string(),
                    template: r#"class ClassName:
    def __init__(self, param: str):
        self.param = param
    
    def method(self) -> str:
        # TODO: Implement method
        return self.param
"#.to_string(),
                    placeholders: vec!["class_name".to_string(), "init_params".to_string(), "methods".to_string()],
                },
                hook: CodeTemplate {
                    name: "Decorator".to_string(),
                    description: "Template for Python decorators".to_string(),
                    template: r#"from functools import wraps

def decorator_name(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        # TODO: Add logic before function call
        result = func(*args, **kwargs)
        # TODO: Add logic after function call
        return result
    return wrapper
"#.to_string(),
                    placeholders: vec!["decorator_name".to_string(), "before_logic".to_string(), "after_logic".to_string()],
                },
                utility: CodeTemplate {
                    name: "Utility Function".to_string(),
                    description: "Template for utility functions".to_string(),
                    template: r#"def utility_function(param: str) -> str:
    # TODO: Implement logic
    return param
"#.to_string(),
                    placeholders: vec!["function_name".to_string(), "params".to_string(), "return_type".to_string()],
                },
                class: CodeTemplate {
                    name: "Python Class".to_string(),
                    description: "Template for Python classes".to_string(),
                    template: r#"class ClassName:
    def __init__(self, param: str):
        self.param = param
    
    def method(self) -> str:
        # TODO: Implement method
        return self.param
"#.to_string(),
                    placeholders: vec!["class_name".to_string(), "init_params".to_string(), "methods".to_string()],
                },
                interface: CodeTemplate {
                    name: "Protocol".to_string(),
                    description: "Template for Python protocols".to_string(),
                    template: r#"from typing import Protocol

class InterfaceName(Protocol):
    def method(self, param: str) -> str:
        ...
"#.to_string(),
                    placeholders: vec!["interface_name".to_string(), "methods".to_string()],
                },
                test: CodeTemplate {
                    name: "Unit Test".to_string(),
                    description: "Template for unit tests".to_string(),
                    template: r#"import pytest
from module import function_to_test

def test_function_to_test():
    result = function_to_test("input")
    assert result == "expected"
"#.to_string(),
                    placeholders: vec!["test_name".to_string(), "function_name".to_string(), "expected".to_string()],
                },
            },
        );

        // Rust templates
        templates.insert(
            ProgrammingLanguage::Rust,
            LanguageTemplates {
                language: ProgrammingLanguage::Rust,
                api_route: CodeTemplate {
                    name: "Axum Route".to_string(),
                    description: "Template for Axum routes".to_string(),
                    template: r#"use axum::{routing::get, Router, Json};
use serde::{Deserialize, Serialize};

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
"#.to_string(),
                    placeholders: vec!["endpoint".to_string(), "handler".to_string(), "response".to_string()],
                },
                component: CodeTemplate {
                    name: "Rust Struct".to_string(),
                    description: "Template for Rust structs".to_string(),
                    template: r#"#[derive(Debug, Clone)]
pub struct StructName {
    pub field: String,
    pub optional_field: Option<i32>,
}

impl StructName {
    pub fn new(field: String) -> Self {
        Self {
            field,
            optional_field: None,
        }
    }
    
    pub fn method(&self) -> &str {
        &self.field
    }
}
"#.to_string(),
                    placeholders: vec!["struct_name".to_string(), "fields".to_string(), "methods".to_string()],
                },
                hook: CodeTemplate {
                    name: "Trait Implementation".to_string(),
                    description: "Template for trait implementations".to_string(),
                    template: r#"impl TraitName for StructName {
    fn method(&self, param: &str) -> Result<String, Error> {
        // TODO: Implement logic
        Ok(param.to_string())
    }
}
"#.to_string(),
                    placeholders: vec!["trait_name".to_string(), "struct_name".to_string(), "method".to_string()],
                },
                utility: CodeTemplate {
                    name: "Utility Function".to_string(),
                    description: "Template for utility functions".to_string(),
                    template: r#"pub fn utility_function(param: &str) -> String {
    // TODO: Implement logic
    param.to_string()
}
"#.to_string(),
                    placeholders: vec!["function_name".to_string(), "params".to_string(), "return_type".to_string()],
                },
                class: CodeTemplate {
                    name: "Rust Struct".to_string(),
                    description: "Template for Rust structs".to_string(),
                    template: r#"#[derive(Debug, Clone)]
pub struct StructName {
    pub field: String,
    pub optional_field: Option<i32>,
}

impl StructName {
    pub fn new(field: String) -> Self {
        Self {
            field,
            optional_field: None,
        }
    }
    
    pub fn method(&self) -> &str {
        &self.field
    }
}
"#.to_string(),
                    placeholders: vec!["struct_name".to_string(), "fields".to_string(), "methods".to_string()],
                },
                interface: CodeTemplate {
                    name: "Trait".to_string(),
                    description: "Template for Rust traits".to_string(),
                    template: r#"pub trait TraitName {
    fn method(&self, param: &str) -> Result<String, Error>;
}
"#.to_string(),
                    placeholders: vec!["trait_name".to_string(), "methods".to_string()],
                },
                test: CodeTemplate {
                    name: "Unit Test".to_string(),
                    description: "Template for unit tests".to_string(),
                    template: r#"#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_function() {
        let result = function_to_test("input");
        assert_eq!(result, "expected");
    }
}
"#.to_string(),
                    placeholders: vec!["test_name".to_string(), "function_name".to_string(), "expected".to_string()],
                },
            },
        );

        Self { templates }
    }

    pub fn get_templates(&self, language: &ProgrammingLanguage) -> Option<&LanguageTemplates> {
        self.templates.get(language)
    }

    pub fn get_template(&self, language: &ProgrammingLanguage, template_type: &str) -> Option<&CodeTemplate> {
        let templates = self.templates.get(language)?;
        match template_type {
            "api_route" => Some(&templates.api_route),
            "component" => Some(&templates.component),
            "hook" => Some(&templates.hook),
            "utility" => Some(&templates.utility),
            "class" => Some(&templates.class),
            "interface" => Some(&templates.interface),
            "test" => Some(&templates.test),
            _ => None,
        }
    }

    pub fn list_languages(&self) -> Vec<ProgrammingLanguage> {
        self.templates.keys().cloned().collect()
    }
}

impl Default for TemplateRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_language_extensions() {
        assert_eq!(ProgrammingLanguage::TypeScript.extension(), "ts");
        assert_eq!(ProgrammingLanguage::Python.extension(), "py");
        assert_eq!(ProgrammingLanguage::Rust.extension(), "rs");
    }

    #[test]
    fn test_natural_language_codes() {
        assert_eq!(NaturalLanguage::English.code(), "en");
        assert_eq!(NaturalLanguage::Spanish.code(), "es");
        assert_eq!(NaturalLanguage::Japanese.code(), "ja");
    }

    #[test]
    fn test_template_registry() {
        let registry = TemplateRegistry::new();
        let ts_templates = registry.get_templates(&ProgrammingLanguage::TypeScript);
        assert!(ts_templates.is_some());
        
        let api_template = registry.get_template(&ProgrammingLanguage::TypeScript, "api_route");
        assert!(api_template.is_some());
    }
}

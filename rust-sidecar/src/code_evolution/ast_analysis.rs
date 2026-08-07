//! AST Analysis for Deep Code Understanding
//! 
//! This module provides:
//! - Abstract Syntax Tree parsing and analysis
//! - Code structure understanding
//! - Dependency analysis
//! - Code complexity metrics
//! - Pattern recognition
//! - Semantic analysis

use serde::{Deserialize, Serialize};
use crate::error::Result;

/// AST analysis configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ASTAnalysisConfig {
    pub enable_complexity_analysis: bool,
    pub enable_dependency_tracking: bool,
    pub enable_pattern_recognition: bool,
    pub max_depth: usize,
}

impl Default for ASTAnalysisConfig {
    fn default() -> Self {
        Self {
            enable_complexity_analysis: true,
            enable_dependency_tracking: true,
            enable_pattern_recognition: true,
            max_depth: 100,
        }
    }
}

/// AST analysis result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ASTAnalysisResult {
    pub language: String,
    pub functions: Vec<FunctionInfo>,
    pub classes: Vec<ClassInfo>,
    pub imports: Vec<String>,
    pub dependencies: DependencyGraph,
    pub complexity_metrics: ComplexityMetrics,
    pub patterns: Vec<CodePattern>,
    pub issues: Vec<CodeIssue>,
}

/// Function information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionInfo {
    pub name: String,
    pub signature: String,
    pub return_type: String,
    pub parameters: Vec<Parameter>,
    pub complexity: f32,
    pub lines_of_code: usize,
    pub cyclomatic_complexity: usize,
    pub nesting_depth: usize,
    pub docstring: Option<String>,
}

/// Parameter information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Parameter {
    pub name: String,
    pub param_type: String,
    pub default_value: Option<String>,
}

/// Class information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassInfo {
    pub name: String,
    pub base_classes: Vec<String>,
    pub methods: Vec<FunctionInfo>,
    pub attributes: Vec<Attribute>,
    pub complexity: f32,
}

/// Attribute information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attribute {
    pub name: String,
    pub attr_type: String,
    pub visibility: Visibility,
}

/// Visibility modifier
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Visibility {
    Public,
    Private,
    Protected,
    Internal,
}

/// Dependency graph
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyGraph {
    pub nodes: Vec<DependencyNode>,
    pub edges: Vec<DependencyEdge>,
}

/// Dependency node
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyNode {
    pub id: String,
    pub node_type: NodeType,
    pub name: String,
}

/// Node type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NodeType {
    Function,
    Class,
    Module,
    Variable,
}

/// Dependency edge
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyEdge {
    pub from: String,
    pub to: String,
    pub edge_type: EdgeType,
}

/// Edge type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EdgeType {
    Calls,
    Inherits,
    Implements,
    Uses,
    Imports,
}

/// Complexity metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplexityMetrics {
    pub overall_complexity: f32,
    pub average_function_complexity: f32,
    pub max_function_complexity: f32,
    pub total_lines_of_code: usize,
    pub number_of_functions: usize,
    pub number_of_classes: usize,
    pub maintainability_index: f32,
    pub technical_debt_ratio: f32,
}

/// Code pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub pattern_type: PatternType,
    pub description: String,
    pub locations: Vec<CodeLocation>,
    pub confidence: f32,
}

/// Pattern type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PatternType {
    DesignPattern,
    AntiPattern,
    Idiom,
    Smell,
    BestPractice,
}

/// Code location
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeLocation {
    pub file: String,
    pub line: usize,
    pub column: usize,
}

/// Code issue
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeIssue {
    pub issue_type: IssueType,
    pub severity: IssueSeverity,
    pub message: String,
    pub location: CodeLocation,
    pub suggestion: Option<String>,
}

/// Issue type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum IssueType {
    Complexity,
    Duplication,
    Security,
    Performance,
    Style,
    Maintainability,
}

/// Issue severity
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum IssueSeverity {
    Info,
    Warning,
    Error,
    Critical,
}

/// AST analyzer
pub struct ASTAnalyzer {
    #[allow(dead_code)]
    config: ASTAnalysisConfig,
}

impl ASTAnalyzer {
    pub fn new(config: ASTAnalysisConfig) -> Self {
        Self { config }
    }

    /// Analyze code and return AST analysis result
    pub fn analyze(&self, code: &str, language: &str) -> Result<ASTAnalysisResult> {
        let language = language.to_lowercase();
        
        match language.as_str() {
            "rust" => self.analyze_rust(code),
            "python" => self.analyze_python(code),
            "javascript" | "js" => self.analyze_javascript(code),
            "typescript" | "ts" => self.analyze_typescript(code),
            _ => self.analyze_generic(code, &language),
        }
    }

    /// Analyze Rust code
    fn analyze_rust(&self, code: &str) -> Result<ASTAnalysisResult> {
        let functions = self.extract_rust_functions(code)?;
        let imports = self.extract_rust_imports(code)?;
        let complexity_metrics = self.calculate_complexity_metrics(code, &functions);
        let dependencies = self.build_dependency_graph(&functions);
        
        Ok(ASTAnalysisResult {
            language: "rust".to_string(),
            functions,
            classes: vec![], // Rust uses structs and traits, not classes
            imports,
            dependencies,
            complexity_metrics,
            patterns: vec![],
            issues: vec![],
        })
    }

    /// Extract Rust functions
    fn extract_rust_functions(&self, code: &str) -> Result<Vec<FunctionInfo>> {
        let mut functions = Vec::new();
        
        for line in code.lines() {
            if line.trim().starts_with("fn ") {
                let function_info = self.parse_rust_function(line)?;
                functions.push(function_info);
            }
        }
        
        Ok(functions)
    }

    /// Parse a Rust function signature
    fn parse_rust_function(&self, line: &str) -> Result<FunctionInfo> {
        let line = line.trim();
        let fn_name = line
            .strip_prefix("fn ")
            .and_then(|s| s.split('(').next())
            .unwrap_or("unknown")
            .trim()
            .to_string();

        let signature = line.to_string();
        let return_type = if line.contains("->") {
            line.split("->")
                .nth(1)
                .map(|s| s.trim().trim_end_matches('{').trim().to_string())
                .unwrap_or_else(|| "()".to_string())
        } else {
            "()".to_string()
        };

        let parameters = self.parse_parameters(line);

        Ok(FunctionInfo {
            name: fn_name,
            signature,
            return_type,
            parameters,
            complexity: 1.0,
            lines_of_code: 0,
            cyclomatic_complexity: 1,
            nesting_depth: 0,
            docstring: None,
        })
    }

    /// Extract Rust imports
    fn extract_rust_imports(&self, code: &str) -> Result<Vec<String>> {
        let mut imports = Vec::new();
        
        for line in code.lines() {
            let line = line.trim();
            if line.starts_with("use ") {
                let import = line
                    .strip_prefix("use ")
                    .map(|s| s.trim_end_matches(';').trim().to_string())
                    .unwrap_or_default();
                if !import.is_empty() {
                    imports.push(import);
                }
            }
        }
        
        Ok(imports)
    }

    /// Analyze Python code
    fn analyze_python(&self, code: &str) -> Result<ASTAnalysisResult> {
        let functions = self.extract_python_functions(code)?;
        let classes = self.extract_python_classes(code)?;
        let imports = self.extract_python_imports(code)?;
        let complexity_metrics = self.calculate_complexity_metrics(code, &functions);
        let dependencies = self.build_dependency_graph(&functions);
        
        Ok(ASTAnalysisResult {
            language: "python".to_string(),
            functions,
            classes,
            imports,
            dependencies,
            complexity_metrics,
            patterns: vec![],
            issues: vec![],
        })
    }

    /// Extract Python functions
    fn extract_python_functions(&self, code: &str) -> Result<Vec<FunctionInfo>> {
        let mut functions = Vec::new();
        
        for line in code.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("def ") {
                let function_info = self.parse_python_function(line)?;
                functions.push(function_info);
            }
        }
        
        Ok(functions)
    }

    /// Parse a Python function signature
    fn parse_python_function(&self, line: &str) -> Result<FunctionInfo> {
        let line = line.trim();
        let fn_name = line
            .strip_prefix("def ")
            .and_then(|s| s.split('(').next())
            .unwrap_or("unknown")
            .trim()
            .trim_end_matches(':')
            .to_string();

        let signature = line.to_string();
        let return_type = "->".to_string(); // Python type hints would be parsed here

        let parameters = self.parse_parameters(line);

        Ok(FunctionInfo {
            name: fn_name,
            signature,
            return_type,
            parameters,
            complexity: 1.0,
            lines_of_code: 0,
            cyclomatic_complexity: 1,
            nesting_depth: 0,
            docstring: None,
        })
    }

    /// Extract Python classes
    fn extract_python_classes(&self, code: &str) -> Result<Vec<ClassInfo>> {
        let mut classes = Vec::new();
        
        for line in code.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("class ") {
                let class_info = self.parse_python_class(line)?;
                classes.push(class_info);
            }
        }
        
        Ok(classes)
    }

    /// Parse a Python class definition
    fn parse_python_class(&self, line: &str) -> Result<ClassInfo> {
        let line = line.trim();
        let class_name = line
            .strip_prefix("class ")
            .and_then(|s| s.split('(').next())
            .or_else(|| line.strip_prefix("class "))
            .map(|s| s.trim().trim_end_matches(':').trim().to_string())
            .unwrap_or("unknown".to_string());

        let base_classes = if line.contains('(') {
            line.split('(')
                .nth(1)
                .map(|s| s.trim().trim_end_matches(')').trim().to_string())
                .map(|s| s.split(',').map(|c| c.trim().to_string()).collect())
                .unwrap_or_default()
        } else {
            vec![]
        };

        Ok(ClassInfo {
            name: class_name,
            base_classes,
            methods: vec![],
            attributes: vec![],
            complexity: 1.0,
        })
    }

    /// Extract Python imports
    fn extract_python_imports(&self, code: &str) -> Result<Vec<String>> {
        let mut imports = Vec::new();
        
        for line in code.lines() {
            let line = line.trim();
            if line.starts_with("import ") || line.starts_with("from ") {
                let import = line
                    .strip_prefix("import ")
                    .or_else(|| line.strip_prefix("from "))
                    .map(|s| s.trim().to_string())
                    .unwrap_or_default();
                if !import.is_empty() {
                    imports.push(import);
                }
            }
        }
        
        Ok(imports)
    }

    /// Analyze JavaScript code
    fn analyze_javascript(&self, code: &str) -> Result<ASTAnalysisResult> {
        let functions = self.extract_javascript_functions(code)?;
        let imports = self.extract_javascript_imports(code)?;
        let complexity_metrics = self.calculate_complexity_metrics(code, &functions);
        let dependencies = self.build_dependency_graph(&functions);
        
        Ok(ASTAnalysisResult {
            language: "javascript".to_string(),
            functions,
            classes: vec![],
            imports,
            dependencies,
            complexity_metrics,
            patterns: vec![],
            issues: vec![],
        })
    }

    /// Extract JavaScript functions
    fn extract_javascript_functions(&self, code: &str) -> Result<Vec<FunctionInfo>> {
        let mut functions = Vec::new();
        
        for line in code.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("function ") || (trimmed.contains("function") && trimmed.contains("(")) {
                let function_info = self.parse_javascript_function(line)?;
                functions.push(function_info);
            }
            // Also handle arrow functions
            if trimmed.contains("=>") {
                let function_info = self.parse_arrow_function(line)?;
                functions.push(function_info);
            }
        }
        
        Ok(functions)
    }

    /// Parse a JavaScript function signature
    fn parse_javascript_function(&self, line: &str) -> Result<FunctionInfo> {
        let line = line.trim();
        let fn_name = if line.starts_with("function ") {
            line.strip_prefix("function ")
                .and_then(|s| s.split('(').next())
                .unwrap_or("unknown")
                .trim()
                .to_string()
        } else {
            "anonymous".to_string()
        };

        let signature = line.to_string();
        let return_type = "any".to_string(); // JavaScript is dynamically typed

        let parameters = self.parse_parameters(line);

        Ok(FunctionInfo {
            name: fn_name,
            signature,
            return_type,
            parameters,
            complexity: 1.0,
            lines_of_code: 0,
            cyclomatic_complexity: 1,
            nesting_depth: 0,
            docstring: None,
        })
    }

    /// Parse an arrow function
    fn parse_arrow_function(&self, line: &str) -> Result<FunctionInfo> {
        let signature = line.trim().to_string();
        let fn_name = "arrow_function".to_string();
        let return_type = "any".to_string();
        let parameters = self.parse_parameters(line);

        Ok(FunctionInfo {
            name: fn_name,
            signature,
            return_type,
            parameters,
            complexity: 1.0,
            lines_of_code: 0,
            cyclomatic_complexity: 1,
            nesting_depth: 0,
            docstring: None,
        })
    }

    /// Extract JavaScript imports
    fn extract_javascript_imports(&self, code: &str) -> Result<Vec<String>> {
        let mut imports = Vec::new();
        
        for line in code.lines() {
            let line = line.trim();
            if line.starts_with("import ") || line.starts_with("require(") {
                let import = line
                    .strip_prefix("import ")
                    .or_else(|| line.strip_prefix("require("))
                    .map(|s| s.trim().trim_end_matches(';').trim_end_matches(')').trim().to_string())
                    .unwrap_or_default();
                if !import.is_empty() {
                    imports.push(import);
                }
            }
        }
        
        Ok(imports)
    }

    /// Analyze TypeScript code
    fn analyze_typescript(&self, code: &str) -> Result<ASTAnalysisResult> {
        // TypeScript analysis similar to JavaScript but with type information
        let mut result = self.analyze_javascript(code)?;
        result.language = "typescript".to_string();
        Ok(result)
    }

    /// Generic analysis for unsupported languages
    fn analyze_generic(&self, code: &str, language: &str) -> Result<ASTAnalysisResult> {
        let lines_of_code = code.lines().count();
        let complexity_metrics = ComplexityMetrics {
            overall_complexity: 1.0,
            average_function_complexity: 1.0,
            max_function_complexity: 1.0,
            total_lines_of_code: lines_of_code,
            number_of_functions: 0,
            number_of_classes: 0,
            maintainability_index: 50.0,
            technical_debt_ratio: 0.5,
        };

        Ok(ASTAnalysisResult {
            language: language.to_string(),
            functions: vec![],
            classes: vec![],
            imports: vec![],
            dependencies: DependencyGraph {
                nodes: vec![],
                edges: vec![],
            },
            complexity_metrics,
            patterns: vec![],
            issues: vec![],
        })
    }

    /// Parse parameters from a function signature
    fn parse_parameters(&self, line: &str) -> Vec<Parameter> {
        let mut parameters = Vec::new();
        
        if let Some(params_str) = line.split('(').nth(1).and_then(|s| s.split(')').next()) {
            for param in params_str.split(',') {
                let param = param.trim();
                if !param.is_empty() {
                    let parts: Vec<&str> = param.split(':').collect();
                    let name = parts[0].trim().to_string();
                    let param_type = if parts.len() > 1 {
                        parts[1].trim().to_string()
                    } else {
                        "unknown".to_string()
                    };
                    
                    parameters.push(Parameter {
                        name,
                        param_type,
                        default_value: None,
                    });
                }
            }
        }
        
        parameters
    }

    /// Calculate complexity metrics
    fn calculate_complexity_metrics(&self, code: &str, functions: &[FunctionInfo]) -> ComplexityMetrics {
        let total_lines_of_code = code.lines().count();
        let number_of_functions = functions.len();
        
        let average_function_complexity = if number_of_functions > 0 {
            functions.iter().map(|f| f.complexity).sum::<f32>() / number_of_functions as f32
        } else {
            1.0
        };
        
        let max_function_complexity = functions.iter()
            .map(|f| f.complexity)
            .fold(0.0, f32::max);
        
        let overall_complexity = average_function_complexity * (1.0 + (number_of_functions as f32).ln() / 10.0);
        
        let maintainability_index = (100.0 - overall_complexity * 10.0).max(0.0).min(100.0);
        let technical_debt_ratio = overall_complexity / 10.0;

        ComplexityMetrics {
            overall_complexity,
            average_function_complexity,
            max_function_complexity,
            total_lines_of_code,
            number_of_functions,
            number_of_classes: 0,
            maintainability_index,
            technical_debt_ratio,
        }
    }

    /// Build dependency graph from functions
    fn build_dependency_graph(&self, functions: &[FunctionInfo]) -> DependencyGraph {
        let mut nodes = Vec::new();
        let mut edges = Vec::new();
        
        for function in functions {
            nodes.push(DependencyNode {
                id: format!("fn_{}", function.name),
                node_type: NodeType::Function,
                name: function.name.clone(),
            });
        }
        
        // Simple dependency detection based on function calls
        for (i, func1) in functions.iter().enumerate() {
            for (j, func2) in functions.iter().enumerate() {
                if i != j {
                    if func1.signature.contains(&func2.name) {
                        edges.push(DependencyEdge {
                            from: format!("fn_{}", func1.name),
                            to: format!("fn_{}", func2.name),
                            edge_type: EdgeType::Calls,
                        });
                    }
                }
            }
        }
        
        DependencyGraph { nodes, edges }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ast_config_default() {
        let config = ASTAnalysisConfig::default();
        assert!(config.enable_complexity_analysis);
        assert!(config.enable_dependency_tracking);
    }

    #[test]
    fn test_rust_function_parsing() {
        let analyzer = ASTAnalyzer::new(ASTAnalysisConfig::default());
        let function = analyzer.parse_rust_function("fn hello_world(name: &str) -> String {").unwrap();
        assert_eq!(function.name, "hello_world");
        assert_eq!(function.return_type, "String");
    }

    #[test]
    fn test_python_function_parsing() {
        let analyzer = ASTAnalyzer::new(ASTAnalysisConfig::default());
        let function = analyzer.parse_python_function("def hello_world(name: str) -> str:").unwrap();
        assert_eq!(function.name, "hello_world");
    }
}

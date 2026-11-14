//! Code Knowledge Base
//!
//! Analyzes and indexes source code for autonomous agents.
//! Provides code context, patterns, and relationships for decision making.

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Code knowledge status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeKnowledgeStatus {
    pub total_modules: usize,
    pub total_functions: usize,
    pub languages: HashMap<String, usize>,
    pub total_dependencies: usize,
    pub scan_duration_ms: u64,
}

/// Code module information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeModule {
    pub path: String,
    pub language: String,
    pub functions: Vec<FunctionDetail>,
    pub types: Vec<TypeDetail>,
    pub imports: Vec<String>,
    pub exports: Vec<String>,
    pub complexity: f64,
    pub lines_of_code: usize,
    pub test_coverage: f64,
    pub last_modified: String,
}

/// Function detail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionDetail {
    pub name: String,
    pub signature: String,
    pub return_type: String,
    pub parameters: Vec<ParameterDetail>,
    pub complexity: f64,
    pub lines_of_code: usize,
    pub doc_comment: Option<String>,
    pub is_async: bool,
    pub is_public: bool,
    pub is_test: bool,
}

/// Type detail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypeDetail {
    pub name: String,
    pub kind: TypeKind,
    pub fields: Vec<FieldDetail>,
    pub methods: Vec<String>,
    pub doc_comment: Option<String>,
}

/// Parameter detail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterDetail {
    pub name: String,
    pub param_type: String,
    pub is_optional: bool,
}

/// Field detail
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FieldDetail {
    pub name: String,
    pub field_type: String,
    pub visibility: String,
}

/// Type kind
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TypeKind {
    Struct,
    Enum,
    Trait,
    Interface,
    Class,
    Primitive,
}

/// Dependency information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dependency {
    pub name: String,
    pub version: String,
    pub source: DependencySource,
    pub purpose: String,
    pub security_risk: f64,
    pub last_updated: String,
}

/// Dependency source
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DependencySource {
    Cargo,
    Npm,
    Pip,
    GoMod,
    Composer,
    Maven,
}

/// Code relationship
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeRelationship {
    pub from_module: String,
    pub to_module: String,
    pub relationship_type: RelationshipType,
    pub strength: f64,
}

/// Relationship type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RelationshipType {
    Imports,
    Implements,
    Inherits,
    Calls,
    Uses,
    TestOf,
}

/// Code context for queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeContext {
    pub relevant_modules: Vec<CodeModule>,
    pub relevant_functions: Vec<FunctionDetail>,
    pub dependencies: Vec<Dependency>,
    pub code_patterns: Vec<CodePattern>,
    pub style_guide: StyleGuideInfo,
}

/// Code pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub pattern_type: String,
    pub description: String,
    pub examples: Vec<String>,
    pub frequency: f64,
    pub success_rate: f64,
}

/// Style guide information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StyleGuideInfo {
    pub naming_conventions: HashMap<String, String>,
    pub formatting_rules: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub common_mistakes: Vec<String>,
}

/// Code Knowledge Base
pub struct CodeKnowledgeBase {
    modules: HashMap<String, CodeModule>,
    functions: HashMap<String, Vec<FunctionDetail>>, // function name -> implementations
    dependencies: HashMap<String, Dependency>,
    relationships: Vec<CodeRelationship>,
    language_patterns: HashMap<String, Vec<CodePattern>>,
    style_guides: HashMap<String, StyleGuideInfo>,
    project_root: PathBuf,
}

impl Default for CodeKnowledgeBase {
    fn default() -> Self {
        Self::new()
    }
}

impl CodeKnowledgeBase {
    pub fn new() -> Self {
        Self {
            modules: HashMap::new(),
            functions: HashMap::new(),
            dependencies: HashMap::new(),
            relationships: Vec::new(),
            language_patterns: HashMap::new(),
            style_guides: HashMap::new(),
            project_root: PathBuf::from("."),
        }
    }

    /// Scan project and build code knowledge
    pub async fn scan_project(&mut self, project_root: &Path) -> Result<CodeKnowledgeStatus> {
        let start = std::time::Instant::now();
        self.project_root = project_root.to_path_buf();

        // Clear existing data
        self.modules.clear();
        self.functions.clear();
        self.dependencies.clear();
        self.relationships.clear();

        let mut language_counts: HashMap<String, usize> = HashMap::new();

        // Find and analyze source files
        let source_files = self.find_source_files(project_root)?;

        for file_path in source_files {
            if let Some(module) = self.analyze_file(&file_path).await {
                let language = module.language.clone();
                *language_counts.entry(language.clone()).or_insert(0) += 1;

                self.modules.insert(module.path.clone(), module.clone());

                // Index functions
                for function in &module.functions {
                    self.functions
                        .entry(function.name.clone())
                        .or_default()
                        .push(function.clone());
                }
            }
        }

        // Extract dependencies
        self.extract_dependencies(project_root)?;

        // Build relationships
        self.build_relationships()?;

        // Extract code patterns
        self.extract_patterns()?;

        // Build style guides
        self.build_style_guides()?;

        let duration = start.elapsed();

        Ok(CodeKnowledgeStatus {
            total_modules: self.modules.len(),
            total_functions: self.functions.values().map(|v| v.len()).sum(),
            languages: language_counts,
            total_dependencies: self.dependencies.len(),
            scan_duration_ms: duration.as_millis() as u64,
        })
    }

    /// Find all source files in project
    fn find_source_files(&self, root: &Path) -> Result<Vec<PathBuf>> {
        let mut source_files = Vec::new();

        let extensions = [
            // Rust
            "rs", // TypeScript/JavaScript
            "ts", "tsx", "js", "jsx", // Python
            "py",  // Go
            "go",  // Other
            "java", "cpp", "c", "h",
        ];

        for entry in WalkDir::new(root)
            .max_depth(4)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            if let Some(ext) = path.extension() {
                if extensions.contains(&ext.to_str().unwrap_or("")) {
                    let path_str = path.to_string_lossy();
                    // Skip common directories to ignore
                    if !path_str.contains("node_modules")
                        && !path_str.contains("target")
                        && !path_str.contains(".git")
                        && !path_str.contains("dist")
                        && !path_str.contains("build")
                    {
                        source_files.push(path.to_path_buf());
                    }
                }
            }
        }

        Ok(source_files)
    }

    /// Analyze a single source file
    async fn analyze_file(&self, file_path: &Path) -> Option<CodeModule> {
        let content = fs::read_to_string(file_path).ok()?;
        let extension = file_path.extension()?.to_str()?;

        let language = match extension {
            "rs" => "rust",
            "ts" | "tsx" => "typescript",
            "js" | "jsx" => "javascript",
            "py" => "python",
            "go" => "go",
            "java" => "java",
            "cpp" | "c" | "h" => "cpp",
            _ => return None,
        };

        let relative_path = file_path
            .strip_prefix(&self.project_root)
            .unwrap_or(file_path)
            .to_string_lossy()
            .to_string();

        let lines_of_code = content.lines().count();

        // Extract functions based on language
        let functions = self.extract_functions(&content, language);

        // Extract types based on language
        let types = self.extract_types(&content, language);

        // Extract imports
        let imports = self.extract_imports(&content, language);

        // Calculate complexity (simplified)
        let complexity = self.calculate_complexity(&content, &functions);

        // Get file modification time
        let metadata = fs::metadata(file_path).ok()?;
        let last_modified = chrono::DateTime::<chrono::Utc>::from(
            metadata.modified().unwrap_or(std::time::SystemTime::now()),
        )
        .to_rfc3339();

        Some(CodeModule {
            path: relative_path,
            language: language.to_string(),
            functions,
            types,
            imports,
            exports: Vec::new(), // Would need more sophisticated analysis
            complexity,
            lines_of_code,
            test_coverage: 0.0, // Would need test analysis
            last_modified,
        })
    }

    /// Extract functions from source code
    fn extract_functions(&self, content: &str, language: &str) -> Vec<FunctionDetail> {
        let mut functions = Vec::new();

        match language {
            "rust" => self.extract_rust_functions(content, &mut functions),
            "typescript" | "javascript" => self.extract_js_functions(content, &mut functions),
            "python" => self.extract_python_functions(content, &mut functions),
            "go" => self.extract_go_functions(content, &mut functions),
            _ => {}
        }

        functions
    }

    /// Extract Rust functions
    fn extract_rust_functions(&self, content: &str, functions: &mut Vec<FunctionDetail>) {
        // Simple regex-based extraction for Rust functions
        // In production, use syn crate for proper AST parsing
        let lines: Vec<&str> = content.lines().collect();

        for (i, line) in lines.iter().enumerate() {
            // Look for function declarations
            if line.trim().starts_with("pub fn ") || line.trim().starts_with("fn ") {
                let func_line = line.trim();
                let is_public = func_line.starts_with("pub ");
                let is_async = func_line.contains("async ");

                // Extract function name and signature
                let sig_start = if is_public { 7 } else { 3 }; // "pub fn " or "fn "
                let sig_start = if is_async { sig_start + 6 } else { sig_start }; // "async "

                if let Some(sig_end) = func_line[sig_start..].find('{') {
                    let signature = func_line[sig_start..sig_start + sig_end].trim();
                    if let Some(name_end) = signature.find('(') {
                        let name = signature[..name_end].trim();

                        // Extract parameters
                        let params = self.extract_parameters_from_signature(signature);

                        functions.push(FunctionDetail {
                            name: name.to_string(),
                            signature: signature.to_string(),
                            return_type: "-> ".to_string(), // Simplified
                            parameters: params,
                            complexity: 0.5,  // Would need proper analysis
                            lines_of_code: 0, // Would need block analysis
                            doc_comment: self.extract_doc_comment(&lines, i),
                            is_async,
                            is_public,
                            is_test: name.contains("test"),
                        });
                    }
                }
            }
        }
    }

    /// Extract JavaScript/TypeScript functions
    fn extract_js_functions(&self, content: &str, functions: &mut Vec<FunctionDetail>) {
        // Simplified extraction for JS/TS
        let lines: Vec<&str> = content.lines().collect();

        for (i, line) in lines.iter().enumerate() {
            let trimmed = line.trim();

            // Function declarations
            if trimmed.starts_with("function ") || trimmed.starts_with("export function ") {
                if let Some(name_end) = trimmed.find('(') {
                    let name_start = if trimmed.starts_with("export ") { 7 } else { 0 };
                    let name = trimmed[name_start + 9..name_end].trim(); // "function "

                    functions.push(FunctionDetail {
                        name: name.to_string(),
                        signature: trimmed.to_string(),
                        return_type: "any".to_string(),
                        parameters: Vec::new(),
                        complexity: 0.5,
                        lines_of_code: 0,
                        doc_comment: self.extract_doc_comment(&lines, i),
                        is_async: trimmed.contains("async "),
                        is_public: trimmed.starts_with("export "),
                        is_test: name.contains("test"),
                    });
                }
            }

            // Arrow functions and methods would need more sophisticated parsing
        }
    }

    /// Extract Python functions
    fn extract_python_functions(&self, content: &str, functions: &mut Vec<FunctionDetail>) {
        let lines: Vec<&str> = content.lines().collect();

        for (i, line) in lines.iter().enumerate() {
            let trimmed = line.trim();

            if trimmed.starts_with("def ") {
                if let Some(name_end) = trimmed.find('(') {
                    let name = trimmed[4..name_end].trim(); // "def "

                    functions.push(FunctionDetail {
                        name: name.to_string(),
                        signature: trimmed.to_string(),
                        return_type: "Any".to_string(),
                        parameters: Vec::new(),
                        complexity: 0.5,
                        lines_of_code: 0,
                        doc_comment: self.extract_doc_comment(&lines, i),
                        is_async: trimmed.starts_with("async def "),
                        is_public: !name.starts_with('_'),
                        is_test: name.contains("test"),
                    });
                }
            }
        }
    }

    /// Extract Go functions
    fn extract_go_functions(&self, content: &str, functions: &mut Vec<FunctionDetail>) {
        let lines: Vec<&str> = content.lines().collect();

        for (i, line) in lines.iter().enumerate() {
            let trimmed = line.trim();

            if trimmed.starts_with("func ") {
                if let Some(name_end) = trimmed.find('(') {
                    let func_part = &trimmed[5..name_end]; // "func "

                    // Handle methods: func (receiver) name
                    let name = if func_part.contains(')') {
                        if let Some(paren_end) = func_part.find(')') {
                            func_part[paren_end + 1..].trim()
                        } else {
                            func_part.trim()
                        }
                    } else {
                        func_part.trim()
                    };

                    functions.push(FunctionDetail {
                        name: name.to_string(),
                        signature: trimmed.to_string(),
                        return_type: "interface{}".to_string(),
                        parameters: Vec::new(),
                        complexity: 0.5,
                        lines_of_code: 0,
                        doc_comment: self.extract_doc_comment(&lines, i),
                        is_async: false,
                        is_public: is_go_exported(name),
                        is_test: name.contains("Test"),
                    });
                }
            }
        }
    }

    /// Extract types from source code
    fn extract_types(&self, content: &str, language: &str) -> Vec<TypeDetail> {
        let mut types = Vec::new();

        match language {
            "rust" => self.extract_rust_types(content, &mut types),
            "typescript" => self.extract_ts_types(content, &mut types),
            _ => {}
        }

        types
    }

    /// Extract Rust types
    fn extract_rust_types(&self, content: &str, types: &mut Vec<TypeDetail>) {
        let lines: Vec<&str> = content.lines().collect();

        for line in lines {
            let trimmed = line.trim();

            if trimmed.starts_with("pub struct ") || trimmed.starts_with("struct ") {
                if let Some(name_end) = trimmed.find('{') {
                    let name_start = if trimmed.starts_with("pub ") { 10 } else { 7 };
                    let name = trimmed[name_start..name_end].trim();

                    types.push(TypeDetail {
                        name: name.to_string(),
                        kind: TypeKind::Struct,
                        fields: Vec::new(), // Would need parsing
                        methods: Vec::new(),
                        doc_comment: None,
                    });
                }
            }

            if trimmed.starts_with("pub enum ") || trimmed.starts_with("enum ") {
                if let Some(name_end) = trimmed.find('{') {
                    let name_start = if trimmed.starts_with("pub ") { 9 } else { 5 };
                    let name = trimmed[name_start..name_end].trim();

                    types.push(TypeDetail {
                        name: name.to_string(),
                        kind: TypeKind::Enum,
                        fields: Vec::new(),
                        methods: Vec::new(),
                        doc_comment: None,
                    });
                }
            }
        }
    }

    /// Extract TypeScript types
    fn extract_ts_types(&self, content: &str, types: &mut Vec<TypeDetail>) {
        let lines: Vec<&str> = content.lines().collect();

        for line in lines {
            let trimmed = line.trim();

            if trimmed.starts_with("export interface ") || trimmed.starts_with("interface ") {
                if let Some(name_end) = trimmed.find('{') {
                    let name_start = if trimmed.starts_with("export ") {
                        17
                    } else {
                        10
                    };
                    let name = trimmed[name_start..name_end].trim();

                    types.push(TypeDetail {
                        name: name.to_string(),
                        kind: TypeKind::Interface,
                        fields: Vec::new(),
                        methods: Vec::new(),
                        doc_comment: None,
                    });
                }
            }

            if trimmed.starts_with("export type ") || trimmed.starts_with("type ") {
                if let Some(name_end) = trimmed.find('=') {
                    let name_start = if trimmed.starts_with("export ") {
                        12
                    } else {
                        5
                    };
                    let name = trimmed[name_start..name_end].trim();

                    types.push(TypeDetail {
                        name: name.to_string(),
                        kind: TypeKind::Primitive,
                        fields: Vec::new(),
                        methods: Vec::new(),
                        doc_comment: None,
                    });
                }
            }
        }
    }

    /// Extract imports from source code
    fn extract_imports(&self, content: &str, language: &str) -> Vec<String> {
        let mut imports = Vec::new();

        match language {
            "rust" => {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if let Some(import) = trimmed.strip_prefix("use ") {
                        imports.push(import.trim().to_string());
                    }
                }
            }
            "typescript" | "javascript" => {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with("import ") {
                        imports.push(trimmed.to_string());
                    }
                }
            }
            "python" => {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.starts_with("import ") || trimmed.starts_with("from ") {
                        imports.push(trimmed.to_string());
                    }
                }
            }
            _ => {}
        }

        imports
    }

    /// Extract parameters from function signature
    fn extract_parameters_from_signature(&self, signature: &str) -> Vec<ParameterDetail> {
        let mut params = Vec::new();

        if let Some(params_start) = signature.find('(') {
            if let Some(params_end) = signature[params_start..].find(')') {
                let params_str = &signature[params_start + 1..params_start + params_end];

                for param in params_str.split(',') {
                    let param = param.trim();
                    if !param.is_empty() {
                        let parts: Vec<&str> = param.split(':').collect();
                        let name = parts[0].trim();
                        let param_type = if parts.len() > 1 {
                            parts[1].trim()
                        } else {
                            "unknown"
                        };

                        params.push(ParameterDetail {
                            name: name.to_string(),
                            param_type: param_type.to_string(),
                            is_optional: param_type.contains("Option"),
                        });
                    }
                }
            }
        }

        params
    }

    /// Extract documentation comment
    fn extract_doc_comment(&self, lines: &[&str], line_index: usize) -> Option<String> {
        if line_index == 0 {
            return None;
        }

        let mut doc_lines = Vec::new();
        let mut i = line_index - 1;

        while i > 0 {
            let line = lines[i].trim();
            if let Some(doc_comment) = line
                .strip_prefix("///")
                .or_else(|| line.strip_prefix("//!"))
            {
                doc_lines.push(doc_comment.trim().to_string());
                i -= 1;
            } else if let Some(comment) = line.strip_prefix("//") {
                doc_lines.push(comment.trim().to_string());
                i -= 1;
            } else {
                break;
            }
        }

        if doc_lines.is_empty() {
            None
        } else {
            doc_lines.reverse();
            Some(doc_lines.join("\n"))
        }
    }

    /// Calculate code complexity (simplified)
    fn calculate_complexity(&self, content: &str, functions: &[FunctionDetail]) -> f64 {
        let lines = content.lines().count();
        let func_count = functions.len();

        // Simple complexity metric
        let base_complexity = if lines > 0 {
            (func_count as f64) / (lines as f64) * 100.0
        } else {
            0.0
        };

        // Count control structures
        let control_structures = content.matches("if ").count()
            + content.matches("for ").count()
            + content.matches("while ").count()
            + content.matches("match ").count();

        let control_complexity = (control_structures as f64) / (lines.max(1) as f64) * 50.0;

        (base_complexity + control_complexity).min(10.0)
    }

    /// Extract dependencies from package files
    fn extract_dependencies(&mut self, project_root: &Path) -> Result<()> {
        // Cargo.toml for Rust
        if let Ok(cargo_toml) = fs::read_to_string(project_root.join("Cargo.toml")) {
            self.parse_cargo_toml(&cargo_toml);
        }

        // package.json for Node.js
        if let Ok(package_json) = fs::read_to_string(project_root.join("package.json")) {
            self.parse_package_json(&package_json);
        }

        // requirements.txt for Python
        if let Ok(requirements) = fs::read_to_string(project_root.join("requirements.txt")) {
            self.parse_requirements_txt(&requirements);
        }

        // go.mod for Go
        if let Ok(go_mod) = fs::read_to_string(project_root.join("go.mod")) {
            self.parse_go_mod(&go_mod);
        }

        Ok(())
    }

    /// Parse Cargo.toml
    fn parse_cargo_toml(&mut self, content: &str) {
        // Simplified parsing - in production use toml crate
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("name = ") {
                // Skip project name
            } else if trimmed.contains("= ") && !trimmed.starts_with('#') {
                let parts: Vec<&str> = trimmed.split(" = ").collect();
                if parts.len() == 2 {
                    let name = parts[0].trim();
                    let version = parts[1].trim().replace('\"', "");

                    self.dependencies.insert(
                        name.to_string(),
                        Dependency {
                            name: name.to_string(),
                            version,
                            source: DependencySource::Cargo,
                            purpose: "unknown".to_string(),
                            security_risk: 0.0,
                            last_updated: chrono::Utc::now().to_rfc3339(),
                        },
                    );
                }
            }
        }
    }

    /// Parse package.json
    fn parse_package_json(&mut self, content: &str) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(content) {
            if let Some(deps) = json.get("dependencies").and_then(|d| d.as_object()) {
                for (name, version) in deps {
                    if let Some(version_str) = version.as_str() {
                        self.dependencies.insert(
                            name.clone(),
                            Dependency {
                                name: name.clone(),
                                version: version_str.to_string(),
                                source: DependencySource::Npm,
                                purpose: "unknown".to_string(),
                                security_risk: 0.0,
                                last_updated: chrono::Utc::now().to_rfc3339(),
                            },
                        );
                    }
                }
            }
        }
    }

    /// Parse requirements.txt
    fn parse_requirements_txt(&mut self, content: &str) {
        for line in content.lines() {
            let trimmed = line.trim();
            if !trimmed.is_empty() && !trimmed.starts_with('#') {
                let parts: Vec<&str> = trimmed.split("==").collect();
                let name = parts[0].trim();
                let version = if parts.len() > 1 {
                    parts[1].trim()
                } else {
                    "latest"
                };

                self.dependencies.insert(
                    name.to_string(),
                    Dependency {
                        name: name.to_string(),
                        version: version.to_string(),
                        source: DependencySource::Pip,
                        purpose: "unknown".to_string(),
                        security_risk: 0.0,
                        last_updated: chrono::Utc::now().to_rfc3339(),
                    },
                );
            }
        }
    }

    /// Parse go.mod
    fn parse_go_mod(&mut self, content: &str) {
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("require ") {
                let parts: Vec<&str> = trimmed.split_whitespace().collect();
                if parts.len() >= 3 {
                    let name = parts[1];
                    let version = parts[2];

                    self.dependencies.insert(
                        name.to_string(),
                        Dependency {
                            name: name.to_string(),
                            version: version.to_string(),
                            source: DependencySource::GoMod,
                            purpose: "unknown".to_string(),
                            security_risk: 0.0,
                            last_updated: chrono::Utc::now().to_rfc3339(),
                        },
                    );
                }
            }
        }
    }

    /// Build code relationships
    fn build_relationships(&mut self) -> Result<()> {
        for (module_path, module) in &self.modules {
            for import in &module.imports {
                // Try to find imported module
                for (other_path, other_module) in &self.modules {
                    if import.contains(other_module.path.replace('/', "::").as_str())
                        || other_module.path.contains(import)
                    {
                        self.relationships.push(CodeRelationship {
                            from_module: module_path.clone(),
                            to_module: other_path.clone(),
                            relationship_type: RelationshipType::Imports,
                            strength: 0.8,
                        });
                    }
                }
            }
        }

        Ok(())
    }

    /// Extract code patterns
    fn extract_patterns(&mut self) -> Result<()> {
        // Analyze functions to find common patterns
        let mut function_patterns: HashMap<String, usize> = HashMap::new();

        for implementations in self.functions.values() {
            for impl_func in implementations {
                // Pattern: function name structure
                if impl_func.name.contains("_") {
                    let pattern = impl_func.name.split('_').next().unwrap_or("unknown");
                    *function_patterns.entry(pattern.to_string()).or_insert(0) += 1;
                }
            }
        }

        // Convert to code patterns
        for (pattern, count) in function_patterns {
            let frequency = count as f64 / self.functions.len().max(1) as f64;

            self.language_patterns
                .entry("common".to_string())
                .or_default()
                .push(CodePattern {
                    pattern_type: "naming_convention".to_string(),
                    description: format!("Pattern: {}_* naming convention", pattern),
                    examples: vec![format!("{}_something", pattern)],
                    frequency,
                    success_rate: 0.7,
                });
        }

        Ok(())
    }

    /// Build style guides
    fn build_style_guides(&mut self) -> Result<()> {
        // Analyze naming conventions
        let mut naming_conventions: HashMap<String, String> = HashMap::new();

        for implementations in self.functions.values() {
            for func in implementations {
                let first_char_upper = func.name.chars().next().map_or(false, |c| c.is_uppercase());
                if func.name.contains('_') && !first_char_upper {
                    naming_conventions.insert("functions".to_string(), "snake_case".to_string());
                } else if first_char_upper {
                    naming_conventions.insert("functions".to_string(), "PascalCase".to_string());
                }
            }
        }

        // Create style guide for each language
        for language in self.language_patterns.keys() {
            self.style_guides.insert(
                language.clone(),
                StyleGuideInfo {
                    naming_conventions: naming_conventions.clone(),
                    formatting_rules: vec![
                        "Max line length: 100 characters".to_string(),
                        "Indent with 4 spaces".to_string(),
                    ],
                    best_practices: vec![
                        "Keep functions short and focused".to_string(),
                        "Use descriptive names".to_string(),
                    ],
                    anti_patterns: vec![
                        "Avoid deeply nested code".to_string(),
                        "Don't use magic numbers".to_string(),
                    ],
                    common_mistakes: vec![
                        "Inconsistent naming".to_string(),
                        "Missing error handling".to_string(),
                    ],
                },
            );
        }

        Ok(())
    }

    /// Get code context for a query
    pub async fn get_context_for_query(
        &self,
        query: &str,
        _agent_role: &str,
    ) -> Result<CodeContext> {
        let query_lower = query.to_lowercase();

        // Find relevant modules
        let relevant_modules: Vec<CodeModule> = self
            .modules
            .values()
            .filter(|module| {
                module.path.to_lowercase().contains(&query_lower)
                    || module.language.to_lowercase().contains(&query_lower)
                    || module
                        .functions
                        .iter()
                        .any(|f| f.name.to_lowercase().contains(&query_lower))
            })
            .cloned()
            .collect();

        // Find relevant functions
        let relevant_functions: Vec<FunctionDetail> = self
            .functions
            .values()
            .flat_map(|funcs| funcs.iter())
            .filter(|func| func.name.to_lowercase().contains(&query_lower))
            .cloned()
            .collect();

        // Get style guide for agent role
        let style_guide =
            self.style_guides
                .get("common")
                .cloned()
                .unwrap_or_else(|| StyleGuideInfo {
                    naming_conventions: HashMap::new(),
                    formatting_rules: Vec::new(),
                    best_practices: Vec::new(),
                    anti_patterns: Vec::new(),
                    common_mistakes: Vec::new(),
                });

        Ok(CodeContext {
            relevant_modules,
            relevant_functions,
            dependencies: self.dependencies.values().cloned().collect(),
            code_patterns: self
                .language_patterns
                .values()
                .flat_map(|p| p.clone())
                .collect(),
            style_guide,
        })
    }

    /// Get code knowledge status
    pub fn get_status(&self) -> CodeKnowledgeStatus {
        CodeKnowledgeStatus {
            total_modules: self.modules.len(),
            total_functions: self.functions.values().map(|v| v.len()).sum(),
            languages: self.modules.values().map(|m| (m.language.clone(), 1)).fold(
                HashMap::new(),
                |mut acc, (lang, count)| {
                    *acc.entry(lang).or_insert(0) += count;
                    acc
                },
            ),
            total_dependencies: self.dependencies.len(),
            scan_duration_ms: 0, // Would need to track during scan
        }
    }
}

/// Check if Go function is exported
fn is_go_exported(name: &str) -> bool {
    name.chars()
        .next()
        .map(|c| c.is_uppercase())
        .unwrap_or(false)
}

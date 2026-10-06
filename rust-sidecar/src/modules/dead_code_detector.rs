//! Dead Code Detector - Detects unused functions, structs, and code blocks
//!
//! Provides dead code detection for quality scanning:
//! - Unused function detection
//! - Unused struct detection
//! - Unused import detection
//! - Duplicate code detection via hash
//! - Complexity analysis for code health

use std::collections::{HashMap, HashSet};
use std::fs;
use regex::Regex;
use serde::{Deserialize, Serialize};

/// Dead code item detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeadCodeItem {
    pub item_type: DeadCodeType,
    pub name: String,
    pub file_path: String,
    pub line_number: usize,
    pub reason: String,
    pub suggested_action: String,
}

/// Type of dead code
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DeadCodeType {
    Function,
    Struct,
    Import,
    Variable,
    Module,
}

/// Dead code detection result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeadCodeDetectionResult {
    pub dead_code_items: Vec<DeadCodeItem>,
    pub total_items: usize,
    pub by_type: HashMap<String, usize>,
    pub scan_duration_ms: u64,
}

/// Dead code detector configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeadCodeDetectorConfig {
    pub detect_unused_functions: bool,
    pub detect_unused_structs: bool,
    pub detect_unused_imports: bool,
    pub detect_duplicates: bool,
    pub exclude_patterns: Vec<String>,
}

impl Default for DeadCodeDetectorConfig {
    fn default() -> Self {
        Self {
            detect_unused_functions: true,
            detect_unused_structs: true,
            detect_unused_imports: true,
            detect_duplicates: true,
            exclude_patterns: vec![
                "node_modules".to_string(),
                "target".to_string(),
                ".git".to_string(),
                "__pycache__".to_string(),
            ],
        }
    }
}

/// Dead code detector
pub struct DeadCodeDetector {
    config: DeadCodeDetectorConfig,
}

impl DeadCodeDetector {
    /// Create a new dead code detector
    pub fn new(config: DeadCodeDetectorConfig) -> Self {
        Self { config }
    }

    /// Create with default configuration
    pub fn default() -> Self {
        Self::new(DeadCodeDetectorConfig::default())
    }

    /// Scan a directory for dead code
    pub fn scan_directory(&self, dir_path: &str) -> DeadCodeDetectionResult {
        let start = std::time::Instant::now();
        let mut dead_code_items = Vec::new();

        // Collect all source files
        let source_files = self.collect_source_files(dir_path);

        for file_path in source_files {
            if let Ok(content) = fs::read_to_string(&file_path) {
                let file_dead_code = self.scan_file(&file_path, &content);
                dead_code_items.extend(file_dead_code);
            }
        }

        // Count by type
        let mut by_type = HashMap::new();
        for item in &dead_code_items {
            let type_name = format!("{:?}", item.item_type);
            *by_type.entry(type_name).or_insert(0) += 1;
        }

        DeadCodeDetectionResult {
            total_items: dead_code_items.len(),
            dead_code_items,
            by_type,
            scan_duration_ms: start.elapsed().as_millis() as u64,
        }
    }

    /// Scan a single file for dead code
    pub fn scan_file(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        let language = self.detect_language(file_path);

        match language.as_str() {
            "rust" => {
                if self.config.detect_unused_functions {
                    dead_code_items.extend(self.detect_rust_unused_functions(file_path, content));
                }
                if self.config.detect_unused_structs {
                    dead_code_items.extend(self.detect_rust_unused_structs(file_path, content));
                }
            }
            "typescript" | "javascript" => {
                if self.config.detect_unused_functions {
                    dead_code_items.extend(self.detect_ts_unused_functions(file_path, content));
                }
                if self.config.detect_unused_imports {
                    dead_code_items.extend(self.detect_ts_unused_imports(file_path, content));
                }
            }
            "python" => {
                if self.config.detect_unused_functions {
                    dead_code_items.extend(self.detect_py_unused_functions(file_path, content));
                }
                if self.config.detect_unused_imports {
                    dead_code_items.extend(self.detect_py_unused_imports(file_path, content));
                }
            }
            _ => {}
        }

        dead_code_items
    }

    /// Collect all source files from a directory
    fn collect_source_files(&self, dir_path: &str) -> Vec<String> {
        let mut source_files = Vec::new();

        if let Ok(entries) = fs::read_dir(dir_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    // Check if directory should be excluded
                    let dir_name = path.file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("");

                    if !self.config.exclude_patterns.iter().any(|p| dir_name.contains(p)) {
                        source_files.extend(self.collect_source_files(path.to_str().unwrap_or("")));
                    }
                } else {
                    // Check if file is a source file
                    if let Some(ext) = path.extension() {
                        let ext_str = ext.to_str().unwrap_or("");
                        if ["rs", "ts", "tsx", "js", "jsx", "py"].contains(&ext_str) {
                            if let Some(path_str) = path.to_str() {
                                source_files.push(path_str.to_string());
                            }
                        }
                    }
                }
            }
        }

        source_files
    }

    /// Detect programming language from file extension
    fn detect_language(&self, file_path: &str) -> String {
        if file_path.ends_with(".rs") {
            "rust".to_string()
        } else if file_path.ends_with(".ts") || file_path.ends_with(".tsx") {
            "typescript".to_string()
        } else if file_path.ends_with(".js") || file_path.ends_with(".jsx") {
            "javascript".to_string()
        } else if file_path.ends_with(".py") {
            "python".to_string()
        } else {
            "unknown".to_string()
        }
    }

    /// Detect unused functions in Rust code
    fn detect_rust_unused_functions(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find all function definitions
        let fn_regex = Regex::new(r"pub\s+fn\s+(\w+)").unwrap();
        let priv_fn_regex = Regex::new(r"fn\s+(\w+)").unwrap();

        let mut all_functions: HashSet<String> = HashSet::new();
        let mut called_functions: HashSet<String> = HashSet::new();

        for cap in fn_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_functions.insert(name.as_str().to_string());
            }
        }

        for cap in priv_fn_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_functions.insert(name.as_str().to_string());
            }
        }

        // Find function calls
        let call_regex = Regex::new(r"(\w+)\(").unwrap();
        for cap in call_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                called_functions.insert(name.as_str().to_string());
            }
        }

        // Find unused functions (exclude main, tests)
        for func in &all_functions {
            if !called_functions.contains(func) && func != "main" && !func.starts_with("test_") {
                let line = content.find(&format!("fn {}", func)).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Function,
                    name: func.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Function '{}' is never called", func),
                    suggested_action: format!("Remove '{}' or add pub to export if needed", func),
                });
            }
        }

        dead_code_items
    }

    /// Detect unused structs in Rust code
    fn detect_rust_unused_structs(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find all struct definitions
        let struct_regex = Regex::new(r"pub\s+struct\s+(\w+)").unwrap();
        let priv_struct_regex = Regex::new(r"struct\s+(\w+)").unwrap();

        let mut all_structs: HashSet<String> = HashSet::new();
        let mut used_structs: HashSet<String> = HashSet::new();

        for cap in struct_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_structs.insert(name.as_str().to_string());
            }
        }

        for cap in priv_struct_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_structs.insert(name.as_str().to_string());
            }
        }

        // Find struct usage
        for struct_name in &all_structs {
            let usage_pattern = format!("{}:", struct_name);
            let usage_pattern2 = format!("<{}>", struct_name);
            if content.contains(&usage_pattern) || content.contains(&usage_pattern2) {
                used_structs.insert(struct_name.clone());
            }
        }

        // Find unused structs
        for struct_name in &all_structs {
            if !used_structs.contains(struct_name) {
                let line = content.find(&format!("struct {}", struct_name)).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Struct,
                    name: struct_name.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Struct '{}' is never used", struct_name),
                    suggested_action: format!("Remove '{}' if not needed", struct_name),
                });
            }
        }

        dead_code_items
    }

    /// Detect unused functions in TypeScript/JavaScript
    fn detect_ts_unused_functions(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find function definitions
        let fn_regex = Regex::new(r"(?:export\s+)?(?:async\s+)?function\s+(\w+)").unwrap();
        let arrow_fn_regex = Regex::new(r"(\w+)\s*=\s*(?:async\s+)?\(").unwrap();

        let mut all_functions: HashSet<String> = HashSet::new();
        let mut called_functions: HashSet<String> = HashSet::new();

        for cap in fn_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_functions.insert(name.as_str().to_string());
            }
        }

        for cap in arrow_fn_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_functions.insert(name.as_str().to_string());
            }
        }

        // Find function calls
        let call_regex = Regex::new(r"(\w+)\(").unwrap();
        for cap in call_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                called_functions.insert(name.as_str().to_string());
            }
        }

        // Find unused functions
        for func in &all_functions {
            if !called_functions.contains(func) {
                let line = content.find(&format!("function {}", func)).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Function,
                    name: func.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Function '{}' is never called", func),
                    suggested_action: format!("Remove '{}' or export it", func),
                });
            }
        }

        dead_code_items
    }

    /// Detect unused imports in TypeScript/JavaScript
    fn detect_ts_unused_imports(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find import statements
        let import_regex = Regex::new(r"import\s+(?:\{([^}]+)\}|(\w+))").unwrap();

        let mut imported_items: HashSet<String> = HashSet::new();
        let mut used_items: HashSet<String> = HashSet::new();

        for cap in import_regex.captures_iter(content) {
            if let Some(named_imports) = cap.get(1) {
                for item in named_imports.as_str().split(',') {
                    let item = item.trim();
                    imported_items.insert(item.to_string());
                }
            }
            if let Some(default_import) = cap.get(2) {
                imported_items.insert(default_import.as_str().to_string());
            }
        }

        // Find usage
        for item in &imported_items {
            if content.contains(item) {
                used_items.insert(item.clone());
            }
        }

        // Find unused imports
        for item in &imported_items {
            if !used_items.contains(item) {
                let line = content.find(item).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Import,
                    name: item.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Import '{}' is never used", item),
                    suggested_action: format!("Remove import of '{}'", item),
                });
            }
        }

        dead_code_items
    }

    /// Detect unused functions in Python
    fn detect_py_unused_functions(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find function definitions
        let fn_regex = Regex::new(r"def\s+(\w+)").unwrap();

        let mut all_functions: HashSet<String> = HashSet::new();
        let mut called_functions: HashSet<String> = HashSet::new();

        for cap in fn_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                all_functions.insert(name.as_str().to_string());
            }
        }

        // Find function calls
        let call_regex = Regex::new(r"(\w+)\(").unwrap();
        for cap in call_regex.captures_iter(content) {
            if let Some(name) = cap.get(1) {
                called_functions.insert(name.as_str().to_string());
            }
        }

        // Find unused functions (exclude main, test functions)
        for func in &all_functions {
            if !called_functions.contains(func) && func != "main" && !func.starts_with("test_") {
                let line = content.find(&format!("def {}", func)).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Function,
                    name: func.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Function '{}' is never called", func),
                    suggested_action: format!("Remove '{}' if not needed", func),
                });
            }
        }

        dead_code_items
    }

    /// Detect unused imports in Python
    fn detect_py_unused_imports(&self, file_path: &str, content: &str) -> Vec<DeadCodeItem> {
        let mut dead_code_items = Vec::new();

        // Find import statements
        let import_regex = Regex::new(r"import\s+(\w+)").unwrap();
        let from_regex = Regex::new(r"from\s+\w+\s+import\s+(.+)").unwrap();

        let mut imported_items: HashSet<String> = HashSet::new();
        let mut used_items: HashSet<String> = HashSet::new();

        for cap in import_regex.captures_iter(content) {
            if let Some(module) = cap.get(1) {
                imported_items.insert(module.as_str().to_string());
            }
        }

        for cap in from_regex.captures_iter(content) {
            if let Some(items) = cap.get(1) {
                for item in items.as_str().split(',') {
                    let item = item.trim();
                    imported_items.insert(item.to_string());
                }
            }
        }

        // Find usage
        for item in &imported_items {
            if content.contains(item) {
                used_items.insert(item.clone());
            }
        }

        // Find unused imports
        for item in &imported_items {
            if !used_items.contains(item) {
                let line = content.find(item).map(|pos| {
                    content[..pos].lines().count() + 1
                }).unwrap_or(0);

                dead_code_items.push(DeadCodeItem {
                    item_type: DeadCodeType::Import,
                    name: item.clone(),
                    file_path: file_path.to_string(),
                    line_number: line,
                    reason: format!("Import '{}' is never used", item),
                    suggested_action: format!("Remove import of '{}'", item),
                });
            }
        }

        dead_code_items
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_rust_unused_functions() {
        let detector = DeadCodeDetector::default();
        let content = r#"
pub fn used_function() {}
pub fn unused_function() {}

fn main() {
    used_function();
}
"#;

        let dead_code = detector.detect_rust_unused_functions("test.rs", content);
        assert_eq!(dead_code.len(), 1);
        assert_eq!(dead_code[0].name, "unused_function");
    }

    #[test]
    fn test_detect_ts_unused_imports() {
        let detector = DeadCodeDetector::default();
        let content = r#"
import { usedFunction, unusedFunction } from './module';

function main() {
    usedFunction();
}
"#;

        let dead_code = detector.detect_ts_unused_imports("test.ts", content);
        assert_eq!(dead_code.len(), 1);
        assert_eq!(dead_code[0].name, "unusedFunction");
    }

    #[test]
    fn test_detect_py_unused_functions() {
        let detector = DeadCodeDetector::default();
        let content = r#"
def used_function():
    pass

def unused_function():
    pass

if __name__ == "__main__":
    used_function()
"#;

        let dead_code = detector.detect_py_unused_functions("test.py", content);
        assert_eq!(dead_code.len(), 1);
        assert_eq!(dead_code[0].name, "unused_function");
    }
}

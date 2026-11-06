/// Rust Naming Convention Validator
/// 
/// Validates:
/// - Module names: snake_case
/// - Structs/Enums/Traits: PascalCase
/// - Functions: snake_case
/// - Constants: SCREAMING_SNAKE_CASE
/// - Suffixes: Engine, Predictor, Orchestrator
/// 
/// Usage: cargo run --bin naming-validator -- --check <path> [--fix]

use regex::Regex;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

#[derive(Debug, Clone)]
struct NamingViolation {
    file_path: String,
    line_number: usize,
    violation_type: String,
    found_name: String,
    expected_pattern: String,
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    
    if args.len() < 2 {
        eprintln!("Usage: naming-validator --check <path> [--fix]");
        std::process::exit(1);
    }

    let path = &args[2];
    let fix = args.contains(&"--fix".to_string());

    println!("🔍 Scanning Rust naming conventions in: {}", path);

    let mut violations = Vec::new();
    scan_directory(path, &mut violations);

    if violations.is_empty() {
        println!("✅ No naming violations found!");
        return;
    }

    println!("\n⚠️  Found {} naming violations:\n", violations.len());

    for violation in &violations {
        println!(
            "{}:{}",
            violation.file_path, violation.line_number
        );
        println!("  Type: {}", violation.violation_type);
        println!("  Found: {}", violation.found_name);
        println!("  Expected pattern: {}", violation.expected_pattern);
        println!();
    }

    if fix {
        println!("🔧 Auto-fixing is not implemented yet.");
    }

    std::process::exit(1);
}

fn scan_directory(root: &str, violations: &mut Vec<NamingViolation>) {
    for entry in WalkDir::new(root)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.path().extension().map_or(false, |ext| ext == "rs"))
    {
        let path = entry.path();
        if let Ok(content) = fs::read_to_string(path) {
            scan_file(&content, &path.to_string_lossy(), violations);
        }
    }
}

fn scan_file(content: &str, file_path: &str, violations: &mut Vec<NamingViolation>) {
    let lines: Vec<&str> = content.lines().collect();

    // Regex patterns
    let mod_regex = Regex::new(r"pub\s+mod\s+(\w+)").unwrap();
    let struct_regex = Regex::new(r"pub\s+struct\s+(\w+)").unwrap();
    let enum_regex = Regex::new(r"pub\s+enum\s+(\w+)").unwrap();
    let trait_regex = Regex::new(r"pub\s+trait\s+(\w+)").unwrap();
    let fn_regex = Regex::new(r"pub\s+fn\s+(\w+)").unwrap();
    let const_regex = Regex::new(r"pub\s+const\s+(\w+)").unwrap();

    for (line_num, line) in lines.iter().enumerate() {
        // Check module names (snake_case)
        for cap in mod_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_snake_case(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid module name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "snake_case".to_string(),
                });
            }
        }

        // Check struct names (PascalCase)
        for cap in struct_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_pascal_case(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid struct name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "PascalCase".to_string(),
                });
            }
        }

        // Check enum names (PascalCase)
        for cap in enum_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_pascal_case(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid enum name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "PascalCase".to_string(),
                });
            }
        }

        // Check trait names (PascalCase)
        for cap in trait_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_pascal_case(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid trait name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "PascalCase".to_string(),
                });
            }
        }

        // Check function names (snake_case)
        for cap in fn_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_snake_case(name) && !is_test_fn(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid function name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "snake_case".to_string(),
                });
            }
        }

        // Check const names (SCREAMING_SNAKE_CASE)
        for cap in const_regex.captures_iter(line) {
            let name = &cap[1];
            if !is_screaming_snake_case(name) {
                violations.push(NamingViolation {
                    file_path: file_path.to_string(),
                    line_number: line_num + 1,
                    violation_type: "Invalid constant name".to_string(),
                    found_name: name.to_string(),
                    expected_pattern: "SCREAMING_SNAKE_CASE".to_string(),
                });
            }
        }

        // Check for Engine/Predictor suffixes in struct names
        for cap in struct_regex.captures_iter(line) {
            let name = &cap[1];
            check_engine_suffix(name, file_path, line_num + 1, violations);
        }
    }
}

fn is_snake_case(s: &str) -> bool {
    Regex::new(r"^[a-z][a-z0-9_]*$").unwrap().is_match(s)
}

fn is_pascal_case(s: &str) -> bool {
    Regex::new(r"^[A-Z][a-zA-Z0-9]*$").unwrap().is_match(s)
}

fn is_screaming_snake_case(s: &str) -> bool {
    Regex::new(r"^[A-Z][A-Z0-9_]*$").unwrap().is_match(s)
}

fn is_test_fn(name: &str) -> bool {
    name.starts_with("test_") || name == "main"
}

fn check_engine_suffix(name: &str, file_path: &str, line_num: usize, violations: &mut Vec<NamingViolation>) {
    // If struct looks like a predictor, suggest Predictor suffix
    if name.contains("Predict") && !name.ends_with("Predictor") {
        violations.push(NamingViolation {
            file_path: file_path.to_string(),
            line_number: line_num,
            violation_type: "Missing Predictor suffix".to_string(),
            found_name: name.to_string(),
            expected_pattern: format!("{}Predictor", name),
        });
    }

    // If struct looks like a general engine, suggest Engine suffix
    if (name.contains("Processor") || name.contains("Manager") || name.contains("Analyzer"))
        && !name.ends_with("Engine")
        && !name.ends_with("Processor")
        && !name.ends_with("Manager")
        && !name.ends_with("Analyzer")
    {
        violations.push(NamingViolation {
            file_path: file_path.to_string(),
            line_number: line_num,
            violation_type: "Consider using Engine suffix".to_string(),
            found_name: name.to_string(),
            expected_pattern: format!("{}Engine", name),
        });
    }
}

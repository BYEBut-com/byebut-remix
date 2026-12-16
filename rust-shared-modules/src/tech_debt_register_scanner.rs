//! Technical Debt Register Scanner - Scan for markers, stray files, and unused attributes
//!
//! Detects TODO, FIXME, HACK, XXX markers, #[allow(unused)], stray files, and prioritizes by module.

use crate::tech_debt_register::{
    CriticalModuleAlert, DebtEntry, DebtRegisterReport, DebtStatus, Priority, RegisterConfig,
    StrayFileEntry,
};
use regex::Regex;
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

/// Scan directory for debt markers
pub fn scan_debt_markers(root_path: &str, config: &RegisterConfig) -> Vec<DebtEntry> {
    let mut entries = Vec::new();

    for entry in WalkDir::new(root_path)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| {
            e.path()
                .extension()
                .and_then(|ext| ext.to_str())
                .map(|ext| config.scan_extensions.iter().any(|e| e.ends_with(ext)))
                .unwrap_or(false)
        })
    {
        let path = entry.path();
        if let Ok(content) = fs::read_to_string(path) {
            scan_file_markers(&content, path, config, &mut entries);
        }
    }

    entries
}

/// Scan individual file for markers
fn scan_file_markers(
    content: &str,
    path: &Path,
    _config: &RegisterConfig,
    entries: &mut Vec<DebtEntry>,
) {
    // Regex for debt markers: TODO, FIXME, HACK, XXX
    let marker_regex = Regex::new(r"(TODO|FIXME|HACK|XXX)[:\s]+(.+?)(?:\n|$)")
        .unwrap_or_else(|_| Regex::new(r"TODO").expect("|_| Regex::new(r'TODO') must succeed"));

    // Regex for #[allow(unused)]
    let allow_regex =
        Regex::new(r"#\[allow\(unused\)\]").unwrap_or_else(|_| Regex::new(r"allow").expect("|_| Regex::new(r'allow') must succeed"));

    for (line_num, line) in content.lines().enumerate() {
        // Check for debt markers
        for cap in marker_regex.captures_iter(line) {
            let marker_type = cap[1].to_string();
            let comment = cap[2].trim().to_string();
            let priority = classify_priority(&path.to_string_lossy(), &marker_type);

            entries.push(DebtEntry {
                file_path: path.to_string_lossy().to_string(),
                line_number: line_num + 1,
                marker_type,
                comment_text: comment,
                severity: "MEDIUM".to_string(),
                priority,
                status: DebtStatus::Open,
                first_seen: chrono::Utc::now().to_rfc3339(),
                resolved_at: None,
                resolution_commit: None,
            });
        }

        // Check for #[allow(unused)]
        if allow_regex.is_match(line) {
            entries.push(DebtEntry {
                file_path: path.to_string_lossy().to_string(),
                line_number: line_num + 1,
                marker_type: "#[allow(unused)]".to_string(),
                comment_text: "Unused attribute suppression".to_string(),
                severity: "LOW".to_string(),
                priority: Priority::Baja,
                status: DebtStatus::Open,
                first_seen: chrono::Utc::now().to_rfc3339(),
                resolved_at: None,
                resolution_commit: None,
            });
        }
    }
}

/// Scan root directory for stray files
pub fn scan_stray_files(root_path: &str, config: &RegisterConfig) -> Vec<StrayFileEntry> {
    let mut stray_files = Vec::new();

    for entry in WalkDir::new(root_path)
        .max_depth(1)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_file())
    {
        let path = entry.path();
        let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");

        // Check against stray patterns
        for pattern in &config.stray_patterns {
            if matches_pattern(file_name, pattern) {
                // Check if in version control (simple git ls-files simulation)
                let in_version_control = is_in_git(path);

                stray_files.push(StrayFileEntry {
                    file_path: path.to_string_lossy().to_string(),
                    pattern_matched: pattern.clone(),
                    in_version_control,
                    deletion_commit: None,
                });
                break;
            }
        }
    }

    stray_files
}

/// Classify priority based on filename and marker type
fn classify_priority(file_path: &str, marker_type: &str) -> Priority {
    // Critical files get higher priority
    let critical_files = ["main.rs", "central_nervous_system.rs", "executor.rs"];
    let is_critical = critical_files.iter().any(|f| file_path.ends_with(f));

    if is_critical {
        return Priority::Critica;
    }

    // Security-related keywords get high priority
    let security_keywords = ["security", "crypto", "auth"];
    let has_security = security_keywords
        .iter()
        .any(|kw| file_path.to_lowercase().contains(kw));

    if has_security {
        return Priority::Alta;
    }

    // Default priorities by marker type
    match marker_type {
        "FIXME" | "HACK" => Priority::Alta,
        "TODO" => Priority::Media,
        "XXX" => Priority::Baja,
        _ => Priority::Media,
    }
}

/// Check if file is in git
fn is_in_git(path: &Path) -> bool {
    // Simple simulation: assume common patterns are tracked
    let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    !matches_pattern(file_name, "test-*")
}

/// Pattern matching with wildcard support
fn matches_pattern(file_name: &str, pattern: &str) -> bool {
    if pattern.contains('*') {
        let parts: Vec<&str> = pattern.split('*').collect();
        if parts.len() == 2 {
            let (prefix, suffix) = (parts[0], parts[1]);
            return file_name.starts_with(prefix) && file_name.ends_with(suffix);
        }
    }
    file_name == pattern
}

/// Generate debt report from scan
pub fn generate_report(root_path: &str, config: &RegisterConfig) -> DebtRegisterReport {
    let mut report = DebtRegisterReport::new();

    // Scan debt markers
    report.entries = scan_debt_markers(root_path, config);

    // Scan stray files
    report.stray_files = scan_stray_files(root_path, config);

    // Detect critical module alerts (modules with >threshold TODOs)
    let mut module_todo_counts: HashMap<String, usize> = HashMap::new();
    for entry in &report.entries {
        if entry.marker_type == "TODO" {
            let module = Path::new(&entry.file_path)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("unknown")
                .to_string();
            *module_todo_counts.entry(module).or_insert(0) += 1;
        }
    }

    for (module_name, count) in module_todo_counts {
        if config.critical_module_names.contains(&module_name)
            && count > config.critical_todo_threshold
        {
            report.critical_alerts.push(CriticalModuleAlert {
                module_name,
                todo_count: count,
            });
        }
    }

    report.update_summary();
    report
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_classify_priority_critical_file() {
        let priority = classify_priority("main.rs", "TODO");
        assert_eq!(priority, Priority::Critica);
    }

    #[test]
    fn test_classify_priority_security_file() {
        let priority = classify_priority("auth_service.rs", "FIXME");
        assert_eq!(priority, Priority::Alta);
    }

    #[test]
    fn test_matches_pattern() {
        assert!(matches_pattern("test-output.txt", "test-*"));
        assert!(!matches_pattern("output.txt", "test-*"));
        assert!(matches_pattern("file.pdb", "*.pdb"));
    }

    #[test]
    fn test_pattern_with_wildcard() {
        assert!(matches_pattern("test-123.js", "test-*.js"));
        assert!(!matches_pattern("test123.js", "test-*.js"));
    }
}

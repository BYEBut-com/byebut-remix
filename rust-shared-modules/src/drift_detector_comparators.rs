//! Drift Detector Comparators - Specialized comparison implementations
//!
//! Compares documentation vs code for endpoints, schema, service status, and document age.

use crate::drift_detector::{DriftItem, DriftType, ResolutionAction};
use regex::Regex;
use std::collections::HashMap;
use std::fs;
use std::path::Path;

/// Compare documented endpoints vs actual routes
pub fn compare_endpoints(doc_path: &str, loader_path: &str, _index_path: &str) -> Vec<DriftItem> {
    let mut drifts = Vec::new();

    // Parse documentation
    let documented_endpoints = parse_documented_endpoints(doc_path);

    // Parse actual routes
    let actual_routes = parse_actual_routes(loader_path);

    // Find missing documentation (code but not docs)
    for route in &actual_routes {
        if !documented_endpoints.contains(route) {
            drifts.push(DriftItem {
                drift_type: DriftType::DocumentationAbsent,
                doc_location: Some(doc_path.to_string()),
                code_location: Some(loader_path.to_string()),
                description: format!("Route {} exists in code but not in documentation", route),
                recommendation: ResolutionAction::UpdateDocumentation,
            });
        }
    }

    // Find obsolete documentation (docs but not code)
    for endpoint in &documented_endpoints {
        if !actual_routes.contains(endpoint) {
            drifts.push(DriftItem {
                drift_type: DriftType::DocumentationObsolete,
                doc_location: Some(doc_path.to_string()),
                code_location: Some(loader_path.to_string()),
                description: format!("Endpoint {} documented but not implemented", endpoint),
                recommendation: ResolutionAction::UpdateDocumentation,
            });
        }
    }

    drifts
}

/// Compare schema documentation vs actual migrations
pub fn compare_schema(doc_section: &str, migration_dir: &str) -> Vec<DriftItem> {
    let mut drifts = Vec::new();

    // Parse documented schema
    let documented_columns = parse_documented_schema(doc_section);

    // Parse actual schema from migrations
    let actual_columns = parse_migrations_schema(migration_dir);

    // Check for column divergences
    for (col_name, expected_type) in &documented_columns {
        match actual_columns.get(col_name) {
            Some(found_type) if found_type != expected_type => {
                drifts.push(DriftItem {
                    drift_type: DriftType::ColumnDivergence {
                        column: col_name.clone(),
                        expected_type: expected_type.clone(),
                        found_type: found_type.clone(),
                    },
                    doc_location: Some("docs".to_string()),
                    code_location: Some(migration_dir.to_string()),
                    description: format!(
                        "Column {} type mismatch: expected {}, found {}",
                        col_name, expected_type, found_type
                    ),
                    recommendation: ResolutionAction::UpdateCode,
                });
            }
            None => {
                drifts.push(DriftItem {
                    drift_type: DriftType::ColumnDivergence {
                        column: col_name.clone(),
                        expected_type: expected_type.clone(),
                        found_type: "NOT_FOUND".to_string(),
                    },
                    doc_location: Some("docs".to_string()),
                    code_location: Some(migration_dir.to_string()),
                    description: format!("Column {} documented but not in migrations", col_name),
                    recommendation: ResolutionAction::UpdateCode,
                });
            }
            _ => {}
        }
    }

    drifts
}

/// Compare service status in docs vs actual disk state
pub fn compare_service_status(agents_md: &str, services_dir: &str) -> Vec<DriftItem> {
    let mut drifts = Vec::new();

    // Parse services from AGENTS.md
    let declared_services = parse_declared_services(agents_md);

    // Check each service on disk
    for service_name in declared_services.keys() {
        let service_path = Path::new(services_dir).join(service_name);
        let entrypoint_exists =
            service_path.join("src/main.rs").exists() || service_path.join("src/lib.rs").exists();

        if !entrypoint_exists {
            drifts.push(DriftItem {
                drift_type: DriftType::ServiceStatusDivergence,
                doc_location: Some(agents_md.to_string()),
                code_location: Some(service_path.to_string_lossy().to_string()),
                description: format!("Service {} declared but entrypoint not found", service_name),
                recommendation: ResolutionAction::Investigate,
            });
        }
    }

    drifts
}

/// Compare document modification date vs current date (90 days threshold)
pub fn compare_document_age(
    doc_path: &str,
    current_date: chrono::DateTime<chrono::Utc>,
) -> Vec<DriftItem> {
    let mut drifts = Vec::new();

    if !Path::new(doc_path).exists() {
        return drifts;
    }

    let metadata = match fs::metadata(doc_path) {
        Ok(m) => m,
        Err(_) => return drifts,
    };

    let modified = match metadata.modified() {
        Ok(m) => m,
        Err(_) => return drifts,
    };

    let modified_time: chrono::DateTime<chrono::Utc> = modified.into();
    let days_since = (current_date.timestamp() - modified_time.timestamp()) / 86400; // 86400 seconds per day

    if days_since > 90 {
        drifts.push(DriftItem {
            drift_type: DriftType::PotentiallyObsolete {
                days_since_update: days_since as u64,
            },
            doc_location: Some(doc_path.to_string()),
            code_location: None,
            description: format!(
                "Document not updated for {} days (threshold: 90)",
                days_since
            ),
            recommendation: ResolutionAction::ArchiveDocument,
        });
    }

    drifts
}

// Helper functions

fn parse_documented_endpoints(doc_path: &str) -> Vec<String> {
    let content = match fs::read_to_string(doc_path) {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };
    parse_endpoints_from_content(&content)
}

fn parse_endpoints_from_content(content: &str) -> Vec<String> {
    // Simple regex for endpoints: GET /path, POST /path, etc.
    let endpoint_regex = Regex::new(r"(GET|POST|PUT|DELETE|PATCH)\s+(/\S+)").unwrap_or_else(|_| {
        Regex::new(r"GET").expect("Regex::new(r'GET') must succeed") // Fallback
    });

    endpoint_regex
        .captures_iter(content)
        .map(|cap| format!("{} {}", &cap[1], &cap[2]))
        .collect::<Vec<_>>()
        .into_iter()
        .collect()
}

fn parse_actual_routes(loader_path: &str) -> Vec<String> {
    let content = match fs::read_to_string(loader_path) {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };

    // Simple pattern: apiV1Router.use('/path', ...)
    let route_regex =
        Regex::new(r"\.use\('(/\S+?)',").unwrap_or_else(|_| Regex::new(r"use").expect("|_| Regex::new(r'use') must succeed"));

    route_regex
        .captures_iter(&content)
        .map(|cap| cap[1].to_string())
        .collect::<Vec<_>>()
        .into_iter()
        .collect()
}

fn parse_documented_schema(doc_section: &str) -> HashMap<String, String> {
    let mut columns = HashMap::new();

    // Simple pattern: column_name | type
    let column_regex =
        Regex::new(r"(\w+)\s*\|\s*(\w+)").unwrap_or_else(|_| Regex::new(r"\w").expect("|_| Regex::new(r'\\w') must succeed"));

    for cap in column_regex.captures_iter(doc_section) {
        columns.insert(cap[1].to_string(), cap[2].to_string());
    }

    columns
}

fn parse_migrations_schema(migration_dir: &str) -> HashMap<String, String> {
    let mut columns = HashMap::new();

    if !Path::new(migration_dir).exists() {
        return columns;
    }

    // Read all migration files
    if let Ok(entries) = fs::read_dir(migration_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().is_some_and(|ext| ext == "sql") {
                if let Ok(content) = fs::read_to_string(&path) {
                    // Simple SQL pattern: column_name type
                    let col_regex =
                        Regex::new(r"(\w+)\s+(VARCHAR|TEXT|UUID|INT|BIGINT|BOOLEAN|TIMESTAMP)")
                            .unwrap_or_else(|_| Regex::new(r"\w").expect("|_| Regex::new(r'\\w') must succeed"));

                    for cap in col_regex.captures_iter(&content) {
                        columns.insert(cap[1].to_string(), cap[2].to_string());
                    }
                }
            }
        }
    }

    columns
}

fn parse_declared_services(agents_md: &str) -> HashMap<String, String> {
    let mut services = HashMap::new();

    // Simple pattern: service_name | port (from table-like structure)
    let service_regex = Regex::new(r"\|\s*(\w+-\w+-\w+)\s*\|\s*(\d+)\s*\|")
        .unwrap_or_else(|_| Regex::new(r"\|").expect("|_| Regex::new(r'\\|') must succeed"));

    for cap in service_regex.captures_iter(agents_md) {
        services.insert(cap[1].to_string(), cap[2].to_string());
    }

    services
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_documented_endpoints() {
        let doc = "GET /api/users\nPOST /api/users\nDELETE /api/users/:id";
        let endpoints = parse_endpoints_from_content(doc);
        assert!(endpoints.contains(&"GET /api/users".to_string()));
        assert!(endpoints.contains(&"POST /api/users".to_string()));
    }

    #[test]
    fn test_parse_documented_schema() {
        let doc = "id | UUID\nname | VARCHAR\nactive | BOOLEAN";
        let schema = parse_documented_schema(doc);
        assert_eq!(schema.get("id"), Some(&"UUID".to_string()));
        assert_eq!(schema.get("name"), Some(&"VARCHAR".to_string()));
    }

    #[test]
    fn test_compare_document_age() {
        let now = chrono::Utc::now();

        // This test requires actual file system, so we just verify the logic
        let drifts = compare_document_age("/nonexistent", now);
        assert_eq!(drifts.len(), 0); // File doesn't exist, no drifts
    }
}

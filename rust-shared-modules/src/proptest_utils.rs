//! Property-Based Testing Utilities
//!
//! Provides generators and utilities for proptest-based validation of
//! Code Excellence & Consistency requirements.

use proptest::prelude::*;
use std::collections::HashMap;

/// Generate arbitrary workspace member names (snake_case)
pub fn arbitrary_member_name() -> impl Strategy<Value = String> {
    r"[a-z][a-z0-9_]{2,20}$".prop_map(|s| format!("rust-{}", s))
}

/// Generate arbitrary dependency versions (semver-like)
pub fn arbitrary_version() -> impl Strategy<Value = String> {
    (1u32..5, 0u32..20, 0u32..20).prop_map(|(major, minor, patch)| {
        format!("{}.{}.{}", major, minor, patch)
    })
}

/// Generate arbitrary check types
pub fn arbitrary_check_type() -> impl Strategy<Value = String> {
    prop_oneof![
        Just("CargoBuild".to_string()),
        Just("NpmBuild".to_string()),
        Just("TscTypeCheck".to_string()),
        Just("Pytest".to_string()),
        Just("Vitest".to_string()),
    ]
}

/// Generate arbitrary drift types
pub fn arbitrary_drift_type() -> impl Strategy<Value = String> {
    prop_oneof![
        Just("DocumentationAbsent".to_string()),
        Just("DocumentationObsolete".to_string()),
        Just("MethodDiscrepancy".to_string()),
        Just("ServiceStatusDivergence".to_string()),
        Just("PotentiallyObsolete".to_string()),
    ]
}

/// Generate arbitrary priority levels
pub fn arbitrary_priority() -> impl Strategy<Value = String> {
    prop_oneof![
        Just("CRITICA".to_string()),
        Just("ALTA".to_string()),
        Just("MEDIA".to_string()),
        Just("BAJA".to_string()),
    ]
}

/// Generate arbitrary file paths (relative)
pub fn arbitrary_file_path() -> impl Strategy<Value = String> {
    r"[a-z0-9_/]{5,50}\.rs$".prop_map(|s| s.to_string())
}

/// Generate arbitrary endpoint routes
pub fn arbitrary_endpoint() -> impl Strategy<Value = String> {
    (prop_oneof![Just("GET"), Just("POST"), Just("PUT"), Just("DELETE")], 
     r"/api/[a-z0-9/_]{3,20}$")
        .prop_map(|(method, path)| format!("{} {}", method, path))
}

/// Generate HashMap of arbitrary dependencies with versions
pub fn arbitrary_dependency_map(max_deps: usize) -> impl Strategy<Value = HashMap<String, String>> {
    prop::collection::hash_map(r"[a-z][a-z0-9_-]*$", arbitrary_version(), 1..=max_deps)
}

#[cfg(test)]
mod tests {
    use super::*;

    proptest! {
        #[test]
        fn test_member_name_format(s in arbitrary_member_name()) {
            prop_assert!(s.starts_with("rust-"));
            prop_assert!(!s.contains(" "));
        }

        #[test]
        fn test_version_format(v in arbitrary_version()) {
            let parts: Vec<&str> = v.split('.').collect();
            prop_assert_eq!(parts.len(), 3);
        }

        #[test]
        fn test_endpoint_format(ep in arbitrary_endpoint()) {
            prop_assert!(ep.contains(' '));
            prop_assert!(ep.starts_with("GET") || ep.starts_with("POST") || ep.starts_with("PUT") || ep.starts_with("DELETE"));
        }
    }
}

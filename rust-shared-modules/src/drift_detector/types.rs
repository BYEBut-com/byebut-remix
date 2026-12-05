//! Type definitions for the Drift Detector.
//!
//! These types model the output of comparing documentation against live code
//! to detect drift. They are consumed by the comparators implemented in
//! sibling modules (endpoint, schema, service status, doc age) and by the
//! CLI binary that assembles the final [`DriftReport`].
//!
//! See `design.md` Component 2 (Drift_Detector) for the authoritative
//! interface specification.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Tipo de drift detectado al comparar documentación contra código vigente.
///
/// Serialized using serde's internally-tagged representation: each variant
/// carries a `"type"` field whose value is the snake_case variant name.
/// Variants with data (`ColumnDivergence`, `PotentiallyObsolete`) flatten
/// their fields alongside the tag.
///
/// Maps to Requirements 9.1-9.8.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DriftType {
    /// An endpoint exists in code but is absent from documentation (Req 9.2).
    DocumentationAbsent,
    /// An endpoint exists in documentation but not in code (Req 9.3).
    DocumentationObsolete,
    /// An endpoint exists in both but with a different HTTP method (Req 9.7).
    MethodDiscrepancy,
    /// A schema column diverges in name, type, or nullability (Req 9.4).
    ColumnDivergence {
        column: String,
        expected_type: String,
        found_type: String,
    },
    /// A service status declared in AGENTS.md diverges from disk (Req 9.5).
    ServiceStatusDivergence,
    /// A status document has not been updated in over 90 days (Req 14.4).
    PotentiallyObsolete { days_since_update: u64 },
}

/// Acción de resolución recomendada para un [`DriftItem`].
///
/// All variants are unit, so this serializes as a plain snake_case string.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResolutionAction {
    /// Update the documentation to match the code.
    UpdateDocumentation,
    /// Update the code to match the documentation.
    UpdateCode,
    /// Remove an endpoint that exists in code but should not (obsolete doc).
    RemoveEndpoint,
    /// Add an endpoint that is missing from code (documented but absent).
    AddEndpoint,
    /// Archive a document that is potentially obsolete.
    ArchiveDocument,
    /// Investigate manually when the resolution is ambiguous.
    Investigate,
}

/// Un item de drift individual detectado por el [`DriftDetector`](super::DriftDetector).
///
/// `doc_location` and `code_location` are optional because not every drift
/// type has both sides (e.g. [`DriftType::DocumentationAbsent`] has a code
/// location but no documentation location).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftItem {
    pub drift_type: DriftType,
    pub doc_location: Option<String>,
    pub code_location: Option<String>,
    pub description: String,
    pub recommendation: ResolutionAction,
}

/// Reporte de drift completo producido por el DriftDetector.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftReport {
    pub items: Vec<DriftItem>,
    /// Fuentes que no se pudieron parsear (Req 9.8).
    pub errors: Vec<DriftError>,
    pub timestamp: DateTime<Utc>,
    pub summary: DriftSummary,
}

/// Error encontrado al procesar una fuente durante la comparación (Req 9.8).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftError {
    pub source_path: String,
    pub error_message: String,
}

/// Resumen agregado del [`DriftReport`].
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftSummary {
    pub total_drifts: usize,
    pub by_type: HashMap<String, usize>,
}

impl DriftSummary {
    /// Build a summary from a slice of drift items by counting each
    /// `DriftType` variant's snake_case tag.
    pub fn from_items(items: &[DriftItem]) -> Self {
        let mut by_type: HashMap<String, usize> = HashMap::new();
        for item in items {
            let key = item.drift_type.type_tag();
            *by_type.entry(key).or_insert(0) += 1;
        }
        Self {
            total_drifts: items.len(),
            by_type,
        }
    }
}

impl DriftType {
    /// Returns the serde tag string used for this variant (the snake_case
    /// name produced by `#[serde(rename_all = "snake_case")]`).
    pub fn type_tag(&self) -> String {
        match self {
            DriftType::DocumentationAbsent => "documentation_absent",
            DriftType::DocumentationObsolete => "documentation_obsolete",
            DriftType::MethodDiscrepancy => "method_discrepancy",
            DriftType::ColumnDivergence { .. } => "column_divergence",
            DriftType::ServiceStatusDivergence => "service_status_divergence",
            DriftType::PotentiallyObsolete { .. } => "potentially_obsolete",
        }
        .to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drift_type_serializes_with_tag_and_snake_case() {
        let absent = DriftType::DocumentationAbsent;
        let json = serde_json::to_value(&absent).unwrap();
        assert_eq!(json["type"], "documentation_absent");

        let col = DriftType::ColumnDivergence {
            column: "device_id".to_string(),
            expected_type: "uuid".to_string(),
            found_type: "text".to_string(),
        };
        let json = serde_json::to_value(&col).unwrap();
        assert_eq!(json["type"], "column_divergence");
        assert_eq!(json["column"], "device_id");
        assert_eq!(json["expected_type"], "uuid");
        assert_eq!(json["found_type"], "text");
    }

    #[test]
    fn drift_type_round_trips_through_serde() {
        let original = DriftType::PotentiallyObsolete {
            days_since_update: 120,
        };
        let json = serde_json::to_string(&original).unwrap();
        let restored: DriftType = serde_json::from_str(&json).unwrap();
        assert_eq!(original, restored);
    }

    #[test]
    fn resolution_action_serializes_as_snake_case_string() {
        let action = ResolutionAction::UpdateDocumentation;
        let json = serde_json::to_value(&action).unwrap();
        assert_eq!(
            json,
            serde_json::Value::String("update_documentation".into())
        );

        let restored: ResolutionAction = serde_json::from_value(json).unwrap();
        assert_eq!(action, restored);
    }

    #[test]
    fn drift_item_optional_locations() {
        let item = DriftItem {
            drift_type: DriftType::DocumentationAbsent,
            doc_location: None,
            code_location: Some("server/index.ts:42".to_string()),
            description: "GET /api/v1/foo not documented".to_string(),
            recommendation: ResolutionAction::UpdateDocumentation,
        };
        let json = serde_json::to_string(&item).unwrap();
        let restored: DriftItem = serde_json::from_str(&json).unwrap();
        assert_eq!(restored.drift_type, item.drift_type);
        assert!(restored.doc_location.is_none());
        assert_eq!(
            restored.code_location.as_deref(),
            Some("server/index.ts:42")
        );
    }

    #[test]
    fn drift_summary_from_items_counts_by_type_tag() {
        let items = vec![
            DriftItem {
                drift_type: DriftType::DocumentationAbsent,
                doc_location: None,
                code_location: Some("a".into()),
                description: "d1".into(),
                recommendation: ResolutionAction::UpdateDocumentation,
            },
            DriftItem {
                drift_type: DriftType::DocumentationAbsent,
                doc_location: None,
                code_location: Some("b".into()),
                description: "d2".into(),
                recommendation: ResolutionAction::UpdateDocumentation,
            },
            DriftItem {
                drift_type: DriftType::MethodDiscrepancy,
                doc_location: Some("doc".into()),
                code_location: Some("c".into()),
                description: "d3".into(),
                recommendation: ResolutionAction::UpdateCode,
            },
        ];
        let summary = DriftSummary::from_items(&items);
        assert_eq!(summary.total_drifts, 3);
        assert_eq!(summary.by_type.get("documentation_absent"), Some(&2));
        assert_eq!(summary.by_type.get("method_discrepancy"), Some(&1));
    }

    #[test]
    fn drift_report_serializes_full_structure() {
        let report = DriftReport {
            items: vec![DriftItem {
                drift_type: DriftType::ServiceStatusDivergence,
                doc_location: Some("AGENTS.md".into()),
                code_location: Some("rust-sidecar-core/".into()),
                description: "Declared LIVE but entrypoint missing".into(),
                recommendation: ResolutionAction::Investigate,
            }],
            errors: vec![DriftError {
                source_path: "server/README.md".into(),
                error_message: "file not found".into(),
            }],
            timestamp: Utc::now(),
            summary: DriftSummary {
                total_drifts: 1,
                by_type: HashMap::from([("service_status_divergence".into(), 1)]),
            },
        };
        let json = serde_json::to_string(&report).unwrap();
        let restored: DriftReport = serde_json::from_str(&json).unwrap();
        assert_eq!(restored.items.len(), 1);
        assert_eq!(restored.errors.len(), 1);
        assert_eq!(restored.summary.total_drifts, 1);
    }

    #[test]
    fn type_tag_matches_snake_case_serialization() {
        let variants = vec![
            DriftType::DocumentationAbsent,
            DriftType::DocumentationObsolete,
            DriftType::MethodDiscrepancy,
            DriftType::ColumnDivergence {
                column: "c".into(),
                expected_type: "t".into(),
                found_type: "f".into(),
            },
            DriftType::ServiceStatusDivergence,
            DriftType::PotentiallyObsolete {
                days_since_update: 95,
            },
        ];
        for v in variants {
            let json = serde_json::to_value(&v).unwrap();
            assert_eq!(json["type"].as_str().unwrap(), v.type_tag());
        }
    }
}

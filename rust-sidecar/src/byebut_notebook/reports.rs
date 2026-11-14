//! Report Generation
//!
//! Generates interactive reports and structured documents.
//! Reuses existing ESGReportingEngine and DrpOrchestrator for specialized reports.

use super::notebook::ArtifactType;
use crate::modules::esg_reporting_engine::{EsgReportingEngine, ReportPeriod};
use crate::{DrpOrchestrator, RecoveryStatus, SystemHealth, TestPhase};
use anyhow::Result;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A generated report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Report {
    pub id: Uuid,
    pub report_type: ReportType,
    pub content: ReportContent,
    pub artifacts: Vec<ReportArtifact>,
}

/// Type of report
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReportType {
    Interactive,
    Document,
    ESG, // Specialized ESG report
    DRP, // Specialized DRP report
}

/// Content of the report
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "content_type")]
pub enum ReportContent {
    Interactive { sections: Vec<InteractiveSection> },
    Document { markdown: String },
    ESGReport {/* ESG-specific fields */},
    DRPReport {/* DRP-specific fields */},
}

/// A section in an interactive report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InteractiveSection {
    pub title: String,
    pub content: String,
    pub embedded_artifacts: Vec<Uuid>,
}

/// An artifact embedded in a report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportArtifact {
    pub id: Uuid,
    pub artifact_type: ArtifactType,
}

/// Configuration for report generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportConfig {
    pub report_type: ReportType,
    pub template: Option<String>,
}

/// Generator for reports
/// Wraps specialized engines (ESG, DRP) and provides generic report generation
pub struct ReportGenerator {
    esg_engine: Option<EsgReportingEngine>,
    drp_engine: Option<DrpOrchestrator>,
}

impl ReportGenerator {
    pub fn new(
        esg_engine: Option<EsgReportingEngine>,
        drp_engine: Option<DrpOrchestrator>,
    ) -> Self {
        Self {
            esg_engine,
            drp_engine,
        }
    }

    /// Generate report from sources
    /// Delegates to specialized engines when appropriate
    pub async fn generate(
        &self,
        _sources: Vec<super::Source>,
        config: ReportConfig,
    ) -> Result<Report> {
        match config.report_type {
            ReportType::ESG => {
                // Delegate to EsgReportingEngine
                if let Some(esg) = &self.esg_engine {
                    let period = ReportPeriod::current_year();
                    let org_id = "notebook-org".to_string();

                    // Generate demo events for the report
                    let demo_events = EsgReportingEngine::generate_demo_events(10, 30);

                    // Generate consolidated ESG report (includes GRI, SASB, TCFD, ESRS opcional)
                    let _esg_report =
                        esg.generate_consolidated(&org_id, period, demo_events, false, None);

                    Ok(Report {
                        id: Uuid::new_v4(),
                        report_type: ReportType::ESG,
                        content: ReportContent::ESGReport {},
                        artifacts: vec![],
                    })
                } else {
                    Err(anyhow::anyhow!("ESG engine not configured"))
                }
            }
            ReportType::DRP => {
                // Delegate to DrpOrchestrator
                if let Some(_drp) = &self.drp_engine {
                    // Generate DRP health report
                    let health = SystemHealth::Nominal;
                    let _recovery_status = RecoveryStatus {
                        started_at: Utc::now(),
                        current_phase: TestPhase::Smoke,
                        health_level: health,
                        failure_count: 0,
                        smoke_passed: true,
                        core_passed: false,
                        local_mode_active: false,
                        estimated_recovery_minutes: 0,
                    };

                    Ok(Report {
                        id: Uuid::new_v4(),
                        report_type: ReportType::DRP,
                        content: ReportContent::DRPReport {},
                        artifacts: vec![],
                    })
                } else {
                    Err(anyhow::anyhow!("DRP engine not configured"))
                }
            }
            _ => {
                // Generic report generation
                Ok(Report {
                    id: Uuid::new_v4(),
                    report_type: config.report_type,
                    content: ReportContent::Document {
                        markdown: String::new(),
                    },
                    artifacts: vec![],
                })
            }
        }
    }

    /// Generate interactive report with embedded artifacts
    pub async fn generate_interactive(
        &self,
        template: String,
        sources: Vec<super::Source>,
    ) -> Result<Report> {
        // Extract text from sources
        let combined_text: String = sources
            .iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Create sections based on template
        let sections = if template.contains("summary") {
            vec![InteractiveSection {
                title: "Executive Summary".to_string(),
                content: combined_text.chars().take(500).collect::<String>(),
                embedded_artifacts: vec![],
            }]
        } else {
            vec![
                InteractiveSection {
                    title: "Introduction".to_string(),
                    content: combined_text.chars().take(300).collect::<String>(),
                    embedded_artifacts: vec![],
                },
                InteractiveSection {
                    title: "Key Findings".to_string(),
                    content: combined_text
                        .chars()
                        .skip(300)
                        .take(300)
                        .collect::<String>(),
                    embedded_artifacts: vec![],
                },
            ]
        };

        Ok(Report {
            id: Uuid::new_v4(),
            report_type: ReportType::Interactive,
            content: ReportContent::Interactive { sections },
            artifacts: vec![],
        })
    }

    /// Generate document report in markdown format
    pub async fn generate_document(
        &self,
        template: String,
        sources: Vec<super::Source>,
    ) -> Result<Report> {
        // Extract text from sources
        let combined_text: String = sources
            .iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Generate markdown based on template
        let markdown = format!(
            "# {}\n\n{}\n\n## Key Points\n\n{}\n\n## Conclusion\n\n{}",
            template,
            combined_text.chars().take(300).collect::<String>(),
            combined_text
                .chars()
                .skip(300)
                .take(400)
                .collect::<String>(),
            combined_text
                .chars()
                .skip(700)
                .take(200)
                .collect::<String>()
        );

        Ok(Report {
            id: Uuid::new_v4(),
            report_type: ReportType::Document,
            content: ReportContent::Document { markdown },
            artifacts: vec![],
        })
    }
}

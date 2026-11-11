//! Run orchestration primitives for the autonomous application factory.
//!
//! This module owns lifecycle state and evidence, but does not execute tools.
//! Tool execution remains behind policy and approval boundaries.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum RunStatus {
    Draft,
    Planned,
    AwaitingApproval,
    Running,
    Validated,
    Staged,
    Failed,
    RolledBack,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunMetrics {
    pub elapsed_ms: u128,
    pub completed_steps: usize,
    pub total_steps: usize,
    pub verified_evidence: usize,
    pub failed_evidence: usize,
    pub artifacts: usize,
    pub status: RunStatus,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum StepStatus {
    Pending,
    Running,
    Succeeded,
    Failed,
    Skipped,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum EvidenceKind {
    Requirement,
    Decision,
    Command,
    Test,
    SecurityScan,
    Artifact,
    Runtime,
    ExternalResearch,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunEvidence {
    pub id: String,
    pub kind: EvidenceKind,
    pub source: String,
    pub summary: String,
    pub verified: bool,
    pub content_hash: Option<String>,
    pub recorded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunArtifact {
    pub id: String,
    pub language: String,
    pub content: String,
    pub content_hash: String,
    pub persisted_path: Option<String>,
    pub recorded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunStep {
    pub id: String,
    pub name: String,
    pub status: StepStatus,
    pub depends_on: Vec<String>,
    pub evidence_ids: Vec<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub finished_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApplicationRun {
    pub run_id: String,
    pub account_id: String,
    pub project_id: String,
    pub workspace_id: String,
    pub requirement: String,
    pub status: RunStatus,
    pub steps: Vec<RunStep>,
    pub evidence: Vec<RunEvidence>,
    pub artifacts: Vec<RunArtifact>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl ApplicationRun {
    pub fn new(
        account_id: impl Into<String>,
        project_id: impl Into<String>,
        workspace_id: impl Into<String>,
        requirement: impl Into<String>,
    ) -> Self {
        let now = Utc::now();
        Self {
            run_id: Uuid::new_v4().to_string(),
            account_id: account_id.into(),
            project_id: project_id.into(),
            workspace_id: workspace_id.into(),
            requirement: requirement.into(),
            status: RunStatus::Draft,
            steps: Vec::new(),
            evidence: Vec::new(),
            artifacts: Vec::new(),
            created_at: now,
            updated_at: now,
        }
    }

    pub fn add_step(
        &mut self,
        name: impl Into<String>,
        depends_on: Vec<String>,
    ) -> Result<String, String> {
        if self.status != RunStatus::Draft && self.status != RunStatus::Planned {
            return Err("Steps can only be added before execution starts".to_string());
        }
        if depends_on
            .iter()
            .any(|dependency| !self.steps.iter().any(|step| &step.id == dependency))
        {
            return Err("Step dependency does not exist".to_string());
        }
        let id = format!("step-{}", self.steps.len() + 1);
        self.steps.push(RunStep {
            id: id.clone(),
            name: name.into(),
            status: StepStatus::Pending,
            depends_on,
            evidence_ids: Vec::new(),
            started_at: None,
            finished_at: None,
        });
        self.touch();
        Ok(id)
    }

    pub fn record_evidence(
        &mut self,
        kind: EvidenceKind,
        source: impl Into<String>,
        summary: impl Into<String>,
        verified: bool,
        content_hash: Option<String>,
    ) -> String {
        let id = format!("evidence-{}", self.evidence.len() + 1);
        self.evidence.push(RunEvidence {
            id: id.clone(),
            kind,
            source: source.into(),
            summary: summary.into(),
            verified,
            content_hash,
            recorded_at: Utc::now(),
        });
        self.touch();
        id
    }

    pub fn record_artifact(
        &mut self,
        language: impl Into<String>,
        content: impl Into<String>,
        content_hash: impl Into<String>,
    ) -> String {
        let id = format!("artifact-{}", self.artifacts.len() + 1);
        self.artifacts.push(RunArtifact {
            id: id.clone(),
            language: language.into(),
            content: content.into(),
            content_hash: content_hash.into(),
            persisted_path: None,
            recorded_at: Utc::now(),
        });
        self.touch();
        id
    }

    pub fn mark_artifact_persisted(
        &mut self,
        artifact_id: &str,
        path: impl Into<String>,
    ) -> Result<(), String> {
        let artifact = self
            .artifacts
            .iter_mut()
            .find(|artifact| artifact.id == artifact_id)
            .ok_or_else(|| "Artifact does not exist".to_string())?;
        artifact.persisted_path = Some(path.into());
        self.touch();
        Ok(())
    }

    pub fn plan(&mut self) -> Result<(), String> {
        self.require_status(&[RunStatus::Draft])?;
        if self.requirement.trim().is_empty() || self.steps.is_empty() {
            return Err(
                "A run needs a requirement and at least one step before planning".to_string(),
            );
        }
        self.status = RunStatus::Planned;
        self.touch();
        Ok(())
    }

    pub fn request_approval(&mut self) -> Result<(), String> {
        self.require_status(&[RunStatus::Planned])?;
        self.status = RunStatus::AwaitingApproval;
        self.touch();
        Ok(())
    }

    pub fn start(&mut self) -> Result<(), String> {
        self.require_status(&[RunStatus::AwaitingApproval])?;
        self.status = RunStatus::Running;
        self.touch();
        Ok(())
    }

    pub fn validate(&mut self) -> Result<(), String> {
        self.require_status(&[RunStatus::Running])?;
        let all_steps_succeeded = !self.steps.is_empty()
            && self
                .steps
                .iter()
                .all(|step| step.status == StepStatus::Succeeded);
        let has_verified_evidence = self.evidence.iter().any(|evidence| evidence.verified);
        if !all_steps_succeeded || !has_verified_evidence {
            return Err("Validation requires successful steps and verified evidence".to_string());
        }
        self.status = RunStatus::Validated;
        self.touch();
        Ok(())
    }

    pub fn stage(&mut self) -> Result<(), String> {
        self.require_status(&[RunStatus::Validated])?;
        self.status = RunStatus::Staged;
        self.touch();
        Ok(())
    }

    pub fn metrics(&self) -> RunMetrics {
        RunMetrics {
            elapsed_ms: self
                .updated_at
                .signed_duration_since(self.created_at)
                .num_milliseconds()
                .max(0) as u128,
            completed_steps: self
                .steps
                .iter()
                .filter(|step| step.status == StepStatus::Succeeded)
                .count(),
            total_steps: self.steps.len(),
            verified_evidence: self
                .evidence
                .iter()
                .filter(|evidence| evidence.verified)
                .count(),
            failed_evidence: self
                .evidence
                .iter()
                .filter(|evidence| !evidence.verified)
                .count(),
            artifacts: self.artifacts.len(),
            status: self.status,
        }
    }

    pub fn mark_step_succeeded(
        &mut self,
        step_id: &str,
        evidence_ids: Vec<String>,
    ) -> Result<(), String> {
        self.require_status(&[RunStatus::Running])?;
        let step_index = self
            .steps
            .iter()
            .position(|step| step.id == step_id)
            .ok_or_else(|| "Step does not exist".to_string())?;
        let dependencies = self.steps[step_index].depends_on.clone();
        if dependencies.iter().any(|dependency| {
            self.steps
                .iter()
                .any(|step| &step.id == dependency && step.status != StepStatus::Succeeded)
        }) {
            return Err("Step dependencies are not complete".to_string());
        }
        if evidence_ids.iter().any(|evidence_id| {
            !self
                .evidence
                .iter()
                .any(|evidence| &evidence.id == evidence_id)
        }) {
            return Err("Step references unknown evidence".to_string());
        }
        let step = &mut self.steps[step_index];
        step.status = StepStatus::Succeeded;
        step.evidence_ids = evidence_ids;
        step.finished_at = Some(Utc::now());
        self.touch();
        Ok(())
    }

    pub fn mark_step_failed(
        &mut self,
        step_id: &str,
        evidence_ids: Vec<String>,
    ) -> Result<(), String> {
        self.require_status(&[RunStatus::Running])?;
        let step = self
            .steps
            .iter_mut()
            .find(|step| step.id == step_id)
            .ok_or_else(|| "Step does not exist".to_string())?;
        if evidence_ids.iter().any(|evidence_id| {
            !self
                .evidence
                .iter()
                .any(|evidence| &evidence.id == evidence_id)
        }) {
            return Err("Step references unknown evidence".to_string());
        }
        step.status = StepStatus::Failed;
        step.evidence_ids = evidence_ids;
        step.finished_at = Some(Utc::now());
        self.status = RunStatus::Failed;
        self.touch();
        Ok(())
    }

    fn require_status(&self, allowed: &[RunStatus]) -> Result<(), String> {
        if allowed.contains(&self.status) {
            Ok(())
        } else {
            Err(format!("Invalid transition from {:?}", self.status))
        }
    }

    fn touch(&mut self) {
        self.updated_at = Utc::now();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforces_application_run_lifecycle() {
        let mut run = ApplicationRun::new("account", "project", "workspace", "Create a school app");
        let step_id = run.add_step("Generate scaffold", Vec::new()).expect("step");
        let evidence_id = run.record_evidence(
            EvidenceKind::Requirement,
            "user",
            "Requirement captured",
            true,
            None,
        );

        run.plan().expect("planned");
        run.request_approval().expect("approval requested");
        run.start().expect("started");
        run.mark_step_succeeded(&step_id, vec![evidence_id])
            .expect("step succeeded");
        run.validate().expect("validated");
        run.stage().expect("staged");

        assert_eq!(run.status, RunStatus::Staged);
    }

    #[test]
    fn rejects_validation_without_verified_evidence() {
        let mut run = ApplicationRun::new("account", "project", "workspace", "Create a school app");
        let step_id = run.add_step("Generate scaffold", Vec::new()).expect("step");
        run.record_evidence(EvidenceKind::Requirement, "user", "Unverified", false, None);

        run.plan().expect("planned");
        run.request_approval().expect("approval requested");
        run.start().expect("started");
        run.mark_step_succeeded(&step_id, Vec::new())
            .expect("step succeeded");

        assert!(run.validate().is_err());
    }

    #[test]
    fn rejects_unknown_step_dependencies() {
        let mut run = ApplicationRun::new("account", "project", "workspace", "Create a school app");
        assert!(run.add_step("Tests", vec!["missing".to_string()]).is_err());
    }
}

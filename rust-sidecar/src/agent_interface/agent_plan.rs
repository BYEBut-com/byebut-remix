//! Typed plans for controlled agent execution.

use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};

const MAX_ACTIONS_PER_PLAN: usize = 32;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum PlanStatus {
    Proposed,
    Approved,
    Executing,
    Verified,
    Rejected,
    Failed,
    RolledBack,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum RiskLevel {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ApprovalRequirement {
    None,
    Human,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum AgentAction {
    ReadFile { path: String },
    SearchCode { query: String, path: Option<String> },
    EditPatch { path: String, patch: String },
    RunCheck { command: String, args: Vec<String> },
    RunTest { command: String, args: Vec<String> },
    GitDiff,
    GitStatus,
    RetrieveContext { query: String },
    RequestApproval { reason: String },
}

impl AgentAction {
    fn validate(&self) -> Result<()> {
        match self {
            Self::ReadFile { path } => validate_workspace_path(path),
            Self::SearchCode { query, path } => {
                validate_non_empty("search query", query)?;
                if let Some(path) = path {
                    validate_workspace_path(path)?;
                }
                Ok(())
            }
            Self::EditPatch { path, patch } => {
                validate_workspace_path(path)?;
                validate_non_empty("patch", patch)
            }
            Self::RunCheck { command, args } | Self::RunTest { command, args } => {
                validate_command(command, args)
            }
            Self::GitDiff | Self::GitStatus => Ok(()),
            Self::RetrieveContext { query } => validate_non_empty("context query", query),
            Self::RequestApproval { reason } => validate_non_empty("approval reason", reason),
        }
    }

    pub fn requires_approval(&self) -> bool {
        matches!(self, Self::EditPatch { .. } | Self::RequestApproval { .. })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AgentPlan {
    pub schema_version: u16,
    pub plan_id: String,
    pub task_id: String,
    pub goal: String,
    pub rationale: String,
    pub risk: RiskLevel,
    pub approval: ApprovalRequirement,
    pub status: PlanStatus,
    pub actions: Vec<AgentAction>,
}

impl AgentPlan {
    fn action_requires_approval(&self) -> bool {
        self.actions.iter().any(AgentAction::requires_approval)
    }

    pub fn approve(&mut self) -> Result<()> {
        self.validate_base()?;

        if self.status != PlanStatus::Proposed {
            return Err(SidecarError::validation(format!(
                "Plan can only be approved from Proposed status, current: {:?}",
                self.status
            )));
        }

        if self.action_requires_approval() && self.approval != ApprovalRequirement::Human {
            return Err(SidecarError::validation(
                "Human approval is required before approving this plan".to_string(),
            ));
        }

        self.status = PlanStatus::Approved;
        Ok(())
    }

    pub fn begin_execution(&mut self) -> Result<()> {
        self.validate_base()?;

        if self.status != PlanStatus::Approved {
            return Err(SidecarError::validation(format!(
                "Plan can only begin execution from Approved status, current: {:?}",
                self.status
            )));
        }

        self.status = PlanStatus::Executing;
        Ok(())
    }

    pub fn mark_verified(&mut self) -> Result<()> {
        self.validate_base()?;

        if self.status != PlanStatus::Executing {
            return Err(SidecarError::validation(format!(
                "Plan can only be marked Verified from Executing status, current: {:?}",
                self.status
            )));
        }

        self.status = PlanStatus::Verified;
        Ok(())
    }

    fn validate_base(&self) -> Result<()> {
        if self.schema_version != 1 {
            return Err(SidecarError::validation(format!(
                "Unsupported agent plan schema version: {}",
                self.schema_version
            )));
        }

        validate_non_empty("plan id", &self.plan_id)?;
        validate_non_empty("task id", &self.task_id)?;
        validate_non_empty("goal", &self.goal)?;
        validate_non_empty("rationale", &self.rationale)?;

        if self.actions.is_empty() {
            return Err(SidecarError::validation(
                "Agent plan must contain at least one action".to_string(),
            ));
        }

        if self.actions.len() > MAX_ACTIONS_PER_PLAN {
            return Err(SidecarError::validation(format!(
                "Agent plan exceeds the maximum of {} actions",
                MAX_ACTIONS_PER_PLAN
            )));
        }

        for action in &self.actions {
            action.validate()?;
        }

        let action_requires_approval = self.actions.iter().any(AgentAction::requires_approval);
        if action_requires_approval && self.approval != ApprovalRequirement::Human {
            return Err(SidecarError::validation(
                "Plan contains an action that requires human approval".to_string(),
            ));
        }

        Ok(())
    }

    pub fn validate(&self) -> Result<()> {
        self.validate_base()?;

        if self.status != PlanStatus::Proposed {
            return Err(SidecarError::validation(
                "New plans must start in Proposed status".to_string(),
            ));
        }

        Ok(())
    }
}

fn validate_non_empty(label: &str, value: &str) -> Result<()> {
    if value.trim().is_empty() {
        return Err(SidecarError::validation(format!(
            "{} must not be empty",
            label
        )));
    }
    Ok(())
}

fn validate_workspace_path(path: &str) -> Result<()> {
    validate_non_empty("path", path)?;

    let normalized = path.replace('\\', "/");
    if normalized.starts_with('/')
        || normalized.starts_with("//")
        || normalized.contains("../")
        || normalized == ".."
        || normalized.contains(':')
    {
        return Err(SidecarError::validation(format!(
            "Path is outside the workspace: {}",
            path
        )));
    }

    Ok(())
}

fn validate_command(command: &str, args: &[String]) -> Result<()> {
    validate_non_empty("command", command)?;
    if command.contains(['&', '|', ';', '`', '$']) {
        return Err(SidecarError::validation(
            "Shell metacharacters are not allowed in command names".to_string(),
        ));
    }

    if args.iter().any(|arg| arg.contains(['&', '|', ';', '`'])) {
        return Err(SidecarError::validation(
            "Shell metacharacters are not allowed in command arguments".to_string(),
        ));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_plan() -> AgentPlan {
        AgentPlan {
            schema_version: 1,
            plan_id: "plan-1".to_string(),
            task_id: "task-1".to_string(),
            goal: "Inspect the target file".to_string(),
            rationale: "The file is part of the requested change".to_string(),
            risk: RiskLevel::Low,
            approval: ApprovalRequirement::None,
            status: PlanStatus::Proposed,
            actions: vec![AgentAction::ReadFile {
                path: "rust-sidecar/src/lib.rs".to_string(),
            }],
        }
    }

    #[test]
    fn accepts_valid_read_only_plan() {
        assert!(valid_plan().validate().is_ok());
    }

    #[test]
    fn rejects_workspace_escape() {
        let mut plan = valid_plan();
        plan.actions = vec![AgentAction::ReadFile {
            path: "../secrets.env".to_string(),
        }];

        assert!(plan.validate().is_err());
    }

    #[test]
    fn requires_human_approval_for_edits() {
        let mut plan = valid_plan();
        plan.actions = vec![AgentAction::EditPatch {
            path: "rust-sidecar/src/lib.rs".to_string(),
            patch: "diff".to_string(),
        }];

        assert!(plan.validate().is_err());

        plan.approval = ApprovalRequirement::Human;
        assert!(plan.validate().is_ok());
    }

    #[test]
    fn rejects_shell_injection_markers() {
        let mut plan = valid_plan();
        plan.actions = vec![AgentAction::RunCheck {
            command: "cargo".to_string(),
            args: vec!["test; rm -rf .".to_string()],
        }];

        assert!(plan.validate().is_err());
    }

    #[test]
    fn rejects_non_proposed_initial_status() {
        let mut plan = valid_plan();
        plan.status = PlanStatus::Approved;

        assert!(plan.validate().is_err());
    }

    #[test]
    fn approves_and_executes_when_human_approval_is_present() {
        let mut plan = valid_plan();
        plan.actions = vec![AgentAction::EditPatch {
            path: "rust-sidecar/src/lib.rs".to_string(),
            patch: "diff".to_string(),
        }];
        plan.approval = ApprovalRequirement::Human;

        plan.approve()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        plan.begin_execution()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        plan.mark_verified()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(plan.status, PlanStatus::Verified);
    }

    #[test]
    fn rejects_execution_without_human_approval_for_editing_plans() {
        let mut plan = valid_plan();
        plan.actions = vec![AgentAction::EditPatch {
            path: "rust-sidecar/src/lib.rs".to_string(),
            patch: "diff".to_string(),
        }];

        assert!(plan.approve().is_err());
        assert!(plan.begin_execution().is_err());
    }
}

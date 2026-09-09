//! Docker staging plan primitives.
//!
//! The plan is deterministic and auditable. Execution remains gated on a real Docker daemon.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StagingPlan {
    pub run_id: String,
    pub workspace: PathBuf,
    pub image_tag: String,
    pub container_name: String,
    pub health_url: String,
    pub build_args: Vec<String>,
    pub run_args: Vec<String>,
}

impl StagingPlan {
    pub fn for_run(run_id: impl Into<String>, workspace: impl Into<PathBuf>) -> Result<Self, String> {
        let run_id = run_id.into();
        let workspace = workspace.into();
        if run_id.trim().is_empty() {
            return Err("run_id is required".to_string());
        }
        if !workspace.is_absolute() {
            return Err("staging workspace must be an absolute path".to_string());
        }
        let safe_id = run_id.chars()
            .filter(|character| character.is_ascii_alphanumeric() || *character == '-' || *character == '_')
            .collect::<String>();
        if safe_id != run_id {
            return Err("run_id contains characters unsafe for Docker names".to_string());
        }

        let image_tag = format!("byebut-agent:{safe_id}");
        let container_name = format!("byebut-agent-{safe_id}");
        Ok(Self {
            run_id: run_id.clone(),
            workspace: workspace.clone(),
            image_tag: image_tag.clone(),
            container_name: container_name.clone(),
            health_url: "http://127.0.0.1:8080/health".to_string(),
            build_args: vec![
                "build".to_string(),
                "--tag".to_string(),
                image_tag.clone(),
                workspace.to_string_lossy().to_string(),
            ],
            run_args: vec![
                "run".to_string(),
                "--rm".to_string(),
                "--name".to_string(),
                container_name,
                "--read-only".to_string(),
                "--network".to_string(),
                "none".to_string(),
                image_tag,
            ],
        })
    }

    pub fn cleanup_args(&self) -> Vec<String> {
        vec!["rm".to_string(), "--force".to_string(), self.container_name.clone()]
    }

    pub fn workspace_is_under(&self, root: &Path) -> bool {
        self.workspace.starts_with(root)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_reproducible_isolated_plan() {
        let plan = StagingPlan::for_run("run-123", r"C:\workspace\agent-runs\run-123")
            .expect("valid staging plan");
        assert_eq!(plan.image_tag, "byebut-agent:run-123");
        assert!(plan.run_args.contains(&"--read-only".to_string()));
        assert!(plan.run_args.contains(&"none".to_string()));
        assert_eq!(plan.cleanup_args()[0], "rm");
    }

    #[test]
    fn rejects_unsafe_run_names() {
        assert!(StagingPlan::for_run("run/escape", r"C:\workspace").is_err());
    }

    #[test]
    fn checks_workspace_containment() {
        let plan = StagingPlan::for_run("run-1", r"C:\workspace\agent-runs\run-1")
            .expect("valid staging plan");
        assert!(plan.workspace_is_under(Path::new(r"C:\workspace")));
        assert!(!plan.workspace_is_under(Path::new(r"C:\other")));
    }
}

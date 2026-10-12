//! Staging plan primitives for isolated or native validation.
//!
//! The plan is deterministic and auditable. Backends report their actual isolation level.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum StagingBackend {
    Docker,
    Native,
}

impl StagingBackend {
    pub fn from_environment() -> Result<Self, String> {
        match std::env::var("BYEBUT_STAGING_BACKEND").as_deref() {
            Ok("docker") => Ok(Self::Docker),
            Ok("native") | Ok("windows-native") => Ok(Self::Native),
            Ok("auto") | Err(_) => Ok(if cfg!(target_os = "windows") {
                Self::Native
            } else {
                Self::Docker
            }),
            Ok(value) => Err(format!("Unsupported staging backend: {value}")),
        }
    }

    pub fn isolation_level(self) -> &'static str {
        match self {
            Self::Docker => "container",
            Self::Native => "process",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StagingPlan {
    pub run_id: String,
    pub backend: StagingBackend,
    pub workspace: PathBuf,
    pub image_tag: String,
    pub container_name: String,
    pub health_url: String,
    pub build_args: Vec<String>,
    pub run_args: Vec<String>,
}

impl StagingPlan {
    pub fn for_run(
        run_id: impl Into<String>,
        workspace: impl Into<PathBuf>,
    ) -> Result<Self, String> {
        Self::for_backend(run_id, workspace, StagingBackend::Docker)
    }

    pub fn for_backend(
        run_id: impl Into<String>,
        workspace: impl Into<PathBuf>,
        backend: StagingBackend,
    ) -> Result<Self, String> {
        let run_id = run_id.into();
        let workspace = workspace.into();
        if run_id.trim().is_empty() {
            return Err("run_id is required".to_string());
        }
        if !workspace.is_absolute() {
            return Err("staging workspace must be an absolute path".to_string());
        }
        let safe_id = run_id
            .chars()
            .filter(|character| {
                character.is_ascii_alphanumeric() || *character == '-' || *character == '_'
            })
            .collect::<String>();
        if safe_id != run_id {
            return Err("run_id contains characters unsafe for Docker names".to_string());
        }

        let image_tag = format!("byebut-agent:{safe_id}");
        let container_name = format!("byebut-agent-{safe_id}");
        Ok(Self {
            run_id: run_id.clone(),
            backend,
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
        vec![
            "rm".to_string(),
            "--force".to_string(),
            self.container_name.clone(),
        ]
    }

    pub fn workspace_is_under(&self, root: &Path) -> bool {
        self.workspace.starts_with(root)
    }

    pub fn isolation_level(&self) -> &'static str {
        self.backend.isolation_level()
    }

    pub fn native_build_args(&self, source_path: &Path) -> Vec<String> {
        vec![
            "--crate-type".to_string(),
            "lib".to_string(),
            source_path.to_string_lossy().to_string(),
            "-o".to_string(),
            self.workspace
                .join("staged.rlib")
                .to_string_lossy()
                .to_string(),
        ]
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
        assert_eq!(plan.backend, StagingBackend::Docker);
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

    #[test]
    fn builds_native_plan_without_claiming_container_isolation() {
        let plan = StagingPlan::for_backend(
            "run-1",
            r"C:\workspace\agent-runs\run-1",
            StagingBackend::Native,
        )
        .expect("valid native staging plan");
        assert_eq!(plan.isolation_level(), "process");
        assert!(
            plan.native_build_args(Path::new(r"C:\workspace\agent-runs\run-1\generated.rs"))[0]
                == "--crate-type"
        );
    }
}

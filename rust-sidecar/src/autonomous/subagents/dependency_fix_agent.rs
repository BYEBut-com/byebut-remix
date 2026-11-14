//! Dependency Fix Agent - Reparación de Errores de Dependencias
//!
//! Este módulo implementa un agente que repara errores de dependencias
//! en múltiples lenguajes (Cargo.toml, package.json, requirements.txt, etc.).

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::process::Command;
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DependencyManager {
    Cargo,
    Npm,
    Pip,
    Go,
    Maven,
    Gradle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyFixRequest {
    pub file_path: String,
    pub dependency_name: String,
    pub manager: DependencyManager,
    pub action: DependencyAction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DependencyAction {
    Install,
    Update,
    Remove,
    FixVersion,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyFixResult {
    pub success: bool,
    pub command_executed: Option<String>,
    pub output: String,
    pub duration_ms: u64,
}

pub struct DependencyFixAgent {
    workspace_path: String,
}

impl DependencyFixAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    fn execute_fix(&self, request: &DependencyFixRequest) -> Result<DependencyFixResult, String> {
        let start = std::time::Instant::now();

        let (cmd, args): (&str, Vec<String>) = match (&request.manager, &request.action) {
            (DependencyManager::Cargo, DependencyAction::Install) => (
                "cargo",
                vec!["add".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Cargo, DependencyAction::Update) => (
                "cargo",
                vec![
                    "update".to_string(),
                    "-p".to_string(),
                    request.dependency_name.clone(),
                ],
            ),
            (DependencyManager::Cargo, DependencyAction::Remove) => (
                "cargo",
                vec!["remove".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Npm, DependencyAction::Install) => (
                "npm",
                vec!["install".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Npm, DependencyAction::Update) => (
                "npm",
                vec!["update".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Pip, DependencyAction::Install) => (
                "pip",
                vec!["install".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Go, DependencyAction::Install) => (
                "go",
                vec!["get".to_string(), request.dependency_name.clone()],
            ),
            (DependencyManager::Maven, DependencyAction::Install) => {
                let artifact = format!("-Dartifact={}", request.dependency_name);
                ("mvn", vec!["dependency:get".to_string(), artifact])
            }
            _ => return Err("Combinación manager/action no soportada".to_string()),
        };

        let args_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();

        let output = Command::new(cmd)
            .args(args_refs)
            .current_dir(&self.workspace_path)
            .output()
            .map_err(|e| format!("Error ejecutando comando: {}", e))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let combined = format!("{}\n{}", stdout, stderr);

        Ok(DependencyFixResult {
            success: output.status.success(),
            command_executed: Some(format!("{} {}", cmd, args.join(" "))),
            output: combined,
            duration_ms: start.elapsed().as_millis() as u64,
        })
    }
}

#[async_trait]
impl Subagent for DependencyFixAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<DependencyFixRequest>(task.parameters.clone())
        {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Parámetros inválidos: {}", e),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        info!("Ejecutando fix de dependencia: {:?}", request);

        let result = match self.execute_fix(&request) {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    e,
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let result_json = serde_json::to_value(&result).unwrap_or(serde_json::json!({}));

        if result.success {
            SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "Fix de dependencia falló".to_string(),
                elapsed_ms,
            )
        }
    }

    fn name(&self) -> String {
        "DependencyFixAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "cargo_dependency".to_string(),
            "npm_dependency".to_string(),
            "pip_dependency".to_string(),
            "go_dependency".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}

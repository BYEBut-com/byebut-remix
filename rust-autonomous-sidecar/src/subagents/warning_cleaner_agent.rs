//! Warning Cleaner Agent - Eliminación Automática de Warnings
//!
//! Este módulo implementa un agente que elimina warnings automáticamente
//! usando rustfmt, clippy --fix, y otras herramientas.

use super::{Subagent, SubagentResult, Task};
use crate::hidden_command::hidden_tokio_command;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tracing::info;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

const MAX_CLIPPY_TIMEOUT_SECS: u64 = 300;
const MAX_CLIPPY_SOURCE_LINES: u64 = 20_000;

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanRequest {
    /// Archivo a formatear (relativo al workspace). Si viene vacío,
    /// execute() lo normaliza al workspace_path — ver nota abajo.
    #[serde(default)]
    pub file_path: String,
    #[serde(default, alias = "target_path")]
    pub workspace_path: String,
    /// Scope de crate para clippy (-p <package>). None = workspace entero.
    #[serde(default)]
    pub package: Option<String>,
    #[serde(default)]
    pub timeout_secs: Option<u64>,
    #[serde(default = "default_true")]
    pub run_rustfmt: bool,
    #[serde(default = "default_true")]
    pub run_clippy_fix: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningCleanResult {
    pub success: bool,
    pub rustfmt_output: Option<String>,
    pub clippy_output: Option<String>,
    /// Delta REAL de warnings clippy (before - after). 0 si no se midió.
    pub warnings_fixed: usize,
    pub duration_ms: u64,
    pub rustfmt_ran: bool,
    pub clippy_ran: bool,
    pub warnings_before: Option<usize>,
    pub warnings_after: Option<usize>,
}

pub struct WarningCleanerAgent {
    workspace_path: String,
}

impl WarningCleanerAgent {
    pub fn new(workspace_path: String) -> Self {
        Self { workspace_path }
    }

    async fn run_rustfmt(&self, file_path: &str) -> Result<String, String> {
        let output = run_command(
            "rustfmt",
            &[file_path.to_string()],
            Path::new(&self.workspace_path),
            Duration::from_secs(60),
        )
        .await?;
        command_output_text(output, "rustfmt")
    }

    async fn run_clippy_fix(
        &self,
        cwd: &Path,
        package: &str,
        timeout: Duration,
    ) -> Result<String, String> {
        let output = run_command(
            "cargo",
            &clippy_fix_args(Some(package)),
            cwd,
            timeout,
        )
        .await?;
        command_output_text(output, "cargo clippy --fix")
    }

    async fn count_clippy_warnings(
        &self,
        cwd: &Path,
        package: &str,
        timeout: Duration,
    ) -> Result<Option<usize>, String> {
        let output = run_command(
            "cargo",
            &clippy_count_args(Some(package)),
            cwd,
            timeout,
        )
        .await?;
        if !output.status.success() && output.stdout.is_empty() {
            return Ok(None);
        }
        let text = format!(
            "{}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        Ok(Some(text.matches("warning:").count()))
    }
}

async fn run_command(
    program: &str,
    args: &[String],
    cwd: &Path,
    timeout: Duration,
) -> Result<std::process::Output, String> {
    let output = hidden_tokio_command(program)
        .args(args)
        .current_dir(cwd)
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .output();
    match tokio::time::timeout(timeout, output).await {
        Ok(Ok(output)) => Ok(output),
        Ok(Err(error)) => Err(format!("Error ejecutando {program}: {error}")),
        Err(_) => Err(format!(
            "{program} excedió el timeout de {}s",
            timeout.as_secs()
        )),
    }
}

fn command_output_text(output: std::process::Output, label: &str) -> Result<String, String> {
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    if output.status.success() {
        Ok(text)
    } else {
        Err(format!(
            "{label} terminó con {:?}: {}",
            output.status.code(),
            text.chars().rev().take(1_200).collect::<String>().chars().rev().collect::<String>()
        ))
    }
}

fn resolve_workspace_path(path: &str) -> PathBuf {
    let path = PathBuf::from(path);
    if path.is_absolute() {
        path
    } else {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join(path)
    }
}

fn package_name(crate_root: &Path) -> Option<String> {
    let manifest = std::fs::read_to_string(crate_root.join("Cargo.toml")).ok()?;
    let manifest: toml::Value = toml::from_str(&manifest).ok()?;
    manifest.get("package")?.get("name")?.as_str().map(str::to_string)
}

fn adaptive_clippy_timeout_secs(source_lines: u64) -> u64 {
    (60 + source_lines.saturating_div(1_000).saturating_mul(2))
        .clamp(60, MAX_CLIPPY_TIMEOUT_SECS)
}

pub(crate) fn task_wall_budget_ms(task: &Task) -> Option<u64> {
    let request = serde_json::from_value::<WarningCleanRequest>(serde_json::Value::Object(
        task.parameters.clone().into_iter().collect(),
    ))
    .ok()?;
    let workspace_path = if request.workspace_path.trim().is_empty() {
        resolve_workspace_path(".")
    } else {
        resolve_workspace_path(request.workspace_path.trim())
    };
    let file_path = if request.file_path.trim().is_empty() {
        workspace_path.clone()
    } else {
        resolve_workspace_path(request.file_path.trim())
    };
    if !request.run_clippy_fix {
        return Some(if request.run_rustfmt { 70_000 } else { 10_000 });
    }
    if super::testing::is_rust_sidecar_path(&workspace_path)
        || super::testing::is_rust_sidecar_path(&file_path)
    {
        return Some(if request.run_rustfmt { 70_000 } else { 10_000 });
    }
    let crate_root = super::testing::find_cargo_root(&workspace_path)
        .or_else(|| super::testing::find_cargo_root(&file_path));
    let source_lines = crate_root
        .as_deref()
        .map(super::testing::rust_source_line_count)
        .unwrap_or(0);
    let has_package = request.package.as_deref().is_some_and(|p| !p.trim().is_empty())
        || crate_root.as_deref().and_then(package_name).is_some();
    let can_run_clippy = has_package && source_lines <= MAX_CLIPPY_SOURCE_LINES;
    if !can_run_clippy {
        return Some(if request.run_rustfmt { 70_000 } else { 10_000 });
    }
    let timeout_secs = request
        .timeout_secs
        .unwrap_or_else(|| adaptive_clippy_timeout_secs(source_lines))
        .clamp(10, MAX_CLIPPY_TIMEOUT_SECS);
    Some(
        timeout_secs
            .saturating_mul(3)
            .saturating_add(if request.run_rustfmt { 70 } else { 10 })
            .saturating_mul(1_000),
    )
}

fn clippy_fix_args(package: Option<&str>) -> Vec<String> {
    let mut args = vec![
        "clippy".to_string(),
        "--fix".to_string(),
        "--allow-dirty".to_string(),
        "--allow-staged".to_string(),
    ];
    if let Some(package) = package {
        args.extend(["-p".to_string(), package.to_string()]);
    }
    args
}

fn clippy_count_args(package: Option<&str>) -> Vec<String> {
    let mut args = vec![
        "clippy".to_string(),
        "--message-format=short".to_string(),
        "--all-targets".to_string(),
    ];
    if let Some(package) = package {
        args.extend(["-p".to_string(), package.to_string()]);
    }
    args
}

#[cfg(test)]
mod tests {
    use super::{adaptive_clippy_timeout_secs, clippy_count_args, clippy_fix_args, task_wall_budget_ms};
    use crate::subagents::Task;
    use std::collections::HashMap;

    #[test]
    fn clippy_commands_are_scoped_to_the_requested_package() {
        assert_eq!(
            clippy_fix_args(Some("rust-sidecar")),
            [
                "clippy",
                "--fix",
                "--allow-dirty",
                "--allow-staged",
                "-p",
                "rust-sidecar"
            ]
        );
        assert_eq!(
            clippy_count_args(Some("rust-sidecar")),
            [
                "clippy",
                "--message-format=short",
                "--all-targets",
                "-p",
                "rust-sidecar"
            ]
        );
    }

    #[test]
    fn monolith_target_gets_only_the_rustfmt_budget() {
        let task = Task {
            task_id: "warning-cleaner-monolith".to_string(),
            task_type: "warning_cleaner".to_string(),
            parameters: [
                ("workspace_path".to_string(), serde_json::json!("rust-sidecar")),
                ("run_rustfmt".to_string(), serde_json::json!(true)),
                ("run_clippy_fix".to_string(), serde_json::json!(true)),
            ]
            .into_iter()
            .collect::<HashMap<_, _>>(),
            context: None,
            required_capability: None,
            agent_name: Some("WarningCleanerAgent".to_string()),
        };

        assert_eq!(task_wall_budget_ms(&task), Some(70_000));
        assert_eq!(adaptive_clippy_timeout_secs(10_000), 80);
    }
}
#[async_trait]
impl Subagent for WarningCleanerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let request = match serde_json::from_value::<WarningCleanRequest>(serde_json::json!(task
            .parameters
            .clone()))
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

        // Normalización post-parse: `file_path` vacío defaultea al
        // workspace_path (contrato: solo declara `target_path` como
        // input — los callers del pipeline no siempre pueden nombrar un
        // archivo). Si el path no es un file, rustfmt falla suave
        // (warn) y el resultado reporta rustfmt_ran=false honestamente.
        let file_path = if request.file_path.trim().is_empty() {
            if request.workspace_path.trim().is_empty() {
                ".".to_string()
            } else {
                request.workspace_path.clone()
            }
        } else {
            request.file_path.clone()
        };

        info!("Limpiando warnings en: {}", file_path);

        // Scope: cwd = workspace_path del request (o el del agente) y
        // package opcional limita clippy a un crate (-p). Sin scope,
        // clippy corre sobre TODO el workspace (puede tardar >20min en
        // rust-sidecar — usar package para crates grandes).
        let cwd = if request.workspace_path.trim().is_empty() {
            resolve_workspace_path(&self.workspace_path)
        } else {
            resolve_workspace_path(request.workspace_path.trim())
        };
        let requested_package = request
            .package
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());
        let file_path_on_disk = resolve_workspace_path(&file_path);
        let monolith_target = super::testing::is_rust_sidecar_path(&cwd)
            || super::testing::is_rust_sidecar_path(&file_path_on_disk);
        let crate_root = if monolith_target {
            None
        } else {
            super::testing::find_cargo_root(&cwd)
                .or_else(|| super::testing::find_cargo_root(&file_path_on_disk))
        };
        let discovered_package = crate_root.as_deref().and_then(package_name);
        let package = requested_package.or(discovered_package.as_deref());
        let source_lines = crate_root
            .as_deref()
            .map(super::testing::rust_source_line_count);
        let clippy_skip_reason = if !request.run_clippy_fix {
            None
        } else if monolith_target {
            Some("clippy --fix omitido: rust-sidecar es un monolito; limitar a un crate pequeño".to_string())
        } else if package.is_none() {
            Some("clippy --fix omitido: falta un crate Cargo con package identificable".to_string())
        } else if source_lines.is_some_and(|lines| lines > MAX_CLIPPY_SOURCE_LINES) {
            Some(format!(
                "clippy --fix omitido: crate demasiado grande ({} líneas; máximo {})",
                source_lines.unwrap_or_default(),
                MAX_CLIPPY_SOURCE_LINES
            ))
        } else {
            None
        };
        let command_cwd = crate_root.as_deref().unwrap_or(&cwd);
        let timeout_secs = request
            .timeout_secs
            .unwrap_or_else(|| adaptive_clippy_timeout_secs(source_lines.unwrap_or(0)))
            .clamp(10, MAX_CLIPPY_TIMEOUT_SECS);
        let timeout = Duration::from_secs(timeout_secs);

        let warnings_before = if request.run_clippy_fix && clippy_skip_reason.is_none() {
            match self
                .count_clippy_warnings(command_cwd, package.unwrap(), timeout)
                .await
            {
                Ok(count) => count,
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        } else {
            None
        };

        let mut rustfmt_output = None;
        let mut clippy_output = None;
        let mut rustfmt_ran = false;
        let mut clippy_ran = false;

        if request.run_rustfmt {
            match self.run_rustfmt(&file_path).await {
                Ok(output) => {
                    rustfmt_output = Some(output);
                    rustfmt_ran = true;
                }
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        }

        if request.run_clippy_fix && clippy_skip_reason.is_none() {
            match self
                .run_clippy_fix(command_cwd, package.unwrap(), timeout)
                .await
            {
                Ok(output) => {
                    clippy_output = Some(output);
                    clippy_ran = true;
                }
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        } else if let Some(reason) = clippy_skip_reason {
            clippy_output = Some(reason);
        }

        let warnings_after = if clippy_ran {
            match self.count_clippy_warnings(command_cwd, package.unwrap(), timeout).await {
                Ok(count) => count,
                Err(error) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    )
                }
            }
        } else {
            None
        };
        let warnings_fixed = match (warnings_before, warnings_after) {
            (Some(b), Some(a)) => b.saturating_sub(a),
            _ => 0,
        };

        let result = WarningCleanResult {
            success: true,
            rustfmt_output,
            clippy_output,
            warnings_fixed,
            duration_ms: start.elapsed().as_millis() as u64,
            rustfmt_ran,
            clippy_ran,
            warnings_before,
            warnings_after,
        };

        let elapsed_ms = start.elapsed().as_millis() as u64;
        let result_json = serde_json::to_value(result).unwrap_or(serde_json::json!({}));

        SubagentResult::success(task.task_id.clone(), self.name(), result_json, elapsed_ms)
    }

    fn name(&self) -> String {
        "WarningCleanerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["rustfmt".to_string(), "clippy_fix".to_string()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::new(self.workspace_path.clone()))
    }
}

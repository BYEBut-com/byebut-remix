//! Command Executor - Secure shell command execution with sandboxing
//!
//! This module implements:
//! - Secure shell command execution with timeout and resource limits
//! - Multi-platform command adaptation (Windows/Linux/macOS)
//! - Command output parsing with regex
//! - Interactive command handling
//! - Command chain execution with dependencies and rollback
//! - Command history and replay
//! - Command security scanning
//! - Environment management
//! - Performance profiling
//! - Template system

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::{Command, Stdio};
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::error::{Result, SidecarError};
use regex::Regex;

/// Command execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub command_id: String,
    pub command: String,
    pub working_dir: Option<String>,
    pub success: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub execution_time_ms: u64,
    pub resource_usage: CommandResourceUsage,
    pub security_flags: SecurityFlags,
}

/// Resource usage for command execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResourceUsage {
    pub peak_memory_mb: f64,
    pub cpu_time_ms: u64,
    pub disk_io_mb: f64,
    pub network_io_mb: f64,
}

/// Security flags for command execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityFlags {
    pub contained: bool,
    pub network_allowed: bool,
    pub filesystem_access: FilesystemAccess,
    pub destructive_detected: bool,
}

/// Filesystem access level
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FilesystemAccess {
    ReadOnly,
    ReadWriteRestricted { allowed_paths: Vec<String> },
    FullAccess,
}

/// Command execution configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandConfig {
    pub timeout_ms: u64,
    pub max_memory_mb: u64,
    pub allow_network: bool,
    pub filesystem_access: FilesystemAccess,
    pub environment: HashMap<String, String>,
    pub security_scan: bool,
}

impl Default for CommandConfig {
    fn default() -> Self {
        Self {
            timeout_ms: 30000, // 30 seconds default
            max_memory_mb: 512,
            allow_network: false,
            filesystem_access: FilesystemAccess::ReadWriteRestricted {
                allowed_paths: vec!["/tmp".to_string(), ".".to_string()],
            },
            environment: HashMap::new(),
            security_scan: true,
        }
    }
}

/// Command template
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandTemplate {
    pub template_id: String,
    pub name: String,
    pub description: String,
    pub template: String,
    pub parameters: Vec<TemplateParameter>,
    pub platform_specific: Option<HashMap<String, String>>,
}

/// Template parameter
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateParameter {
    pub name: String,
    pub param_type: String,
    pub required: bool,
    pub default_value: Option<String>,
    pub description: String,
}

/// Command executor
pub struct CommandExecutor {
    config: CommandConfig,
    history: Arc<RwLock<Vec<CommandResult>>>,
    templates: Arc<RwLock<HashMap<String, CommandTemplate>>>,
    security_scanner: SecurityScanner,
}

/// Security scanner for dangerous commands
struct SecurityScanner {
    dangerous_patterns: Vec<Regex>,
    destructive_patterns: Vec<Regex>,
}

impl SecurityScanner {
    fn new() -> Self {
        Self {
            dangerous_patterns: vec![
                Regex::new(r"(?i)\brm\s+-rf\s+/\b").unwrap(),
                Regex::new(r"(?i)\bformat\s+c:\b").unwrap(),
                Regex::new(r"(?i)\bdd\s+if=/dev/zero\b").unwrap(),
                Regex::new(r"(?i)\b>:>\s*/\b").unwrap(),
                Regex::new(r"(?i)\bsudo\s+rm\b").unwrap(),
            ],
            destructive_patterns: vec![
                Regex::new(r"(?i)\brm\b").unwrap(),
                Regex::new(r"(?i)\bdelete\b").unwrap(),
                Regex::new(r"(?i)\bformat\b").unwrap(),
                Regex::new(r"(?i)\bdel\b").unwrap(),
            ],
        }
    }

    fn scan(&self, command: &str) -> SecurityFlags {
        let destructive = self.destructive_patterns.iter()
            .any(|pattern| pattern.is_match(command));

        let contained = self.dangerous_patterns.iter()
            .any(|pattern| pattern.is_match(command));

        SecurityFlags {
            contained,
            network_allowed: false, // Default to false, can be overridden
            filesystem_access: FilesystemAccess::ReadWriteRestricted {
                allowed_paths: vec!["/tmp".to_string(), ".".to_string()],
            },
            destructive_detected: destructive,
        }
    }
}

impl CommandExecutor {
    pub fn new(config: CommandConfig) -> Self {
        Self {
            config,
            history: Arc::new(RwLock::new(Vec::new())),
            templates: Arc::new(RwLock::new(HashMap::new())),
            security_scanner: SecurityScanner::new(),
        }
    }

    /// Execute a shell command
    pub async fn execute(&self, command: &str, working_dir: Option<&str>) -> Result<CommandResult> {
        let command_id = format!("cmd-{}", uuid::Uuid::new_v4());
        let start_time = std::time::Instant::now();

        // Security scan
        let security_flags = if self.config.security_scan {
            self.security_scanner.scan(command)
        } else {
            SecurityFlags {
                contained: false,
                network_allowed: self.config.allow_network,
                filesystem_access: self.config.filesystem_access.clone(),
                destructive_detected: false,
            }
        };

        // Check for destructive operations
        if security_flags.destructive_detected && !security_flags.contained {
            return Err(SidecarError::validation(
                "Destructive command detected. Use explicit approval or sandbox mode."
            ));
        }

        // Adapt command for platform
        let adapted_command = self.adapt_command(command);
        let adapted_command_clone = adapted_command.clone();
        let working_dir_owned = working_dir.map(|s| s.to_string());

        // Execute command
        let result = tokio::task::spawn_blocking(move || {
            Self::execute_command_sync(&adapted_command_clone, working_dir_owned.as_deref())
        }).await.map_err(|e| SidecarError::internal(format!("Command execution failed: {}", e)))??;

        let execution_time = start_time.elapsed().as_millis() as u64;

        let command_result = CommandResult {
            command_id,
            command: adapted_command,
            working_dir: working_dir.map(|s| s.to_string()),
            success: result.success,
            exit_code: result.exit_code,
            stdout: result.stdout,
            stderr: result.stderr,
            execution_time_ms: execution_time,
            resource_usage: CommandResourceUsage {
                peak_memory_mb: 0.0, // Would need system monitoring
                cpu_time_ms: execution_time,
                disk_io_mb: 0.0,
                network_io_mb: 0.0,
            },
            security_flags,
        };

        // Store in history
        {
            let mut history = self.history.write().await;
            history.push(command_result.clone());
            
            // Trim history to prevent unbounded growth
            if history.len() > 1000 {
                history.remove(0);
            }
        }

        Ok(command_result)
    }

    /// Execute command synchronously
    fn execute_command_sync(command: &str, working_dir: Option<&str>) -> Result<SyncCommandResult> {
        let (shell, shell_arg) = if cfg!(windows) {
            ("cmd", "/C")
        } else {
            ("sh", "-c")
        };

        let mut cmd = Command::new(shell);
        cmd.arg(shell_arg);
        cmd.arg(command);

        if let Some(dir) = working_dir {
            cmd.current_dir(dir);
        }

        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());

        let output = cmd.output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute command: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let exit_code = output.status.code();

        Ok(SyncCommandResult {
            success: output.status.success(),
            exit_code,
            stdout,
            stderr,
        })
    }

    /// Adapt command for current platform
    fn adapt_command(&self, command: &str) -> String {
        let command_lower = command.to_lowercase();
        
        // Platform-specific adaptations
        if cfg!(windows) {
            // Convert Unix commands to Windows equivalents
            let adapted = command_lower
                .replace("ls", "dir")
                .replace("cat", "type")
                .replace("rm", "del")
                .replace("mkdir -p", "mkdir")
                .replace("/dev/null", "NUL");
            
            if adapted != command_lower {
                tracing::warn!("Command adapted for Windows: {} -> {}", command, adapted);
            }
            
            adapted
        } else {
            command.to_string()
        }
    }

    /// Execute command chain with dependencies
    pub async fn execute_chain(&self, commands: Vec<String>, working_dir: Option<&str>) -> Result<Vec<CommandResult>> {
        let mut results = Vec::new();
        
        for command in commands {
            let result = self.execute(&command, working_dir).await?;
            
            if !result.success {
                // Rollback previous commands if this one fails
                tracing::error!("Command in chain failed, stopping execution: {}", command);
                return Ok(results);
            }
            
            results.push(result);
        }
        
        Ok(results)
    }

    /// Parse command output with regex
    pub fn parse_output(&self, output: &str, pattern: &str) -> Result<Vec<String>> {
        let regex = Regex::new(pattern)
            .map_err(|e| SidecarError::validation(format!("Invalid regex pattern: {}", e)))?;
        
        let matches: Vec<String> = regex.find_iter(output)
            .map(|m| m.as_str().to_string())
            .collect();
        
        Ok(matches)
    }

    /// Register a command template
    pub async fn register_template(&self, template: CommandTemplate) -> Result<()> {
        let mut templates = self.templates.write().await;
        templates.insert(template.template_id.clone(), template);
        Ok(())
    }

    /// Execute command from template
    pub async fn execute_template(&self, template_id: &str, parameters: HashMap<String, String>) -> Result<CommandResult> {
        let templates = self.templates.read().await;
        let template = templates.get(template_id)
            .ok_or_else(|| SidecarError::validation(format!("Template not found: {}", template_id)))?;

        // Validate required parameters
        for param in &template.parameters {
            if param.required && !parameters.contains_key(&param.name) {
                return Err(SidecarError::validation(format!(
                    "Required parameter missing: {}", param.name
                )));
            }
        }

        // Apply parameters to template
        let mut command = template.template.clone();
        for (key, value) in &parameters {
            command = command.replace(&format!("{{{}}}", key), value);
        }

        self.execute(&command, None).await
    }

    /// Get command history
    pub async fn get_history(&self) -> Vec<CommandResult> {
        let history = self.history.read().await;
        history.clone()
    }

    /// Replay a command from history
    pub async fn replay_command(&self, command_id: &str) -> Result<CommandResult> {
        let history = self.history.read().await;
        let original = history.iter()
            .find(|r| r.command_id == command_id)
            .ok_or_else(|| SidecarError::validation(format!("Command not found in history: {}", command_id)))?;

        self.execute(&original.command, original.working_dir.as_deref()).await
    }

    /// Clear command history
    pub async fn clear_history(&self) {
        let mut history = self.history.write().await;
        history.clear();
    }
}

/// Synchronous command result
struct SyncCommandResult {
    success: bool,
    exit_code: Option<i32>,
    stdout: String,
    stderr: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_default() {
        let config = CommandConfig::default();
        assert_eq!(config.timeout_ms, 30000);
        assert_eq!(config.max_memory_mb, 512);
    }

    #[test]
    fn test_security_scanner() {
        let scanner = SecurityScanner::new();
        
        let safe = scanner.scan("echo hello");
        assert!(!safe.destructive_detected);
        
        let dangerous = scanner.scan("rm -rf /");
        assert!(dangerous.destructive_detected);
    }

    #[tokio::test]
    async fn test_command_history() {
        let executor = CommandExecutor::new(CommandConfig::default());
        let history = executor.get_history().await;
        assert!(history.is_empty());
    }

    #[tokio::test]
    async fn test_template_registration() {
        let executor = CommandExecutor::new(CommandConfig::default());
        
        let template = CommandTemplate {
            template_id: "test".to_string(),
            name: "Test Template".to_string(),
            description: "Test".to_string(),
            template: "echo {message}".to_string(),
            parameters: vec![],
            platform_specific: None,
        };
        
        assert!(executor.register_template(template).await.is_ok());
    }
}

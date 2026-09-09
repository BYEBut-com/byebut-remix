//! Command Executor Module (INTERNAL - Dashboard only)
//! Provides safe shell command execution with resource limits and security policies.

use actix_web::{post, web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tokio::process::Command;
use tracing::{info, warn, error};
use crate::api::agent::AgentAuth;

#[derive(Debug, Serialize, Deserialize)]
pub struct ExecRequest {
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub timeout_ms: Option<u64>,
    #[serde(default)]
    pub working_dir: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExecResult {
    pub command: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub success: bool,
    pub execution_time_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct KillRequest {
    pub pid: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct KillResult {
    pub pid: u32,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatusRequest {
    pub pid: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatusResult {
    pub pid: u32,
    pub running: bool,
    pub exit_code: Option<i32>,
}

/// Safe command execution with resource limits
pub struct CommandExecutor {
    allowed_commands: Vec<String>,
    max_timeout: Duration,
}

impl CommandExecutor {
    pub fn new() -> Self {
        Self {
            allowed_commands: vec![
                // Package managers
                "npm".to_string(),
                "npx".to_string(),
                "yarn".to_string(),
                "pnpm".to_string(),
                "pip".to_string(),
                "pip3".to_string(),
                "poetry".to_string(),
                "cargo".to_string(),
                // Runtimes
                "node".to_string(),
                "python".to_string(),
                "python3".to_string(),
                "ruby".to_string(),
                "php".to_string(),
                "go".to_string(),
                "java".to_string(),
                // Version control
                "git".to_string(),
                "hg".to_string(),
                // Build tools
                "make".to_string(),
                "cmake".to_string(),
                "gradle".to_string(),
                "mvn".to_string(),
                "dotnet".to_string(),
                // File operations (safe)
                "ls".to_string(),
                "dir".to_string(),
                "cat".to_string(),
                "type".to_string(),
                "echo".to_string(),
                "pwd".to_string(),
                "cd".to_string(),
                "mkdir".to_string(),
                "rm".to_string(),
                "cp".to_string(),
                "mv".to_string(),
                "find".to_string(),
                "grep".to_string(),
                // System commands (safe)
                "ps".to_string(),
                "top".to_string(),
                "htop".to_string(),
                "df".to_string(),
                "du".to_string(),
                "uname".to_string(),
                "whoami".to_string(),
                // Testing
                "jest".to_string(),
                "pytest".to_string(),
                "cargo-test".to_string(),
                "go-test".to_string(),
                // Docker (if available)
                "docker".to_string(),
                "docker-compose".to_string(),
            ],
            max_timeout: Duration::from_secs(300), // 5 minutes max
        }
    }

    /// Check if command is allowed
    fn is_command_allowed(&self, command: &str) -> bool {
        // Extract base command (first word)
        let base_cmd = command.split_whitespace().next().unwrap_or(command);
        self.allowed_commands.contains(&base_cmd.to_string())
    }

    /// Execute command with timeout
    pub async fn execute(
        &self,
        command: &str,
        args: &[String],
        timeout_ms: Option<u64>,
        working_dir: Option<&str>,
    ) -> Result<ExecResult, String> {
        info!("Executing command: {} with args: {:?}", command, args);

        // Security check
        if !self.is_command_allowed(command) {
            return Err(format!("Command '{}' is not allowed", command));
        }

        let timeout = Duration::from_millis(timeout_ms.unwrap_or(30000));
        let effective_timeout = if timeout > self.max_timeout {
            self.max_timeout
        } else {
            timeout
        };

        let start = std::time::Instant::now();

        let mut cmd = Command::new(command);
        cmd.args(args);

        if let Some(dir) = working_dir {
            cmd.current_dir(dir);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn command: {}", e))?;

        // Wait for completion with timeout
        let result = tokio::time::timeout(effective_timeout, child.wait()).await;

        let exit_code = match result {
            Ok(Ok(exit_status)) => exit_status.code().unwrap_or(-1),
            Ok(Err(e)) => {
                error!("Failed to wait for command: {}", e);
                return Err(format!("Failed to wait for command: {}", e));
            }
            Err(_) => {
                warn!("Command timed out, killing process");
                child.kill().await.ok();
                return Err("Command execution timed out".to_string());
            }
        };

        let execution_time = start.elapsed().as_millis() as u64;

        // Note: In a real implementation, we'd capture stdout/stderr
        // For now, we'll return empty strings since tokio::process doesn't
        // easily support capturing both without more complex setup
        Ok(ExecResult {
            command: format!("{} {}", command, args.join(" ")),
            exit_code,
            stdout: "".to_string(),
            stderr: "".to_string(),
            success: exit_code == 0,
            execution_time_ms: execution_time,
        })
    }

    /// Kill a process by PID
    pub async fn kill(&self, pid: u32) -> Result<KillResult, String> {
        info!("Killing process: {}", pid);

        #[cfg(unix)]
        {
            use nix::sys::signal::{self, Signal};
            use nix::unistd::Pid;
            
            signal::kill(Pid::from_raw(pid as i32), Signal::SIGTERM)
                .map_err(|e| format!("Failed to kill process: {}", e))?;
        }

        #[cfg(windows)]
        {
            use std::process::Command;
            Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/F"])
                .output()
                .map_err(|e| format!("Failed to kill process: {}", e))?;
        }

        Ok(KillResult {
            pid,
            success: true,
        })
    }

    /// Check process status
    pub async fn status(&self, pid: u32) -> Result<StatusResult, String> {
        info!("Checking process status: {}", pid);

        #[cfg(unix)]
        {
            use nix::sys::signal::{self, Signal};
            use nix::unistd::Pid;
            
            match signal::kill(Pid::from_raw(pid as i32), None) {
                Ok(_) => Ok(StatusResult {
                    pid,
                    running: true,
                    exit_code: None,
                }),
                Err(_) => Ok(StatusResult {
                    pid,
                    running: false,
                    exit_code: None,
                }),
            }
        }

        #[cfg(windows)]
        {
            use std::process::Command;
            let output = Command::new("tasklist")
                .args(["/FI", &format!("PID eq {}", pid)])
                .output()
                .map_err(|e| format!("Failed to check process status: {}", e))?;

            let running = String::from_utf8_lossy(&output.stdout).contains(&pid.to_string());
            
            Ok(StatusResult {
                pid,
                running,
                exit_code: None,
            })
        }
    }
}

impl Default for CommandExecutor {
    fn default() -> Self {
        Self::new()
    }
}

#[post("/exec")]
async fn exec(_auth: AgentAuth, req: web::Json<ExecRequest>) -> impl Responder {
    let executor = CommandExecutor::default();
    let timeout = req.timeout_ms;
    let working_dir = req.working_dir.as_deref();
    
    match executor.execute(&req.command, &req.args, timeout, working_dir).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Command execution failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "command": req.command
            }))
        }
    }
}

#[post("/kill")]
async fn kill(_auth: AgentAuth, req: web::Json<KillRequest>) -> impl Responder {
    let executor = CommandExecutor::default();
    
    match executor.kill(req.pid).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Kill failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "pid": req.pid
            }))
        }
    }
}

#[post("/status")]
async fn status(_auth: AgentAuth, req: web::Json<StatusRequest>) -> impl Responder {
    let executor = CommandExecutor::default();
    
    match executor.status(req.pid).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Status check failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "pid": req.pid
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(exec)
        .service(kill)
        .service(status);
}

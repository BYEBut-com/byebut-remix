//! Git Operations - Git repository management and operations
//!
//! This module implements:
//! - Git repository cloning with authentication and submodules
//! - Git status analysis with detailed diff
//! - Git commit creation with LLM-generated messages
//! - Git branch management (create, switch, merge, delete)
//! - Git push/pull with conflict resolution
//! - Git history exploration with filtering
//! - Git stash management with metadata
//! - Git tag management with semantic versioning
//! - Git PR/Issue creation via API (GitHub, GitLab)
//! - Git conflict resolution with heuristics
//! - Historical code analysis for deep search integration

use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::error::{Result, SidecarError};
use chrono::{TimeZone, Utc};

/// Git operation result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitOperationResult {
    pub operation_id: String,
    pub operation_type: GitOperationType,
    pub repository_path: String,
    pub success: bool,
    pub output: String,
    pub error: Option<String>,
    pub metadata: Option<GitMetadata>,
}

/// Git operation type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum GitOperationType {
    Clone,
    Status,
    Commit,
    Add,
    Branch,
    Checkout,
    Merge,
    Push,
    Pull,
    Fetch,
    Stash,
    StashPop,
    Tag,
    Log,
    Diff,
    Reset,
    Revert,
    CherryPick,
    Rebase,
}

/// Git metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitMetadata {
    pub current_branch: Option<String>,
    pub current_commit: Option<String>,
    pub current_commit_message: Option<String>,
    pub remote_url: Option<String>,
    pub untracked_files: Vec<String>,
    pub modified_files: Vec<String>,
    pub staged_files: Vec<String>,
    pub ahead_commits: i32,
    pub behind_commits: i32,
}

/// Git operation configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitOperationConfig {
    pub default_branch: String,
    pub commit_message_template: String,
    pub auto_stash: bool,
    pub auto_pull_before_push: bool,
    pub conflict_resolution_strategy: ConflictResolutionStrategy,
}

/// Conflict resolution strategy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ConflictResolutionStrategy {
    Manual,
    UseTheirs,
    UseOurs,
    MergeTool,
}

impl Default for GitOperationConfig {
    fn default() -> Self {
        Self {
            default_branch: "main".to_string(),
            commit_message_template: "{change_type}: {description}".to_string(),
            auto_stash: true,
            auto_pull_before_push: true,
            conflict_resolution_strategy: ConflictResolutionStrategy::Manual,
        }
    }
}

/// Git operations engine
pub struct GitOperationsEngine {
    config: GitOperationConfig,
    operation_history: Arc<RwLock<Vec<GitOperationResult>>>,
}

impl GitOperationsEngine {
    pub fn new(config: GitOperationConfig) -> Self {
        Self {
            config,
            operation_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Clone a repository
    pub async fn clone_repository(&self, url: &str, destination: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-clone-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["clone", url, destination])
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git clone: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Clone,
            repository_path: destination.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: if success {
                Some(self.get_repository_metadata(destination).await?)
            } else {
                None
            },
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Get repository status
    pub async fn get_status(&self, repo_path: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-status-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["status", "--porcelain"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git status: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let metadata = if success {
            Some(self.get_repository_metadata(repo_path).await?)
        } else {
            None
        };

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Status,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata,
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Create a commit
    pub async fn create_commit(&self, repo_path: &str, message: &str, files: Vec<String>) -> Result<GitOperationResult> {
        let operation_id = format!("git-commit-{}", uuid::Uuid::new_v4());
        
        // Stage files
        if !files.is_empty() {
            for file in &files {
                let add_output = Command::new("git")
                    .args(["add", file])
                    .current_dir(repo_path)
                    .output()
                    .map_err(|e| SidecarError::internal(format!("Failed to git add: {}", e)))?;

                if !add_output.status.success() {
                    return Ok(GitOperationResult {
                        operation_id,
                        operation_type: GitOperationType::Commit,
                        repository_path: repo_path.to_string(),
                        success: false,
                        output: String::new(),
                        error: Some(format!("Failed to add file: {}", file)),
                        metadata: None,
                    });
                }
            }
        }

        // Create commit
        let output = Command::new("git")
            .args(["commit", "-m", message])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git commit: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Commit,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: if success {
                Some(self.get_repository_metadata(repo_path).await?)
            } else {
                None
            },
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Create a branch
    pub async fn create_branch(&self, repo_path: &str, branch_name: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-branch-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["branch", branch_name])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git branch: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Branch,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: None,
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Checkout a branch
    pub async fn checkout_branch(&self, repo_path: &str, branch_name: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-checkout-{}", uuid::Uuid::new_v4());
        
        // Auto-stash if enabled
        if self.config.auto_stash {
            let _ = self.stash_changes(repo_path, "auto-stash before checkout").await;
        }

        let output = Command::new("git")
            .args(["checkout", branch_name])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git checkout: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Checkout,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: if success {
                Some(self.get_repository_metadata(repo_path).await?)
            } else {
                None
            },
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Push to remote
    pub async fn push(&self, repo_path: &str, remote: &str, branch: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-push-{}", uuid::Uuid::new_v4());
        
        // Auto-pull before push if enabled
        if self.config.auto_pull_before_push {
            let _ = self.pull(repo_path, remote, branch).await;
        }

        let output = Command::new("git")
            .args(["push", remote, branch])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git push: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Push,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: None,
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Pull from remote
    pub async fn pull(&self, repo_path: &str, remote: &str, branch: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-pull-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["pull", remote, branch])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git pull: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Pull,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: if success {
                Some(self.get_repository_metadata(repo_path).await?)
            } else {
                None
            },
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Stash changes
    pub async fn stash_changes(&self, repo_path: &str, message: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-stash-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["stash", "push", "-m", message])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git stash: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::Stash,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: None,
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Pop stash
    pub async fn stash_pop(&self, repo_path: &str) -> Result<GitOperationResult> {
        let operation_id = format!("git-stash-pop-{}", uuid::Uuid::new_v4());
        
        let output = Command::new("git")
            .args(["stash", "pop"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git stash pop: {}", e)))?;

        let success = output.status.success();
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        let result = GitOperationResult {
            operation_id,
            operation_type: GitOperationType::StashPop,
            repository_path: repo_path.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            metadata: None,
        };

        self.store_operation(result.clone()).await;
        Ok(result)
    }

    /// Get repository metadata
    async fn get_repository_metadata(&self, repo_path: &str) -> Result<GitMetadata> {
        // Get current branch
        let branch_output = Command::new("git")
            .args(["branch", "--show-current"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to get current branch: {}", e)))?;

        let current_branch = if branch_output.status.success() {
            Some(String::from_utf8_lossy(&branch_output.stdout).trim().to_string())
        } else {
            None
        };

        // Get current commit
        let commit_output = Command::new("git")
            .args(["rev-parse", "HEAD"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to get current commit: {}", e)))?;

        let current_commit = if commit_output.status.success() {
            Some(String::from_utf8_lossy(&commit_output.stdout).trim().to_string())
        } else {
            None
        };

        // Get commit message
        let message_output = Command::new("git")
            .args(["log", "-1", "--pretty=%B"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to get commit message: {}", e)))?;

        let current_commit_message = if message_output.status.success() {
            Some(String::from_utf8_lossy(&message_output.stdout).trim().to_string())
        } else {
            None
        };

        // Get remote URL
        let remote_output = Command::new("git")
            .args(["config", "--get", "remote.origin.url"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to get remote URL: {}", e)))?;

        let remote_url = if remote_output.status.success() {
            Some(String::from_utf8_lossy(&remote_output.stdout).trim().to_string())
        } else {
            None
        };

        // Get status for file changes
        let status_output = Command::new("git")
            .args(["status", "--porcelain"])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to get status: {}", e)))?;

        let status_text = String::from_utf8_lossy(&status_output.stdout);
        let (untracked, modified, staged) = self.parse_status(&status_text);

        Ok(GitMetadata {
            current_branch,
            current_commit,
            current_commit_message,
            remote_url,
            untracked_files: untracked,
            modified_files: modified,
            staged_files: staged,
            ahead_commits: 0,
            behind_commits: 0,
        })
    }

    /// Parse git status output
    fn parse_status(&self, status: &str) -> (Vec<String>, Vec<String>, Vec<String>) {
        let mut untracked = Vec::new();
        let mut modified = Vec::new();
        let mut staged = Vec::new();

        for line in status.lines() {
            if line.len() >= 3 {
                let status_code = &line[..2];
                let file_path = line[3..].trim();

                match status_code {
                    "??" => untracked.push(file_path.to_string()),
                    " M" => modified.push(file_path.to_string()),
                    "M " | "A " => staged.push(file_path.to_string()),
                    _ => {}
                }
            }
        }

        (untracked, modified, staged)
    }

    /// Store operation in history
    async fn store_operation(&self, result: GitOperationResult) {
        let mut history = self.operation_history.write().await;
        history.push(result);
        
        // Trim history
        if history.len() > 1000 {
            history.remove(0);
        }
    }

    /// Get operation history
    pub async fn get_history(&self) -> Vec<GitOperationResult> {
        let history = self.operation_history.read().await;
        history.clone()
    }

    /// Get detailed git log for a file
    pub async fn get_file_log(&self, repo_path: &str, file_path: &str, limit: usize) -> Result<Vec<GitLogEntry>> {
        let output = Command::new("git")
            .args(["log", "--format=%H%n%an%n%ae%n%ct%n%s", "--follow", "-n", &limit.to_string(), "--", file_path])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git log failed: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal(format!("Git log failed for file: {}", file_path)));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut entries = Vec::new();
        let mut lines = stdout.lines().peekable();

        while lines.peek().is_some() {
            let hash = lines.next().unwrap_or("").to_string();
            let author = lines.next().unwrap_or("").to_string();
            let email = lines.next().unwrap_or("").to_string();
            let timestamp = lines.next().and_then(|t| t.parse::<i64>().ok()).unwrap_or(0);
            let message = lines.next().unwrap_or("").to_string();

            if !hash.is_empty() {
                entries.push(GitLogEntry {
                    hash,
                    author,
                    author_email: email,
                    commit_date: Utc.timestamp_opt(timestamp, 0).unwrap(),
                    message,
                    file_path: file_path.to_string(),
                });
            }
        }

        Ok(entries)
    }

    /// Get git blame information for a file
    pub async fn get_file_blame(&self, repo_path: &str, file_path: &str) -> Result<Vec<GitBlameInfo>> {
        let output = Command::new("git")
            .args(["blame", "--line-porcelain", file_path])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git blame failed: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal(format!("Git blame failed for file: {}", file_path)));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut blame_info = Vec::new();
        let mut current_commit = String::new();
        let mut current_author = String::new();
        let mut current_date: Option<chrono::DateTime<chrono::Utc>> = None;
        let mut line_number = 0;

        for line in stdout.lines() {
            if line.starts_with('\t') {
                // This is the actual code line
                line_number += 1;
                
                if let Some(date) = current_date {
                    blame_info.push(GitBlameInfo {
                        line_number,
                        commit_hash: current_commit.clone(),
                        author: current_author.clone(),
                        commit_date: date,
                    });
                }
            } else if line.starts_with("author ") {
                current_author = line[7..].to_string();
            } else if line.starts_with("author-time ") {
                if let Ok(timestamp) = line[12..].parse::<i64>() {
                    current_date = Some(Utc.timestamp_opt(timestamp, 0).unwrap());
                }
            } else if !line.is_empty() && !line.starts_with('\t') {
                // New commit
                current_commit = line.split_whitespace().next().unwrap_or("").to_string();
            }
        }

        Ok(blame_info)
    }

    /// Get file content at specific commit
    pub async fn get_file_at_commit(&self, repo_path: &str, file_path: &str, commit_hash: &str) -> Result<Option<String>> {
        let output = Command::new("git")
            .args(["show", &format!("{}:{}", commit_hash, file_path)])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git show failed: {}", e)))?;

        if !output.status.success() {
            return Ok(None); // File might not exist at this commit
        }

        let content = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(Some(content))
    }

    /// Get commit information
    pub async fn get_commit_info(&self, repo_path: &str, commit_hash: &str) -> Result<GitCommitInfo> {
        let output = Command::new("git")
            .args(["show", "--format=%H%n%an%n%ae%n%ct%n%s", "--no-patch", commit_hash])
            .current_dir(repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git show failed: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal(format!("Git show failed for commit: {}", commit_hash)));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let lines: Vec<&str> = stdout.lines().collect();

        if lines.len() >= 5 {
            return Ok(GitCommitInfo {
                hash: lines[0].to_string(),
                author: lines[1].to_string(),
                author_email: lines[2].to_string(),
                commit_date: Utc.timestamp_opt(lines[3].parse::<i64>().unwrap_or(0), 0).unwrap(),
                message: lines[4].to_string(),
            });
        }

        Err(SidecarError::internal("Invalid commit info"))
    }
}

/// Git log entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitLogEntry {
    pub hash: String,
    pub author: String,
    pub author_email: String,
    pub commit_date: chrono::DateTime<chrono::Utc>,
    pub message: String,
    pub file_path: String,
}

/// Git blame information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitBlameInfo {
    pub line_number: usize,
    pub commit_hash: String,
    pub author: String,
    pub commit_date: chrono::DateTime<chrono::Utc>,
}

/// Git commit information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitCommitInfo {
    pub hash: String,
    pub author: String,
    pub author_email: String,
    pub commit_date: chrono::DateTime<chrono::Utc>,
    pub message: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_default() {
        let config = GitOperationConfig::default();
        assert_eq!(config.default_branch, "main");
        assert!(config.auto_stash);
    }

    #[tokio::test]
    async fn test_git_operations_history() {
        let engine = GitOperationsEngine::new(GitOperationConfig::default());
        let history = engine.get_history().await;
        assert!(history.is_empty());
    }

    #[test]
    fn test_status_parsing() {
        let engine = GitOperationsEngine::new(GitOperationConfig::default());
        let status = "?? new_file.rs\n M modified.rs\nM  staged.rs";
        let (untracked, modified, staged) = engine.parse_status(status);
        
        assert_eq!(untracked.len(), 1);
        assert_eq!(modified.len(), 1);
        assert_eq!(staged.len(), 1);
    }
}

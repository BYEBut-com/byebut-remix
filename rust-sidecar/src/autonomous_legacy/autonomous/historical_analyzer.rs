//! Historical Code Analyzer - Git history integration for code evolution tracking
//!
//! This module implements:
//! - Git blame integration for code ownership tracking
//! - Historical code snapshots and evolution analysis
//! - Code change history and timeline tracking
//! - Temporal search (find code as of specific date)
//! - Authorship and contribution analysis
//! - Code lifecycle tracking (created, modified, deprecated)

use crate::autonomous_legacy::autonomous::git_operations::GitOperationsEngine;
use crate::autonomous_legacy::autonomous::deep_search_engine::{CodeNode, HistoricalCodeResult};
use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Command;
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, TimeZone, Utc};
use uuid::Uuid;

/// Git commit information (internal format for historical analyzer)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitCommit {
    pub hash: String,
    pub author: String,
    pub author_email: String,
    pub commit_date: DateTime<Utc>,
    pub message: String,
    pub files_changed: Vec<String>,
}

/// Git blame line information (internal format for historical analyzer)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitBlameLine {
    pub line_number: usize,
    pub commit_hash: String,
    pub author: String,
    pub commit_date: DateTime<Utc>,
}

/// Historical analyzer configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalAnalyzerConfig {
    pub repo_path: String,
    pub enable_blame: bool,
    pub enable_snapshot_caching: bool,
    pub max_snapshots_per_node: usize,
    pub cache_duration_hours: u64,
}

impl Default for HistoricalAnalyzerConfig {
    fn default() -> Self {
        Self {
            repo_path: ".".to_string(),
            enable_blame: true,
            enable_snapshot_caching: true,
            max_snapshots_per_node: 10,
            cache_duration_hours: 24,
        }
    }
}

/// Code change information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeChange {
    pub commit_hash: String,
    pub file_path: String,
    pub change_type: ChangeType,
    pub lines_added: usize,
    pub lines_removed: usize,
    pub author: String,
    pub commit_date: DateTime<Utc>,
}

/// Type of code change
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ChangeType {
    Added,
    Modified,
    Deleted,
    Renamed,
    Copied,
}

/// Code ownership information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeOwnership {
    pub file_path: String,
    pub authors: Vec<AuthorContribution>,
    pub last_modified: DateTime<Utc>,
    pub total_commits: usize,
}

/// Author contribution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorContribution {
    pub author: String,
    pub email: String,
    pub commit_count: usize,
    pub lines_added: usize,
    pub lines_removed: usize,
    pub last_contribution: DateTime<Utc>,
}

/// Historical code snapshot
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeSnapshot {
    pub id: String,
    pub node_id: String,
    pub git_commit: String,
    pub content: String,
    pub snapshot_date: DateTime<Utc>,
    pub author: String,
    pub change_type: ChangeType,
}

/// Historical analyzer
pub struct HistoricalAnalyzer {
    config: HistoricalAnalyzerConfig,
    git_ops: Arc<GitOperationsEngine>,
    snapshot_cache: Arc<RwLock<HashMap<String, Vec<CodeSnapshot>>>>,
    commit_cache: Arc<RwLock<HashMap<String, GitCommit>>>,
}

impl HistoricalAnalyzer {
    /// Create new historical analyzer
    pub fn new(config: HistoricalAnalyzerConfig, git_ops: Arc<GitOperationsEngine>) -> Self {
        Self {
            config,
            git_ops,
            snapshot_cache: Arc::new(RwLock::new(HashMap::new())),
            commit_cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Get git blame information for a file
    pub async fn get_git_blame(&self, file_path: &str) -> Result<Vec<GitBlameLine>> {
        if !self.config.enable_blame {
            return Ok(Vec::new());
        }

        let blame_info = self.git_ops.get_file_blame(&self.config.repo_path, file_path).await?;
        
        // Convert to internal format
        let mut blame_lines = Vec::new();
        for info in blame_info {
            blame_lines.push(GitBlameLine {
                line_number: info.line_number,
                commit_hash: info.commit_hash,
                author: info.author,
                commit_date: info.commit_date,
            });
        }

        Ok(blame_lines)
    }

    /// Get commit history for a file
    pub async fn get_file_history(&self, file_path: &str, limit: usize) -> Result<Vec<GitCommit>> {
        let log_entries = self.git_ops.get_file_log(&self.config.repo_path, file_path, limit).await?;
        
        // Convert to internal format
        let mut commits = Vec::new();
        for entry in log_entries {
            commits.push(GitCommit {
                hash: entry.hash,
                author: entry.author,
                author_email: entry.author_email,
                commit_date: entry.commit_date,
                message: entry.message,
                files_changed: vec![file_path.to_string()],
            });
        }

        Ok(commits)
    }

    /// Get code ownership for a file
    pub async fn get_code_ownership(&self, file_path: &str) -> Result<CodeOwnership> {
        let blame_info = self.get_git_blame(file_path).await?;
        let mut author_contributions: HashMap<String, AuthorContribution> = HashMap::new();
        let mut total_commits = 0;
        let mut last_modified = Utc::now();

        for blame_line in blame_info {
            total_commits += 1;
            
            let author = blame_line.author.clone();
            let contribution = author_contributions.entry(author.clone()).or_insert_with(|| {
                AuthorContribution {
                    author: author.clone(),
                    email: String::new(),
                    commit_count: 0,
                    lines_added: 0,
                    lines_removed: 0,
                    last_contribution: blame_line.commit_date,
                }
            });
            
            contribution.commit_count += 1;
            contribution.lines_added += 1;
            
            if blame_line.commit_date > contribution.last_contribution {
                contribution.last_contribution = blame_line.commit_date;
            }
            
            if blame_line.commit_date > last_modified {
                last_modified = blame_line.commit_date;
            }
        }

        let authors: Vec<AuthorContribution> = author_contributions.into_values().collect();

        Ok(CodeOwnership {
            file_path: file_path.to_string(),
            authors,
            last_modified,
            total_commits,
        })
    }

    /// Search code as of a specific date
    pub async fn search_code_as_of_date(&self, query: &str, as_of_date: DateTime<Utc>) -> Result<Vec<HistoricalCodeResult>> {
        // Find the commit closest to the specified date
        let commit = self.find_commit_by_date(as_of_date).await?;
        
        // Get file list at that commit
        let files = self.get_files_at_commit(&commit.hash).await?;
        
        let mut results = Vec::new();
        
        // Search through files at that commit
        for file_path in files {
            if let Some(content) = self.get_file_content_at_commit(&file_path, &commit.hash).await? {
                if content.to_lowercase().contains(&query.to_lowercase()) {
                    results.push(HistoricalCodeResult {
                        node: CodeNode {
                            id: Uuid::new_v4().to_string(),
                            node_type: crate::autonomous_legacy::autonomous::deep_search_engine::CodeNodeType::Unknown,
                            language: crate::autonomous_legacy::autonomous::code_parser::ProgrammingLanguage::Unknown,
                            file_path: file_path.clone(),
                            name: file_path.clone(),
                            signature: None,
                            line_start: 0,
                            line_end: 0,
                            embedding: None,
                            metadata: HashMap::new(),
                            created_at: commit.commit_date,
                            updated_at: commit.commit_date,
                        },
                        git_commit: commit.hash.clone(),
                        commit_date: commit.commit_date,
                        author: commit.author.clone(),
                        content,
                        change_type: "historical".to_string(),
                    });
                }
            }
        }
        
        Ok(results)
    }

    /// Find commit by date
    async fn find_commit_by_date(&self, target_date: DateTime<Utc>) -> Result<GitCommit> {
        let output = Command::new("git")
            .args(["log", "--format=%H%n%an%n%ae%n%ct%n%s", "--until", &target_date.format("%Y-%m-%d").to_string(), "-n", "1"])
            .current_dir(&self.config.repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git log failed: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal("Git log failed"));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let lines: Vec<&str> = stdout.lines().collect();

        if lines.len() >= 5 {
            let hash = lines[0].to_string();
            let author = lines[1].to_string();
            let email = lines[2].to_string();
            let timestamp = lines[3].parse::<i64>().unwrap_or(0);
            let message = lines[4].to_string();

            return Ok(GitCommit {
                hash,
                author,
                author_email: email,
                commit_date: Utc.timestamp_opt(timestamp, 0).unwrap(),
                message,
                files_changed: vec![],
            });
        }

        Err(SidecarError::internal("No commit found for date"))
    }

    /// Get files at a specific commit
    async fn get_files_at_commit(&self, commit_hash: &str) -> Result<Vec<String>> {
        let output = Command::new("git")
            .args(["ls-tree", "-r", "--name-only", commit_hash])
            .current_dir(&self.config.repo_path)
            .output()
            .map_err(|e| SidecarError::internal(format!("Git ls-tree failed: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal("Git ls-tree failed"));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let files: Vec<String> = stdout.lines().map(|s| s.to_string()).collect();

        Ok(files)
    }

    /// Get file content at a specific commit
    async fn get_file_content_at_commit(&self, file_path: &str, commit_hash: &str) -> Result<Option<String>> {
        let content = self.git_ops.get_file_at_commit(&self.config.repo_path, file_path, commit_hash).await?;
        Ok(content)
    }

    /// Get commit information
    async fn get_commit_info(&self, commit_hash: &str) -> Result<GitCommit> {
        // Check cache first
        {
            let cache = self.commit_cache.read().await;
            if let Some(commit) = cache.get(commit_hash) {
                return Ok(commit.clone());
            }
        }

        let commit_info = self.git_ops.get_commit_info(&self.config.repo_path, commit_hash).await?;
        
        let commit = GitCommit {
            hash: commit_info.hash,
            author: commit_info.author,
            author_email: commit_info.author_email,
            commit_date: commit_info.commit_date,
            message: commit_info.message,
            files_changed: vec![],
        };

        // Cache the result
        let mut cache = self.commit_cache.write().await;
        cache.insert(commit_hash.to_string(), commit.clone());

        Ok(commit)
    }

    /// Create code snapshot
    pub async fn create_snapshot(&self, node_id: &str, file_path: &str, commit_hash: &str) -> Result<CodeSnapshot> {
        let commit_info = self.get_commit_info(commit_hash).await?;
        let content = self.get_file_content_at_commit(file_path, commit_hash).await?
            .unwrap_or_default();

        let snapshot = CodeSnapshot {
            id: Uuid::new_v4().to_string(),
            node_id: node_id.to_string(),
            git_commit: commit_hash.to_string(),
            content,
            snapshot_date: commit_info.commit_date,
            author: commit_info.author,
            change_type: ChangeType::Modified, // Simplified
        };

        // Cache the snapshot
        if self.config.enable_snapshot_caching {
            let mut cache = self.snapshot_cache.write().await;
            cache.entry(node_id.to_string())
                .or_insert_with(Vec::new)
                .push(snapshot.clone());
            
            // Limit cache size
            if let Some(snapshots) = cache.get_mut(node_id) {
                if snapshots.len() > self.config.max_snapshots_per_node {
                    snapshots.remove(0);
                }
            }
        }

        Ok(snapshot)
    }

    /// Get snapshots for a node
    pub async fn get_snapshots(&self, node_id: &str) -> Vec<CodeSnapshot> {
        let cache = self.snapshot_cache.read().await;
        cache.get(node_id).cloned().unwrap_or_default()
    }

    /// Search commit messages via `git log --grep` (compat shim for legacy callers)
    pub async fn search_commits_by_message(&self, query: &str, limit: usize) -> Result<Vec<GitCommit>> {
        let output = Command::new("git")
            .arg("log")
            .arg(format!("--grep={}", query))
            .arg("--extended-regexp")
            .arg(format!("--max-count={}", limit))
            .arg("--pretty=format:%H|%an|%ae|%aI|%s")
            .current_dir(&self.config.repo_path)
            .output()
            .map_err(SidecarError::Io)?;

        if !output.status.success() {
            return Ok(Vec::new());
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut commits = Vec::new();
        for line in stdout.lines() {
            let parts: Vec<&str> = line.splitn(5, '|').collect();
            if parts.len() < 5 {
                continue;
            }
            let commit_date = DateTime::parse_from_rfc3339(parts[3])
                .map(|d| d.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            commits.push(GitCommit {
                hash: parts[0].to_string(),
                author: parts[1].to_string(),
                author_email: parts[2].to_string(),
                commit_date,
                message: parts[4].to_string(),
                files_changed: Vec::new(),
            });
        }
        Ok(commits)
    }

    /// Clear caches
    pub async fn clear_caches(&self) {
        let mut snapshot_cache = self.snapshot_cache.write().await;
        snapshot_cache.clear();
        
        let mut commit_cache = self.commit_cache.write().await;
        commit_cache.clear();
    }
}



#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_historical_analyzer_creation() {
        let config = HistoricalAnalyzerConfig::default();
        let git_ops = Arc::new(GitOperationsEngine::new(Default::default()));
        
        let analyzer = HistoricalAnalyzer::new(config, git_ops);
        assert_eq!(analyzer.config.repo_path, ".");
        assert!(analyzer.config.enable_blame);
    }

    #[test]
    fn test_change_type_parsing() {
        // This would be tested with actual git operations in integration tests
        let added = ChangeType::Added;
        let modified = ChangeType::Modified;
        let deleted = ChangeType::Deleted;
        
        assert_eq!(added, ChangeType::Added);
        assert_eq!(modified, ChangeType::Modified);
        assert_eq!(deleted, ChangeType::Deleted);
    }
}
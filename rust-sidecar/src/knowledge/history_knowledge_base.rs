//! History Knowledge Base
//!
//! Analyzes git history and decision records to provide historical context
//! for autonomous agents. Learns from past decisions, patterns, and outcomes.

use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::process::Command;

/// History knowledge status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryKnowledgeStatus {
    pub total_commits: usize,
    pub total_decisions: usize,
    pub authors_analyzed: usize,
    pub patterns_discovered: usize,
    pub analysis_duration_ms: u64,
}

/// Commit information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommitInfo {
    pub hash: String,
    pub short_hash: String,
    pub message: String,
    pub author: String,
    pub author_email: String,
    pub timestamp: String,
    pub files_changed: Vec<FileChange>,
    pub additions: usize,
    pub deletions: usize,
    pub decisions: Vec<String>,
    pub categories: Vec<String>,
}

/// File change information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileChange {
    pub path: String,
    pub change_type: ChangeType,
    pub additions: usize,
    pub deletions: usize,
}

/// Change type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ChangeType {
    Added,
    Modified,
    Deleted,
    Renamed,
    Copied,
}

/// Decision record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionRecord {
    pub decision_id: String,
    pub commit_hash: String,
    pub description: String,
    pub rationale: String,
    pub alternatives_considered: Vec<String>,
    pub outcome: DecisionOutcome,
    pub timestamp: String,
    pub category: String,
    pub impact: ImpactLevel,
}

/// Decision outcome
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DecisionOutcome {
    Successful,
    PartialSuccess,
    Failed,
    Reverted,
    Unknown,
}

/// Impact level
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ImpactLevel {
    Low,
    Medium,
    High,
    Critical,
}

/// Author profile
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorProfile {
    pub name: String,
    pub email: String,
    pub commit_count: usize,
    pub areas_of_expertise: Vec<String>,
    pub common_patterns: Vec<String>,
    pub success_rate: f64,
    pub preferred_approach: String,
}

/// Code pattern discovered from history
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub pattern_id: String,
    pub description: String,
    pub examples: Vec<String>,
    pub frequency: f64,
    pub success_rate: f64,
    pub context: String,
    pub discovered_from: Vec<String>, // commit hashes
}

/// Historical context for queries
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalContext {
    pub relevant_commits: Vec<CommitSummary>,
    pub past_decisions: Vec<DecisionRecord>,
    pub author_patterns: HashMap<String, AuthorPattern>,
    pub success_patterns: Vec<SuccessPattern>,
    pub failure_patterns: Vec<FailurePattern>,
    pub evolution_timeline: Vec<EvolutionPoint>,
}

/// Commit summary
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommitSummary {
    pub hash: String,
    pub message: String,
    pub timestamp: String,
    pub author: String,
    pub relevance: f64,
}

/// Author pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorPattern {
    pub author: String,
    pub common_approaches: Vec<String>,
    pub success_rate: f64,
    pub areas_of_expertise: Vec<String>,
}

/// Success pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessPattern {
    pub pattern: String,
    pub description: String,
    pub context: String,
    pub repeatability: f64,
    pub examples: Vec<String>,
}

/// Failure pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailurePattern {
    pub pattern: String,
    pub description: String,
    pub warning_signs: Vec<String>,
    pub mitigation: String,
}

/// Evolution point
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvolutionPoint {
    pub timestamp: String,
    pub description: String,
    pub significance: f64,
    pub related_commits: Vec<String>,
}

/// History Knowledge Base
pub struct HistoryKnowledgeBase {
    commits: Vec<CommitInfo>,
    decisions: Vec<DecisionRecord>,
    author_profiles: HashMap<String, AuthorProfile>,
    code_patterns: Vec<CodePattern>,
    project_root: String,
}

impl Default for HistoryKnowledgeBase {
    fn default() -> Self {
        Self::new()
    }
}

impl HistoryKnowledgeBase {
    pub fn new() -> Self {
        Self {
            commits: Vec::new(),
            decisions: Vec::new(),
            author_profiles: HashMap::new(),
            code_patterns: Vec::new(),
            project_root: ".".to_string(),
        }
    }

    /// Analyze git history
    pub async fn analyze_history(&mut self, project_root: &Path) -> Result<HistoryKnowledgeStatus> {
        let start = std::time::Instant::now();
        self.project_root = project_root.to_string_lossy().to_string();

        // Clear existing data
        self.commits.clear();
        self.decisions.clear();
        self.author_profiles.clear();
        self.code_patterns.clear();

        // Check if we're in a git repository
        if !self.is_git_repository(project_root)? {
            return Ok(HistoryKnowledgeStatus {
                total_commits: 0,
                total_decisions: 0,
                authors_analyzed: 0,
                patterns_discovered: 0,
                analysis_duration_ms: start.elapsed().as_millis() as u64,
            });
        }

        // Get commit history
        self.fetch_commit_history(project_root)?;

        // Extract decisions from commits
        self.extract_decisions_from_commits();

        // Build author profiles
        self.build_author_profiles();

        // Discover code patterns
        self.discover_code_patterns();

        let duration = start.elapsed();

        Ok(HistoryKnowledgeStatus {
            total_commits: self.commits.len(),
            total_decisions: self.decisions.len(),
            authors_analyzed: self.author_profiles.len(),
            patterns_discovered: self.code_patterns.len(),
            analysis_duration_ms: duration.as_millis() as u64,
        })
    }

    /// Check if directory is a git repository
    fn is_git_repository(&self, path: &Path) -> Result<bool> {
        let git_dir = path.join(".git");
        Ok(git_dir.exists() || git_dir.is_dir())
    }

    /// Fetch commit history using git command
    fn fetch_commit_history(&mut self, project_root: &Path) -> Result<()> {
        // Get git log with detailed information
        let output = Command::new("git")
            .args([
                "log",
                "--all",
                "--pretty=format:%H|%h|%an|%ae|%ai|%s",
                "--numstat",
                "--",
            ])
            .current_dir(project_root)
            .output()
            .map_err(|e| SidecarError::internal(format!("Failed to execute git log: {}", e)))?;

        if !output.status.success() {
            return Err(SidecarError::internal("Git log command failed".to_string()));
        }

        let stdout = String::from_utf8_lossy(&output.stdout);
        self.parse_git_log(&stdout);

        Ok(())
    }

    /// Parse git log output
    fn parse_git_log(&mut self, output: &str) {
        let lines: Vec<&str> = output.lines().collect();
        let mut i = 0;

        while i < lines.len() {
            let line = lines[i];

            // Parse commit header
            if line.contains('|') {
                let parts: Vec<&str> = line.split('|').collect();
                if parts.len() >= 6 {
                    let hash = parts[0].to_string();
                    let short_hash = parts[1].to_string();
                    let author = parts[2].to_string();
                    let author_email = parts[3].to_string();
                    let timestamp = parts[4].to_string();
                    let message = parts[5..].join("|");

                    // Parse file changes (next lines until next commit or empty line)
                    let mut files_changed = Vec::new();
                    let mut additions = 0;
                    let mut deletions = 0;
                    let mut j = i + 1;

                    while j < lines.len() && !lines[j].is_empty() && !lines[j].contains('|') {
                        let file_line = lines[j];
                        let file_parts: Vec<&str> = file_line.split_whitespace().collect();

                        if file_parts.len() >= 3 {
                            let add_str = file_parts[0];
                            let del_str = file_parts[1];
                            let path = file_parts[2];

                            let file_additions = if add_str == "-" {
                                0
                            } else {
                                add_str.parse().unwrap_or(0)
                            };
                            let file_deletions = if del_str == "-" {
                                0
                            } else {
                                del_str.parse().unwrap_or(0)
                            };

                            additions += file_additions;
                            deletions += file_deletions;

                            // Determine change type
                            let change_type = if file_additions > 0 && file_deletions == 0 {
                                ChangeType::Added
                            } else if file_additions == 0 && file_deletions > 0 {
                                ChangeType::Deleted
                            } else {
                                ChangeType::Modified
                            };

                            files_changed.push(FileChange {
                                path: path.to_string(),
                                change_type,
                                additions: file_additions,
                                deletions: file_deletions,
                            });
                        }

                        j += 1;
                    }

                    // Extract decisions and categories from commit message
                    let (decisions, categories) = self.parse_commit_message(&message);

                    self.commits.push(CommitInfo {
                        hash,
                        short_hash,
                        message,
                        author,
                        author_email,
                        timestamp,
                        files_changed,
                        additions,
                        deletions,
                        decisions,
                        categories,
                    });

                    i = j;
                    continue;
                }
            }

            i += 1;
        }
    }

    /// Parse commit message to extract decisions and categories
    fn parse_commit_message(&self, message: &str) -> (Vec<String>, Vec<String>) {
        let mut decisions = Vec::new();
        let mut categories = Vec::new();

        let message_lower = message.to_lowercase();

        // Extract decision keywords
        if message_lower.contains("decid")
            || message_lower.contains("choose")
            || message_lower.contains("selected")
        {
            decisions.push(message.to_string());
        }

        // Categorize commits
        if message_lower.contains("fix") || message_lower.contains("bug") {
            categories.push("bugfix".to_string());
        }
        if message_lower.contains("feat") || message_lower.contains("add") {
            categories.push("feature".to_string());
        }
        if message_lower.contains("refactor") {
            categories.push("refactor".to_string());
        }
        if message_lower.contains("perf") || message_lower.contains("optim") {
            categories.push("performance".to_string());
        }
        if message_lower.contains("test") {
            categories.push("testing".to_string());
        }
        if message_lower.contains("doc") {
            categories.push("documentation".to_string());
        }
        if message_lower.contains("security") || message_lower.contains("sec") {
            categories.push("security".to_string());
        }

        (decisions, categories)
    }

    /// Extract decisions from commits
    fn extract_decisions_from_commits(&mut self) {
        for commit in &self.commits {
            for decision_str in &commit.decisions {
                self.decisions.push(DecisionRecord {
                    decision_id: format!("decision-{}", uuid::Uuid::new_v4()),
                    commit_hash: commit.hash.clone(),
                    description: decision_str.clone(),
                    rationale: self.extract_rationale(&commit.message),
                    alternatives_considered: self.extract_alternatives(&commit.message),
                    outcome: self.infer_outcome(commit),
                    timestamp: commit.timestamp.clone(),
                    category: commit
                        .categories
                        .first()
                        .unwrap_or(&"general".to_string())
                        .clone(),
                    impact: self.assess_impact(commit),
                });
            }
        }
    }

    /// Extract rationale from commit message
    fn extract_rationale(&self, message: &str) -> String {
        // Look for rationale indicators
        let rationale_indicators = vec!["because", "since", "due to", "reason", "why"];

        for indicator in rationale_indicators {
            if let Some(pos) = message.to_lowercase().find(indicator) {
                let rationale_start = pos + indicator.len();
                if let Some(end) = message[rationale_start..].find('.') {
                    return message[rationale_start..rationale_start + end]
                        .trim()
                        .to_string();
                }
            }
        }

        "No explicit rationale provided".to_string()
    }

    /// Extract alternatives considered
    fn extract_alternatives(&self, message: &str) -> Vec<String> {
        let mut alternatives = Vec::new();

        // Look for alternative indicators
        if message.to_lowercase().contains("alternative")
            || message.to_lowercase().contains("instead of")
        {
            // Simple extraction - would need NLP for better results
            alternatives.push("Alternative approach mentioned".to_string());
        }

        alternatives
    }

    /// Infer outcome from commit
    fn infer_outcome(&self, commit: &CommitInfo) -> DecisionOutcome {
        // If commit was later reverted, it failed
        // This would need more sophisticated analysis
        if commit.message.to_lowercase().contains("revert") {
            DecisionOutcome::Reverted
        } else if commit.message.to_lowercase().contains("fix")
            || commit.message.to_lowercase().contains("resolve")
        {
            DecisionOutcome::Successful
        } else {
            DecisionOutcome::Unknown
        }
    }

    /// Assess impact level
    fn assess_impact(&self, commit: &CommitInfo) -> ImpactLevel {
        let total_changes = commit.additions + commit.deletions;

        if total_changes > 500 {
            ImpactLevel::Critical
        } else if total_changes > 100 {
            ImpactLevel::High
        } else if total_changes > 20 {
            ImpactLevel::Medium
        } else {
            ImpactLevel::Low
        }
    }

    /// Build author profiles
    fn build_author_profiles(&mut self) {
        let mut author_commits: HashMap<String, Vec<&CommitInfo>> = HashMap::new();

        // Group commits by author
        for commit in &self.commits {
            author_commits
                .entry(commit.author.clone())
                .or_default()
                .push(commit);
        }

        // Build profiles
        for (author, commits) in author_commits {
            let commit_count = commits.len();
            let mut areas_of_expertise = HashSet::new();
            let mut common_patterns = Vec::new();
            let mut successful = 0;

            for commit in &commits {
                // Collect areas of expertise from categories
                for category in &commit.categories {
                    areas_of_expertise.insert(category.clone());
                }

                // Collect patterns from commit messages
                if commit.message.len() < 50 {
                    common_patterns.push(commit.message.clone());
                }

                // Count successful outcomes
                if matches!(self.infer_outcome(commit), DecisionOutcome::Successful) {
                    successful += 1;
                }
            }

            let success_rate = if commit_count > 0 {
                successful as f64 / commit_count as f64
            } else {
                0.0
            };

            let email = commits
                .first()
                .map(|c| c.author_email.clone())
                .unwrap_or_default();
            let preferred_approach = self.determine_preferred_approach(&commits);

            self.author_profiles.insert(
                author.clone(),
                AuthorProfile {
                    name: author.clone(),
                    email,
                    commit_count,
                    areas_of_expertise: areas_of_expertise.into_iter().collect(),
                    common_patterns,
                    success_rate,
                    preferred_approach,
                },
            );
        }
    }

    /// Determine preferred approach for author
    fn determine_preferred_approach(&self, commits: &[&CommitInfo]) -> String {
        let mut approach_counts: HashMap<String, usize> = HashMap::new();

        for commit in commits {
            for category in &commit.categories {
                *approach_counts.entry(category.clone()).or_insert(0) += 1;
            }
        }

        approach_counts
            .into_iter()
            .max_by_key(|(_, count)| *count)
            .map(|(approach, _)| approach)
            .unwrap_or_else(|| "general".to_string())
    }

    /// Discover code patterns from history
    fn discover_code_patterns(&mut self) {
        // Analyze commit messages for recurring patterns
        let mut message_patterns: HashMap<String, usize> = HashMap::new();

        for commit in &self.commits {
            // Extract patterns from commit messages
            let words: Vec<&str> = commit.message.split_whitespace().collect();
            for i in 0..words.len().saturating_sub(2) {
                let pattern = format!("{} {}", words[i], words[i + 1]);
                *message_patterns.entry(pattern).or_insert(0) += 1;
            }
        }

        // Convert significant patterns to code patterns
        for (pattern, count) in message_patterns {
            let frequency = count as f64 / self.commits.len().max(1) as f64;

            if frequency > 0.05 && count > 2 {
                // Only include patterns that appear reasonably often
                self.code_patterns.push(CodePattern {
                    pattern_id: format!("pattern-{}", uuid::Uuid::new_v4()),
                    description: format!("Common pattern: {}", pattern),
                    examples: vec![pattern.clone()],
                    frequency,
                    success_rate: 0.7, // Would need actual success analysis
                    context: "commit messages".to_string(),
                    discovered_from: self
                        .commits
                        .iter()
                        .filter(|c| c.message.contains(&pattern))
                        .map(|c| c.hash.clone())
                        .collect(),
                });
            }
        }
    }

    /// Get historical context for a query
    pub async fn get_context_for_query(&self, query: &str) -> Result<HistoricalContext> {
        let query_lower = query.to_lowercase();

        // Find relevant commits
        let relevant_commits: Vec<CommitSummary> = self
            .commits
            .iter()
            .filter(|commit| {
                commit.message.to_lowercase().contains(&query_lower)
                    || commit
                        .files_changed
                        .iter()
                        .any(|f| f.path.to_lowercase().contains(&query_lower))
            })
            .map(|commit| CommitSummary {
                hash: commit.short_hash.clone(),
                message: commit.message.clone(),
                timestamp: commit.timestamp.clone(),
                author: commit.author.clone(),
                relevance: self.calculate_commit_relevance(commit, &query_lower),
            })
            .collect();

        // Find relevant decisions
        let past_decisions: Vec<DecisionRecord> = self
            .decisions
            .iter()
            .filter(|decision| {
                decision.description.to_lowercase().contains(&query_lower)
                    || decision.rationale.to_lowercase().contains(&query_lower)
            })
            .cloned()
            .collect();

        // Build author patterns
        let author_patterns: HashMap<String, AuthorPattern> = self
            .author_profiles
            .iter()
            .filter(|(_, profile)| {
                profile
                    .areas_of_expertise
                    .iter()
                    .any(|area| area.to_lowercase().contains(&query_lower))
            })
            .map(|(name, profile)| {
                (
                    name.clone(),
                    AuthorPattern {
                        author: name.clone(),
                        common_approaches: profile.common_patterns.clone(),
                        success_rate: profile.success_rate,
                        areas_of_expertise: profile.areas_of_expertise.clone(),
                    },
                )
            })
            .collect();

        // Extract success and failure patterns
        let success_patterns = self.extract_success_patterns(&query_lower);
        let failure_patterns = self.extract_failure_patterns(&query_lower);

        // Build evolution timeline
        let evolution_timeline = self.build_evolution_timeline(&query_lower);

        Ok(HistoricalContext {
            relevant_commits,
            past_decisions,
            author_patterns,
            success_patterns,
            failure_patterns,
            evolution_timeline,
        })
    }

    /// Calculate relevance of a commit to query
    fn calculate_commit_relevance(&self, commit: &CommitInfo, query: &str) -> f64 {
        let mut relevance = 0.0;

        // Message relevance
        if commit.message.to_lowercase().contains(query) {
            relevance += 0.5;
        }

        // File changes relevance
        for file_change in &commit.files_changed {
            if file_change.path.to_lowercase().contains(query) {
                relevance += 0.3;
            }
        }

        // Recency boost (more recent commits are more relevant)
        if let Ok(timestamp) = chrono::DateTime::parse_from_rfc3339(&commit.timestamp) {
            let days_old = (chrono::Utc::now() - timestamp.with_timezone(&chrono::Utc)).num_days();
            let recency_boost = 1.0 / (days_old.max(1) as f64);
            relevance += recency_boost * 0.2;
        }

        relevance.min(1.0)
    }

    /// Extract success patterns
    fn extract_success_patterns(&self, query: &str) -> Vec<SuccessPattern> {
        self.code_patterns
            .iter()
            .filter(|pattern| {
                pattern.description.to_lowercase().contains(query)
                    || pattern.context.to_lowercase().contains(query)
            })
            .map(|pattern| SuccessPattern {
                pattern: pattern.pattern_id.clone(),
                description: pattern.description.clone(),
                context: pattern.context.clone(),
                repeatability: pattern.frequency,
                examples: pattern.examples.clone(),
            })
            .collect()
    }

    /// Extract failure patterns
    fn extract_failure_patterns(&self, query: &str) -> Vec<FailurePattern> {
        // Look for reverted commits and failed decisions
        let mut failure_patterns = Vec::new();

        for decision in &self.decisions {
            if matches!(
                decision.outcome,
                DecisionOutcome::Failed | DecisionOutcome::Reverted
            ) && decision.description.to_lowercase().contains(query)
            {
                failure_patterns.push(FailurePattern {
                    pattern: decision.description.clone(),
                    description: decision.rationale.clone(),
                    warning_signs: decision.alternatives_considered.clone(),
                    mitigation: "Consider alternative approaches".to_string(),
                });
            }
        }

        failure_patterns
    }

    /// Build evolution timeline
    fn build_evolution_timeline(&self, query: &str) -> Vec<EvolutionPoint> {
        let mut timeline = Vec::new();

        // Group commits by time periods
        let mut time_periods: HashMap<String, Vec<&CommitInfo>> = HashMap::new();

        for commit in &self.commits {
            if commit.message.to_lowercase().contains(query)
                || commit
                    .files_changed
                    .iter()
                    .any(|f| f.path.to_lowercase().contains(query))
            {
                // Group by month
                if let Ok(timestamp) = chrono::DateTime::parse_from_rfc3339(&commit.timestamp) {
                    let month_key = timestamp.format("%Y-%m").to_string();
                    time_periods.entry(month_key).or_default().push(commit);
                }
            }
        }

        // Create evolution points
        for (month, commits) in time_periods {
            if !commits.is_empty() {
                let significance = commits.len() as f64 / self.commits.len().max(1) as f64;

                timeline.push(EvolutionPoint {
                    timestamp: format!("{}-01", month),
                    description: format!("{} significant commits in {}", commits.len(), month),
                    significance,
                    related_commits: commits.iter().map(|c| c.short_hash.clone()).collect(),
                });
            }
        }

        timeline.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
        timeline
    }

    /// Get history knowledge status
    pub fn get_status(&self) -> HistoryKnowledgeStatus {
        HistoryKnowledgeStatus {
            total_commits: self.commits.len(),
            total_decisions: self.decisions.len(),
            authors_analyzed: self.author_profiles.len(),
            patterns_discovered: self.code_patterns.len(),
            analysis_duration_ms: 0, // Would need to track during analysis
        }
    }
}

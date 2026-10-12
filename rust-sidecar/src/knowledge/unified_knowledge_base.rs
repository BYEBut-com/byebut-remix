//! Unified Knowledge Base
//!
//! Central integration point for all knowledge sources in the system.
//! Combines documentation, code analysis, git history, and runtime learning
//! into a single coherent knowledge graph for autonomous agents.

use crate::error::Result;
use crate::knowledge::code_knowledge_base::CodeKnowledgeBase;
use crate::knowledge::history_knowledge_base::HistoryKnowledgeBase;
use crate::knowledge::runtime_memory::RuntimeMemory;
use crate::project_knowledge::{DecisionContext, DocQuery, DocSearchResult, ProjectKnowledgeBase};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Unified knowledge request combining all knowledge sources
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedKnowledgeRequest {
    pub query: String,
    pub agent_role: String,
    pub task_context: HashMap<String, String>,
    pub include_code: bool,
    pub include_history: bool,
    pub include_runtime: bool,
}

/// Unified knowledge response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedKnowledgeResponse {
    pub documentation: Vec<DocSearchResult>,
    pub code_context: Option<CodeContext>,
    pub historical_context: Option<HistoricalContext>,
    pub runtime_context: Option<RuntimeContext>,
    pub decision_context: DecisionContext,
    pub confidence: f64,
}

/// Code context for agent decisions
pub type CodeContext = crate::knowledge::code_knowledge_base::CodeContext;

/// Historical context from git history
pub type HistoricalContext = crate::knowledge::history_knowledge_base::HistoricalContext;

/// Runtime context from agent experiences
pub type RuntimeContext = crate::knowledge::runtime_memory::RuntimeContext;

/// Code module information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeModuleInfo {
    pub path: String,
    pub language: String,
    pub purpose: String,
    pub complexity: f64,
    pub test_coverage: f64,
    pub last_modified: String,
}

/// Function information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FunctionInfo {
    pub name: String,
    pub module: String,
    pub signature: String,
    pub purpose: String,
    pub complexity: f64,
    pub usage_count: usize,
}

/// Dependency information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyInfo {
    pub name: String,
    pub version: String,
    pub purpose: String,
    pub security_risk: f64,
}

/// Code pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodePattern {
    pub pattern_type: String,
    pub description: String,
    pub examples: Vec<String>,
    pub frequency: f64,
}

/// Style guide information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StyleGuide {
    pub naming_conventions: HashMap<String, String>,
    pub formatting_rules: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
}

/// Commit summary
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommitSummary {
    pub hash: String,
    pub message: String,
    pub timestamp: String,
    pub author: String,
    pub files_changed: Vec<String>,
    pub relevance: f64,
}

/// Decision record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionRecord {
    pub decision_id: String,
    pub description: String,
    pub rationale: String,
    pub outcome: String,
    pub timestamp: String,
    pub relevance: f64,
}

/// Author pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorPattern {
    pub author: String,
    pub common_patterns: Vec<String>,
    pub success_rate: f64,
    pub areas_of_expertise: Vec<String>,
}

/// Success pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessPattern {
    pub pattern_description: String,
    pub context: String,
    pub outcome: String,
    pub repeatability: f64,
}

/// Past task result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PastTaskResult {
    pub task_description: String,
    pub agent_role: String,
    pub outcome: String,
    pub approach: String,
    pub effectiveness: f64,
}

/// Successful approach
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessfulApproach {
    pub approach_name: String,
    pub description: String,
    pub适用_context: String,
    pub success_rate: f64,
}

/// Risk factor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskFactor {
    pub risk_type: String,
    pub description: String,
    pub mitigation: String,
    pub severity: f64,
}

/// Unified Knowledge Base - Main integration point
pub struct UnifiedKnowledgeBase {
    pub docs: Arc<RwLock<ProjectKnowledgeBase>>,
    pub code: Arc<RwLock<CodeKnowledgeBase>>,
    pub history: Arc<RwLock<HistoryKnowledgeBase>>,
    pub runtime: Arc<RwLock<RuntimeMemory>>,
    project_root: PathBuf,
}

impl Default for UnifiedKnowledgeBase {
    fn default() -> Self {
        Self::new()
    }
}

impl UnifiedKnowledgeBase {
    pub fn new() -> Self {
        let project_root = Self::detect_project_root().unwrap_or_else(|| PathBuf::from("."));

        Self {
            docs: Arc::new(RwLock::new(ProjectKnowledgeBase::new())),
            code: Arc::new(RwLock::new(CodeKnowledgeBase::new())),
            history: Arc::new(RwLock::new(HistoryKnowledgeBase::new())),
            runtime: Arc::new(RwLock::new(RuntimeMemory::new())),
            project_root,
        }
    }

    fn detect_project_root() -> Option<PathBuf> {
        let mut current = std::env::current_dir().ok()?;
        loop {
            if current.join("Cargo.toml").exists() || current.join(".git").exists() {
                return Some(current);
            }
            if current
                .file_name()
                .map(|n| n == "rust-sidecar")
                .unwrap_or(false)
            {
                if let Some(parent) = current.parent() {
                    return Some(parent.to_path_buf());
                }
            }
            if !current.pop() {
                break;
            }
        }
        std::env::current_dir().ok()
    }

    /// Initialize all knowledge sources
    pub async fn initialize(&self) -> Result<InitializationStatus> {
        let start = std::time::Instant::now();

        // Initialize documentation knowledge
        let docs_status = {
            let mut docs = self.docs.write().await;
            format!("{:?}", docs.scan_project().await?)
        };

        // Initialize code knowledge
        let code_status = {
            let mut code = self.code.write().await;
            format!("{:?}", code.scan_project(&self.project_root).await?)
        };

        // Initialize history knowledge
        let history_status = {
            let mut history = self.history.write().await;
            format!("{:?}", history.analyze_history(&self.project_root).await?)
        };

        // Runtime memory loads from persistence automatically
        let runtime_status = {
            let runtime = self.runtime.read().await;
            format!("{:?}", runtime.get_status())
        };

        let duration = start.elapsed();

        Ok(InitializationStatus {
            docs_status,
            code_status,
            history_status,
            runtime_status,
            total_duration_ms: duration.as_millis() as u64,
        })
    }

    /// Query unified knowledge base
    pub async fn query(
        &self,
        request: UnifiedKnowledgeRequest,
    ) -> Result<UnifiedKnowledgeResponse> {
        let mut response = UnifiedKnowledgeResponse {
            documentation: Vec::new(),
            code_context: None,
            historical_context: None,
            runtime_context: None,
            decision_context: DecisionContext {
                topic: request.query.clone(),
                relevant_docs: Vec::new(),
                relevant_links: Vec::new(),
                architectural_constraints: Vec::new(),
                privacy_requirements: Vec::new(),
                business_rules: Vec::new(),
            },
            confidence: 0.0,
        };

        // Query documentation
        let doc_query = DocQuery {
            keywords: request
                .query
                .split_whitespace()
                .map(|s| s.to_string())
                .collect(),
            categories: None,
            modules: None,
            max_results: 10,
            min_priority: 0.5,
        };

        let docs = self.docs.read().await;
        let doc_results = docs.query(doc_query).await?;
        response.documentation = doc_results.clone();
        response.decision_context.relevant_docs =
            doc_results.iter().map(|r| r.doc.clone()).collect();
        drop(docs);

        // Query code if requested
        if request.include_code {
            let code = self.code.read().await;
            let code_context = code
                .get_context_for_query(&request.query, &request.agent_role)
                .await?;
            response.code_context = Some(code_context);
            drop(code);
        }

        // Query history if requested
        if request.include_history {
            let history = self.history.read().await;
            let historical_context = history.get_context_for_query(&request.query).await?;
            response.historical_context = Some(historical_context);
            drop(history);
        }

        // Query runtime memory if requested
        if request.include_runtime {
            let runtime = self.runtime.read().await;
            let runtime_context = runtime
                .get_context_for_query(&request.query, &request.agent_role)
                .await?;
            response.runtime_context = Some(runtime_context);
            drop(runtime);
        }

        // Calculate overall confidence
        response.confidence = self.calculate_confidence(&response);

        Ok(response)
    }

    /// Calculate confidence score for the response
    fn calculate_confidence(&self, response: &UnifiedKnowledgeResponse) -> f64 {
        let mut confidence = 0.0;
        let mut weight_sum = 0.0;

        // Documentation confidence
        if !response.documentation.is_empty() {
            let doc_confidence: f64 = response
                .documentation
                .iter()
                .map(|d| d.relevance_score)
                .sum::<f64>()
                / response.documentation.len() as f64;
            confidence += doc_confidence * 0.3;
            weight_sum += 0.3;
        }

        // Code context confidence
        if let Some(ref code_ctx) = response.code_context {
            let code_confidence = if code_ctx.relevant_modules.is_empty() {
                0.0
            } else {
                0.8 // High confidence if we found relevant code
            };
            confidence += code_confidence * 0.3;
            weight_sum += 0.3;
        }

        // Historical context confidence
        if let Some(ref hist_ctx) = response.historical_context {
            let hist_confidence = if hist_ctx.relevant_commits.is_empty() {
                0.0
            } else {
                0.7 // Good confidence if we found historical patterns
            };
            confidence += hist_confidence * 0.2;
            weight_sum += 0.2;
        }

        // Runtime context confidence
        if let Some(ref runtime_ctx) = response.runtime_context {
            let runtime_confidence = if runtime_ctx.similar_past_tasks.is_empty() {
                0.0
            } else {
                0.9 // High confidence if we have past experience
            };
            confidence += runtime_confidence * 0.2;
            weight_sum += 0.2;
        }

        if weight_sum > 0.0 {
            confidence / weight_sum
        } else {
            0.0
        }
    }

    /// Learn from agent decisions
    pub async fn learn_from_decision(&self, decision: &AgentDecisionRecord) -> Result<()> {
        let mut runtime = self.runtime.write().await;
        runtime.record_decision(decision).await?;
        Ok(())
    }

    /// Get knowledge base status
    pub async fn get_status(&self) -> Result<UnifiedKnowledgeStatus> {
        let docs = self.docs.read().await;
        let code = self.code.read().await;
        let history = self.history.read().await;
        let runtime = self.runtime.read().await;

        // Get status from each component (these are sync methods)
        let docs_status = ProjectKnowledgeBase::get_status(&docs);
        let code_status = CodeKnowledgeBase::get_status(&code);
        let history_status = HistoryKnowledgeBase::get_status(&history);
        let runtime_status = RuntimeMemory::get_status(&runtime);

        Ok(UnifiedKnowledgeStatus {
            total_documents: docs_status.total_documents,
            total_code_modules: code_status.total_modules,
            total_commits: history_status.total_commits,
            total_runtime_experiences: runtime_status.total_experiences,
            last_updated: chrono::Utc::now().to_rfc3339(),
        })
    }
}

/// Initialization status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InitializationStatus {
    pub docs_status: String,
    pub code_status: String,
    pub history_status: String,
    pub runtime_status: String,
    pub total_duration_ms: u64,
}

/// Knowledge base status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnifiedKnowledgeStatus {
    pub total_documents: usize,
    pub total_code_modules: usize,
    pub total_commits: usize,
    pub total_runtime_experiences: usize,
    pub last_updated: String,
}

/// Agent decision record for learning
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentDecisionRecord {
    pub agent_id: String,
    pub agent_role: String,
    pub task_description: String,
    pub decision: String,
    pub outcome: String,
    pub confidence: f64,
    pub timestamp: String,
    pub context_used: UnifiedKnowledgeResponse,
    pub task_context: HashMap<String, String>,
}

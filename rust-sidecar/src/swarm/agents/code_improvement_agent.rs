//! Code Improvement Agent - Autonomous Code Enhancement System
//!
//! This agent provides fully autonomous code improvement capabilities:
//! - Receives improvement prompts via natural language
//! - Analyzes codebase using LLM integration
//! - Generates and applies code changes
//! - Runs automated tests and validation
//! - Provides rollback capabilities
//! - Learns from successful/failures patterns
//!
//! # Autonomy Levels
//! - Off: Only observes, no changes
//! - Shadow: Simulates changes without applying them
//! - Assisted: Proposes changes for approval
//! - Full: Fully autonomous improvement cycle

use crate::error::{Result, SidecarError};
use crate::llm_integration::llm_client::{
    AdvancedLLMClient, ChatMessage, GenerationParams, LLMConfig, LLMProvider, MessageRole,
};
use crate::swarm::agent::SwarmAgent;
use crate::swarm::types::{
    AgentDecision, AgentRole, AgentStatusInfo, AutonomyLevel, DecisionExplanation, SwarmMessage,
    SwarmMessagePayload,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::future::Future;
use std::path::Path;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use tokio::sync::RwLock;
use tracing::{error, info, warn};

/// Code improvement task types
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ImprovementTask {
    BugFix { description: String },
    PerformanceOptimization { description: String },
    Refactoring { description: String },
    SecurityEnhancement { description: String },
    TestGeneration { target_file: String },
    Documentation { target_file: String },
    Custom { prompt: String },
}

/// Improvement result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImprovementResult {
    pub task_id: String,
    pub task_type: ImprovementTask,
    pub success: bool,
    pub files_modified: Vec<String>,
    pub tests_run: u32,
    pub tests_passed: u32,
    pub compilation_success: bool,
    pub explanation: String,
    pub rollback_available: bool,
    pub execution_time_ms: u64,
}

/// Code change proposal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeChangeProposal {
    pub file_path: String,
    pub original_content: String,
    pub proposed_content: String,
    pub change_description: String,
    pub confidence_score: f64,
}

/// Improvement context
#[derive(Debug, Clone)]
struct ImprovementContext {
    project_root: String,
    autonomy_level: AutonomyLevel,
    task_history: Vec<ImprovementResult>,
}

/// Max chars per LLM call (~1500 tokens). Files larger than this are split
/// into line-boundary chunks so the agent sees the WHOLE file, not a slice.
const MAX_CHUNK_CHARS: usize = 6000;

/// Code Improvement Agent
pub struct CodeImprovementAgent {
    llm_client: Arc<AdvancedLLMClient>,
    context: Arc<RwLock<ImprovementContext>>,
    task_counter: Arc<AtomicU64>,
    proposals: Arc<RwLock<HashMap<String, CodeChangeProposal>>>,
    /// task_id -> [(file_path, original_content)] for real rollback
    rollback_data: Arc<RwLock<HashMap<String, Vec<(String, String)>>>>,
    simulation_mode: bool,
}

impl CodeImprovementAgent {
    pub fn new(llm_config: LLMConfig, project_root: String) -> Self {
        // LocalDeepSeek has an empty api_key by design — it is a real provider.
        let simulation_mode = llm_config.api_key == "demo_key"
            || (llm_config.api_key.trim().is_empty()
                && !matches!(llm_config.provider, LLMProvider::LocalDeepSeek));
        let llm_client = Arc::new(AdvancedLLMClient::new(llm_config));

        Self::from_parts(llm_client, project_root, simulation_mode)
    }

    /// Build the agent around an already-configured LLM client (e.g. the shared
    /// client pool from `init_llm_clients`). Caller decides whether the client
    /// is real; we assume it is and disable simulation mode.
    pub fn with_llm_client(llm_client: Arc<AdvancedLLMClient>, project_root: String) -> Self {
        Self::from_parts(llm_client, project_root, false)
    }

    fn from_parts(
        llm_client: Arc<AdvancedLLMClient>,
        project_root: String,
        simulation_mode: bool,
    ) -> Self {
        let context = ImprovementContext {
            project_root,
            autonomy_level: AutonomyLevel::Shadow,
            task_history: Vec::new(),
        };

        Self {
            llm_client,
            context: Arc::new(RwLock::new(context)),
            task_counter: Arc::new(AtomicU64::new(0)),
            proposals: Arc::new(RwLock::new(HashMap::new())),
            rollback_data: Arc::new(RwLock::new(HashMap::new())),
            simulation_mode,
        }
    }

    /// Generate task ID
    fn generate_task_id(&self) -> String {
        let counter = self.task_counter.fetch_add(1, Ordering::SeqCst);
        format!("code_improvement_{}", counter)
    }

    /// Analyze code and generate improvement proposal
    async fn analyze_and_propose(
        &self,
        task: &ImprovementTask,
        file_content: &str,
        file_path: &str,
    ) -> Result<CodeChangeProposal> {
        // Use simulation mode if no valid API key
        if self.simulation_mode {
            info!("Using simulation mode (no valid API key)");
            return Ok(CodeChangeProposal {
                file_path: file_path.to_string(),
                original_content: file_content.to_string(),
                proposed_content: file_content.to_string(), // No changes in simulation
                change_description: format!(
                    "Simulated improvement for {:?} - would apply changes with valid API key",
                    task
                ),
                confidence_score: 0.75,
            });
        }

        let system_prompt = format!(
            "You are an expert code improvement agent. Analyze the provided code and suggest improvements.

File: {}
Task: {:?}

Respond with ONLY the improved code in a code block. No explanations, no JSON, just the improved code wrapped in ```rust ... ```",
            file_path, task
        );

        let user_message = format!(
            "Current code:\n```\n{}\n```\n\nTask: {:?}",
            file_content, task
        );

        let messages = vec![
            ChatMessage {
                role: MessageRole::System,
                content: system_prompt,
                tool_calls: None,
                tool_call_id: None,
            },
            ChatMessage {
                role: MessageRole::User,
                content: user_message,
                tool_calls: None,
                tool_call_id: None,
            },
        ];

        let params = GenerationParams {
            temperature: 0.3, // Lower temperature for more precise code
            max_tokens: 4096,
            ..Default::default()
        };

        let result = self.llm_client.generate(messages, params, None).await?;

        info!("LLM response: {}", result.content);

        // Parse the LLM response
        self.parse_improvement_proposal(&result.content, file_path, file_content)
            .await
    }

    /// Parse LLM response into CodeChangeProposal
    async fn parse_improvement_proposal(
        &self,
        response: &str,
        file_path: &str,
        original_content: &str,
    ) -> Result<CodeChangeProposal> {
        // Extract code from markdown code block
        let improved_code = if response.contains("```rust") {
            let start = response.find("```rust").map(|i| i + 7).unwrap_or(0);
            let end = response[start..]
                .find("```")
                .map(|i| start + i)
                .unwrap_or(response.len());
            response[start..end].trim().to_string()
        } else if response.contains("```") {
            let start = response.find("```").map(|i| i + 3).unwrap_or(0);
            let end = response[start..]
                .find("```")
                .map(|i| start + i)
                .unwrap_or(response.len());
            response[start..end].trim().to_string()
        } else {
            // Use entire response if no code block found
            response.trim().to_string()
        };

        let change_description = "Code improvement applied by AI agent".to_string();

        Ok(CodeChangeProposal {
            file_path: file_path.to_string(),
            original_content: original_content.to_string(),
            proposed_content: improved_code,
            change_description,
            confidence_score: 0.8,
        })
    }

    /// Apply code change to file
    async fn apply_change(&self, proposal: &CodeChangeProposal) -> Result<()> {
        let file_path = Path::new(&proposal.file_path);

        // Ensure parent directory exists
        if let Some(parent) = file_path.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }

        tokio::fs::write(file_path, &proposal.proposed_content).await?;

        info!("Applied change to file: {}", proposal.file_path);
        Ok(())
    }

    /// Run cargo build to check compilation
    async fn check_compilation(&self) -> Result<bool> {
        let context = self.context.read().await;

        let output = crate::hidden_command::hidden_tokio_command("cargo")
            .args(["check"])
            .current_dir(&context.project_root)
            .output()
            .await
            .map_err(|e| SidecarError::internal(format!("Failed to run cargo check: {}", e)))?;

        let success = output.status.success();

        if !success {
            let stderr = String::from_utf8_lossy(&output.stderr);
            warn!("Compilation failed: {}", stderr);
        }

        Ok(success)
    }

    /// Run cargo test
    async fn run_tests(&self) -> Result<(u32, u32)> {
        let context = self.context.read().await;

        let output = crate::hidden_command::hidden_tokio_command("cargo")
            .args(["test"])
            .current_dir(&context.project_root)
            .output()
            .await
            .map_err(|e| SidecarError::internal(format!("Failed to run cargo test: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout);

        // Parse test results
        let (passed, total) = self.parse_test_output(&stdout);

        info!("Test results: {}/{} passed", passed, total);
        Ok((passed, total))
    }

    /// Parse cargo test output — sums `N passed` / `N failed` across every
    /// `test result:` line (one per test binary plus doctests).
    fn parse_test_output(&self, output: &str) -> (u32, u32) {
        let mut passed = 0u32;
        let mut failed = 0u32;
        let mut found_result_line = false;

        for line in output.lines() {
            if !line.contains("test result:") {
                continue;
            }
            found_result_line = true;
            for segment in line.split(';') {
                let segment = segment.trim();
                for (suffix, is_failure) in [(" passed", false), (" failed", true)] {
                    if let Some(prefix) = segment.strip_suffix(suffix) {
                        if let Some(num_str) = prefix.split_whitespace().last() {
                            if let Ok(n) = num_str.parse::<u32>() {
                                if is_failure {
                                    failed += n;
                                } else {
                                    passed += n;
                                }
                            }
                        }
                    }
                }
            }
        }

        if !found_result_line {
            return (0, 0);
        }
        (passed, passed + failed)
    }

    /// Split file content into line-boundary chunks of at most
    /// `MAX_CHUNK_CHARS`. Concatenating the chunks reproduces the input.
    fn chunk_content(content: &str) -> Vec<String> {
        if content.len() <= MAX_CHUNK_CHARS {
            return vec![content.to_string()];
        }

        let mut chunks = Vec::new();
        let mut current = String::new();
        for line in content.lines() {
            if !current.is_empty() && current.len() + line.len() + 1 > MAX_CHUNK_CHARS {
                chunks.push(std::mem::take(&mut current));
            }
            current.push_str(line);
            current.push('\n');
        }
        if !current.is_empty() {
            chunks.push(current);
        }
        chunks
    }

    /// Create rollback point — stores (file_path, original_content) so files
    /// can actually be restored.
    async fn create_rollback_point(&self, task_id: &str, file_path: &str) -> Result<()> {
        let content = tokio::fs::read_to_string(file_path).await?;

        let mut rollback = self.rollback_data.write().await;
        rollback
            .entry(task_id.to_string())
            .or_insert_with(Vec::new)
            .push((file_path.to_string(), content));

        Ok(())
    }

    /// Rollback changes — restores every file snapshotted for this task.
    async fn rollback(&self, task_id: &str) -> Result<()> {
        let snapshots = {
            let mut rollback = self.rollback_data.write().await;
            rollback.remove(task_id)
        };

        if let Some(files) = snapshots {
            for (path, content) in files {
                match tokio::fs::write(&path, &content).await {
                    Ok(()) => info!("Rolled back file: {}", path),
                    Err(e) => warn!("Rollback failed for {}: {}", path, e),
                }
            }
        }

        Ok(())
    }

    /// Execute complete improvement cycle
    async fn execute_improvement_cycle(
        &self,
        task: ImprovementTask,
        file_path: &str,
    ) -> Result<ImprovementResult> {
        let start = std::time::Instant::now();
        let task_id = self.generate_task_id();

        let context = self.context.read().await;
        let autonomy = context.autonomy_level;
        drop(context);

        info!(
            "Starting improvement cycle: {} for file: {}",
            task_id, file_path
        );

        // Read file content — the agent sees the WHOLE file, split into
        // line-boundary chunks when it exceeds the per-call token budget.
        let file_content = tokio::fs::read_to_string(file_path).await?;

        // Create rollback point before any change is applied
        self.create_rollback_point(&task_id, file_path).await?;

        // Analyze and propose — one LLM pass per chunk, merged into a single
        // whole-file proposal.
        let chunks = Self::chunk_content(&file_content);
        let chunk_count = chunks.len();
        let mut improved_parts: Vec<String> = Vec::with_capacity(chunk_count);
        let mut descriptions: Vec<String> = Vec::with_capacity(chunk_count);
        let mut confidence_sum = 0.0f64;

        for (idx, chunk) in chunks.iter().enumerate() {
            let chunk_label = if chunk_count > 1 {
                format!("{} (part {}/{})", file_path, idx + 1, chunk_count)
            } else {
                file_path.to_string()
            };
            let chunk_proposal = self.analyze_and_propose(&task, chunk, &chunk_label).await?;
            improved_parts.push(chunk_proposal.proposed_content);
            descriptions.push(chunk_proposal.change_description);
            confidence_sum += chunk_proposal.confidence_score;
        }

        let proposal = CodeChangeProposal {
            file_path: file_path.to_string(),
            original_content: file_content.clone(),
            proposed_content: improved_parts.concat(),
            change_description: descriptions.join(" | "),
            confidence_score: if chunk_count > 0 {
                confidence_sum / chunk_count as f64
            } else {
                0.0
            },
        };

        // Store proposal
        let mut proposals = self.proposals.write().await;
        proposals.insert(task_id.clone(), proposal.clone());
        drop(proposals);

        let mut result = ImprovementResult {
            task_id: task_id.clone(),
            task_type: task.clone(),
            success: false,
            files_modified: vec![file_path.to_string()],
            tests_run: 0,
            tests_passed: 0,
            compilation_success: false,
            explanation: String::new(),
            rollback_available: true,
            execution_time_ms: 0,
        };

        match autonomy {
            AutonomyLevel::Off => {
                result.explanation = "Shadow mode: Analysis only, no changes applied".to_string();
                result.success = true;
            }
            AutonomyLevel::Shadow => {
                result.explanation = format!(
                    "Shadow mode: Would apply changes with confidence {:.2}. Description: {}",
                    proposal.confidence_score, proposal.change_description
                );
                result.success = true;
            }
            AutonomyLevel::Assisted => {
                result.explanation = format!(
                    "Assisted mode: Proposed changes with confidence {:.2}. Description: {}",
                    proposal.confidence_score, proposal.change_description
                );
                result.success = true;
            }
            AutonomyLevel::Full => {
                // Apply changes
                if proposal.confidence_score >= 0.7 {
                    self.apply_change(&proposal).await?;

                    // Check compilation
                    result.compilation_success = self.check_compilation().await?;

                    if result.compilation_success {
                        // Run tests
                        let (passed, total) = self.run_tests().await?;
                        result.tests_run = total;
                        result.tests_passed = passed;

                        result.success = passed == total;
                        result.explanation = format!(
                            "Applied changes successfully. Compilation: {}, Tests: {}/{} passed. Description: {}",
                            result.compilation_success,
                            passed,
                            total,
                            proposal.change_description
                        );
                    } else {
                        // Rollback on compilation failure
                        self.rollback(&task_id).await?;
                        result.explanation = "Compilation failed, changes rolled back".to_string();
                    }
                } else {
                    result.explanation = format!(
                        "Confidence score {:.2} below threshold (0.7), changes not applied",
                        proposal.confidence_score
                    );
                }
            }
        }

        result.execution_time_ms = start.elapsed().as_millis() as u64;

        // Store in history
        let mut context = self.context.write().await;
        context.task_history.push(result.clone());

        info!(
            "Improvement cycle completed: {} - Success: {}",
            task_id, result.success
        );
        Ok(result)
    }
}

impl SwarmAgent for CodeImprovementAgent {
    fn role(&self) -> AgentRole {
        AgentRole::Habit // Using Habit role for code improvement
    }

    fn handle_message<'a>(
        &'a self,
        msg: &'a SwarmMessage,
    ) -> Pin<Box<dyn Future<Output = Option<AgentDecision>> + Send + 'a>> {
        Box::pin(async move {
            info!("CodeImprovementAgent: Received message");

            match &msg.payload {
                SwarmMessagePayload::CodeImprovementRequest { task, file_path } => {
                    info!("Received code improvement request for file: {}", file_path);

                    // Deserialize the task
                    let improvement_task: ImprovementTask = match serde_json::from_str(task) {
                        Ok(t) => {
                            info!("Successfully deserialized task: {:?}", t);
                            t
                        }
                        Err(e) => {
                            error!("Failed to deserialize improvement task: {}", e);
                            return None;
                        }
                    };

                    info!("Starting improvement cycle...");
                    let result = self
                        .execute_improvement_cycle(improvement_task.clone(), file_path)
                        .await;

                    match result {
                        Ok(improvement_result) => {
                            info!(
                                "Improvement cycle completed: success={}",
                                improvement_result.success
                            );

                            let explanation = DecisionExplanation {
                                summary: format!(
                                    "Code improvement: {:?}",
                                    improvement_result.task_type
                                ),
                                reasoning_steps: vec![
                                    improvement_result.explanation.clone(),
                                    format!(
                                        "Execution time: {}ms",
                                        improvement_result.execution_time_ms
                                    ),
                                ],
                                threshold_used: improvement_result.confidence(),
                                threshold_source: "code_improvement_agent".to_string(),
                                threshold_last_adjusted: None,
                                autonomy_mode: {
                                    let context = self.context.read().await;
                                    context.autonomy_level
                                },
                                requires_approval: false,
                            };

                            Some(AgentDecision {
                                decision_id: format!("ci-{}", improvement_result.task_id),
                                tenant_id: msg.tenant_id.clone(),
                                agent_role: self.role(),
                                correlation_id: msg.correlation_id.clone(),
                                action_proposed: format!(
                                    "Apply code improvements: {}",
                                    improvement_result.task_id
                                ),
                                rationale: improvement_result.explanation.clone(),
                                confidence: improvement_result.confidence(),
                                explanation: Some(explanation),
                                autonomy_level: {
                                    let context = self.context.read().await;
                                    context.autonomy_level
                                },
                                was_executed: improvement_result.success,
                                pending_approval: false,
                                expires_at_ms: None,
                                requires_user_approval: false,
                                approved: true,
                                created_at_ms: chrono::Utc::now().timestamp_millis() as u64,
                            })
                        }
                        Err(e) => {
                            error!("Code improvement failed: {}", e);
                            error!("Error details: {:?}", e);
                            None
                        }
                    }
                }
                _ => {
                    info!("Received non-code-improvement message, ignoring");
                    None
                }
            }
        })
    }

    fn reflect<'a>(
        &'a self,
    ) -> Pin<Box<dyn Future<Output = std::result::Result<(), String>> + Send + 'a>> {
        Box::pin(async move {
            let _context = self.context.read().await;

            // Analyze success patterns
            let successful_tasks: Vec<_> =
                _context.task_history.iter().filter(|t| t.success).collect();

            let failed_tasks: Vec<_> = _context
                .task_history
                .iter()
                .filter(|t| !t.success)
                .collect();

            info!(
                "Reflection: {} successful tasks, {} failed tasks",
                successful_tasks.len(),
                failed_tasks.len()
            );

            // Could implement learning patterns here
            Ok(())
        })
    }

    fn status<'a>(&'a self) -> Pin<Box<dyn Future<Output = AgentStatusInfo> + Send + 'a>> {
        Box::pin(async move {
            let context = self.context.read().await;

            AgentStatusInfo {
                role: self.role(),
                is_active: true,
                processed_count: context.task_history.len() as u64,
                decision_count: context.task_history.iter().filter(|t| t.success).count() as u64,
                avg_latency_ms: if context.task_history.is_empty() {
                    0.0
                } else {
                    let total: u64 = context
                        .task_history
                        .iter()
                        .map(|t| t.execution_time_ms)
                        .sum();
                    total as f64 / context.task_history.len() as f64
                },
                confidence_avg: if context.task_history.is_empty() {
                    0.0
                } else {
                    let total: f64 = context.task_history.iter().map(|t| t.confidence()).sum();
                    total / context.task_history.len() as f64
                },
                last_active_timestamp_ms: chrono::Utc::now().timestamp_millis() as u64,
                circuit_state: None,
                circuit_failures: None,
            }
        })
    }

    fn autonomy_level_changed<'a>(
        &'a self,
        new_level: AutonomyLevel,
    ) -> Pin<Box<dyn Future<Output = ()> + Send + 'a>> {
        Box::pin(async move {
            let mut context = self.context.write().await;
            context.autonomy_level = new_level;
            info!(
                "CodeImprovementAgent: Autonomy level changed to {:?}",
                new_level
            );
        })
    }
}

impl ImprovementResult {
    pub fn confidence(&self) -> f64 {
        if self.success {
            if self.compilation_success && self.tests_run > 0 && self.tests_passed == self.tests_run
            {
                1.0
            } else if self.compilation_success {
                0.8
            } else {
                0.5
            }
        } else {
            0.0
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::llm_integration::LLMProvider;

    #[test]
    fn test_task_id_generation() {
        let agent = create_test_agent();
        let id1 = agent.generate_task_id();
        let id2 = agent.generate_task_id();

        assert!(id1.starts_with("code_improvement_"));
        assert_ne!(id1, id2);
    }

    #[test]
    fn test_improvement_result_confidence() {
        let result = ImprovementResult {
            task_id: "test".to_string(),
            task_type: ImprovementTask::BugFix {
                description: "test".to_string(),
            },
            success: true,
            files_modified: vec!["test.rs".to_string()],
            tests_run: 10,
            tests_passed: 10,
            compilation_success: true,
            explanation: "test".to_string(),
            rollback_available: true,
            execution_time_ms: 1000,
        };

        assert_eq!(result.confidence(), 1.0);
    }

    #[test]
    fn test_chunk_content_small_file_single_chunk() {
        let content = "fn main() {}\n";
        let chunks = CodeImprovementAgent::chunk_content(content);
        assert_eq!(chunks.len(), 1);
        assert_eq!(chunks[0], content);
    }

    #[test]
    fn test_chunk_content_large_file_covers_everything() {
        // ~30KB file: many chunks, and concatenation must reproduce input
        // (lines() drops the trailing newline distinction — compare trimmed end)
        let mut content = String::new();
        for i in 0..2000 {
            content.push_str(&format!("fn function_{}() {{ println!(\"{}\"); }}\n", i, i));
        }
        let chunks = CodeImprovementAgent::chunk_content(&content);
        assert!(chunks.len() > 1);
        for chunk in &chunks {
            assert!(chunk.len() <= MAX_CHUNK_CHARS + 200); // last line may overflow slightly
        }
        // Every line of the original appears in exactly one chunk
        let mut seen = 0usize;
        for chunk in &chunks {
            seen += chunk.lines().count();
        }
        assert_eq!(seen, content.lines().count());
    }

    #[test]
    fn test_parse_test_output_sums_multiple_binaries() {
        let agent = create_test_agent();
        let output = "\
running 10 tests
test result: ok. 10 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.05s
running 4 tests
test result: FAILED. 3 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.02s
test result: ok. 7 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s
";
        let (passed, total) = agent.parse_test_output(output);
        assert_eq!(passed, 20);
        assert_eq!(total, 21);
    }

    #[test]
    fn test_parse_test_output_no_results() {
        let agent = create_test_agent();
        assert_eq!(agent.parse_test_output("compiling..."), (0, 0));
    }

    fn create_test_agent() -> CodeImprovementAgent {
        let config = LLMConfig {
            provider: LLMProvider::OpenAI,
            api_key: "test_key".to_string(),
            model: "gpt-4".to_string(),
            ..Default::default()
        };

        CodeImprovementAgent::new(config, "/tmp/test".to_string())
    }
}

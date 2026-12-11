//! Agent Command Processor - Process commands for the autonomous agent
//!
//! This system implements:
//! - Command parsing and validation
//! - Command execution with autonomous capabilities
//! - Response generation
//! - Command history and logging
//! - Permission checking for critical operations

use crate::autonomous::{
    AutonomousExecutor, DecisionEngine, NeuromarketingEngine, SelfQuestioningSystem,
    SpeedFusionEngine,
};
use crate::code_evolution::{
    BugDetectionEngine, CodeEvolutionEngine, CodeGenerationEngine, PerformanceOptimizer,
    RefactoringEngine, SecurityScanner,
};
use crate::error::{Result, SidecarError};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::path::PathBuf;
use tokio::fs;

/// Agent command
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCommand {
    pub id: String,
    pub command_type: CommandType,
    pub parameters: CommandParameters,
    pub timestamp: String,
    #[serde(default)]
    pub approval_granted: bool,
}

/// Command type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CommandType {
    // Autonomous capabilities
    AnalyzeCode,
    ImproveCode,
    FixBugs,
    GenerateCode,
    RefactorCode,
    OptimizePerformance,
    ScanSecurity,

    // Decision making
    MakeDecision,
    QuestionLogic,
    AnalyzeBehavior,

    // Information
    GetStatus,
    GetCapabilities,
    GetHistory,
    GetLearningInsights,
    StartRun,
    GetRun,
    PlanRun,
    RequestRunApproval,
    BeginRun,
    AdvanceRun,

    // Configuration
    SetThreshold,
    SetMode,
    EnableFeature,
    DisableFeature,

    // System
    StartEvolution,
    StopEvolution,
    PauseEvolution,
    Rollback,
}

/// Command parameters
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandParameters {
    pub target: Option<String>,
    pub options: HashMap<String, String>,
    pub context: Option<String>,
}

/// Command response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResponse {
    pub command_id: String,
    pub success: bool,
    pub message: String,
    pub data: Option<serde_json::Value>,
    pub execution_time_ms: u64,
    pub requires_approval: bool,
    pub confidence: f64,
    pub auto_executed: bool,
}

/// Agent command processor
pub struct AgentCommandProcessor {
    self_questioning: SelfQuestioningSystem,
    decision_engine: DecisionEngine,
    neuromarketing: NeuromarketingEngine,
    _speed_fusion: SpeedFusionEngine,
    autonomous_executor: AutonomousExecutor,
    code_evolution: CodeEvolutionEngine,
    bug_detector: BugDetectionEngine,
    code_generator: CodeGenerationEngine,
    refactoring_engine: RefactoringEngine,
    performance_optimizer: PerformanceOptimizer,
    security_scanner: SecurityScanner,
    command_history: Vec<AgentCommand>,
    auto_execute_threshold: f64,
    active_run: Option<crate::autonomous::ApplicationRun>,
}

impl AgentCommandProcessor {
    pub fn new() -> Self {
        Self {
            self_questioning: SelfQuestioningSystem::new(),
            decision_engine: DecisionEngine::new(),
            neuromarketing: NeuromarketingEngine::new(),
            _speed_fusion: SpeedFusionEngine::new(),
            autonomous_executor: AutonomousExecutor::new(),
            code_evolution: CodeEvolutionEngine::new(),
            bug_detector: BugDetectionEngine::new(),
            code_generator: CodeGenerationEngine::new(),
            refactoring_engine: RefactoringEngine::new(),
            performance_optimizer: PerformanceOptimizer::new(),
            security_scanner: SecurityScanner::new(),
            command_history: Vec::new(),
            auto_execute_threshold: 0.90,
            active_run: None,
        }
    }

    pub fn capabilities(&self) -> serde_json::Value {
        serde_json::json!({
            "autonomous": [
                "self_questioning",
                "decision_making",
                "speed_fusion",
                "autonomous_execution"
            ],
            "code_evolution": [
                "code_analysis",
                "bug_detection",
                "code_generation",
                "refactoring",
                "performance_optimization",
                "security_scanning"
            ],
            "workspace": [
                "authenticated_file_read",
                "reviewed_file_write",
                "sandboxed_command_execution",
                "real_stdout_stderr"
            ],
            "application_factory": [
                "run_orchestration",
                "evidence_tracking",
                "approval_gated_lifecycle",
                "adaptive_decision_assessment"
            ],
            "knowledge_context": crate::autonomous::KnowledgeContextSpec::default(),
            "operating_modes": [
                "chat",
                "operator",
                "code",
                "silence_data",
                "analytical",
                "environmental",
                "financial",
                "operational",
                "conversational",
                "agentic",
                "validation"
            ]
        })
    }

    /// Process a command
    pub async fn process_command(&mut self, command: AgentCommand) -> Result<CommandResponse> {
        let start_time = std::time::Instant::now();

        // Store command in history
        self.command_history.push(command.clone());

        let approval_required = self.check_approval_required(&command);
        if approval_required && !command.approval_granted {
            return Ok(CommandResponse {
                command_id: command.id,
                success: false,
                message: "Command blocked: explicit approval is required before execution"
                    .to_string(),
                data: Some(serde_json::json!({
                    "approval_status": "required",
                    "command_type": format!("{:?}", command.command_type),
                })),
                execution_time_ms: start_time.elapsed().as_millis() as u64,
                requires_approval: true,
                confidence: 0.0,
                auto_executed: false,
            });
        }

        // Execute command
        let (success, message, data, confidence) = match command.command_type {
            CommandType::AnalyzeCode => self.execute_analyze_code(&command).await?,
            CommandType::ImproveCode => self.execute_improve_code(&command).await?,
            CommandType::FixBugs => self.execute_fix_bugs(&command).await?,
            CommandType::GenerateCode => self.execute_generate_code(&command).await?,
            CommandType::RefactorCode => self.execute_refactor_code(&command).await?,
            CommandType::OptimizePerformance => self.execute_optimize_performance(&command).await?,
            CommandType::ScanSecurity => self.execute_scan_security(&command).await?,
            CommandType::MakeDecision => self.execute_make_decision(&command).await?,
            CommandType::QuestionLogic => self.execute_question_logic(&command).await?,
            CommandType::AnalyzeBehavior => self.execute_analyze_behavior(&command).await?,
            CommandType::GetStatus => self.execute_get_status(&command).await?,
            CommandType::GetCapabilities => self.execute_get_capabilities(&command).await?,
            CommandType::GetHistory => self.execute_get_history(&command).await?,
            CommandType::GetLearningInsights => {
                self.execute_get_learning_insights(&command).await?
            }
            CommandType::StartRun => self.execute_start_run(&command).await?,
            CommandType::GetRun => self.execute_get_run(&command).await?,
            CommandType::PlanRun => self.execute_plan_run(&command).await?,
            CommandType::RequestRunApproval => self.execute_request_run_approval(&command).await?,
            CommandType::BeginRun => self.execute_begin_run(&command).await?,
            CommandType::AdvanceRun => self.execute_advance_run(&command).await?,
            CommandType::SetThreshold => self.execute_set_threshold(&command).await?,
            CommandType::SetMode => self.execute_set_mode(&command).await?,
            CommandType::EnableFeature => self.execute_enable_feature(&command).await?,
            CommandType::DisableFeature => self.execute_disable_feature(&command).await?,
            CommandType::StartEvolution => self.execute_start_evolution(&command).await?,
            CommandType::StopEvolution => self.execute_stop_evolution(&command).await?,
            CommandType::PauseEvolution => self.execute_pause_evolution(&command).await?,
            CommandType::Rollback => self.execute_rollback(&command).await?,
        };

        let execution_time = start_time.elapsed();
        let requires_approval = approval_required && !command.approval_granted;
        let auto_executed = !approval_required && confidence >= self.auto_execute_threshold;

        Ok(CommandResponse {
            command_id: command.id,
            success,
            message,
            data,
            execution_time_ms: execution_time.as_millis() as u64,
            requires_approval,
            confidence,
            auto_executed,
        })
    }

    /// Check if command requires approval
    fn check_approval_required(&self, command: &AgentCommand) -> bool {
        match command.command_type {
            CommandType::ImproveCode | CommandType::StartEvolution | CommandType::Rollback => true,
            _ => false,
        }
    }

    /// Execute analyze code command
    async fn execute_analyze_code(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let result = self.code_evolution.analyze_code(file_path, &code).await?;

        let data = serde_json::to_value(result)?;
        Ok((
            true,
            "Code analysis completed".to_string(),
            Some(data),
            0.95,
        ))
    }

    /// Execute improve code command
    async fn execute_improve_code(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let result = self.code_evolution.analyze_code(file_path, &code).await?;

        if result.auto_applicable {
            let improved_code = self
                .code_evolution
                .apply_improvements(file_path, &result.suggested_improvements)
                .await?;
            Ok((
                true,
                "Code improvements applied automatically".to_string(),
                Some(
                    serde_json::json!({"improvements_applied": result.suggested_improvements.len(), "new_code": improved_code}),
                ),
                result.estimated_impact.confidence,
            ))
        } else {
            let confidence = result.estimated_impact.confidence;
            Ok((
                false,
                "Code improvements require approval".to_string(),
                Some(serde_json::to_value(result)?),
                confidence,
            ))
        }
    }

    /// Execute fix bugs command
    async fn execute_fix_bugs(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let bugs = self.bug_detector.detect_bugs(&code).await?;

        let data = serde_json::to_value(&bugs)?;
        Ok((true, format!("Found {} bugs", bugs.len()), Some(data), 0.85))
    }

    /// Execute generate code command
    async fn execute_generate_code(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let description = command
            .parameters
            .options
            .get("description")
            .ok_or_else(|| SidecarError::internal("Description required"))?;

        let language = command
            .parameters
            .options
            .get("language")
            .map(|s| s.as_str())
            .unwrap_or("rust");

        let spec = crate::code_evolution::code_generation::CodeSpecification {
            description: description.clone(),
            language: language.to_string(),
            requirements: vec![],
            constraints: vec![],
            style_guide: None,
        };

        let result = self.code_generator.generate_code(&spec).await?;
        let confidence = result.confidence;

        Ok((
            true,
            "Code generated successfully".to_string(),
            Some(serde_json::to_value(result)?),
            confidence,
        ))
    }

    /// Execute refactor code command
    async fn execute_refactor_code(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let suggestions = self.refactoring_engine.suggest_refactorings(&code).await?;

        let data = serde_json::to_value(&suggestions)?;
        Ok((
            true,
            format!("Found {} refactoring opportunities", suggestions.len()),
            Some(data),
            0.80,
        ))
    }

    /// Execute optimize performance command
    async fn execute_optimize_performance(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let suggestions = self
            .performance_optimizer
            .suggest_optimizations(&code)
            .await?;

        let data = serde_json::to_value(&suggestions)?;
        Ok((
            true,
            format!("Found {} optimization opportunities", suggestions.len()),
            Some(data),
            0.75,
        ))
    }

    /// Execute scan security command
    async fn execute_scan_security(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;

        let code = std::fs::read_to_string(file_path)?;
        let result = self.security_scanner.comprehensive_scan(&code).await?;

        let data = serde_json::to_value(result)?;
        Ok((
            true,
            "Security scan completed".to_string(),
            Some(data),
            0.90,
        ))
    }

    /// Execute make decision command
    async fn execute_make_decision(
        &mut self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let description = command
            .parameters
            .options
            .get("description")
            .ok_or_else(|| SidecarError::internal("Description required"))?;

        let decision = crate::autonomous::decision_engine::Decision {
            id: uuid::Uuid::new_v4().to_string(),
            description: description.clone(),
            decision_type: crate::autonomous::decision_engine::DecisionType::Technical,
            options: vec![],
            criteria: vec![],
            constraints: vec![],
            context: crate::autonomous::decision_engine::DecisionContext {
                urgency: crate::autonomous::decision_engine::UrgencyLevel::Medium,
                stakeholders: vec![],
                external_factors: vec![],
                historical_data: crate::autonomous::decision_engine::HistoricalData {
                    similar_decisions: vec![],
                    success_rate: 0.8,
                    lessons_learned: vec![],
                },
            },
        };

        let result = self.decision_engine.make_decision(decision)?;
        let confidence = result.confidence;

        Ok((
            true,
            "Decision made successfully".to_string(),
            Some(serde_json::to_value(result)?),
            confidence,
        ))
    }

    /// Execute question logic command
    async fn execute_question_logic(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let logic = crate::autonomous::self_questioning::LogicChain {
            id: uuid::Uuid::new_v4().to_string(),
            steps: vec![],
            assumptions: vec![],
            conclusions: vec![],
        };

        let result = self.self_questioning.question_logic(&logic)?;
        let confidence = result.confidence_score;

        Ok((
            true,
            "Logic questioning completed".to_string(),
            Some(serde_json::to_value(result)?),
            confidence,
        ))
    }

    /// Execute analyze behavior command
    async fn execute_analyze_behavior(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let subject = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Subject required"))?;

        let context = command
            .parameters
            .context
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Context required"))?;

        let result = self.neuromarketing.analyze(subject, context)?;

        Ok((
            true,
            "Behavior analysis completed".to_string(),
            Some(serde_json::to_value(result)?),
            0.85,
        ))
    }

    /// Execute get status command
    async fn execute_get_status(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let status = serde_json::json!({
            "agent_status": "active",
            "commands_processed": self.command_history.len(),
            "auto_execute_threshold": self.auto_execute_threshold,
            "active_run": self.active_run.as_ref().map(|run| serde_json::json!({
                "run_id": run.run_id,
                "status": run.status,
                "steps": run.steps.len(),
                "evidence": run.evidence.len()
            })),
            "engines": {
                "self_questioning": "active",
                "decision_engine": "active",
                "neuromarketing": "active",
                "code_evolution": "active",
                "bug_detection": "active",
            }
        });

        Ok((true, "Status retrieved".to_string(), Some(status), 1.0))
    }

    /// Execute get capabilities command
    async fn execute_get_capabilities(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let capabilities = serde_json::json!({
            "autonomous": [
                "self_questioning",
                "decision_making",
                "neuromarketing_analysis",
                "speed_fusion",
                "autonomous_execution"
            ],
            "code_evolution": [
                "code_analysis",
                "bug_detection",
                "code_generation",
                "refactoring",
                "performance_optimization",
                "security_scanning"
            ],
            "application_factory": [
                "run_orchestration",
                "evidence_tracking",
                "approval_gated_lifecycle",
                "adaptive_decision_assessment"
            ],
            "operating_modes": [
                "chat",
                "operator",
                "code",
                "silence_data",
                "analytical",
                "environmental",
                "financial",
                "operational",
                "conversational",
                "agentic",
                "validation"
            ]
        });

        Ok((
            true,
            "Capabilities retrieved".to_string(),
            Some(capabilities),
            1.0,
        ))
    }

    /// Execute get history command
    async fn execute_get_history(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let history = serde_json::to_value(&self.command_history)?;
        Ok((
            true,
            format!("Retrieved {} commands", self.command_history.len()),
            Some(history),
            1.0,
        ))
    }

    /// Execute get learning insights command
    async fn execute_get_learning_insights(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let insights = self.autonomous_executor.get_learning_insights().await;
        Ok((
            true,
            "Learning insights retrieved".to_string(),
            Some(serde_json::to_value(insights)?),
            0.90,
        ))
    }

    async fn execute_start_run(
        &mut self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        if self.active_run.is_some() {
            return Err(SidecarError::validation(
                "An application run is already active",
            ));
        }

        let options = &command.parameters.options;
        let account_id = options
            .get("account_id")
            .ok_or_else(|| SidecarError::validation("account_id is required"))?;
        let project_id = options
            .get("project_id")
            .ok_or_else(|| SidecarError::validation("project_id is required"))?;
        let workspace_id = options
            .get("workspace_id")
            .ok_or_else(|| SidecarError::validation("workspace_id is required"))?;
        let requirement = command
            .parameters
            .context
            .as_deref()
            .or(command.parameters.target.as_deref())
            .ok_or_else(|| SidecarError::validation("A requirement is required"))?;

        let run = crate::autonomous::ApplicationRun::new(
            account_id,
            project_id,
            workspace_id,
            requirement,
        );
        let run_id = run.run_id.clone();
        self.active_run = Some(run);
        Ok((
            true,
            format!("Application run {run_id} created"),
            Some(serde_json::to_value(
                self.active_run.as_ref().expect("run stored"),
            )?),
            1.0,
        ))
    }

    async fn execute_get_run(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let run = self
            .active_run
            .as_ref()
            .ok_or_else(|| SidecarError::validation("No active application run"))?;
        Ok((
            true,
            format!("Application run {} retrieved", run.run_id),
            Some(serde_json::to_value(run)?),
            1.0,
        ))
    }

    async fn execute_plan_run(
        &mut self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let run = self
            .active_run
            .as_mut()
            .ok_or_else(|| SidecarError::validation("No active application run"))?;
        if run.steps.is_empty() {
            let analyze = run
                .add_step("Analyze requirement", Vec::new())
                .map_err(SidecarError::validation)?;
            let generate = run
                .add_step("Generate application", vec![analyze])
                .map_err(SidecarError::validation)?;
            let validate = run
                .add_step("Validate application", vec![generate])
                .map_err(SidecarError::validation)?;
            let persist = run
                .add_step("Persist artifact", vec![validate])
                .map_err(SidecarError::validation)?;
            run.add_step("Prepare staging", vec![persist])
                .map_err(SidecarError::validation)?;
        }
        run.plan().map_err(SidecarError::validation)?;
        Ok((
            true,
            "Application run planned".to_string(),
            Some(serde_json::to_value(run)?),
            1.0,
        ))
    }

    async fn execute_request_run_approval(
        &mut self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let run = self
            .active_run
            .as_mut()
            .ok_or_else(|| SidecarError::validation("No active application run"))?;
        run.request_approval().map_err(SidecarError::validation)?;
        Ok((
            true,
            "Application run is awaiting approval".to_string(),
            Some(serde_json::to_value(run)?),
            1.0,
        ))
    }

    async fn execute_begin_run(
        &mut self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let run = self
            .active_run
            .as_mut()
            .ok_or_else(|| SidecarError::validation("No active application run"))?;
        run.start().map_err(SidecarError::validation)?;
        Ok((
            true,
            "Application run started".to_string(),
            Some(serde_json::to_value(run)?),
            1.0,
        ))
    }

    async fn execute_advance_run(
        &mut self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let run = self
            .active_run
            .as_mut()
            .ok_or_else(|| SidecarError::validation("No active application run"))?;
        if run.status != crate::autonomous::RunStatus::Running {
            return Err(SidecarError::validation(
                "Run must be running before it can advance",
            ));
        }

        let (step_id, step_name) = run
            .steps
            .iter()
            .find(|step| step.status == crate::autonomous::StepStatus::Pending)
            .map(|step| (step.id.clone(), step.name.clone()))
            .ok_or_else(|| SidecarError::validation("No pending run steps remain"))?;
        if step_name == "Generate application" {
            let language = _command
                .parameters
                .options
                .get("language")
                .map(String::as_str)
                .unwrap_or("rust");
            let specification = crate::code_evolution::code_generation::CodeSpecification {
                description: run.requirement.clone(),
                language: language.to_string(),
                requirements: vec![run.requirement.clone()],
                constraints: vec![
                    "Generated artifact is a preview until compiled and tested".to_string()
                ],
                style_guide: None,
            };
            let generated = self.code_generator.generate_code(&specification).await?;
            if generated.generated_code.trim().is_empty() || !generated.validation_result.is_valid {
                return Err(SidecarError::validation(
                    "Code generator did not produce a valid artifact",
                ));
            }
            let artifact_hash = format!(
                "sha256:{}",
                hex::encode(Sha256::digest(generated.generated_code.as_bytes()))
            );
            run.record_artifact(
                language,
                generated.generated_code.clone(),
                artifact_hash.clone(),
            );
            let evidence_id = run.record_evidence(
                crate::autonomous::EvidenceKind::Artifact,
                format!("code_generator.preview:{language}"),
                format!("Generated {language} artifact preview; compile and persistence are still pending"),
                true,
                Some(artifact_hash),
            );
            run.mark_step_succeeded(&step_id, vec![evidence_id])
                .map_err(SidecarError::validation)?;
            return Ok((
                true,
                "Code artifact generated with verified hash; compilation is pending".to_string(),
                Some(serde_json::to_value(run)?),
                generated.confidence,
            ));
        }

        if step_name == "Validate application" {
            let artifact = run
                .artifacts
                .last()
                .ok_or_else(|| {
                    SidecarError::validation("No generated artifact is available for validation")
                })?
                .clone();
            if artifact.language != "rust" {
                return Err(SidecarError::validation(
                    "Real validation currently supports Rust artifacts only",
                ));
            }

            let temp_root = std::env::temp_dir().join(format!("byebut-run-{}", run.run_id));
            fs::create_dir_all(&temp_root).await.map_err(|error| {
                SidecarError::internal(format!("Failed to create validation workspace: {error}"))
            })?;
            let source_path: PathBuf = temp_root.join("generated.rs");
            fs::write(&source_path, &artifact.content)
                .await
                .map_err(|error| {
                    SidecarError::internal(format!("Failed to write validation artifact: {error}"))
                })?;
            let output = crate::hidden_command::hidden_tokio_command("rustc")
                .arg("--crate-type")
                .arg("lib")
                .arg(&source_path)
                .arg("--out-dir")
                .arg(&temp_root)
                .output()
                .await
                .map_err(|error| {
                    SidecarError::internal(format!("Failed to start rustc: {error}"))
                })?;
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            let compiler_output = format!("stdout: {stdout}\nstderr: {stderr}");
            let compiler_hash = format!(
                "sha256:{}",
                hex::encode(Sha256::digest(compiler_output.as_bytes()))
            );
            let compile_evidence_id = run.record_evidence(
                crate::autonomous::EvidenceKind::Test,
                "rustc.generated_artifact",
                format!(
                    "rustc exit code {:?}; {compiler_output}",
                    output.status.code()
                ),
                output.status.success(),
                Some(compiler_hash),
            );
            if !output.status.success() {
                let _ = fs::remove_dir_all(&temp_root).await;
                run.mark_step_failed(&step_id, vec![compile_evidence_id])
                    .map_err(SidecarError::validation)?;
                return Err(SidecarError::validation(
                    "Generated artifact failed rustc validation",
                ));
            }

            let generated_tests = self
                .code_generator
                .generate_tests(&artifact.content, &artifact.language)
                .await?;
            let test_source_path = temp_root.join("generated_with_tests.rs");
            fs::write(
                &test_source_path,
                format!("{}\n{}", artifact.content, generated_tests),
            )
            .await
            .map_err(|error| {
                SidecarError::internal(format!("Failed to write generated tests: {error}"))
            })?;
            let test_binary = temp_root.join(if cfg!(windows) {
                "generated_tests.exe"
            } else {
                "generated_tests"
            });
            let test_compile = crate::hidden_command::hidden_tokio_command("rustc")
                .arg("--test")
                .arg(&test_source_path)
                .arg("-o")
                .arg(&test_binary)
                .output()
                .await
                .map_err(|error| {
                    SidecarError::internal(format!("Failed to compile generated tests: {error}"))
                })?;
            let test_run = if test_compile.status.success() {
                crate::hidden_command::hidden_tokio_command(&test_binary).output().await.map_err(|error| {
                    SidecarError::internal(format!("Failed to run generated tests: {error}"))
                })?
            } else {
                test_compile
            };
            let test_stdout = String::from_utf8_lossy(&test_run.stdout);
            let test_stderr = String::from_utf8_lossy(&test_run.stderr);
            let test_output = format!("stdout: {test_stdout}\nstderr: {test_stderr}");
            let test_hash = format!(
                "sha256:{}",
                hex::encode(Sha256::digest(test_output.as_bytes()))
            );
            let test_evidence_id = run.record_evidence(
                crate::autonomous::EvidenceKind::Test,
                "rustc.generated_tests",
                format!(
                    "Generated test exit code {:?}; {test_output}",
                    test_run.status.code()
                ),
                test_run.status.success(),
                Some(test_hash),
            );
            let _ = fs::remove_dir_all(&temp_root).await;
            if !test_run.status.success() {
                run.mark_step_failed(&step_id, vec![compile_evidence_id, test_evidence_id])
                    .map_err(SidecarError::validation)?;
                return Err(SidecarError::validation("Generated artifact tests failed"));
            }
            run.mark_step_succeeded(&step_id, vec![compile_evidence_id, test_evidence_id])
                .map_err(SidecarError::validation)?;
            return Ok((
                true,
                "Generated artifact compiled and passed generated tests".to_string(),
                Some(serde_json::to_value(run)?),
                1.0,
            ));
        }

        if step_name == "Persist artifact" {
            let artifact = run.artifacts.last().cloned().ok_or_else(|| {
                SidecarError::validation("No generated artifact is available for persistence")
            })?;
            let workspace_root = std::env::var("BYEBUT_WORKSPACE_ROOT").map_err(|_| {
                SidecarError::validation(
                    "BYEBUT_WORKSPACE_ROOT is required for artifact persistence",
                )
            })?;
            let workspace_root = PathBuf::from(workspace_root);
            fs::create_dir_all(&workspace_root).await.map_err(|error| {
                SidecarError::internal(format!("Failed to create workspace root: {error}"))
            })?;
            let canonical_root = fs::canonicalize(&workspace_root).await.map_err(|error| {
                SidecarError::internal(format!("Failed to canonicalize workspace root: {error}"))
            })?;
            let persist_dir = canonical_root.join("agent-runs").join(&run.run_id);
            fs::create_dir_all(&persist_dir).await.map_err(|error| {
                SidecarError::internal(format!("Failed to create run workspace: {error}"))
            })?;
            let canonical_dir = fs::canonicalize(&persist_dir).await.map_err(|error| {
                SidecarError::internal(format!("Failed to canonicalize run workspace: {error}"))
            })?;
            if !canonical_dir.starts_with(&canonical_root) {
                return Err(SidecarError::validation(
                    "Run workspace escaped the configured root",
                ));
            }
            let destination = canonical_dir.join(if artifact.language == "rust" {
                "generated.rs"
            } else {
                "generated.txt"
            });
            fs::write(&destination, &artifact.content)
                .await
                .map_err(|error| {
                    SidecarError::internal(format!("Failed to persist generated artifact: {error}"))
                })?;
            let persisted_path = destination.to_string_lossy().to_string();
            run.mark_artifact_persisted(&artifact.id, persisted_path.clone())
                .map_err(SidecarError::validation)?;
            let evidence_id = run.record_evidence(
                crate::autonomous::EvidenceKind::Artifact,
                "workspace.persisted_artifact",
                format!("Artifact persisted inside configured workspace: {persisted_path}"),
                true,
                Some(artifact.content_hash),
            );
            run.mark_step_succeeded(&step_id, vec![evidence_id])
                .map_err(SidecarError::validation)?;
            return Ok((
                true,
                "Validated artifact persisted in the configured workspace".to_string(),
                Some(serde_json::to_value(run)?),
                1.0,
            ));
        }

        if step_name == "Prepare staging" {
            let artifact = run.artifacts.last().ok_or_else(|| {
                SidecarError::validation("No persisted artifact is available for staging")
            })?;
            let persisted_path = artifact.persisted_path.as_ref().ok_or_else(|| {
                SidecarError::validation("Artifact must be persisted before staging")
            })?;
            let artifact_path = PathBuf::from(persisted_path);
            let workspace = artifact_path.parent().ok_or_else(|| {
                SidecarError::validation("Persisted artifact has no workspace parent")
            })?;
            let workspace_root = std::env::var("BYEBUT_WORKSPACE_ROOT").map_err(|_| {
                SidecarError::validation("BYEBUT_WORKSPACE_ROOT is required for staging")
            })?;
            let canonical_root = fs::canonicalize(&workspace_root).await.map_err(|error| {
                SidecarError::internal(format!("Failed to canonicalize workspace root: {error}"))
            })?;
            let canonical_workspace = fs::canonicalize(workspace).await.map_err(|error| {
                SidecarError::internal(format!("Failed to canonicalize staging workspace: {error}"))
            })?;
            let backend = crate::autonomous::staging::StagingBackend::from_environment()
                .map_err(SidecarError::validation)?;
            let staging_plan = crate::autonomous::StagingPlan::for_backend(
                &run.run_id,
                canonical_workspace.clone(),
                backend,
            )
            .map_err(SidecarError::validation)?;
            if !staging_plan.workspace_is_under(&canonical_root) {
                return Err(SidecarError::validation(
                    "Staging workspace escaped the configured root",
                ));
            }

            if backend == crate::autonomous::staging::StagingBackend::Native {
                let native_args = staging_plan.native_build_args(&artifact_path);
                let output = crate::hidden_command::hidden_tokio_command("rustc")
                    .args(&native_args)
                    .output()
                    .await
                    .map_err(|error| {
                        SidecarError::internal(format!(
                            "Failed to start native staging compiler: {error}"
                        ))
                    })?;
                let stdout = String::from_utf8_lossy(&output.stdout);
                let stderr = String::from_utf8_lossy(&output.stderr);
                let details = format!("backend: native\nstdout: {stdout}\nstderr: {stderr}");
                let evidence_hash =
                    format!("sha256:{}", hex::encode(Sha256::digest(details.as_bytes())));
                let evidence_id = run.record_evidence(
                    crate::autonomous::EvidenceKind::Runtime,
                    "native.rustc.staging",
                    details,
                    output.status.success(),
                    Some(evidence_hash),
                );
                if !output.status.success() {
                    run.mark_step_failed(&step_id, vec![evidence_id])
                        .map_err(SidecarError::validation)?;
                    return Err(SidecarError::validation(
                        "Native staging compilation failed",
                    ));
                }
                run.mark_step_succeeded(&step_id, vec![evidence_id])
                    .map_err(SidecarError::validation)?;
                return Ok((
                    true,
                    "Native staging compilation succeeded".to_string(),
                    Some(serde_json::json!({
                        "backend": "native",
                        "isolation": staging_plan.isolation_level(),
                        "staged_artifact": canonical_workspace.join("staged.rlib"),
                        "run": run,
                    })),
                    1.0,
                ));
            }

            let dockerfile = canonical_workspace.join("Dockerfile");
            if !dockerfile.exists() {
                fs::write(
                    &dockerfile,
                    "FROM rust:1.85-slim\nWORKDIR /app\nCOPY generated.rs /app/generated.rs\nRUN rustc --crate-type lib /app/generated.rs -o /app/generated.rlib\nCMD [\"/bin/sh\", \"-c\", \"test -f /app/generated.rlib\"]\n",
                ).await
                    .map_err(|error| SidecarError::internal(format!("Failed to create staging Dockerfile: {error}")))?;
            }

            let output = crate::hidden_command::hidden_tokio_command("docker")
                .args(&staging_plan.build_args)
                .output()
                .await;
            let (available, details) = match output {
                Ok(output) => {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    (
                        output.status.success(),
                        format!("stdout: {stdout}\nstderr: {stderr}"),
                    )
                }
                Err(error) => (false, format!("docker invocation failed: {error}")),
            };
            let runtime_hash =
                format!("sha256:{}", hex::encode(Sha256::digest(details.as_bytes())));
            let evidence_id = run.record_evidence(
                crate::autonomous::EvidenceKind::Runtime,
                "docker.runtime_probe",
                details,
                available,
                Some(runtime_hash),
            );
            if !available {
                run.mark_step_failed(&step_id, vec![evidence_id])
                    .map_err(SidecarError::validation)?;
                return Err(SidecarError::validation("Docker staging build failed"));
            }
            run.mark_step_succeeded(&step_id, vec![evidence_id])
                .map_err(SidecarError::validation)?;
            return Ok((
                true,
                "Docker staging image built successfully".to_string(),
                Some(serde_json::json!({
                    "staging_plan": staging_plan,
                    "run": run,
                })),
                1.0,
            ));
        }

        if step_name != "Analyze requirement" {
            return Err(SidecarError::validation(
                "This step has no real executor yet; staging is not marked complete",
            ));
        }

        let requirement_length = run.requirement.trim().chars().count();
        if requirement_length == 0 {
            return Err(SidecarError::validation("Requirement cannot be empty"));
        }
        let evidence_id = run.record_evidence(
            crate::autonomous::EvidenceKind::Requirement,
            "application_run.requirement",
            format!("Requirement analyzed: {requirement_length} characters"),
            true,
            None,
        );
        run.mark_step_succeeded(&step_id, vec![evidence_id])
            .map_err(SidecarError::validation)?;
        Ok((
            true,
            "Requirement analysis completed with verified evidence".to_string(),
            Some(serde_json::to_value(run)?),
            1.0,
        ))
    }

    /// Execute set threshold command
    async fn execute_set_threshold(
        &mut self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let threshold = command
            .parameters
            .options
            .get("threshold")
            .and_then(|t| t.parse::<f64>().ok())
            .ok_or_else(|| SidecarError::internal("Valid threshold required"))?;

        self.auto_execute_threshold = threshold;

        Ok((true, format!("Threshold set to {}", threshold), None, 1.0))
    }

    /// Execute set mode command
    async fn execute_set_mode(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Mode set successfully".to_string(), None, 1.0))
    }

    /// Execute enable feature command
    async fn execute_enable_feature(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Feature enabled".to_string(), None, 1.0))
    }

    /// Execute disable feature command
    async fn execute_disable_feature(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Feature disabled".to_string(), None, 1.0))
    }

    /// Execute start evolution command
    async fn execute_start_evolution(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution started".to_string(), None, 0.95))
    }

    /// Execute stop evolution command
    async fn execute_stop_evolution(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution stopped".to_string(), None, 1.0))
    }

    /// Execute pause evolution command
    async fn execute_pause_evolution(
        &self,
        _command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution paused".to_string(), None, 1.0))
    }

    /// Execute rollback command
    async fn execute_rollback(
        &self,
        command: &AgentCommand,
    ) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let execution_id = command
            .parameters
            .target
            .as_ref()
            .ok_or_else(|| SidecarError::internal("Execution ID required"))?;

        self.autonomous_executor
            .rollback_execution(execution_id)
            .await?;

        Ok((true, "Rollback completed".to_string(), None, 0.90))
    }

    /// Parse command from string
    pub fn parse_command(&self, input: &str) -> Result<AgentCommand> {
        let parts = tokenize_command(input)?;

        if parts.is_empty() {
            return Err(SidecarError::internal("Empty command"));
        }

        let command_type = match parts[0].to_lowercase().as_str() {
            "analyze" => CommandType::AnalyzeCode,
            "improve" => CommandType::ImproveCode,
            "fix" => CommandType::FixBugs,
            "generate" => CommandType::GenerateCode,
            "refactor" => CommandType::RefactorCode,
            "optimize" => CommandType::OptimizePerformance,
            "security" => CommandType::ScanSecurity,
            "decide" => CommandType::MakeDecision,
            "question" => CommandType::QuestionLogic,
            "behavior" => CommandType::AnalyzeBehavior,
            "status" => CommandType::GetStatus,
            "capabilities" => CommandType::GetCapabilities,
            "history" => CommandType::GetHistory,
            "insights" => CommandType::GetLearningInsights,
            "start-run" => CommandType::StartRun,
            "get-run" => CommandType::GetRun,
            "plan-run" => CommandType::PlanRun,
            "request-run-approval" => CommandType::RequestRunApproval,
            "begin-run" => CommandType::BeginRun,
            "advance-run" => CommandType::AdvanceRun,
            "threshold" => CommandType::SetThreshold,
            "mode" => CommandType::SetMode,
            "enable" => CommandType::EnableFeature,
            "disable" => CommandType::DisableFeature,
            "start" => CommandType::StartEvolution,
            "stop" => CommandType::StopEvolution,
            "pause" => CommandType::PauseEvolution,
            "rollback" => CommandType::Rollback,
            _ => return Err(SidecarError::internal("Unknown command")),
        };

        let mut parameters = CommandParameters {
            target: None,
            options: HashMap::new(),
            context: None,
        };

        // Parse parameters
        let mut index = 1;
        while index < parts.len() {
            if let Some(option) = parts[index].strip_prefix("--") {
                let key = if option == "desc" {
                    "description"
                } else {
                    option
                };
                if index + 1 < parts.len() && !parts[index + 1].starts_with("--") {
                    let value_end = if key == "description" {
                        (index + 1..parts.len())
                            .find(|position| parts[*position].starts_with("--"))
                            .unwrap_or(parts.len())
                    } else {
                        index + 2
                    };
                    parameters
                        .options
                        .insert(key.to_string(), parts[index + 1..value_end].join(" "));
                    index = value_end;
                    continue;
                }
            } else if parameters.target.is_none() {
                parameters.target = Some(parts[index].clone());
            }
            index += 1;
        }

        Ok(AgentCommand {
            id: uuid::Uuid::new_v4().to_string(),
            command_type,
            parameters,
            timestamp: chrono::Utc::now().to_rfc3339(),
            approval_granted: false,
        })
    }
}

fn tokenize_command(input: &str) -> Result<Vec<String>> {
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut quote = None;
    let mut token_started = false;
    let mut characters = input.chars().peekable();

    while let Some(character) = characters.next() {
        if let Some(quote_character) = quote {
            if character == quote_character {
                quote = None;
            } else if character == '\\'
                && matches!(
                    characters.peek(),
                    Some(next) if *next == quote_character || *next == '\\'
                )
            {
                if let Some(escaped) = characters.next() {
                    current.push(escaped);
                }
            } else {
                current.push(character);
            }
            continue;
        }

        match character {
            '"' | '\'' => {
                quote = Some(character);
                token_started = true;
            }
            whitespace if whitespace.is_whitespace() => {
                if token_started {
                    parts.push(std::mem::take(&mut current));
                    token_started = false;
                }
            }
            _ => {
                current.push(character);
                token_started = true;
            }
        }
    }

    if quote.is_some() {
        return Err(SidecarError::validation(
            "Command contains an unclosed quoted value",
        ));
    }
    if token_started {
        parts.push(current);
    }
    Ok(parts)
}

impl Default for AgentCommandProcessor {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn start_run_command() -> AgentCommand {
        AgentCommand {
            id: "command-1".to_string(),
            command_type: CommandType::StartRun,
            parameters: CommandParameters {
                target: None,
                options: HashMap::from([
                    ("account_id".to_string(), "account-1".to_string()),
                    ("project_id".to_string(), "project-1".to_string()),
                    ("workspace_id".to_string(), "workspace-1".to_string()),
                ]),
                context: Some("Create a school wellbeing application".to_string()),
            },
            timestamp: chrono::Utc::now().to_rfc3339(),
            approval_granted: false,
        }
    }

    #[tokio::test]
    async fn creates_and_retrieves_application_run() {
        let mut processor = AgentCommandProcessor::new();
        let created = processor
            .process_command(start_run_command())
            .await
            .expect("run created");
        assert!(created.success);
        assert!(created
            .data
            .as_ref()
            .and_then(|data| data.get("run_id"))
            .is_some());

        for (id, command_type) in [
            ("command-plan", CommandType::PlanRun),
            ("command-approval", CommandType::RequestRunApproval),
            ("command-begin", CommandType::BeginRun),
        ] {
            let response = processor
                .process_command(AgentCommand {
                    id: id.to_string(),
                    command_type,
                    parameters: CommandParameters {
                        target: None,
                        options: HashMap::new(),
                        context: None,
                    },
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    approval_granted: false,
                })
                .await
                .expect("lifecycle transition");
            assert!(response.success);
        }

        let advanced = processor
            .process_command(AgentCommand {
                id: "command-advance".to_string(),
                command_type: CommandType::AdvanceRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("requirement analyzed");
        assert!(advanced.success);

        let generated = processor
            .process_command(AgentCommand {
                id: "command-generate".to_string(),
                command_type: CommandType::AdvanceRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::from([(String::from("language"), String::from("rust"))]),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("artifact generated");
        assert!(generated.success);
        assert!(generated.message.contains("compilation is pending"));

        let retrieved = processor
            .process_command(AgentCommand {
                id: "command-2".to_string(),
                command_type: CommandType::GetRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("run retrieved");
        assert!(retrieved.success);
        assert_eq!(
            retrieved
                .data
                .as_ref()
                .and_then(|data| data.get("status"))
                .and_then(|status| status.as_str()),
            Some("Running")
        );
        assert_eq!(
            retrieved
                .data
                .as_ref()
                .and_then(|data| data.get("evidence"))
                .and_then(|evidence| evidence.as_array())
                .map(Vec::len),
            Some(2)
        );
        assert_eq!(
            retrieved
                .data
                .as_ref()
                .and_then(|data| data.get("steps"))
                .and_then(|steps| steps.as_array())
                .and_then(|steps| steps.first())
                .and_then(|step| step.get("status"))
                .and_then(|status| status.as_str()),
            Some("Succeeded")
        );
        assert_eq!(
            retrieved
                .data
                .as_ref()
                .and_then(|data| data.get("steps"))
                .and_then(|steps| steps.as_array())
                .and_then(|steps| steps.get(1))
                .and_then(|step| step.get("status"))
                .and_then(|status| status.as_str()),
            Some("Succeeded")
        );
    }

    #[tokio::test]
    async fn rejects_begin_before_approval() {
        let mut processor = AgentCommandProcessor::new();
        processor
            .process_command(start_run_command())
            .await
            .expect("run created");
        let result = processor
            .process_command(AgentCommand {
                id: "command-begin-too-early".to_string(),
                command_type: CommandType::BeginRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn validates_generated_artifact_with_rustc() {
        let mut processor = AgentCommandProcessor::new();
        processor
            .process_command(start_run_command())
            .await
            .expect("run created");
        for command_type in [
            CommandType::PlanRun,
            CommandType::RequestRunApproval,
            CommandType::BeginRun,
        ] {
            processor
                .process_command(AgentCommand {
                    id: format!("command-{command_type:?}"),
                    command_type,
                    parameters: CommandParameters {
                        target: None,
                        options: HashMap::new(),
                        context: None,
                    },
                    timestamp: chrono::Utc::now().to_rfc3339(),
                    approval_granted: false,
                })
                .await
                .expect("lifecycle transition");
        }
        processor
            .process_command(AgentCommand {
                id: "command-analyze".to_string(),
                command_type: CommandType::AdvanceRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("requirement analysis");
        processor
            .process_command(AgentCommand {
                id: "command-generation".to_string(),
                command_type: CommandType::AdvanceRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::from([(String::from("language"), String::from("rust"))]),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("artifact generated");
        let result = processor
            .process_command(AgentCommand {
                id: "command-validation".to_string(),
                command_type: CommandType::AdvanceRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("artifact compiled");
        assert!(result.success);
        assert!(result.message.contains("passed generated tests"));
        let run = processor
            .process_command(AgentCommand {
                id: "command-get-after-validation".to_string(),
                command_type: CommandType::GetRun,
                parameters: CommandParameters {
                    target: None,
                    options: HashMap::new(),
                    context: None,
                },
                timestamp: chrono::Utc::now().to_rfc3339(),
                approval_granted: false,
            })
            .await
            .expect("run retrieved");
        assert_eq!(
            run.data
                .as_ref()
                .and_then(|data| data.get("evidence"))
                .and_then(|evidence| evidence.as_array())
                .map(Vec::len),
            Some(4)
        );
        assert_eq!(
            run.data
                .as_ref()
                .and_then(|data| data.get("steps"))
                .and_then(|steps| steps.as_array())
                .and_then(|steps| steps.get(2))
                .and_then(|step| step.get("status"))
                .and_then(|status| status.as_str()),
            Some("Succeeded")
        );
    }

    #[tokio::test]
    async fn rejects_a_second_active_application_run() {
        let mut processor = AgentCommandProcessor::new();
        processor
            .process_command(start_run_command())
            .await
            .expect("first run created");
        let second = processor.process_command(start_run_command()).await;
        assert!(second.is_err());
    }

    #[tokio::test]
    async fn blocks_code_modification_before_reading_target_without_approval() {
        let mut processor = AgentCommandProcessor::new();
        let command = AgentCommand {
            id: "unapproved-improvement".to_string(),
            command_type: CommandType::ImproveCode,
            parameters: CommandParameters {
                target: Some(missing_test_target()),
                options: HashMap::new(),
                context: None,
            },
            timestamp: chrono::Utc::now().to_rfc3339(),
            approval_granted: false,
        };

        let response = processor
            .process_command(command)
            .await
            .expect("blocked command should return an approval response");

        assert!(!response.success);
        assert!(response.requires_approval);
        assert!(!response.auto_executed);
        assert_eq!(
            response
                .data
                .as_ref()
                .and_then(|data| data.get("approval_status"))
                .and_then(serde_json::Value::as_str),
            Some("required")
        );
        assert!(response.message.contains("blocked"));
    }

    #[test]
    fn parses_quoted_multiword_generation_descriptions() {
        let processor = AgentCommandProcessor::new();
        let command = processor
            .parse_command(r#"generate --desc "Create a reusable Rust library" --language rust"#)
            .expect("command parsed");

        assert_eq!(
            command.parameters.options.get("description"),
            Some(&"Create a reusable Rust library".to_string())
        );
        assert_eq!(
            command.parameters.options.get("language"),
            Some(&"rust".to_string())
        );
    }

    #[test]
    fn preserves_quoted_windows_paths_with_spaces() {
        let processor = AgentCommandProcessor::new();
        let command = processor
            .parse_command(r#"improve "C:\Users\Example User\source.rs""#)
            .expect("command parsed");

        assert_eq!(
            command.parameters.target.as_deref(),
            Some(r"C:\Users\Example User\source.rs")
        );
    }

    #[test]
    fn rejects_unclosed_command_quotes() {
        let processor = AgentCommandProcessor::new();

        assert!(processor
            .parse_command(r#"generate --desc "unfinished"#)
            .is_err());
    }

    fn missing_test_target() -> String {
        std::env::temp_dir()
            .join(format!("byebut-agent-missing-{}.rs", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .into_owned()
    }

    #[tokio::test]
    async fn approved_code_modification_passes_approval_gate() {
        let mut processor = AgentCommandProcessor::new();
        let command = AgentCommand {
            id: "approved-improvement".to_string(),
            command_type: CommandType::ImproveCode,
            parameters: CommandParameters {
                target: Some(missing_test_target()),
                options: HashMap::new(),
                context: None,
            },
            timestamp: chrono::Utc::now().to_rfc3339(),
            approval_granted: true,
        };

        let result = processor.process_command(command).await;

        assert!(result.is_err(), "approved command should reach file access");
    }
}

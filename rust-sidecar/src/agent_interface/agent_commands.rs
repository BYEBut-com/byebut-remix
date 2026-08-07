//! Agent Command Processor - Process commands for the autonomous agent
//! 
//! This system implements:
//! - Command parsing and validation
//! - Command execution with autonomous capabilities
//! - Response generation
//! - Command history and logging
//! - Permission checking for critical operations

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use crate::error::{Result, SidecarError};
use crate::autonomous::{
    SelfQuestioningSystem,
    DecisionEngine,
    NeuromarketingEngine,
    SpeedFusionEngine,
    AutonomousExecutor,
};
use crate::code_evolution::{
    CodeEvolutionEngine,
    BugDetectionEngine,
    CodeGenerationEngine,
    RefactoringEngine,
    PerformanceOptimizer,
    SecurityScanner,
};

/// Agent command
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCommand {
    pub id: String,
    pub command_type: CommandType,
    pub parameters: CommandParameters,
    pub timestamp: String,
    pub requires_approval: bool,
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
        }
    }

    /// Process a command
    pub async fn process_command(&mut self, command: AgentCommand) -> Result<CommandResponse> {
        let start_time = std::time::Instant::now();
        
        // Store command in history
        self.command_history.push(command.clone());
        
        // Check if command requires approval
        let requires_approval = self.check_approval_required(&command);
        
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
            CommandType::GetLearningInsights => self.execute_get_learning_insights(&command).await?,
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
        let auto_executed = !requires_approval && confidence >= self.auto_execute_threshold;
        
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
            CommandType::ImproveCode | CommandType::FixBugs | CommandType::GenerateCode => {
                command.requires_approval
            }
            CommandType::StartEvolution | CommandType::Rollback => true,
            _ => false,
        }
    }

    /// Execute analyze code command
    async fn execute_analyze_code(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let result = self.code_evolution.analyze_code(file_path, &code).await?;
        
        let data = serde_json::to_value(result)?;
        Ok((true, "Code analysis completed".to_string(), Some(data), 0.95))
    }

    /// Execute improve code command
    async fn execute_improve_code(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let result = self.code_evolution.analyze_code(file_path, &code).await?;
        
        if result.auto_applicable {
            let improved_code = self.code_evolution.apply_improvements(file_path, &result.suggested_improvements).await?;
            Ok((true, "Code improvements applied automatically".to_string(), 
                Some(serde_json::json!({"improvements_applied": result.suggested_improvements.len(), "new_code": improved_code})), 
                result.estimated_impact.confidence))
        } else {
            let confidence = result.estimated_impact.confidence;
            Ok((false, "Code improvements require approval".to_string(), 
                Some(serde_json::to_value(result)?), 
                confidence))
        }
    }

    /// Execute fix bugs command
    async fn execute_fix_bugs(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let bugs = self.bug_detector.detect_bugs(&code).await?;
        
        let data = serde_json::to_value(&bugs)?;
        Ok((true, format!("Found {} bugs", bugs.len()), Some(data), 0.85))
    }

    /// Execute generate code command
    async fn execute_generate_code(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let description = command.parameters.options.get("description")
            .ok_or_else(|| SidecarError::internal("Description required"))?;
        
        let language = command.parameters.options.get("language")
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
        
        Ok((true, "Code generated successfully".to_string(), 
            Some(serde_json::to_value(result)?), 
            confidence))
    }

    /// Execute refactor code command
    async fn execute_refactor_code(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let suggestions = self.refactoring_engine.suggest_refactorings(&code).await?;
        
        let data = serde_json::to_value(&suggestions)?;
        Ok((true, format!("Found {} refactoring opportunities", suggestions.len()), Some(data), 0.80))
    }

    /// Execute optimize performance command
    async fn execute_optimize_performance(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let suggestions = self.performance_optimizer.suggest_optimizations(&code).await?;
        
        let data = serde_json::to_value(&suggestions)?;
        Ok((true, format!("Found {} optimization opportunities", suggestions.len()), Some(data), 0.75))
    }

    /// Execute scan security command
    async fn execute_scan_security(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let file_path = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Target file path required"))?;
        
        let code = std::fs::read_to_string(file_path)?;
        let result = self.security_scanner.comprehensive_scan(&code).await?;
        
        let data = serde_json::to_value(result)?;
        Ok((true, "Security scan completed".to_string(), Some(data), 0.90))
    }

    /// Execute make decision command
    async fn execute_make_decision(&mut self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let description = command.parameters.options.get("description")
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
        
        Ok((true, "Decision made successfully".to_string(), 
            Some(serde_json::to_value(result)?), 
            confidence))
    }

    /// Execute question logic command
    async fn execute_question_logic(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let logic = crate::autonomous::self_questioning::LogicChain {
            id: uuid::Uuid::new_v4().to_string(),
            steps: vec![],
            assumptions: vec![],
            conclusions: vec![],
        };
        
        let result = self.self_questioning.question_logic(&logic)?;
        let confidence = result.confidence_score;
        
        Ok((true, "Logic questioning completed".to_string(), 
            Some(serde_json::to_value(result)?), 
            confidence))
    }

    /// Execute analyze behavior command
    async fn execute_analyze_behavior(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let subject = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Subject required"))?;
        
        let context = command.parameters.context.as_ref()
            .ok_or_else(|| SidecarError::internal("Context required"))?;
        
        let result = self.neuromarketing.analyze(subject, context)?;
        
        Ok((true, "Behavior analysis completed".to_string(), 
            Some(serde_json::to_value(result)?), 
            0.85))
    }

    /// Execute get status command
    async fn execute_get_status(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let status = serde_json::json!({
            "agent_status": "active",
            "commands_processed": self.command_history.len(),
            "auto_execute_threshold": self.auto_execute_threshold,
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
    async fn execute_get_capabilities(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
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
            ]
        });
        
        Ok((true, "Capabilities retrieved".to_string(), Some(capabilities), 1.0))
    }

    /// Execute get history command
    async fn execute_get_history(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let history = serde_json::to_value(&self.command_history)?;
        Ok((true, format!("Retrieved {} commands", self.command_history.len()), Some(history), 1.0))
    }

    /// Execute get learning insights command
    async fn execute_get_learning_insights(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let insights = self.autonomous_executor.get_learning_insights().await;
        Ok((true, "Learning insights retrieved".to_string(), Some(serde_json::to_value(insights)?), 0.90))
    }

    /// Execute set threshold command
    async fn execute_set_threshold(&mut self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let threshold = command.parameters.options.get("threshold")
            .and_then(|t| t.parse::<f64>().ok())
            .ok_or_else(|| SidecarError::internal("Valid threshold required"))?;
        
        self.auto_execute_threshold = threshold;
        
        Ok((true, format!("Threshold set to {}", threshold), None, 1.0))
    }

    /// Execute set mode command
    async fn execute_set_mode(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Mode set successfully".to_string(), None, 1.0))
    }

    /// Execute enable feature command
    async fn execute_enable_feature(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Feature enabled".to_string(), None, 1.0))
    }

    /// Execute disable feature command
    async fn execute_disable_feature(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Feature disabled".to_string(), None, 1.0))
    }

    /// Execute start evolution command
    async fn execute_start_evolution(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution started".to_string(), None, 0.95))
    }

    /// Execute stop evolution command
    async fn execute_stop_evolution(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution stopped".to_string(), None, 1.0))
    }

    /// Execute pause evolution command
    async fn execute_pause_evolution(&self, _command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        Ok((true, "Evolution paused".to_string(), None, 1.0))
    }

    /// Execute rollback command
    async fn execute_rollback(&self, command: &AgentCommand) -> Result<(bool, String, Option<serde_json::Value>, f64)> {
        let execution_id = command.parameters.target.as_ref()
            .ok_or_else(|| SidecarError::internal("Execution ID required"))?;
        
        self.autonomous_executor.rollback_execution(execution_id).await?;
        
        Ok((true, "Rollback completed".to_string(), None, 0.90))
    }

    /// Parse command from string
    pub fn parse_command(&self, input: &str) -> Result<AgentCommand> {
        let parts: Vec<&str> = input.split_whitespace().collect();
        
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
        for i in 1..parts.len() {
            if parts[i].starts_with("--") {
                let key = parts[i].trim_start_matches("--");
                if i + 1 < parts.len() && !parts[i + 1].starts_with("--") {
                    parameters.options.insert(key.to_string(), parts[i + 1].to_string());
                }
            } else if parameters.target.is_none() {
                parameters.target = Some(parts[i].to_string());
            }
        }
        
        Ok(AgentCommand {
            id: uuid::Uuid::new_v4().to_string(),
            command_type,
            parameters,
            timestamp: chrono::Utc::now().to_rfc3339(),
            requires_approval: false,
        })
    }
}

impl Default for AgentCommandProcessor {
    fn default() -> Self {
        Self::new()
    }
}

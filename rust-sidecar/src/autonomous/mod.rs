//! Autonomous Agent System - Self-questioning, validation, and decision-making
//! 
//! This module implements:
//! - Self-questioning logic system
//! - Autonomous decision-making with high confidence
//! - Neuromarketing integration
//! - High-speed concatenation and fusion
//! - Automatic application of validated insights

pub mod self_questioning;
pub mod decision_engine;
pub mod predictive_ci_cd;
pub mod self_healing_orchestrator;
pub mod continuous_learning;
pub mod pattern_repository;
pub mod tech_radar;

// ── Semantic Review Pipeline (2026-10-02) ──────────────────────────────────
pub mod review_types;
pub mod review_subagent;
pub mod review_aggregator;
pub mod review_orchestrator;
// ───────────────────────────────────────────────────────────────────────────
pub mod neuromarketing;
pub mod speed_fusion;
pub mod autonomous_executor;
pub mod agent_runtime;
pub mod file_watcher;
pub mod compile_watcher;
pub mod long_term_memory;
pub mod tree_of_thought;
pub mod self_reflection;
pub mod meta_learning;
pub mod tool_composition;
pub mod adaptive_decision;
pub mod run_orchestrator;
pub mod staging;
pub mod capability_runtime;
pub mod frontend_executor;
pub mod bybotbot;
pub mod test_executor;
pub mod code_mutator;
pub mod subagents;
pub mod full_stack_orchestrator;
pub mod audit_log;

pub use self_questioning::SelfQuestioningSystem;
pub use decision_engine::DecisionEngine;
pub use neuromarketing::NeuromarketingEngine;
pub use speed_fusion::SpeedFusionEngine;
pub use autonomous_executor::AutonomousExecutor;
pub use self_healing_orchestrator::{SelfHealingOrchestrator, HealingRequest, HealingResult, HealingStatistics};
pub use continuous_learning::{ContinuousLearning, AccuracyRecord, HealingRecord, LessonLearned, AccuracyStatistics, ThresholdOptimizationResult, CurrentThresholds, SuccessPatternMining};
pub use pattern_repository::{PatternRepository, SuccessPattern};
pub use tech_radar::{TechRadarWorker, TechRadarState, TechSignal, MarketPulse, SectorMetric};
pub use agent_runtime::{AgentInsight, AgentStatus, AgentTool, AutonomousAgent, ContextDomain, KnowledgeContextSpec, LearningMemory, ActionType, ExecutionOutcome, ExecutionMetrics, ExecutionResult, PostExecutionEvaluation, EvaluationCriteria, MutationAttempt, MutationResult};
pub use test_executor::{TestExecutor, TestFramework, TestExecutionConfig, TestResult, TestStatus, TestExecutionReport};
pub use code_mutator::{CodeMutator, CodeMutation, ChangeType, CodeValidationResult, MutationStatus as CodeMutationStatus, MutationResult as CodeMutationResult, CodeMutatorConfig};
pub use file_watcher::{CodebaseWatcher, FileChangeEvent};
pub use compile_watcher::CompileWatcher;
pub use long_term_memory::{LongTermMemory, MemoryNode, MemoryRetrievalResult, RetrievalStrategy, MemoryStatistics};
pub use tree_of_thought::{TreeOfThoughtEngine, ToTConfig, ThoughtNode, ReasoningResult, ThoughtPath, TreeStats};
pub use self_reflection::{SelfReflectionEngine, ReflectionConfig, ReflectionEvent, ReflectionResult, PerformanceMetrics, LearningInsights, SelfAssessment};
pub use meta_learning::{MetaLearningEngine, MetaLearningConfig, LearningExperience, TaskOutcome, PerformanceMetrics as MetaPerformanceMetrics, TaskContext, LearningStrategy, LearningInsights as MetaLearningInsights, ConsolidationResult, TransferResult};
pub use tool_composition::{ToolCompositionEngine, ToolCompositionConfig, Tool, ToolCall, ToolExecutionResult, FunctionComposition, ToolPlan, ToolStatistics};
pub use adaptive_decision::{assess as assess_adaptive_decision, review_interpretation, ActionClass, AdaptiveDecisionAssessment, AdaptiveDecisionInput, EvidenceItem, EvidenceLevel, InterpretationReview};
pub use run_orchestrator::{ApplicationRun, EvidenceKind, RunArtifact, RunEvidence, RunStatus, RunStep, StepStatus};
pub use staging::StagingPlan;
pub use capability_runtime::{
	canonical_action_hash, debt_priority, evaluate_policy, innovation_score, validate_budget,
	ActionContext, ApprovalGrant, ApprovalLedger, EvidenceLedger, EvidenceRecord,
	InnovationProposal, PolicyDecision, ResourceBudget, TechnicalDebtItem,
};
pub use frontend_executor::{FrontendExecutor, FrontendExecutorConfig, FrontendExecutionResult as UIExecutionResult};
pub use subagents::{
	Subagent, SubagentOrchestrator, Task, SubagentResult, TaskPriority, TaskStatus,
	SubagentExecutionMetrics, OrchestratorMetrics,
};
pub use full_stack_orchestrator::{FullStackOrchestrator, FullStackRequest, FullStackExecution, WorkflowStep, StepStatus as FullStackStepStatus, ExecutionStatus as FullStackExecutionStatus, FullStackOutput, PredictionContext};

// Exportar subagents especializados por fase
pub use subagents::generator::{
	FrontendGeneratorAgent, BackendGeneratorAgent, MigrationGeneratorAgent,
	TestGeneratorAgent, DocGeneratorAgent, DebtAwareGeneratorAgent
};
pub use subagents::predictions::{
	CodeAnalysisAgent, PredictionsAgent, InsightsAgent, WorkflowAgent,
	CreativityAgent, TechnologyAgent, MarketAgent,
};
pub use subagents::testing::{
	UnitTestAgent, IntegrationTestAgent, E2ETestAgent,
	PerformanceTestAgent, SecurityTestAgent, AccessibilityTestAgent,
};
pub use subagents::investigation::{
	CodeSearchAgent, WebSearchAgent, StackOverflowAgent,
	DocumentationAgent, GitHubAgent, ErrorPatternAgent,
};
pub use subagents::review::{
	ReviewLocalStateAgent, ReviewSecondContractAgent,
};
pub use subagents::autodiscovery::AutoDiscoveryAgent;
pub use subagents::debt_tracker::DebtTrackerAgent;
pub use audit_log::{AuditLog, AuditLogEntry, AuditStatistics, ActorType, ActionCategory, ActionOutcome};

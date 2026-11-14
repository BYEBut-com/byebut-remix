//! Autonomous Agent System - Self-questioning, validation, and decision-making
//!
//! This module implements:
//! - Self-questioning logic system
//! - Autonomous decision-making with high confidence
//! - Neuromarketing integration
//! - High-speed concatenation and fusion
//! - Automatic application of validated insights

pub mod continuous_learning;
pub mod decision_engine;
pub mod pattern_repository;
pub mod predictive_ci_cd;
pub mod self_healing_orchestrator;
pub mod self_questioning;
pub mod tech_radar;

// ── Semantic Review Pipeline (2026-10-02) ──────────────────────────────────
pub mod review_aggregator;
pub mod review_orchestrator;
pub mod review_subagent;
pub mod review_types;
// ───────────────────────────────────────────────────────────────────────────
pub mod adaptive_decision;
pub mod agent_runtime;
pub mod audit_log;
pub mod autonomous_executor;
pub mod autonomous_learning; // Self-evolving intelligence (recovered 2026-11-11)
pub mod bybotbot;
pub mod capability_runtime;
pub mod code_mutator;
pub mod compilation_watcher; // cargo check watcher (distinct from compile_watcher) (recovered 2026-11-11)
pub mod compile_watcher;
pub mod file_watcher;
pub mod frontend_executor;
pub mod full_stack_orchestrator;
pub mod long_term_memory;
pub mod meta_learning;
pub mod neuromarketing;
pub mod run_orchestrator;
pub mod self_reflection;
pub mod speed_fusion;
pub mod staging;
pub mod subagents;
pub mod test_executor;
pub mod tool_composition;
pub mod tree_of_thought;

pub use adaptive_decision::{
    assess as assess_adaptive_decision, review_interpretation, ActionClass,
    AdaptiveDecisionAssessment, AdaptiveDecisionInput, EvidenceItem, EvidenceLevel,
    InterpretationReview,
};
pub use agent_runtime::{
    ActionType, AgentInsight, AgentStatus, AgentTool, AutonomousAgent, ContextDomain,
    EvaluationCriteria, ExecutionMetrics, ExecutionOutcome, ExecutionResult, KnowledgeContextSpec,
    LearningMemory, MutationAttempt, MutationResult, PostExecutionEvaluation,
};
pub use autonomous_executor::AutonomousExecutor;
pub use capability_runtime::{
    canonical_action_hash, debt_priority, evaluate_policy, innovation_score, validate_budget,
    ActionContext, ApprovalGrant, ApprovalLedger, EvidenceLedger, EvidenceRecord,
    InnovationProposal, PolicyDecision, ResourceBudget, TechnicalDebtItem,
};
pub use code_mutator::{
    ChangeType, CodeMutation, CodeMutator, CodeMutatorConfig, CodeValidationResult,
    MutationResult as CodeMutationResult, MutationStatus as CodeMutationStatus,
};
pub use compile_watcher::CompileWatcher;
pub use continuous_learning::{
    AccuracyRecord, AccuracyStatistics, ContinuousLearning, CurrentThresholds, HealingRecord,
    LessonLearned, SuccessPatternMining, ThresholdOptimizationResult,
};
pub use decision_engine::DecisionEngine;
pub use file_watcher::{CodebaseWatcher, FileChangeEvent};
pub use frontend_executor::{
    FrontendExecutionResult as UIExecutionResult, FrontendExecutor, FrontendExecutorConfig,
};
pub use full_stack_orchestrator::{
    ExecutionStatus as FullStackExecutionStatus, FullStackExecution, FullStackOrchestrator,
    FullStackOutput, FullStackRequest, PredictionContext, StepStatus as FullStackStepStatus,
    WorkflowStep,
};
pub use long_term_memory::{
    LongTermMemory, MemoryNode, MemoryRetrievalResult, MemoryStatistics, RetrievalStrategy,
};
pub use meta_learning::{
    ConsolidationResult, LearningExperience, LearningInsights as MetaLearningInsights,
    LearningStrategy, MetaLearningConfig, MetaLearningEngine,
    PerformanceMetrics as MetaPerformanceMetrics, TaskContext, TaskOutcome, TransferResult,
};
pub use neuromarketing::NeuromarketingEngine;
pub use pattern_repository::{PatternRepository, SuccessPattern};
pub use run_orchestrator::{
    ApplicationRun, EvidenceKind, RunArtifact, RunEvidence, RunStatus, RunStep, StepStatus,
};
pub use self_healing_orchestrator::{
    HealingRequest, HealingResult, HealingStatistics, SelfHealingOrchestrator,
};
pub use self_questioning::SelfQuestioningSystem;
pub use self_reflection::{
    LearningInsights, PerformanceMetrics, ReflectionConfig, ReflectionEvent, ReflectionResult,
    SelfAssessment, SelfReflectionEngine,
};
pub use speed_fusion::SpeedFusionEngine;
pub use staging::StagingPlan;
pub use subagents::{
    OrchestratorMetrics, Subagent, SubagentExecutionMetrics, SubagentOrchestrator, SubagentResult,
    Task, TaskPriority, TaskStatus,
};
pub use tech_radar::{MarketPulse, SectorMetric, TechRadarState, TechRadarWorker, TechSignal};
pub use test_executor::{
    TestExecutionConfig, TestExecutionReport, TestExecutor, TestFramework, TestResult, TestStatus,
};
pub use tool_composition::{
    FunctionComposition, Tool, ToolCall, ToolCompositionConfig, ToolCompositionEngine,
    ToolExecutionResult, ToolPlan, ToolStatistics,
};
pub use tree_of_thought::{
    ReasoningResult, ThoughtNode, ThoughtPath, ToTConfig, TreeOfThoughtEngine, TreeStats,
};

// Exportar subagents especializados por fase
pub use audit_log::{
    ActionCategory, ActionOutcome, ActorType, AuditLog, AuditLogEntry, AuditStatistics,
};
pub use subagents::autodiscovery::AutoDiscoveryAgent;
pub use subagents::debt_tracker::DebtTrackerAgent;
pub use subagents::generator::{
    BackendGeneratorAgent, DocGeneratorAgent, FrontendGeneratorAgent, MigrationGeneratorAgent,
    TestGeneratorAgent,
};
pub use subagents::investigation::{
    CodeSearchAgent, DocumentationAgent, ErrorPatternAgent, GitHubAgent, StackOverflowAgent,
    WebSearchAgent,
};
pub use subagents::predictions::{
    CodeAnalysisAgent, CreativityAgent, InsightsAgent, MarketAgent, PredictionsAgent,
    TechnologyAgent, WorkflowAgent,
};
pub use subagents::review::{ReviewLocalStateAgent, ReviewSecondContractAgent};
pub use subagents::testing::{
    AccessibilityTestAgent, E2ETestAgent, IntegrationTestAgent, PerformanceTestAgent,
    SecurityTestAgent, UnitTestAgent,
};

// ========== SISTEMA EXTRAORDINARIO DE SUBAGENTES — FASE 1+2 ==========
pub use subagents::{
    CodeExecutionBridge, CodeExecutionRequest, ExecutorEngineMetrics, GitSandboxManager,
    SandboxConfig, SubagentCodeExecutionResult, SubagentExecutorEngine, TaskExecutionRecord,
    TaskExecutionStatus,
};

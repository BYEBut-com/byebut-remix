//! Code Evolution Engine - Autonomous code improvement and evolution
//!
//! This module implements:
//! - Automatic code improvement and evolution
//! - Bug detection and automatic repair
//! - Autonomous code generation with validation
//! - Intelligent automatic refactoring
//! - Performance optimization automation
//! - Security vulnerability detection and fixing

pub mod ast_analysis;
pub mod auto_optimizer; // AI-powered code optimization (recovered 2026-11-11)
pub mod automated_testing;
pub mod bug_detection;
pub mod code_executor;
pub mod code_generation;
#[path = "code_evolution.rs"]
pub mod engine;
pub mod performance_optimizer;
pub mod refactoring;
pub mod sandbox;
pub mod security_scanner;

pub use ast_analysis::{
    ASTAnalysisConfig, ASTAnalysisResult, ASTAnalyzer, ClassInfo, CodeIssue, CodePattern,
    ComplexityMetrics, DependencyGraph, FunctionInfo,
};
pub use automated_testing::{
    AutomatedTestingEngine, BenchmarkReport, CoverageData, PerformanceMetrics, RegressionReport,
    TestCase, TestConfig, TestExecutionResult, TestSuite, ValidationResult,
};
pub use bug_detection::BugDetectionEngine;
pub use code_executor::{CodeExecutor, ExecutionContext, FileOperationResult, OperationType};
pub use code_generation::CodeGenerationEngine;
pub use engine as code_evolution;
pub use engine::CodeEvolutionEngine;
pub use performance_optimizer::PerformanceOptimizer;
pub use refactoring::RefactoringEngine;
pub use sandbox::{
    ExecutionRequest, ExecutionResult, SandboxConfig, SecureSandbox, SecurityViolation,
    ViolationSeverity, ViolationType,
};
pub use security_scanner::SecurityScanner;

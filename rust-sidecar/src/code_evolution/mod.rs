//! Code Evolution Engine - Autonomous code improvement and evolution
//! 
//! This module implements:
//! - Automatic code improvement and evolution
//! - Bug detection and automatic repair
//! - Autonomous code generation with validation
//! - Intelligent automatic refactoring
//! - Performance optimization automation
//! - Security vulnerability detection and fixing

pub mod code_evolution;
pub mod bug_detection;
pub mod code_generation;
pub mod refactoring;
pub mod performance_optimizer;
pub mod security_scanner;
pub mod code_executor;
pub mod sandbox;
pub mod ast_analysis;
pub mod automated_testing;

pub use code_evolution::CodeEvolutionEngine;
pub use bug_detection::BugDetectionEngine;
pub use code_generation::CodeGenerationEngine;
pub use refactoring::RefactoringEngine;
pub use performance_optimizer::PerformanceOptimizer;
pub use security_scanner::SecurityScanner;
pub use code_executor::{CodeExecutor, FileOperationResult, OperationType, ExecutionContext};
pub use sandbox::{SecureSandbox, SandboxConfig, ExecutionRequest, ExecutionResult, SecurityViolation, ViolationType, ViolationSeverity};
pub use ast_analysis::{ASTAnalyzer, ASTAnalysisConfig, ASTAnalysisResult, FunctionInfo, ClassInfo, DependencyGraph, ComplexityMetrics, CodePattern, CodeIssue};
pub use automated_testing::{AutomatedTestingEngine, TestConfig, TestSuite, TestCase, TestExecutionResult, ValidationResult, CoverageData, PerformanceMetrics, RegressionReport, BenchmarkReport};

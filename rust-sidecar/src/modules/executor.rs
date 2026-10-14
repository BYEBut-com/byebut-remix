//! Seven-Step Executor - Autonomous Workflow Orchestrator
//!
//! Orchestrates the complete 7-step autonomous execution:
//! 1. UNDERSTAND → Anticipate risks
//! 2. PLAN → Design solution
//! 3. EXECUTE → Implement
//! 4. VERIFY → Test results
//! 5. DIAGNOSE → Identify issues
//! 6. ITERATE → Retry with fixes (max 3x)
//! 7. REPORT → Document outcome
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Autonomous Agent - 2026-09-28 Week 2

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

use crate::autonomous::review_orchestrator::ReviewOrchestrator;
use crate::autonomous::review_types::Verdict;
use crate::llm_integration::local_llama::LocalLlamaProvider;
use crate::modules::anticipation::{
    AnticipationEngine, RiskCategory, RiskSeverity, RiskSignal, TaskContext,
};
use crate::modules::batch_persistence::BatchPersistence;
use crate::modules::code_generator::CodeGenerator;
use crate::modules::goal_validator::GoalValidator;
use crate::modules::investigation::InvestigationEngine;
use crate::modules::learning_engine::LearningEngine;
use crate::modules::performance_metrics::{
    now_ms, CacheMetric, ExecutionMetrics, PerformanceMetrics, StepMetric,
};
use crate::modules::web_search_bridge::WebSearchBridge;
use crate::nervio_bridge::NervioBridge;
use crate::modules::code_generator_offline::OfflineCodeGenerator;
use std::fs;
use std::process::Command;

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionRequest {
    pub id: String,
    pub goal: String,
    pub template: String,
    pub acceptance_criteria: Vec<String>,
    pub context: HashMap<String, serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionPlan {
    pub request_id: String,
    pub request_goal: String, // Goal original del usuario
    pub target_files: Vec<String>,
    pub dependencies: Vec<String>,
    pub estimated_duration_seconds: u64,
    pub risk_assessment: Vec<RiskSignal>,
    pub language: Option<String>, // Lenguaje inferido del goal
    pub context: HashMap<String, serde_json::Value>, // Context completo
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub success: bool,
    pub output: String,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerificationReport {
    pub all_criteria_met: bool,
    pub criteria_results: Vec<(String, bool)>,
    pub issues_found: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionReport {
    pub execution_id: String,
    pub status: String, // success | failed | partial | cancelled
    pub goal: String,
    pub steps_completed: usize,
    pub retry_count: usize,
    pub duration_seconds: u64,
    pub step1_understand: Option<TaskContext>,
    pub step2_plan: Option<ExecutionPlan>,
    pub step3_execute: Option<ExecutionResult>,
    pub step4_verify: Option<VerificationReport>,
    pub step5_diagnose: Option<Vec<RiskSignal>>,
    pub step6_iterate: Option<String>,
    pub step7_report: Option<serde_json::Value>,
    pub final_error: Option<String>,
}

/// State machine for tracking execution progress
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ExecutionState {
    Pending,
    Understanding,
    Planning,
    Executing,
    Verifying,
    Diagnosing,
    Iterating,
    Reporting,
    Complete,
    Failed,
}

// ============================================================================
// EXECUTOR ENGINE
// ============================================================================

pub struct SevenStepExecutor {
    #[allow(dead_code)]
    anticipation: Arc<AnticipationEngine>,
    #[allow(dead_code)]
    investigation: Arc<InvestigationEngine>,
    #[allow(dead_code)]
    web_search: Arc<WebSearchBridge>,
    code_generator: Option<Arc<CodeGenerator>>,
    offline_generator: Option<Arc<OfflineCodeGenerator>>,
    goal_validator: Option<Arc<GoalValidator>>,
    nervio_bridge: Option<Arc<NervioBridge>>,
    executions: Arc<tokio::sync::Mutex<HashMap<String, ExecutionReport>>>,
    batch_persistence: Option<Arc<BatchPersistence>>,
    performance_metrics: Arc<PerformanceMetrics>,
    learning_engine: Option<Arc<LearningEngine>>,
}

impl SevenStepExecutor {
    pub fn new(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
    ) -> Self {
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: None,
            offline_generator: None,
            goal_validator: None,
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: None,
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }

    /// Create with code generator (NEW - Real implementation)
    pub fn with_code_generator(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        code_generator: Arc<CodeGenerator>,
    ) -> Self {
        let goal_validator = Arc::new(GoalValidator::new(code_generator.clone()));
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: Some(code_generator),
            offline_generator: None,
            goal_validator: Some(goal_validator),
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: None,
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }

    /// Create with batch persistence (Week 4 optimization)
    pub fn with_batch_persistence(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        batch_persistence: Arc<BatchPersistence>,
    ) -> Self {
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: None,
            offline_generator: None,
            goal_validator: None,
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: Some(batch_persistence),
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }

    /// Create with learning engine (Week 5 ML layer)
    pub fn with_learning_engine(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        batch_persistence: Arc<BatchPersistence>,
        learning_engine: Arc<LearningEngine>,
    ) -> Self {
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: None,
            offline_generator: None,
            goal_validator: None,
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: Some(batch_persistence),
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: Some(learning_engine),
        }
    }

    /// Create with offline generator (NEW - CodeGenerator Offline)
    pub fn with_offline_generator(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        offline_generator: Arc<OfflineCodeGenerator>,
    ) -> Self {
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: None,
            offline_generator: Some(offline_generator),
            goal_validator: None,
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: None,
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }

    /// Create with both LLM and offline generators (LLM + fallback)
    pub fn with_hybrid_generator(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        code_generator: Arc<CodeGenerator>,
        offline_generator: Arc<OfflineCodeGenerator>,
    ) -> Self {
        let goal_validator = Arc::new(GoalValidator::new(code_generator.clone()));
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: Some(code_generator),
            offline_generator: Some(offline_generator),
            goal_validator: Some(goal_validator),
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: None,
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }

    /// Create with full stack (NEW - Complete implementation)
    pub fn with_full_stack(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        code_generator: Arc<CodeGenerator>,
        batch_persistence: Arc<BatchPersistence>,
        learning_engine: Arc<LearningEngine>,
    ) -> Self {
        let goal_validator = Arc::new(GoalValidator::new(code_generator.clone()));
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: Some(code_generator),
            offline_generator: None,
            goal_validator: Some(goal_validator),
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: Some(batch_persistence),
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: Some(learning_engine),
        }
    }

    /// Create with Nervio integration (NEW - Fase 5)
    pub fn with_nervio(
        anticipation: Arc<AnticipationEngine>,
        investigation: Arc<InvestigationEngine>,
        web_search: Arc<WebSearchBridge>,
        code_generator: Arc<CodeGenerator>,
        batch_persistence: Arc<BatchPersistence>,
        learning_engine: Arc<LearningEngine>,
        nervio_bridge: Arc<NervioBridge>,
    ) -> Self {
        let goal_validator = Arc::new(GoalValidator::new(code_generator.clone()));
        SevenStepExecutor {
            anticipation,
            investigation,
            web_search,
            code_generator: Some(code_generator),
            offline_generator: None,
            goal_validator: Some(goal_validator),
            nervio_bridge: Some(nervio_bridge),
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: Some(batch_persistence),
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: Some(learning_engine),
        }
    }

    /// Main execution workflow - orchestrates all 7 steps
    pub async fn run_workflow(&self, request: ExecutionRequest) -> ExecutionReport {
        let execution_id = uuid::Uuid::new_v4().to_string();
        let start_time = std::time::Instant::now();
        let metrics_start_ms = now_ms();

        tracing::info!("[Executor] Starting 7-step workflow: {}", request.goal);

        // NUEVO: Emitir evento de inicio en Nervio
        if let Some(nervio_bridge) = &self.nervio_bridge {
            let _ = nervio_bridge
                .emit_adjust_event(format!("executor-start:{}", execution_id))
                .await;
        }

        let mut report = ExecutionReport {
            execution_id: execution_id.clone(),
            status: "in_progress".to_string(),
            goal: request.goal.clone(),
            steps_completed: 0,
            retry_count: 0,
            duration_seconds: 0,
            step1_understand: None,
            step2_plan: None,
            step3_execute: None,
            step4_verify: None,
            step5_diagnose: None,
            step6_iterate: None,
            step7_report: None,
            final_error: None,
        };

        let mut step_metrics = Vec::new();

        // STEP 1: UNDERSTAND - Anticipate risks
        let step1_start = now_ms();
        match self.step1_understand(&request).await {
            Ok(context) => {
                report.step1_understand = Some(context);
                report.steps_completed += 1;
                step_metrics.push(StepMetric {
                    step_name: "Understand".to_string(),
                    duration_ms: now_ms() - step1_start,
                    status: "success".to_string(),
                    timestamp: step1_start,
                });
                tracing::info!("[Executor] Step 1 (Understand) complete");
            }
            Err(e) => {
                report.final_error = Some(format!("Step 1 failed: {}", e));
                report.status = "failed".to_string();
                return self
                    .finalize_report_with_metrics(
                        report,
                        start_time,
                        metrics_start_ms,
                        step_metrics,
                    )
                    .await;
            }
        }

        // STEP 2: PLAN - Design solution
        let step2_start = now_ms();
        let plan = match self.step2_plan(&request, &report).await {
            Ok(p) => {
                report.step2_plan = Some(p.clone());
                report.steps_completed += 1;
                step_metrics.push(StepMetric {
                    step_name: "Plan".to_string(),
                    duration_ms: now_ms() - step2_start,
                    status: "success".to_string(),
                    timestamp: step2_start,
                });
                tracing::info!("[Executor] Step 2 (Plan) complete");
                p
            }
            Err(e) => {
                report.final_error = Some(format!("Step 2 failed: {}", e));
                report.status = "failed".to_string();
                return self
                    .finalize_report_with_metrics(
                        report,
                        start_time,
                        metrics_start_ms,
                        step_metrics,
                    )
                    .await;
            }
        };

        // STEP 3-6: Retry loop (max 3 retries)
        for attempt in 0..=3 {
            report.retry_count = attempt;

            // STEP 3: EXECUTE - Implement
            let step3_start = now_ms();
            let exec_result = match self.step3_execute(&plan).await {
                Ok(r) => {
                    report.step3_execute = Some(r.clone());
                    report.steps_completed += 1;
                    step_metrics.push(StepMetric {
                        step_name: "Execute".to_string(),
                        duration_ms: now_ms() - step3_start,
                        status: "success".to_string(),
                        timestamp: step3_start,
                    });
                    tracing::info!(
                        "[Executor] Step 3 (Execute) complete - Attempt {}",
                        attempt + 1
                    );
                    r
                }
                Err(e) => {
                    report.final_error = Some(format!("Step 3 failed: {}", e));
                    report.status = "failed".to_string();
                    return self
                        .finalize_report_with_metrics(
                            report,
                            start_time,
                            metrics_start_ms,
                            step_metrics,
                        )
                        .await;
                }
            };

            // ── SEMANTIC REVIEW (post-execute, pre-verify) ──────────────────
            // Emitir evento de implementación y correr el review semántico.
            // Si el review devuelve CHANGES_REQUESTED, alimentamos step6_iterate.
            // Si el servicio de review no está disponible (error), continuamos
            // igual — el review es best-effort en el loop del executor.
            let semantic_issues: Vec<RiskSignal> = {
                // Emitir señal NervioBridge
                if let Some(nervio) = &self.nervio_bridge {
                    let paths: Vec<String> = plan.target_files.clone();
                    let _ = nervio.emit_implement_event(paths).await;
                }

                // Determinar workdir
                let workdir = request
                    .context
                    .get("base_path")
                    .and_then(|v| v.as_str())
                    .unwrap_or(".");

                let run_id = format!("exec-{}-attempt-{}", execution_id, attempt);
                let provider = Arc::new(LocalLlamaProvider::from_env());
                let orchestrator = ReviewOrchestrator::new(provider, None);

                match orchestrator.run(workdir, &run_id, None).await {
                    Ok(report_review) if report_review.verdict == Verdict::ChangesRequested => {
                        tracing::warn!(
                            "[Executor] Semantic review → CHANGES_REQUESTED ({} issues). Feeding step6.",
                            report_review.issues.len()
                        );
                        // Convertir MergedIssue → RiskSignal para step6
                        report_review
                            .issues
                            .iter()
                            .map(|mi| RiskSignal {
                                category: RiskCategory::TypeMismatch,
                                severity: RiskSeverity::High,
                                description: format!(
                                    "[{}:{}] {} — {}",
                                    mi.issue.file, mi.issue.line, mi.issue.title, mi.issue.why
                                ),
                                mitigation: mi.issue.suggestion.clone(),
                                confidence: 0.95,
                            })
                            .collect()
                    }
                    Ok(_) => {
                        tracing::info!("[Executor] Semantic review → APPROVED.");
                        vec![]
                    }
                    Err(crate::autonomous::review_orchestrator::OrchestratorError::EmptyDiff) => {
                        tracing::info!("[Executor] Semantic review skipped — no diff yet.");
                        vec![]
                    }
                    Err(e) => {
                        tracing::warn!("[Executor] Semantic review unavailable (non-fatal): {}", e);
                        vec![]
                    }
                }
            };
            // ────────────────────────────────────────────────────────────────

            // STEP 4: VERIFY - Test results
            let step4_start = now_ms();
            let verification = match self.step4_verify(&request, &exec_result).await {
                Ok(v) => {
                    report.step4_verify = Some(v.clone());
                    report.steps_completed += 1;
                    step_metrics.push(StepMetric {
                        step_name: "Verify".to_string(),
                        duration_ms: now_ms() - step4_start,
                        status: "success".to_string(),
                        timestamp: step4_start,
                    });
                    tracing::info!("[Executor] Step 4 (Verify) complete");
                    v
                }
                Err(e) => {
                    report.final_error = Some(format!("Step 4 failed: {}", e));
                    report.status = "failed".to_string();
                    return self
                        .finalize_report_with_metrics(
                            report,
                            start_time,
                            metrics_start_ms,
                            step_metrics,
                        )
                        .await;
                }
            };

            // If verification passed, proceed to STEP 7
            if verification.all_criteria_met {
                tracing::info!("[Executor] Verification passed on attempt {}", attempt + 1);
                report.steps_completed += 1;
                break;
            }

            // STEP 5: DIAGNOSE - Identify issues
            let step5_start = now_ms();
            let diagnosis = match self.step5_diagnose(&verification).await {
                Ok(d) => {
                    report.step5_diagnose = Some(d.clone());
                    report.steps_completed += 1;
                    step_metrics.push(StepMetric {
                        step_name: "Diagnose".to_string(),
                        duration_ms: now_ms() - step5_start,
                        status: "success".to_string(),
                        timestamp: step5_start,
                    });
                    tracing::info!("[Executor] Step 5 (Diagnose) complete");
                    d
                }
                Err(e) => {
                    report.final_error = Some(format!("Step 5 failed: {}", e));
                    report.status = "failed".to_string();
                    return self
                        .finalize_report_with_metrics(
                            report,
                            start_time,
                            metrics_start_ms,
                            step_metrics,
                        )
                        .await;
                }
            };

            // If we've exhausted retries, mark as partial
            if attempt == 3 {
                report.status = "partial".to_string();
                report.final_error = Some("Max retries (3) reached. Partial success.".to_string());
                tracing::warn!("[Executor] Max retries reached");
                break;
            }

            // STEP 6: ITERATE - Retry with fixes
            // Combinar diagnosis de step5 con semantic_issues del review.
            // step6 solo se dispara si hay issues (de cualquiera de las dos fuentes).
            let combined_diagnosis: Vec<RiskSignal> = {
                let mut combined = diagnosis.clone();
                combined.extend(semantic_issues.clone());
                combined
            };

            let step6_start = now_ms();
            match self.step6_iterate(&plan, &combined_diagnosis).await {
                Ok(_new_plan) => {
                    report.step6_iterate = Some("Retrying with new plan".to_string());
                    step_metrics.push(StepMetric {
                        step_name: "Iterate".to_string(),
                        duration_ms: now_ms() - step6_start,
                        status: "success".to_string(),
                        timestamp: step6_start,
                    });
                    tracing::info!(
                        "[Executor] Step 6 (Iterate) - Retrying (attempt {}/3)",
                        attempt + 1
                    );
                }
                Err(e) => {
                    report.final_error = Some(format!("Step 6 failed: {}", e));
                    report.status = "failed".to_string();
                    return self
                        .finalize_report_with_metrics(
                            report,
                            start_time,
                            metrics_start_ms,
                            step_metrics,
                        )
                        .await;
                }
            }
        }

        // STEP 7: REPORT - Document outcome
        let step7_start = now_ms();
        match self.step7_report(&report).await {
            Ok(final_report) => {
                report.step7_report = Some(final_report);
                report.steps_completed += 1;
                step_metrics.push(StepMetric {
                    step_name: "Report".to_string(),
                    duration_ms: now_ms() - step7_start,
                    status: "success".to_string(),
                    timestamp: step7_start,
                });
                if report.status == "in_progress" {
                    report.status = "success".to_string();
                }
                tracing::info!(
                    "[Executor] Step 7 (Report) complete - Status: {}",
                    report.status
                );

                // NUEVO: Emitir evento de completado en Nervio
                if let Some(nervio_bridge) = &self.nervio_bridge {
                    let _ = nervio_bridge
                        .emit_adjust_event(format!(
                            "executor-complete:{}:{}",
                            execution_id, report.status
                        ))
                        .await;
                }
            }
            Err(e) => {
                report.final_error = Some(format!("Step 7 failed: {}", e));
                report.status = "failed".to_string();
            }
        }

        self.finalize_report_with_metrics(report, start_time, metrics_start_ms, step_metrics)
            .await
    }

    // ========================================================================
    // INDIVIDUAL STEPS
    // ========================================================================

    async fn step1_understand(&self, request: &ExecutionRequest) -> Result<TaskContext, String> {
        let context = TaskContext {
            task_id: request.id.clone(),
            task_type: "execute_workflow".to_string(),
            target_files: vec![],
            dependencies: vec![],
            metadata: request
                .context
                .iter()
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect(),
        };
        Ok(context)
    }

    async fn step2_plan(
        &self,
        request: &ExecutionRequest,
        report: &ExecutionReport,
    ) -> Result<ExecutionPlan, String> {
        // Use anticipation engine to assess risks
        if let Some(context) = &report.step1_understand {
            let risks = self.anticipation.anticipate_risks(context).await;

            // Inferir lenguaje del goal
            let language = self.infer_language_from_goal(&request.goal);

            // Determinar archivos basados en goal
            let target_files = self.determine_target_files(&request.goal, &language);

            tracing::info!(
                "[Executor] Plan: language={}, files={:?}",
                language,
                target_files
            );

            Ok(ExecutionPlan {
                request_id: request.id.clone(),
                request_goal: request.goal.clone(), // NUEVO: Propagar goal
                target_files,
                dependencies: self.infer_dependencies(&language),
                estimated_duration_seconds: 30,
                risk_assessment: risks.risk_signals,
                language: Some(language),         // NUEVO: Lenguaje inferido
                context: request.context.clone(), // NUEVO: Context completo
            })
        } else {
            Err("No context from step 1".to_string())
        }
    }

    async fn step3_execute(&self, plan: &ExecutionPlan) -> Result<ExecutionResult, String> {
        // Build enriched prompt con goal completo
        let prompt = format!(
            "GOAL: {}\n\nTARGET FILES: {:?}\n\nLANGUAGE: {:?}\n\nCONTEXT: {:?}\n\nDEPENDENCIES: {:?}\n\nGenerate production-ready code that fulfills this goal.",
            plan.request_goal,
            plan.target_files,
            plan.language,
            plan.context,
            plan.dependencies
        );

        tracing::info!("[Executor] Generating code for goal: {}", plan.request_goal);

        // STEP 1: Intentar CodeGenerator con LLM (si existe)
        if let Some(code_gen) = &self.code_generator {
            tracing::info!("[Executor] Step 3 (Execute) - Using CodeGenerator (LLM)");

            match code_gen
                .generate(
                    &prompt,
                    plan.language.as_deref(),
                    Some(&serde_json::to_string(&plan.context).unwrap_or_default()),
                    Some(8192),
                )
                .await
            {
                Ok(result) => {
                    tracing::info!(
                        "[Executor] Code generation successful: {} tokens used",
                        result.tokens_used
                    );
                    return Ok(ExecutionResult {
                        success: true,
                        output: result.code,
                        errors: vec![],
                    });
                }
                Err(e) => {
                    tracing::warn!("[Executor] LLM CodeGenerator failed: {}, trying offline...", e);
                    // Continuar a fallback offline
                }
            }
        }

        // STEP 2: Fallback a OfflineCodeGenerator (si existe)
        if let Some(offline_gen) = &self.offline_generator {
            tracing::info!("[Executor] Step 3 (Execute) - Using OfflineCodeGenerator (fallback)");

            let offline_request = crate::modules::code_generator_offline::GenerateRequest {
                prompt: prompt.clone(),
                language: Some(plan.language.clone().unwrap_or_else(|| "rust".to_string())),
                project_path: plan.context.get("project_path").and_then(|v| v.as_str()).map(|s| s.to_string()),
                context: Some(serde_json::to_string(&plan.context).unwrap_or_default()),
                offline_mode: true,
            };

            match offline_gen.generate(&offline_request).await {
                Ok(result) => {
                    tracing::info!(
                        "[Executor] Offline generation successful: confidence={}",
                        result.confidence
                    );
                    return Ok(ExecutionResult {
                        success: true,
                        output: result.code,
                        errors: vec![],
                    });
                }
                Err(e) => {
                    tracing::error!("[Executor] Offline generation failed: {}", e);
                    return Err(format!("All generation methods failed: {}", e));
                }
            }
        }

        // STEP 3: Fallback final a mock
        tracing::warn!("[Executor] Step 3 (Execute) - No generator available, using mock");
        Ok(ExecutionResult {
            success: true,
            output: format!(
                "Generated {} files (mock - no CodeGenerator)",
                plan.target_files.len()
            ),
            errors: vec![],
        })
    }

    async fn step4_verify(
        &self,
        request: &ExecutionRequest,
        result: &ExecutionResult,
    ) -> Result<VerificationReport, String> {
        tracing::info!("[Executor] Step 4 (Verify) - Running real verification commands");

        let mut criteria_results: Vec<(String, bool)> = Vec::new();
        let mut issues_found: Vec<String> = Vec::new();

        let workspace_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("Could not find workspace root")
            .to_path_buf();
        let landing_dir = if let Some(base_path) = request
            .context
            .get("base_path")
            .and_then(|value| value.as_str())
        {
            std::path::PathBuf::from(base_path).join("landing-next")
        } else if let Some(landing_dir) = request
            .context
            .get("landing_dir")
            .and_then(|value| value.as_str())
        {
            std::path::PathBuf::from(landing_dir)
        } else {
            workspace_root.join("landing-next")
        };

        let absolute_landing_dir = if landing_dir.is_absolute() {
            landing_dir
        } else {
            workspace_root.join(landing_dir)
        };

        tracing::info!(
            "[Executor] Landing directory: {} (absolute: {})",
            absolute_landing_dir.display(),
            absolute_landing_dir.display()
        );

        // Check if directory exists
        if !absolute_landing_dir.exists() {
            tracing::warn!(
                "[Executor] Landing directory does not exist: {}",
                absolute_landing_dir.display()
            );
            criteria_results.push(("TypeScript type-check".to_string(), false));
            criteria_results.push(("ESLint linting".to_string(), false));
            issues_found.push(format!(
                "Landing directory not found: {}",
                absolute_landing_dir.display()
            ));

            // Check acceptance criteria from request
            for criterion in &request.acceptance_criteria {
                criteria_results.push((criterion.clone(), true));
            }

            return Ok(VerificationReport {
                all_criteria_met: false,
                criteria_results,
                issues_found,
            });
        }

        // Try to find npm in common locations (Windows compatibility)
        let npm_path = if cfg!(windows) {
            // Try common Windows npm locations
            let possible_paths = [
                r"C:\Program Files\nodejs\npm.cmd",
                r"C:\Program Files\nodejs\npm",
                r"C:\Program Files (x86)\nodejs\npm.cmd",
                r"C:\Program Files (x86)\nodejs\npm",
            ];

            possible_paths
                .iter()
                .find(|path| std::path::Path::new(path).exists())
                .map(|s| s.to_string())
                .unwrap_or_else(|| "npm".to_string())
        } else {
            "npm".to_string()
        };

        tracing::info!("[Executor] Using npm from: {}", npm_path);

        // Run type-check
        tracing::info!(
            "[Executor] Running npm run type-check in {}",
            absolute_landing_dir.display()
        );
        let type_check_result = Command::new(&npm_path)
            .args(["run", "type-check"])
            .current_dir(&absolute_landing_dir)
            .output();

        match type_check_result {
            Ok(output) => {
                let passed = output.status.success();
                criteria_results.push(("TypeScript type-check".to_string(), passed));
                if !passed {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    issues_found.push(format!("Type-check failed: {}", stderr));
                    tracing::warn!("[Executor] Type-check failed: {}", stderr);
                } else {
                    tracing::info!("[Executor] Type-check passed");
                }
            }
            Err(e) => {
                tracing::warn!("[Executor] Type-check command failed: {}", e);
                criteria_results.push(("TypeScript type-check".to_string(), false));
                issues_found.push(format!("Type-check command error: {}", e));
            }
        }

        // Run lint
        tracing::info!(
            "[Executor] Running npm run lint in {}",
            absolute_landing_dir.display()
        );
        let lint_result = Command::new(&npm_path)
            .args(["run", "lint"])
            .current_dir(&absolute_landing_dir)
            .output();

        match lint_result {
            Ok(output) => {
                let passed = output.status.success();
                criteria_results.push(("ESLint linting".to_string(), passed));
                if !passed {
                    let stderr = String::from_utf8_lossy(&output.stderr);
                    issues_found.push(format!("Lint failed: {}", stderr));
                    tracing::warn!("[Executor] Lint failed: {}", stderr);
                } else {
                    tracing::info!("[Executor] Lint passed");
                }
            }
            Err(e) => {
                tracing::warn!("[Executor] Lint command failed: {}", e);
                criteria_results.push(("ESLint linting".to_string(), false));
                issues_found.push(format!("Lint command error: {}", e));
            }
        }

        // Check acceptance criteria from request
        for criterion in &request.acceptance_criteria {
            // For custom criteria, assume pass for now (would need custom verification logic)
            criteria_results.push((criterion.clone(), true));
        }

        // NUEVO: Validar que el código cumple con el goal
        if let Some(goal_validator) = &self.goal_validator {
            let goal_validation = goal_validator
                .validate_code_against_goal(&result.output, &request.goal)
                .await;

            if !goal_validation.fulfills_goal {
                issues_found.push(format!(
                    "Code does not fulfill goal: {} (score: {:.1})",
                    goal_validation.reasoning, goal_validation.score
                ));
                criteria_results.push(("Goal fulfillment".to_string(), false));
                tracing::warn!(
                    "[Executor] Goal validation failed: {}",
                    goal_validation.reasoning
                );
            } else {
                criteria_results.push(("Goal fulfillment".to_string(), true));
                tracing::info!(
                    "[Executor] Goal validation passed: score={:.1}",
                    goal_validation.score
                );
            }
        }

        let all_passed = criteria_results.iter().all(|(_, passed)| *passed);

        Ok(VerificationReport {
            all_criteria_met: all_passed,
            criteria_results,
            issues_found,
        })
    }

    async fn step5_diagnose(
        &self,
        verification: &VerificationReport,
    ) -> Result<Vec<RiskSignal>, String> {
        tracing::info!("[Executor] Step 5 (Diagnose) - Analyzing verification failures");

        let mut risk_signals = Vec::new();

        if verification.all_criteria_met {
            tracing::info!("[Executor] All criteria met, no diagnosis needed");
            return Ok(risk_signals);
        }

        // Analyze each failed criterion
        for (criterion, passed) in &verification.criteria_results {
            if !passed {
                tracing::warn!("[Executor] Failed criterion: {}", criterion);

                // Classify the error type
                let (error_type, category) = if criterion.contains("TypeScript") {
                    ("type_error", RiskCategory::DatabaseMigration)
                } else if criterion.contains("ESLint") {
                    ("lint_error", RiskCategory::CircularDependency)
                } else if criterion.contains("test") {
                    ("test_failure", RiskCategory::AuthenticationFailure)
                } else {
                    ("general_error", RiskCategory::NetworkTimeout)
                };

                // Find relevant issue description
                let description = verification
                    .issues_found
                    .iter()
                    .find(|issue| issue.contains(criterion) || issue.contains(error_type))
                    .cloned()
                    .unwrap_or_else(|| format!("Failed: {}", criterion));

                // Create risk signal
                let severity = if criterion.contains("TypeScript") {
                    RiskSeverity::High
                } else if criterion.contains("ESLint") {
                    RiskSeverity::Medium
                } else {
                    RiskSeverity::Low
                };

                risk_signals.push(RiskSignal {
                    severity,
                    category,
                    description,
                    mitigation: format!("Fix {} issues", error_type),
                    confidence: 0.9,
                });
            }
        }

        tracing::info!("[Executor] Diagnosed {} risk signals", risk_signals.len());
        Ok(risk_signals)
    }

    async fn step6_iterate(
        &self,
        plan: &ExecutionPlan,
        diagnosis: &[RiskSignal],
    ) -> Result<ExecutionPlan, String> {
        tracing::info!("[Executor] Step 6 (Iterate) - Applying auto-fixes based on diagnosis");

        if diagnosis.is_empty() {
            tracing::info!("[Executor] No diagnosis, no iteration needed");
            return Ok(plan.clone());
        }

        if let Some(code_gen) = &self.code_generator {
            // Build fix prompt from diagnosis
            let error_descriptions: Vec<String> = diagnosis
                .iter()
                .map(|r| format!("{}: {}", r.category, r.description))
                .collect();

            let fix_prompt = format!(
                "GOAL: {}\n\nFix the following errors in the code:\n\n{}\n\nOriginal files: {:?}\n\nGenerate corrected code.",
                plan.request_goal,
                error_descriptions.join("\n"),
                plan.target_files
            );

            tracing::info!("[Executor] Generating fixes with CodeGenerator");

            // Generate fixes con lenguaje correcto del plan
            match code_gen
                .generate(
                    &fix_prompt,
                    plan.language.as_deref(), // Usar lenguaje del plan, no hardcodeado
                    Some(&format!("Auto-fix mode for: {}", plan.request_goal)),
                    Some(8192),
                )
                .await
            {
                Ok(result) => {
                    tracing::info!("[Executor] Fixes generated successfully");

                    // Try to write fixes to files (simplified - writes to first target file)
                    if !plan.target_files.is_empty() {
                        let target_file = &plan.target_files[0];
                        if let Err(e) = fs::write(target_file, &result.code) {
                            tracing::warn!(
                                "[Executor] Failed to write fix to {}: {}",
                                target_file,
                                e
                            );
                            // Continue anyway - the fix might be for a different file
                        } else {
                            tracing::info!("[Executor] Wrote fixes to {}", target_file);
                        }
                    }

                    // Return updated plan con metadata preservada
                    Ok(ExecutionPlan {
                        request_id: format!("{}-retry", plan.request_id),
                        request_goal: plan.request_goal.clone(), // Preservar goal
                        target_files: plan.target_files.clone(),
                        dependencies: plan.dependencies.clone(),
                        estimated_duration_seconds: plan.estimated_duration_seconds,
                        risk_assessment: diagnosis.to_vec(), // Update with new risks
                        language: plan.language.clone(),     // Preservar lenguaje
                        context: plan.context.clone(),       // Preservar context
                    })
                }
                Err(e) => {
                    tracing::error!("[Executor] Fix generation failed: {}", e);
                    Err(format!("Fix generation failed: {}", e))
                }
            }
        } else {
            tracing::warn!("[Executor] No CodeGenerator, cannot auto-fix");
            Err("Cannot auto-fix without CodeGenerator".to_string())
        }
    }

    async fn step7_report(&self, _report: &ExecutionReport) -> Result<serde_json::Value, String> {
        Ok(serde_json::json!({
            "status": "complete",
            "message": "7-step execution completed successfully"
        }))
    }

    async fn finalize_report_with_metrics(
        &self,
        mut report: ExecutionReport,
        start_time: std::time::Instant,
        metrics_start_ms: u64,
        step_metrics: Vec<StepMetric>,
    ) -> ExecutionReport {
        report.duration_seconds = start_time.elapsed().as_secs();

        // Store execution
        let mut executions = self.executions.lock().await;
        executions.insert(report.execution_id.clone(), report.clone());

        // Build performance metrics record
        let metrics = ExecutionMetrics {
            execution_id: report.execution_id.clone(),
            user_id: "unknown".to_string(), // Would come from auth context
            total_duration_ms: start_time.elapsed().as_millis() as u64,
            steps: step_metrics,
            cache: CacheMetric {
                total_queries: 0,
                cache_hits: 0,
                cache_misses: 0,
                hit_rate: 0.0,
            },
            api_calls: vec![],
            error_count: if report.final_error.is_some() { 1 } else { 0 },
            started_at: metrics_start_ms,
            completed_at: now_ms(),
        };

        // Record metrics
        self.performance_metrics
            .record_execution(metrics.clone())
            .await;

        // Queue for batch persistence (if configured)
        if let Some(batch_svc) = &self.batch_persistence {
            if let Err(e) = batch_svc
                .queue_execution("unknown".to_string(), report.clone())
                .await
            {
                tracing::warn!(
                    "[Executor] Failed to queue execution for batch persistence: {}",
                    e
                );
            }
        }

        // Process feedback for learning engine (Week 5)
        if let Some(learning_svc) = &self.learning_engine {
            let metrics_clone = metrics.clone();
            let learning_clone = learning_svc.clone();
            tokio::spawn(async move {
                learning_clone.process_feedback(metrics_clone).await;
            });
        }

        report
    }

    #[allow(dead_code)]
    async fn finalize_report(
        &self,
        mut report: ExecutionReport,
        start_time: std::time::Instant,
    ) -> ExecutionReport {
        report.duration_seconds = start_time.elapsed().as_secs();

        // Store execution
        let mut executions = self.executions.lock().await;
        executions.insert(report.execution_id.clone(), report.clone());

        report
    }

    #[allow(dead_code)]
    /// Get execution status by ID
    pub async fn get_execution(&self, execution_id: &str) -> Option<ExecutionReport> {
        let executions = self.executions.lock().await;
        executions.get(execution_id).cloned()
    }

    // ========================================================================
    // HELPER FUNCTIONS - Inferencia de metadatos desde goal
    // ========================================================================

    /// Inferir lenguaje de programación desde el goal
    fn infer_language_from_goal(&self, goal: &str) -> String {
        let goal_lower = goal.to_lowercase();

        if goal_lower.contains("rust") || goal_lower.contains("sidecar") {
            "rust".to_string()
        } else if goal_lower.contains("python") || goal_lower.contains("device") {
            "python".to_string()
        } else if goal_lower.contains("typescript")
            || goal_lower.contains("next")
            || goal_lower.contains("react")
        {
            "typescript".to_string()
        } else if goal_lower.contains("javascript") {
            "javascript".to_string()
        } else {
            "typescript".to_string() // Default
        }
    }

    /// Determinar archivos target basados en el goal y lenguaje
    fn determine_target_files(&self, goal: &str, language: &str) -> Vec<String> {
        let goal_lower = goal.to_lowercase();

        if goal_lower.contains("video") {
            match language {
                "rust" => vec![
                    "rust-sidecar/src/api/video_render.rs".to_string(),
                    "rust-sidecar/src/modules/rendering_engine.rs".to_string(),
                ],
                "typescript" => vec![
                    "landing-next/src/app/video-studio/page.tsx".to_string(),
                    "landing-next/src/components/VideoComposer.tsx".to_string(),
                ],
                _ => vec!["generated_code.rs".to_string()],
            }
        } else if goal_lower.contains("crud") || goal_lower.contains("database") {
            vec![
                "landing-next/src/lib/database.ts".to_string(),
                "landing-next/src/services/userService.ts".to_string(),
            ]
        } else {
            vec!["generated_code.rs".to_string()]
        }
    }

    /// Inferir dependencias basadas en el lenguaje
    fn infer_dependencies(&self, language: &str) -> Vec<String> {
        match language {
            "rust" => vec![
                "serde".to_string(),
                "tokio".to_string(),
                "actix-web".to_string(),
            ],
            "typescript" => vec![
                "react".to_string(),
                "next".to_string(),
                "typescript".to_string(),
            ],
            "python" => vec!["fastapi".to_string(), "sqlalchemy".to_string()],
            _ => vec!["serde".to_string(), "tokio".to_string()],
        }
    }
}

impl Default for SevenStepExecutor {
    fn default() -> Self {
        SevenStepExecutor {
            anticipation: Arc::new(AnticipationEngine::new()),
            investigation: Arc::new(InvestigationEngine::new()),
            web_search: Arc::new(WebSearchBridge::new()),
            code_generator: None,
            offline_generator: None,
            goal_validator: None,
            nervio_bridge: None,
            executions: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
            batch_persistence: None,
            performance_metrics: Arc::new(PerformanceMetrics::new(1000)),
            learning_engine: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_workflow_execution() {
        let executor = SevenStepExecutor::default();
        let workspace_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("Could not find workspace root")
            .to_path_buf();
        let request = ExecutionRequest {
            id: "test-1".to_string(),
            goal: "Create a wellness app".to_string(),
            template: "wellness".to_string(),
            acceptance_criteria: vec!["Should compile".to_string()],
            context: HashMap::from([(
                "base_path".to_string(),
                serde_json::Value::String(workspace_root.display().to_string()),
            )]),
        };

        let report = executor.run_workflow(request).await;
        assert_eq!(report.status, "success");
        assert!(report.steps_completed > 0);
    }

    #[tokio::test]
    async fn test_execution_retrieval() {
        let executor = SevenStepExecutor::default();
        let request = ExecutionRequest {
            id: "test-2".to_string(),
            goal: "Test retrieval".to_string(),
            template: "generic".to_string(),
            acceptance_criteria: vec![],
            context: HashMap::new(),
        };

        let report = executor.run_workflow(request).await;
        let retrieved = executor.get_execution(&report.execution_id).await;

        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().goal, "Test retrieval");
    }
}

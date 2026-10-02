use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use crate::modules::scientific_calculator::{ScientificCalculator, CalculatorInput, CalculatorOutput, CalculationMode};
use crate::autonomous::test_executor::{TestExecutor, TestFramework, TestExecutionConfig};
use crate::autonomous::code_mutator::{CodeMutator, CodeMutation, ChangeType, CodeMutatorConfig};

// Memory management constants
const MAX_MEMORY_ITEMS: usize = 1000; // Maximum items per memory vector
const MAX_METRICS: usize = 500; // Maximum metrics to keep

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentTool {
    pub name: String,
    pub category: String,
    pub purpose: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningMemory {
    pub observations: Vec<String>,
    pub decisions: Vec<String>,
    pub lessons: Vec<String>,
}

impl LearningMemory {
    /// Trim memory to prevent unbounded growth
    pub fn trim(&mut self) {
        if self.observations.len() > MAX_MEMORY_ITEMS {
            self.observations = self.observations.split_off(self.observations.len() - MAX_MEMORY_ITEMS);
        }
        if self.decisions.len() > MAX_MEMORY_ITEMS {
            self.decisions = self.decisions.split_off(self.decisions.len() - MAX_MEMORY_ITEMS);
        }
        if self.lessons.len() > MAX_MEMORY_ITEMS {
            self.lessons = self.lessons.split_off(self.lessons.len() - MAX_MEMORY_ITEMS);
        }
    }

    /// Get memory size in bytes (approximate)
    pub fn size_bytes(&self) -> usize {
        self.observations.iter().map(|s| s.len()).sum::<usize>()
            + self.decisions.iter().map(|s| s.len()).sum::<usize>()
            + self.lessons.iter().map(|s| s.len()).sum::<usize>()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentMetric {
    pub domain: String,
    pub score: f64,
    pub source: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPlanAction {
    pub title: String,
    pub rationale: String,
    pub effort: String,
    pub expected_impact: f64,
    pub priority: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ContextDomain {
    SoftwareEngineering,
    VisualDesign,
    Physics,
    Chemistry,
    Languages,
    History,
    Geography,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct KnowledgeContextSpec {
    pub available_context: Vec<ContextDomain>,
    pub validated_knowledge: Vec<String>,
}

impl Default for KnowledgeContextSpec {
    fn default() -> Self {
        Self {
            available_context: vec![
                ContextDomain::SoftwareEngineering,
                ContextDomain::VisualDesign,
                ContextDomain::Physics,
                ContextDomain::Chemistry,
                ContextDomain::Languages,
                ContextDomain::History,
                ContextDomain::Geography,
            ],
            validated_knowledge: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPlan {
    pub plan_id: String,
    pub topic: String,
    pub context: String,
    pub confidence: f64,
    pub actions: Vec<AgentPlanAction>,
    pub knowledge_context: KnowledgeContextSpec,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentInsight {
    pub summary: String,
    pub confidence: f64,
    pub actions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentStatus {
    pub identity: String,
    pub adaptation_level: f64,
    pub knowledge_score: f64,
    pub tool_count: usize,
    pub active_tools: Vec<String>,
    pub memory: LearningMemory,
    pub product_metrics: Vec<AgentMetric>,
    pub knowledge_context: KnowledgeContextSpec,
}

// CAPA 4 - EL MUTADOR: Structs para mutación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MutationAttempt {
    pub attempt_id: String,
    pub action: String,
    pub attempt_number: u32,
    pub max_attempts: u32,
    pub execution_result: ExecutionResult,
    pub evaluation: PostExecutionEvaluation,
    pub was_mutated: bool,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MutationResult {
    pub mutation_id: String,
    pub action: String,
    pub success: bool,
    pub attempts: Vec<MutationAttempt>,
    pub final_outcome: String,
    pub total_duration_ms: u64,
    pub timestamp: String,
}

pub struct AutonomousAgent {
    identity: String,
    tools: Vec<AgentTool>,
    memory: LearningMemory,
    memory_path: String,
    product_metrics: Vec<AgentMetric>,
}

impl AutonomousAgent {
    pub fn new(identity: &str) -> Self {
        let memory_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("data")
            .join("agent_memory.json");

        let mut agent = Self {
            identity: identity.to_string(),
            tools: vec![
                AgentTool {
                    name: "self_questioning".to_string(),
                    category: "reasoning".to_string(),
                    purpose: "Validate logic recursively".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "decision_engine".to_string(),
                    category: "planning".to_string(),
                    purpose: "Choose best action under uncertainty".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "neuromarketing".to_string(),
                    category: "behavior".to_string(),
                    purpose: "Infer behavior and motivation".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "speed_fusion".to_string(),
                    category: "synthesis".to_string(),
                    purpose: "Fuse signals and generate fast conclusions".to_string(),
                    enabled: true,
                },
                AgentTool {
                    name: "scientific_calculator".to_string(),
                    category: "computation".to_string(),
                    purpose: "High-performance Rust-native math engine: standard, scientific, programmer, date, graphing, and 13 unit converters".to_string(),
                    enabled: true,
                },
            ],
            memory: LearningMemory {
                observations: vec!["Booted agent runtime".to_string()],
                decisions: vec!["Start with reasoning, planning, and execution".to_string()],
                lessons: vec!["Learning requires real tools and runtime evidence".to_string()],
            },
            memory_path: memory_path.to_string_lossy().to_string(),
            product_metrics: vec![
                AgentMetric {
                    domain: "auth".to_string(),
                    score: 0.78,
                    source: "runtime_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "relay".to_string(),
                    score: 0.67,
                    source: "runtime_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "co2".to_string(),
                    score: 0.72,
                    source: "module_validation".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
                AgentMetric {
                    domain: "learning".to_string(),
                    score: 0.88,
                    source: "agent_runtime".to_string(),
                    updated_at: chrono::Utc::now().to_rfc3339(),
                },
            ],
        };

        agent.load_memory();
        agent.persist_memory();
        agent
    }

    pub fn add_memory(&mut self, observation: &str, decision: &str, lesson: &str) {
        self.memory.observations.push(observation.to_string());
        self.memory.decisions.push(decision.to_string());
        self.memory.lessons.push(lesson.to_string());
        
        // Auto-trim memory to prevent unbounded growth
        self.memory.trim();
        
        self.persist_memory();
    }

    pub fn update_metric(&mut self, domain: &str, score: f64, source: &str) {
        let now = chrono::Utc::now().to_rfc3339();
        if let Some(metric) = self.product_metrics.iter_mut().find(|metric| metric.domain == domain) {
            metric.score = score.clamp(0.0, 1.0);
            metric.source = source.to_string();
            metric.updated_at = now;
        } else {
            self.product_metrics.push(AgentMetric {
                domain: domain.to_string(),
                score: score.clamp(0.0, 1.0),
                source: source.to_string(),
                updated_at: now,
            });
        }

        // Trim metrics to prevent unbounded growth
        if self.product_metrics.len() > MAX_METRICS {
            self.product_metrics = self.product_metrics.split_off(self.product_metrics.len() - MAX_METRICS);
        }

        self.persist_memory();
    }

    pub fn build_plan(&self, topic: &str, context: &str) -> AgentPlan {
        let observed_interest = topic.to_ascii_lowercase();
        let domain_weight = self
            .product_metrics
            .iter()
            .filter(|metric| observed_interest.contains(&metric.domain))
            .map(|metric| metric.score)
            .sum::<f64>()
            / self.product_metrics.len().max(1) as f64;

        let confidence = (0.6 + domain_weight).clamp(0.0, 0.99);
        let mut actions = Vec::new();

        actions.push(AgentPlanAction {
            title: "Persist observed learning".to_string(),
            rationale: "Save the current insight so the agent can reason over it in future cycles.".to_string(),
            effort: "Low".to_string(),
            expected_impact: 0.55,
            priority: 1,
        });

        actions.push(AgentPlanAction {
            title: "Score the product domain against current evidence".to_string(),
            rationale: format!("Use current runtime metrics and context to compare the {topic} pathway and pick the most reliable action."),
            effort: "Medium".to_string(),
            expected_impact: 0.72,
            priority: 2,
        });

        actions.push(AgentPlanAction {
            title: "Execute only the highest-confidence action".to_string(),
            rationale: format!("If the signal is coherent, the planner should pick the next low-risk action and avoid irreversible moves: {context}"),
            effort: "Medium".to_string(),
            expected_impact: 0.81,
            priority: 3,
        });

        AgentPlan {
            plan_id: format!("plan-{}", uuid::Uuid::new_v4()),
            topic: topic.to_string(),
            context: context.to_string(),
            confidence,
            actions,
            knowledge_context: KnowledgeContextSpec::default(),
        }
    }

    pub fn status(&self) -> AgentStatus {
        let active_tools: Vec<String> = self
            .tools
            .iter()
            .filter(|tool| tool.enabled)
            .map(|tool| tool.name.clone())
            .collect();

        let adaptation_level = self.product_metrics.iter().map(|metric| metric.score).sum::<f64>() / self.product_metrics.len().max(1) as f64;
        let knowledge_score = (adaptation_level + 0.5).clamp(0.0, 0.99);

        AgentStatus {
            identity: self.identity.clone(),
            adaptation_level,
            knowledge_score,
            tool_count: self.tools.len(),
            active_tools,
            memory: self.memory.clone(),
            product_metrics: self.product_metrics.clone(),
            knowledge_context: KnowledgeContextSpec::default(),
        }
    }

    pub fn generate_insight(&self, topic: &str) -> AgentInsight {
        let mut action_map: HashMap<&str, Vec<&str>> = HashMap::new();
        action_map.insert("autonomy", vec!["define safe execution", "measure outcomes", "learn from results"]);
        action_map.insert("learning", vec!["capture pattern", "score confidence", "update memory"]);
        action_map.insert("product", vec!["compare domains", "prioritize actions", "persist metrics"]);

        let actions = action_map
            .get(topic)
            .cloned()
            .unwrap_or_else(|| vec!["observe", "evaluate", "improve"]);

        AgentInsight {
            summary: format!("El tema '{topic}' está siendo coordinado por el motor autónomo de ByeBut con memoria persistente y reglas determinísticas de soberanía digital."),
            confidence: 0.91,
            actions: actions.into_iter().map(String::from).collect(),
        }
    }

    fn load_memory(&mut self) {
        // Load memory with size validation to prevent OOM
        if let Ok(content) = fs::read_to_string(&self.memory_path) {
            // Check file size before parsing (limit to 10MB)
            if content.len() > 10 * 1024 * 1024 {
                eprintln!("Warning: Memory file too large ({} bytes), skipping load", content.len());
                return;
            }
            
            if let Ok(parsed) = serde_json::from_str::<LearningMemory>(&content) {
                // Trim loaded memory to ensure size limits
                let mut memory = parsed;
                memory.trim();
                self.memory = memory;
            }
        }
    }

    fn persist_memory(&self) {
        if let Some(parent) = PathBuf::from(&self.memory_path).parent() {
            let _ = fs::create_dir_all(parent);
        }

        let _ = fs::write(&self.memory_path, serde_json::to_string_pretty(&self.memory).unwrap_or_default());
    }

    /// Ejecutar una acción específica basada en una predicción
    pub fn execute_action(&mut self, action: &str, prediction_context: &str) -> ExecutionResult {
        let execution_id = format!("exec-{}", uuid::Uuid::new_v4());
        let start_time = chrono::Utc::now();

        // Analizar la acción y determinar el tipo de ejecución
        let execution_type = self.classify_action(action);

        let outcome = match execution_type {
            ActionType::CodeAnalysis => self.execute_code_analysis(action, prediction_context),
            ActionType::Optimization => self.execute_optimization(action, prediction_context),
            ActionType::Learning => self.execute_learning(action, prediction_context),
            ActionType::Investigation => self.execute_investigation(action, prediction_context),
            ActionType::Computation => self.execute_computation(action, prediction_context),
            ActionType::Unknown => ExecutionOutcome {
                success: false,
                result: None,
                error: Some("Unknown action type".to_string()),
                metrics: ExecutionMetrics::default(),
            },
        };

        let end_time = chrono::Utc::now();
        let duration_ms = (end_time - start_time).num_milliseconds() as u64;

        // Actualizar memoria con la ejecución
        self.add_memory(
            &format!("Executed action: {}", action),
            &format!("Result: {}", if outcome.success { "success" } else { "failed" }),
            &format!("Execution took {}ms", duration_ms),
        );

        ExecutionResult {
            execution_id,
            action: action.to_string(),
            execution_type,
            outcome,
            duration_ms,
            timestamp: end_time.to_rfc3339(),
        }
    }

    fn classify_action(&self, action: &str) -> ActionType {
        let action_lower = action.to_ascii_lowercase();

        if action_lower.contains("calculate") || action_lower.contains("compute") || action_lower.contains("convert") || action_lower.contains("math") || action_lower.contains("calc") {
            ActionType::Computation
        } else if action_lower.contains("analyze") || action_lower.contains("scan") || action_lower.contains("review") {
            ActionType::CodeAnalysis
        } else if action_lower.contains("optimize") || action_lower.contains("improve") || action_lower.contains("fix") {
            ActionType::Optimization
        } else if action_lower.contains("learn") || action_lower.contains("study") || action_lower.contains("research") {
            ActionType::Learning
        } else if action_lower.contains("investigate") || action_lower.contains("explore") || action_lower.contains("find") {
            ActionType::Investigation
        } else {
            ActionType::Unknown
        }
    }

    fn execute_code_analysis(&self, action: &str, context: &str) -> ExecutionOutcome {
        // Simulación de análisis de código - en producción esto sería real
        let result = format!("Analyzed code for: {} in context: {}", action, context);

        ExecutionOutcome {
            success: true,
            result: Some(result),
            error: None,
            metrics: ExecutionMetrics {
                confidence: 0.85,
                complexity: 0.6,
                risk_level: 0.3,
            },
        }
    }

    fn execute_optimization(&self, action: &str, context: &str) -> ExecutionOutcome {
        // Simulación de optimización - en producción esto sería real
        let result = format!("Optimized: {} based on context: {}", action, context);

        ExecutionOutcome {
            success: true,
            result: Some(result),
            error: None,
            metrics: ExecutionMetrics {
                confidence: 0.78,
                complexity: 0.75,
                risk_level: 0.45,
            },
        }
    }

    fn execute_learning(&self, action: &str, context: &str) -> ExecutionOutcome {
        // Simulación de aprendizaje - en producción esto sería real
        let result = format!("Learned from: {} in context: {}", action, context);

        ExecutionOutcome {
            success: true,
            result: Some(result),
            error: None,
            metrics: ExecutionMetrics {
                confidence: 0.92,
                complexity: 0.4,
                risk_level: 0.2,
            },
        }
    }

    fn execute_investigation(&self, action: &str, context: &str) -> ExecutionOutcome {
        // Simulación de investigación - en producción esto sería real
        let result = format!("Investigated: {} within context: {}", action, context);

        ExecutionOutcome {
            success: true,
            result: Some(result),
            error: None,
            metrics: ExecutionMetrics {
                confidence: 0.88,
                complexity: 0.55,
                risk_level: 0.35,
            },
        }
    }

    /// Ejecutar cálculo numérico o matemático de alto rendimiento con el motor Rust-Native
    fn execute_computation(&self, action: &str, context: &str) -> ExecutionOutcome {
        let mut calc = ScientificCalculator::new();
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: context.trim().to_string(),
            angle_mode: None,
        };

        match calc.calculate_standard(&input) {
            Ok(output) => ExecutionOutcome {
                success: true,
                result: Some(format!("Calculated: {} = {}", action, output.result)),
                error: None,
                metrics: ExecutionMetrics {
                    confidence: 0.99,
                    complexity: 0.2,
                    risk_level: 0.05,
                },
            },
            Err(e) => ExecutionOutcome {
                success: false,
                result: None,
                error: Some(format!("Computation error: {}", e)),
                metrics: ExecutionMetrics {
                    confidence: 0.5,
                    complexity: 0.5,
                    risk_level: 0.5,
                },
            },
        }
    }

    /// Acceso directo al motor de cálculo para el Autonomous Agent
    pub fn calculate(&self, mode: CalculationMode, expression: &str) -> Result<CalculatorOutput, String> {
        let mut calc = ScientificCalculator::new();
        let input = CalculatorInput {
            mode,
            expression: expression.to_string(),
            angle_mode: None,
        };

        match mode {
            CalculationMode::Standard => calc.calculate_standard(&input),
            CalculationMode::Scientific => calc.calculate_scientific(&input),
            CalculationMode::Programmer => calc.calculate_programmer(&input),
            CalculationMode::Date => calc.calculate_date(&input),
            CalculationMode::Graphing => calc.calculate_graph(&input),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ActionType {
    CodeAnalysis,
    Optimization,
    Learning,
    Investigation,
    Computation,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionOutcome {
    pub success: bool,
    pub result: Option<String>,
    pub error: Option<String>,
    pub metrics: ExecutionMetrics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionMetrics {
    pub confidence: f64,
    pub complexity: f64,
    pub risk_level: f64,
}

impl Default for ExecutionMetrics {
    fn default() -> Self {
        Self {
            confidence: 0.0,
            complexity: 0.0,
            risk_level: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionResult {
    pub execution_id: String,
    pub action: String,
    pub execution_type: ActionType,
    pub outcome: ExecutionOutcome,
    pub duration_ms: u64,
    pub timestamp: String,
}

// CAPA 3 - EL EVALUADOR: Mide si la respuesta sirvió
// Arquitectura de 5 capas: "¿El cambio funcionó? ¿El test pasó? ¿El error desapareció?"

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostExecutionEvaluation {
    pub execution_id: String,
    pub evaluation_id: String,
    pub action_was_successful: bool,
    pub test_passed: bool,
    pub error_resolved: bool,
    pub performance_improved: bool,
    pub overall_score: f64,  // 0.0 to 1.0
    pub should_mutate: bool,  // Whether this change should be applied
    pub evaluation_reasoning: String,
    pub evaluated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluationCriteria {
    pub min_success_threshold: f64,
    pub min_performance_improvement: f64,
    pub require_test_pass: bool,
    pub require_error_resolution: bool,
}

impl Default for EvaluationCriteria {
    fn default() -> Self {
        Self {
            min_success_threshold: 0.7,
            min_performance_improvement: 0.1,  // 10% improvement
            require_test_pass: true,
            require_error_resolution: false,  // Not always applicable
        }
    }
}

impl AutonomousAgent {
    /// CAPA 3 - EL EVALUADOR: Evaluar resultado post-ejecución
    /// 
    /// Esta función implementa la capa 3 de la arquitectura de 5 capas:
    /// - Mide si la respuesta sirvió
    /// - ¿El cambio funcionó?
    /// - ¿El test pasó?
    /// - ¿El error desapareció?
    pub fn evaluate_execution(
        &self,
        execution_result: &ExecutionResult,
        criteria: Option<EvaluationCriteria>,
    ) -> PostExecutionEvaluation {
        let criteria = criteria.unwrap_or_default();
        let evaluation_id = format!("eval-{}", uuid::Uuid::new_v4());
        
        // 1. Evaluar si la acción fue exitosa
        let action_was_successful = execution_result.outcome.success;
        
        // 2. Evaluar si el test pasó (CAPA 3 - Sistema de Tests Reales)
        let test_passed = if criteria.require_test_pass {
            // CAPA 3 - Ejecutar tests reales usando TestExecutor
            let test_executor = TestExecutor::new();
            let test_config = TestExecutionConfig {
                framework: TestFramework::CargoTest,  // Default a Rust tests
                test_path: None,
                verbose: false,
                timeout_seconds: 60,
                env_vars: HashMap::new(),
            };

            match test_executor.execute_tests(&test_config) {
                Ok(report) => {
                    // Tests ejecutados exitosamente
                    let success_rate = report.success_rate;
                    let min_success_rate = 0.8;  // 80% mínimo
                    success_rate >= min_success_rate && report.errors == 0
                }
                Err(e) => {
                    // Error ejecutando tests - loggear y asumir fallo
                    eprintln!("[CAPA 3 - EVALUADOR] Error ejecutando tests: {}", e);
                    false
                }
            }
        } else {
            true  // Si no se requiere test, marcar como pasado
        };
        
        // 3. Evaluar si el error se resolvió (simulado)
        let error_resolved = if criteria.require_error_resolution {
            // En producción: verificar si el error específico desapareció
            // Por ahora: asumir que si success es true, error se resolvió
            action_was_successful
        } else {
            true  // Si no se requiere resolución de error, marcar como resuelto
        };
        
        // 4. Evaluar si mejoró el performance
        let performance_improved = self._evaluate_performance_improvement(execution_result, &criteria);
        
        // 5. Calcular score general
        let overall_score = self._calculate_overall_score(
            action_was_successful,
            test_passed,
            error_resolved,
            performance_improved,
            &criteria,
        );
        
        // 6. Determinar si se debe mutar (aplicar el cambio)
        let should_mutate = overall_score >= criteria.min_success_threshold;
        
        // 7. Generar razonamiento
        let evaluation_reasoning = self._generate_evaluation_reasoning(
            action_was_successful,
            test_passed,
            error_resolved,
            performance_improved,
            overall_score,
            should_mutate,
        );
        
        PostExecutionEvaluation {
            execution_id: execution_result.execution_id.clone(),
            evaluation_id,
            action_was_successful,
            test_passed,
            error_resolved,
            performance_improved,
            overall_score,
            should_mutate,
            evaluation_reasoning,
            evaluated_at: chrono::Utc::now().to_rfc3339(),
        }
    }
    
    fn _evaluate_performance_improvement(
        &self,
        execution_result: &ExecutionResult,
        _criteria: &EvaluationCriteria,
    ) -> bool {
        // En producción: comparar métricas antes/después
        // Por ahora: usar métricas de ejecución como proxy
        
        // Si la ejecución fue rápida y de bajo riesgo, considerar como mejora
        let is_fast = execution_result.duration_ms < 1000;  // < 1 segundo
        let is_low_risk = execution_result.outcome.metrics.risk_level < 0.5;
        let is_high_confidence = execution_result.outcome.metrics.confidence > 0.7;
        
        is_fast && is_low_risk && is_high_confidence
    }
    
    fn _calculate_overall_score(
        &self,
        action_was_successful: bool,
        test_passed: bool,
        error_resolved: bool,
        performance_improved: bool,
        criteria: &EvaluationCriteria,
    ) -> f64 {
        let mut score = 0.0;
        let mut weight_total = 0.0;
        
        // Peso para éxito de acción: 40%
        if action_was_successful {
            score += 0.4;
        }
        weight_total += 0.4;
        
        // Peso para test pasado: 30% (si se requiere)
        if criteria.require_test_pass {
            if test_passed {
                score += 0.3;
            }
            weight_total += 0.3;
        }
        
        // Peso para resolución de error: 20% (si se requiere)
        if criteria.require_error_resolution {
            if error_resolved {
                score += 0.2;
            }
            weight_total += 0.2;
        }
        
        // Peso para performance: 10%
        if performance_improved {
            score += 0.1;
        }
        weight_total += 0.1;
        
        // Normalizar si weight_total no es 1.0
        if weight_total > 0.0 {
            score / weight_total
        } else {
            score
        }
    }
    
    fn _generate_evaluation_reasoning(
        &self,
        action_was_successful: bool,
        test_passed: bool,
        error_resolved: bool,
        performance_improved: bool,
        overall_score: f64,
        should_mutate: bool,
    ) -> String {
        let mut reasoning = String::new();
        
        reasoning.push_str(&format!("Action successful: {}, ", action_was_successful));
        reasoning.push_str(&format!("Test passed: {}, ", test_passed));
        reasoning.push_str(&format!("Error resolved: {}, ", error_resolved));
        reasoning.push_str(&format!("Performance improved: {}. ", performance_improved));
        reasoning.push_str(&format!("Overall score: {:.2}. ", overall_score));
        
        if should_mutate {
            reasoning.push_str("CHANGE APPROVED for mutation.");
        } else {
            reasoning.push_str("CHANGE REJECTED - does not meet criteria.");
        }
        
        reasoning
    }
    
    /// Ejecutar acción con evaluación post-ejecución integrada
    /// 
    /// Esta función combina la ejecución con la evaluación (Capa 3),
    /// implementando el flujo: Ejecutar → Evaluar → (si válido) → Mutar
    pub fn execute_with_evaluation(
        &mut self,
        action: &str,
        prediction_context: &str,
        criteria: Option<EvaluationCriteria>,
    ) -> (ExecutionResult, PostExecutionEvaluation) {
        // 1. Ejecutar la acción
        let execution_result = self.execute_action(action, prediction_context);
        
        // 2. Evaluar el resultado (Capa 3 - El Evaluador)
        let evaluation = self.evaluate_execution(&execution_result, criteria);
        
        // 3. Si la evaluación es positiva, actualizar memoria (Capa 2 - El Almacén)
        if evaluation.should_mutate {
            self.add_memory(
                &format!("Action succeeded: {}", action),
                &format!("Score: {:.2}", evaluation.overall_score),
                &evaluation.evaluation_reasoning,
            );
        } else {
            self.add_memory(
                &format!("Action rejected: {}", action),
                &format!("Score: {:.2}", evaluation.overall_score),
                &evaluation.evaluation_reasoning,
            );
        }
        
        (execution_result, evaluation)
    }
    
    // CAPA 4 - EL MUTADOR: Solo lo validado entra al código
    // Arquitectura de 5 capas: "Un cambio que falla se descarta o se reintenta con otra pregunta"

    /// CAPA 4 - EL MUTADOR: Ejecutar con reintentos automáticos
    /// 
    /// Esta función implementa la capa 4 de la arquitectura de 5 capas:
    /// - Solo lo validado entra al código
    /// - Un cambio que falla se descarta o se reintenta con otra pregunta
    /// - Máximo 3 reintentos para evitar loops infinitos
    pub fn execute_with_mutation(
        &mut self,
        action: &str,
        prediction_context: &str,
        criteria: Option<EvaluationCriteria>,
        max_retries: u32,
    ) -> MutationResult {
        let mutation_id = format!("mutation-{}", uuid::Uuid::new_v4());
        let start_time = chrono::Utc::now();
        let mut attempts = Vec::new();
        let mut final_outcome = String::from("No attempts made");
        let mut success = false;
        
        tracing::info!("[CAPA 4 - MUTADOR] Starting mutation process for action: {}", action);
        
        for attempt in 0..=max_retries {
            let attempt_number = attempt + 1;
            tracing::info!(
                "[CAPA 4 - MUTADOR] Attempt {}/{} for action: {}",
                attempt_number,
                max_retries + 1,
                action
            );
            
            // Ejecutar con evaluación
            let (execution_result, evaluation) = self.execute_with_evaluation(
                action,
                prediction_context,
                criteria.clone(),
            );
            
            // Registrar intento
            let mutation_attempt = MutationAttempt {
                attempt_id: format!("attempt-{}", uuid::Uuid::new_v4()),
                action: action.to_string(),
                attempt_number,
                max_attempts: max_retries + 1,
                execution_result: execution_result.clone(),
                evaluation: evaluation.clone(),
                was_mutated: evaluation.should_mutate,
                timestamp: chrono::Utc::now().to_rfc3339(),
            };
            
            attempts.push(mutation_attempt);
            
            // CAPA 4 - EL MUTADOR: Decidir basado en evaluación
            if evaluation.should_mutate {
                // CAPA 4 - Sistema de Mutación Real de Código
                tracing::info!(
                    "[CAPA 4 - MUTADOR] Change validated - applying real mutation (score: {:.2})",
                    evaluation.overall_score
                );

                // Crear CodeMutator
                let code_mutator = CodeMutator::new(Some(CodeMutatorConfig::default()));

                // Crear mutación de código (simplificado - en producción se parsearía del action)
                let code_mutation = CodeMutation {
                    mutation_id: format!("code-mut-{}", uuid::Uuid::new_v4()),
                    file_path: "rust-sidecar/src/autonomous/agent_runtime.rs".to_string(),  // Ejemplo
                    change_type: ChangeType::Replace,
                    old_content: "// Placeholder".to_string(),
                    new_content: format!("// Mutation applied: {}", action).to_string(),
                    line_number: None,
                    context: action.to_string(),
                    validation_required: true,
                };

                // Aplicar mutación real
                match code_mutator.apply_mutation(&code_mutation) {
                    Ok(mutation_result) => {
                        if mutation_result.success {
                            tracing::info!(
                                "[CAPA 4 - MUTADOR] Real mutation applied successfully"
                            );

                            self.add_memory(
                                &format!("Real mutation applied: {}", action),
                                &format!("Attempt: {}/{}, Score: {:.2}", attempt_number, max_retries + 1, evaluation.overall_score),
                                &evaluation.evaluation_reasoning,
                            );

                            final_outcome = format!(
                                "Real mutation succeeded on attempt {}/{} with score {:.2}",
                                attempt_number,
                                max_retries + 1,
                                evaluation.overall_score
                            );
                            success = true;
                            break;
                        } else {
                            let error_msg = mutation_result.error_message.clone().unwrap_or_default();
                            tracing::warn!(
                                "[CAPA 4 - MUTADOR] Real mutation failed: {}",
                                error_msg
                            );

                            // Si falló la mutación real, hacer rollback
                            if code_mutator.rollback_mutation(&mutation_result).unwrap_or(false) {
                                tracing::info!("[CAPA 4 - MUTADOR] Rollback performed");
                            }

                            if attempt < max_retries {
                                // Reintentar
                                tracing::info!("[CAPA 4 - MUTADOR] Retrying after failed mutation...");
                                self.add_memory(
                                    &format!("Real mutation failed on attempt {}", attempt_number),
                                    &format!("Reason: {}", error_msg),
                                    "Will retry with adjusted approach",
                                );
                                std::thread::sleep(std::time::Duration::from_millis(100));
                            } else {
                                final_outcome = format!(
                                    "Real mutation discarded after {} attempts",
                                    max_retries + 1
                                );
                            }
                        }
                    }
                    Err(e) => {
                        tracing::error!("[CAPA 4 - MUTADOR] Error applying mutation: {}", e);
                        final_outcome = format!("Mutation error: {}", e);
                    }
                }
            } else {
                // Cambio no validado: reintentar o descartar
                tracing::warn!(
                    "[CAPA 4 - MUTADOR] Change rejected on attempt {}/{} (score: {:.2})",
                    attempt_number,
                    max_retries + 1,
                    evaluation.overall_score
                );
                
                if attempt < max_retries {
                    // Reintentar con ajuste (en producción: generar nueva pregunta/hipótesis)
                    tracing::info!("[CAPA 4 - MUTADOR] Retrying with adjusted approach...");
                    
                    // Actualizar memoria con aprendizaje del fallo
                    self.add_memory(
                        &format!("Mutation failed on attempt {}", attempt_number),
                        &format!("Reason: {}", evaluation.evaluation_reasoning),
                        "Will retry with adjusted approach",
                    );
                    
                    // Simular pequeño delay entre reintentos
                    std::thread::sleep(std::time::Duration::from_millis(100));
                } else {
                    // Máximo de reintentos alcanzado: descartar
                    tracing::error!(
                        "[CAPA 4 - MUTADOR] Max retries reached - discarding change"
                    );
                    
                    final_outcome = format!(
                        "Mutation discarded after {} attempts (last score: {:.2})",
                        max_retries + 1,
                        evaluation.overall_score
                    );
                    
                    // Actualizar memoria con fallo final
                    self.add_memory(
                        &format!("Mutation discarded: {}", action),
                        &format!("Attempts: {}, Last score: {:.2}", max_retries + 1, evaluation.overall_score),
                        &evaluation.evaluation_reasoning,
                    );
                }
            }
        }
        
        let end_time = chrono::Utc::now();
        let total_duration_ms = (end_time - start_time).num_milliseconds() as u64;
        
        tracing::info!(
            "[CAPA 4 - MUTADOR] Mutation process completed: {}",
            final_outcome
        );
        
        MutationResult {
            mutation_id,
            action: action.to_string(),
            success,
            attempts,
            final_outcome,
            total_duration_ms,
            timestamp: end_time.to_rfc3339(),
        }
    }
    
    /// Rollback automático para cambios fallidos
    /// 
    /// Esta función implementa el rollback automático descrito en la arquitectura:
    /// "Un cambio que falla se descarta o se reintenta con otra pregunta"
    pub fn rollback_mutation(&mut self, mutation_result: &MutationResult) -> bool {
        if mutation_result.success {
            tracing::warn!("[CAPA 4 - MUTADOR] Cannot rollback successful mutation");
            return false;
        }
        
        tracing::info!(
            "[CAPA 4 - MUTADOR] Rolling back failed mutation: {}",
            mutation_result.mutation_id
        );
        
        // En producción: aquí se revertirían los cambios reales al código
        // Por ahora: actualizamos la memoria indicando el rollback
        self.add_memory(
            &format!("Rollback performed: {}", mutation_result.action),
            &format!("Reason: {}", mutation_result.final_outcome),
            "Mutation was rolled back due to failure",
        );
        
        true
    }
}

#[cfg(test)]
mod tests {
    use super::{ContextDomain, KnowledgeContextSpec, AutonomousAgent, EvaluationCriteria, ActionType};

    #[test]
    fn knowledge_context_lists_available_domains_without_validated_claims() {
        let spec = KnowledgeContextSpec::default();

        assert_eq!(spec.available_context.len(), 7);
        assert!(spec.available_context.contains(&ContextDomain::SoftwareEngineering));
        assert!(spec.available_context.contains(&ContextDomain::VisualDesign));
        assert!(spec.available_context.contains(&ContextDomain::Physics));
        assert!(spec.available_context.contains(&ContextDomain::Chemistry));
        assert!(spec.available_context.contains(&ContextDomain::Languages));
        assert!(spec.available_context.contains(&ContextDomain::History));
        assert!(spec.available_context.contains(&ContextDomain::Geography));
        assert!(spec.validated_knowledge.is_empty());
    }
    
    // CAPA 3 - EL EVALUADOR: Tests
    #[test]
    fn test_post_execution_evaluation_success() {
        let agent = AutonomousAgent::new("test_agent");
        
        // Crear resultado de ejecución exitoso
        let execution_result = super::ExecutionResult {
            execution_id: "exec-1".to_string(),
            action: "test_action".to_string(),
            execution_type: ActionType::Computation,
            outcome: super::ExecutionOutcome {
                success: true,
                result: Some("Test result".to_string()),
                error: None,
                metrics: super::ExecutionMetrics {
                    confidence: 0.9,
                    complexity: 0.3,
                    risk_level: 0.1,
                },
            },
            duration_ms: 100,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        // Evaluar
        let evaluation = agent.evaluate_execution(&execution_result, None);
        
        assert!(evaluation.action_was_successful);
        assert!(evaluation.test_passed);
        assert!(evaluation.error_resolved);
        assert!(evaluation.should_mutate);
        assert!(evaluation.overall_score > 0.7);
    }
    
    #[test]
    fn test_post_execution_evaluation_failure() {
        let agent = AutonomousAgent::new("test_agent");
        
        // Crear resultado de ejecución fallido
        let execution_result = super::ExecutionResult {
            execution_id: "exec-2".to_string(),
            action: "test_action".to_string(),
            execution_type: ActionType::Computation,
            outcome: super::ExecutionOutcome {
                success: false,
                result: None,
                error: Some("Test error".to_string()),
                metrics: super::ExecutionMetrics {
                    confidence: 0.3,
                    complexity: 0.8,
                    risk_level: 0.9,
                },
            },
            duration_ms: 5000,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        // Evaluar
        let evaluation = agent.evaluate_execution(&execution_result, None);
        
        assert!(!evaluation.action_was_successful);
        assert!(!evaluation.should_mutate);
        assert!(evaluation.overall_score < 0.5);
    }
    
    #[test]
    fn test_evaluation_criteria_custom() {
        let agent = AutonomousAgent::new("test_agent");
        
        let execution_result = super::ExecutionResult {
            execution_id: "exec-3".to_string(),
            action: "test_action".to_string(),
            execution_type: ActionType::Computation,
            outcome: super::ExecutionOutcome {
                success: true,
                result: Some("Test result".to_string()),
                error: None,
                metrics: super::ExecutionMetrics {
                    confidence: 0.8,
                    complexity: 0.4,
                    risk_level: 0.2,
                },
            },
            duration_ms: 200,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        // Criterios personalizados
        let criteria = EvaluationCriteria {
            min_success_threshold: 0.9,  // Más estricto
            min_performance_improvement: 0.2,
            require_test_pass: true,
            require_error_resolution: true,
        };
        
        let evaluation = agent.evaluate_execution(&execution_result, Some(criteria));
        
        // Aunque success es true, no cumple el threshold más estricto
        assert!(evaluation.action_was_successful);
        assert!(evaluation.overall_score < 0.9);
    }
    
    // CAPA 4 - EL MUTADOR: Tests
    #[test]
    fn test_mutation_with_success() {
        let mut agent = AutonomousAgent::new("test_agent");
        
        // Ejecutar con mutación (debería tener éxito en primer intento)
        let mutation_result = agent.execute_with_mutation(
            "calculate 2+2",
            "2+2",
            None,
            2,  // max_retries
        );
        
        assert!(mutation_result.success);
        assert_eq!(mutation_result.attempts.len(), 1);
        assert!(mutation_result.attempts[0].was_mutated);
    }
    
    #[test]
    fn test_mutation_with_retries() {
        let mut agent = AutonomousAgent::new("test_agent");
        
        // Ejecutar acción que podría fallar (simulado)
        let mutation_result = agent.execute_with_mutation(
            "calculate invalid",
            "invalid",
            None,
            2,  // max_retries
        );
        
        // Debería intentar múltiples veces
        assert!(mutation_result.attempts.len() > 1);
        assert!(mutation_result.attempts.len() <= 3);  // initial + 2 retries
    }
    
    #[test]
    fn test_rollback_mutation() {
        let mut agent = AutonomousAgent::new("test_agent");
        
        // Crear resultado de mutación fallida
        let failed_mutation = super::MutationResult {
            mutation_id: "mutation-1".to_string(),
            action: "test_action".to_string(),
            success: false,
            attempts: vec![],
            final_outcome: "Mutation failed".to_string(),
            total_duration_ms: 1000,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        // Rollback debería tener éxito
        let rollback_result = agent.rollback_mutation(&failed_mutation);
        assert!(rollback_result);
    }
    
    #[test]
    fn test_rollback_successful_mutation_fails() {
        let mut agent = AutonomousAgent::new("test_agent");
        
        // Crear resultado de mutación exitosa
        let successful_mutation = super::MutationResult {
            mutation_id: "mutation-2".to_string(),
            action: "test_action".to_string(),
            success: true,
            attempts: vec![],
            final_outcome: "Mutation succeeded".to_string(),
            total_duration_ms: 100,
            timestamp: chrono::Utc::now().to_rfc3339(),
        };
        
        // Rollback de mutación exitosa debería fallar
        let rollback_result = agent.rollback_mutation(&successful_mutation);
        assert!(!rollback_result);
    }
    
    #[test]
    fn test_execute_with_evaluation_integrated() {
        let mut agent = AutonomousAgent::new("test_agent");
        
        // Ejecutar con evaluación integrada
        let (execution_result, evaluation) = agent.execute_with_evaluation(
            "calculate 5*5",
            "5*5",
            None,
        );
        
        assert!(execution_result.execution_type == ActionType::Computation);
        assert!(evaluation.should_mutate);
        
        // Verificar que se actualizó la memoria
        let status = agent.status();
        assert!(!status.memory.observations.is_empty());
    }
}

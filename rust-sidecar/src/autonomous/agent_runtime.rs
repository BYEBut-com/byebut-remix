use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use crate::modules::scientific_calculator::{ScientificCalculator, CalculatorInput, CalculatorOutput, CalculationMode};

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

#[derive(Debug, Clone, Serialize, Deserialize)]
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

#[cfg(test)]
mod tests {
    use super::{ContextDomain, KnowledgeContextSpec};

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
}

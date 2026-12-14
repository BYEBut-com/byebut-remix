//! Output Transformer Agent - Agente de Transformación de Output en Tiempo Real
//!
//! Este agente implementa el concepto de "mierda → pastel":
//! - Observa continuamente outputs de otros agentes/procesos
//! - Detecta errores, warnings, TODOs, debt técnico, outputs incompletos (la "mierda")
//! - Transforma instantáneamente esa mierda en tareas empaquetadas (el "pastel")
//! - Enruta automáticamente al agente correcto antes de que nadie más tenga que procesar
//!
//! Innovación de mercado (2026-11-11):
//! - NO solo observación (AI observability) sino TRANSFORMACIÓN AUTOMÁTICA
//! - Pre-emptivo: intercepta antes del output humano, no post-mortem
//! - Enrutamiento proactivo al agente correcto
//!
//! Market gap: "Show HN: OmoiOS–190K lines of Python to stop babysitting AI agents"
//! → existe el concepto pero sin transformación automática ni enrutamiento.

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::info;

/// Tipo de "mierda" detectada en el output
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ShitType {
    Error,
    Warning,
    Todo,
    TechnicalDebt,
    IncompleteOutput,
    CompilationError,
    TestFailure,
    SecurityIssue,
    PerformanceIssue,
    Unknown,
}

/// "Mierda" detectada en un output
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedShit {
    pub shit_type: ShitType,
    pub source_agent: String,
    pub original_output: String,
    pub line_number: Option<usize>,
    pub file_path: Option<String>,
    pub severity: u8, // 1-10
    pub context: String,
}

/// "Pastel" (tarea empaquetada) generada desde la mierda
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackagedTask {
    pub task_id: String,
    pub task_type: String,
    pub target_agent: String,
    pub priority: u8, // 1-10
    pub description: String,
    pub parameters: HashMap<String, serde_json::Value>,
    pub source_shit: DetectedShit,
    pub estimated_effort_ms: u64,
}

/// Resultado de transformación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransformationResult {
    pub shits_detected: Vec<DetectedShit>,
    pub tasks_generated: Vec<PackagedTask>,
    pub transformation_time_ms: u64,
    pub metrics: TransformationMetrics,
}

/// Métricas de transformación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransformationMetrics {
    pub total_shits: usize,
    pub total_tasks: usize,
    pub errors_resolved: usize,
    pub warnings_transformed: usize,
    pub todos_converted: usize,
    pub debt_tracked: usize,
}

/// Configuración del OutputTransformerAgent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransformerConfig {
    pub enable_auto_route: bool,
    pub max_severity_threshold: u8,
    pub learning_enabled: bool,
}

impl Default for TransformerConfig {
    fn default() -> Self {
        Self {
            enable_auto_route: true,
            max_severity_threshold: 10,
            learning_enabled: true,
        }
    }
}

pub struct OutputTransformerAgent {
    config: TransformerConfig,
    // Regex patterns para detectar "mierda"
    error_patterns: Vec<Regex>,
    warning_patterns: Vec<Regex>,
    todo_patterns: Vec<Regex>,
    debt_patterns: Vec<Regex>,
}

impl OutputTransformerAgent {
    pub fn new() -> Self {
        Self {
            config: TransformerConfig::default(),
            error_patterns: Self::compile_error_patterns(),
            warning_patterns: Self::compile_warning_patterns(),
            todo_patterns: Self::compile_todo_patterns(),
            debt_patterns: Self::compile_debt_patterns(),
        }
    }

    pub fn with_config(config: TransformerConfig) -> Self {
        Self {
            config,
            error_patterns: Self::compile_error_patterns(),
            warning_patterns: Self::compile_warning_patterns(),
            todo_patterns: Self::compile_todo_patterns(),
            debt_patterns: Self::compile_debt_patterns(),
        }
    }

    fn compile_error_patterns() -> Vec<Regex> {
        vec![
            Regex::new(r"(?i)error[:\s]|panic!|unwrap\(\)|assert_").unwrap(),
            Regex::new(r"(?i)failed to|cannot|unable to").unwrap(),
            Regex::new(r"(?i)compilation error|build failed").unwrap(),
            Regex::new(r"(?i)segmentation fault|access violation").unwrap(),
        ]
    }

    fn compile_warning_patterns() -> Vec<Regex> {
        vec![
            Regex::new(r"(?i)warning[:\s]|deprecated").unwrap(),
            Regex::new(r"(?i)unused|dead code").unwrap(),
            Regex::new(r"(?i)todo!|fixme!|hack").unwrap(),
        ]
    }

    fn compile_todo_patterns() -> Vec<Regex> {
        vec![
            Regex::new(r"(?i)todo:|fixme:|xxx:").unwrap(),
            Regex::new(r"(?i)\[todo\]|\[fixme\]").unwrap(),
            Regex::new(r"(?i)//\s*todo|#\s*todo").unwrap(),
        ]
    }

    fn compile_debt_patterns() -> Vec<Regex> {
        vec![
            Regex::new(r"(?i)technical debt|temp(orary)? fix|quick fix").unwrap(),
            Regex::new(r"(?i)refactor|cleanup|simplify").unwrap(),
            Regex::new(r"(?i)magic number|hardcoded").unwrap(),
        ]
    }

    /// Detecta "mierda" en un output
    pub fn detect_shit(&self, output: &str, source_agent: &str) -> Vec<DetectedShit> {
        let mut shits = vec![];

        for (line_idx, line) in output.lines().enumerate() {
            // Detectar errores
            for pattern in &self.error_patterns {
                if pattern.is_match(line) {
                    shits.push(DetectedShit {
                        shit_type: ShitType::Error,
                        source_agent: source_agent.to_string(),
                        original_output: line.to_string(),
                        line_number: Some(line_idx + 1),
                        file_path: None,
                        severity: 9,
                        context: Self::extract_context(output, line_idx, 2),
                    });
                }
            }

            // Detectar warnings
            for pattern in &self.warning_patterns {
                if pattern.is_match(line) {
                    shits.push(DetectedShit {
                        shit_type: ShitType::Warning,
                        source_agent: source_agent.to_string(),
                        original_output: line.to_string(),
                        line_number: Some(line_idx + 1),
                        file_path: None,
                        severity: 5,
                        context: Self::extract_context(output, line_idx, 2),
                    });
                }
            }

            // Detectar TODOs
            for pattern in &self.todo_patterns {
                if pattern.is_match(line) {
                    shits.push(DetectedShit {
                        shit_type: ShitType::Todo,
                        source_agent: source_agent.to_string(),
                        original_output: line.to_string(),
                        line_number: Some(line_idx + 1),
                        file_path: None,
                        severity: 3,
                        context: Self::extract_context(output, line_idx, 2),
                    });
                }
            }

            // Detectar debt técnico
            for pattern in &self.debt_patterns {
                if pattern.is_match(line) {
                    shits.push(DetectedShit {
                        shit_type: ShitType::TechnicalDebt,
                        source_agent: source_agent.to_string(),
                        original_output: line.to_string(),
                        line_number: Some(line_idx + 1),
                        file_path: None,
                        severity: 6,
                        context: Self::extract_context(output, line_idx, 2),
                    });
                }
            }
        }

        shits
    }

    /// Extrae contexto alrededor de una línea
    fn extract_context(output: &str, line_idx: usize, context_lines: usize) -> String {
        let lines: Vec<&str> = output.lines().collect();
        let start = line_idx.saturating_sub(context_lines);
        let end = (line_idx + context_lines + 1).min(lines.len());

        lines[start..end]
            .iter()
            .enumerate()
            .map(|(i, line)| {
                let line_num = start + i + 1;
                format!("{}: {}", line_num, line)
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Transforma "mierda" en "pastel" (tareas empaquetadas)
    pub fn transform_shit_to_cake(&self, shits: Vec<DetectedShit>) -> Vec<PackagedTask> {
        let mut tasks = vec![];

        for shit in shits {
            let task = self.create_task_from_shit(&shit);
            if let Some(t) = task {
                tasks.push(t);
            }
        }

        tasks
    }

    /// Crea una tarea empaquetada desde una "mierda" detectada
    fn create_task_from_shit(&self, shit: &DetectedShit) -> Option<PackagedTask> {
        let (task_type, target_agent, priority) = match shit.shit_type {
            ShitType::Error => ("fix_error".to_string(), "AutoRepairAgent".to_string(), 9),
            ShitType::Warning => ("fix_warning".to_string(), "AutoRepairAgent".to_string(), 5),
            ShitType::Todo => ("complete_todo".to_string(), "PlanningAgent".to_string(), 3),
            ShitType::TechnicalDebt => ("track_debt".to_string(), "DebtTrackerAgent".to_string(), 6),
            ShitType::IncompleteOutput => ("complete_output".to_string(), "CodeGenerationAgent".to_string(), 7),
            ShitType::CompilationError => ("fix_compilation".to_string(), "CompilerFixAgent".to_string(), 10),
            ShitType::TestFailure => ("fix_test".to_string(), "TestExecutionAgent".to_string(), 8),
            ShitType::SecurityIssue => ("fix_security".to_string(), "SecurityAgent".to_string(), 10),
            ShitType::PerformanceIssue => ("optimize_perf".to_string(), "PerformanceTestAgent".to_string(), 7),
            ShitType::Unknown => ("investigate".to_string(), "PlanningAgent".to_string(), 4),
        };

        let task_id = format!("{}-{}", task_type, uuid::Uuid::new_v4().simple());

        let mut parameters = HashMap::new();
        parameters.insert("original_output".to_string(), serde_json::json!(shit.original_output));
        parameters.insert("line_number".to_string(), serde_json::json!(shit.line_number));
        parameters.insert("context".to_string(), serde_json::json!(shit.context));
        parameters.insert("severity".to_string(), serde_json::json!(shit.severity));

        Some(PackagedTask {
            task_id,
            task_type,
            target_agent,
            priority,
            description: format!(
                "Auto-generated task from {} output: {}",
                shit.source_agent, shit.original_output
            ),
            parameters,
            source_shit: shit.clone(),
            estimated_effort_ms: Self::estimate_effort(&shit.shit_type, shit.severity),
        })
    }

    /// Estima esfuerzo en milisegundos basado en tipo y severidad
    fn estimate_effort(shit_type: &ShitType, severity: u8) -> u64 {
        let base_ms = match shit_type {
            ShitType::Error => 30000,
            ShitType::Warning => 10000,
            ShitType::Todo => 60000,
            ShitType::TechnicalDebt => 120000,
            ShitType::IncompleteOutput => 45000,
            ShitType::CompilationError => 20000,
            ShitType::TestFailure => 25000,
            ShitType::SecurityIssue => 90000,
            ShitType::PerformanceIssue => 180000,
            ShitType::Unknown => 30000,
        };

        base_ms * (severity as u64) / 5
    }

    /// Ejecuta la transformación completa
    pub fn transform(&self, output: &str, source_agent: &str) -> TransformationResult {
        let start = std::time::Instant::now();

        let shits = self.detect_shit(output, source_agent);
        let tasks = self.transform_shit_to_cake(shits.clone());

        let metrics = TransformationMetrics {
            total_shits: shits.len(),
            total_tasks: tasks.len(),
            errors_resolved: shits.iter().filter(|s| s.shit_type == ShitType::Error).count(),
            warnings_transformed: shits.iter().filter(|s| s.shit_type == ShitType::Warning).count(),
            todos_converted: shits.iter().filter(|s| s.shit_type == ShitType::Todo).count(),
            debt_tracked: shits.iter().filter(|s| s.shit_type == ShitType::TechnicalDebt).count(),
        };

        TransformationResult {
            shits_detected: shits,
            tasks_generated: tasks,
            transformation_time_ms: start.elapsed().as_millis() as u64,
            metrics,
        }
    }
}

impl Default for OutputTransformerAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for OutputTransformerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let task_type = task.task_type.as_str();

        match task_type {
            // Aliases declarados en el contrato (agent_contracts.rs) —
            // antes caían al branch `_` y devolvían failure.
            "transform_output" | "output_transform" | "shit_to_cake" => {
                let output = task
                    .parameters
                    .get("output")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");

                let source_agent = task
                    .parameters
                    .get("source_agent")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown");

                info!("🔄 Transforming output from: {}", source_agent);

                let result = self.transform(output, source_agent);

                // Self-training: persistir transformaciones como ejemplos
                if self.config.learning_enabled {
                    let _ = super::self_training::append_example(
                        &super::self_training::NewExampleRequest {
                            query: format!(
                                "Transform output from {}: {} shits detected",
                                source_agent, result.metrics.total_shits
                            ),
                            output: serde_json::json!({
                                "shits_detected": result.shits_detected.len(),
                                "tasks_generated": result.tasks_generated.len(),
                                "metrics": result.metrics,
                            }),
                            domain: Some("repo:output_transformation".to_string()),
                            source_agent: Some("OutputTransformerAgent".to_string()),
                            repo: Some(crate::repo_scope::resolved_repo(task)),
                        },
                    );
                }

                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    serde_json::to_value(result).unwrap_or(serde_json::json!({})),
                    start.elapsed().as_millis() as u64,
                )
            }
            "auto_route" => {
                // Auto-rutear tareas generadas a los agentes correctos
                let tasks_json = task.parameters.get("tasks");
                let tasks: Vec<PackagedTask> = match tasks_json {
                    Some(v) => serde_json::from_value(v.clone()).unwrap_or_default(),
                    None => vec![],
                };

                info!("🚀 Auto-routing {} tasks", tasks.len());

                let total_tasks = tasks.len();
                let mut routed_tasks = HashMap::new();
                for task in tasks {
                    routed_tasks
                        .entry(task.target_agent.clone())
                        .or_insert_with(Vec::new)
                        .push(task);
                }

                SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    serde_json::json!({
                        "routed_tasks": routed_tasks,
                        "total_tasks": total_tasks,
                    }),
                    start.elapsed().as_millis() as u64,
                )
            }
            _ => SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("Task type '{}' not supported", task_type),
                start.elapsed().as_millis() as u64,
            ),
        }
    }

    fn name(&self) -> String {
        "OutputTransformerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "transform_output".to_string(),
            "auto_route".to_string(),
            "detect_shit".to_string(),
            "transform_shit_to_cake".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        95 // Máxima prioridad - debe correr antes que todo lo demás
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self::with_config(self.config.clone()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_errors() {
        let agent = OutputTransformerAgent::new();
        let output = "error: something went wrong\npanic! at the disco";
        let shits = agent.detect_shit(output, "TestAgent");
        assert_eq!(shits.len(), 2);
        assert_eq!(shits[0].shit_type, ShitType::Error);
    }

    #[test]
    fn test_detect_todos() {
        let agent = OutputTransformerAgent::new();
        let output = "// TODO: fix this later\nTODO: implement feature\n[TODO] something else";
        let shits = agent.detect_shit(output, "TestAgent");
        // Detecta múltiples TODOs por línea
        assert!(shits.len() >= 3);
        assert!(shits.iter().all(|s| s.shit_type == ShitType::Todo));
    }

    #[test]
    fn test_transform_to_tasks() {
        let agent = OutputTransformerAgent::new();
        let shits = vec![DetectedShit {
            shit_type: ShitType::Error,
            source_agent: "TestAgent".to_string(),
            original_output: "error: test".to_string(),
            line_number: Some(1),
            file_path: None,
            severity: 9,
            context: "error: test".to_string(),
        }];

        let tasks = agent.transform_shit_to_cake(shits);
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].target_agent, "AutoRepairAgent");
        assert_eq!(tasks[0].priority, 9);
    }

    #[test]
    fn test_agent_name() {
        let agent = OutputTransformerAgent::new();
        assert_eq!(agent.name(), "OutputTransformerAgent");
    }

    #[test]
    fn test_agent_priority() {
        let agent = OutputTransformerAgent::new();
        assert_eq!(agent.priority(), 95);
    }
}

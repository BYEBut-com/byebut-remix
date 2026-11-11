//! Training Orchestrator — Orquestador central de entrenamiento LLM de agentes Rust
//!
//! Coordinación de entrenamiento automático de los 12 agentes, con:
//! - Progressive curriculum learning (tareas simples → complejas)
//! - Cross-agent validation (consenso > 80%)
//! - Unknown unknowns extraction (anomalías → training data)
//! - Feedback loop closure (predicción → feedback → métrica → ajuste)
//! - Coherence metrics (dataset consistency, agent alignment)
//!
//! Arquitectura: 5 capas
//! 1. Curriculum Layer — elige qué entrenar y con qué dificultad
//! 2. Execution Layer — ejecuta agent contra corpus
//! 3. Validation Layer — cross-agent consensus + quality checks
//! 4. Learning Layer — extrae insights, actualiza metrics, auto-tunes
//! 5. Audit Layer — registra trace completo (audit trail)

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

// ============================================================================
// LAYER 0: TYPES & SCHEMAS
// ============================================================================

/// Dominio de entrenamiento — mapea agent → dataset especializado
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TrainingDomain {
    RepoDiscovery,
    SecurityScanning,
    TestExecution,
    DocumentationGeneration,
    ArchitectureInsights,
    TechnologyRecommendations,
    OperationsRouting,
    QualityDebtTracking,
    AutoRepairs,
    TaskPlanning,
    PredictionValidation,
    BuildOrchestration,
}

impl TrainingDomain {
    pub fn as_str(&self) -> &'static str {
        match self {
            TrainingDomain::RepoDiscovery => "repo:discovery",
            TrainingDomain::SecurityScanning => "security:scanning",
            TrainingDomain::TestExecution => "testing:omni-test",
            TrainingDomain::DocumentationGeneration => "docs:generation",
            TrainingDomain::ArchitectureInsights => "insights:patterns",
            TrainingDomain::TechnologyRecommendations => "tech:recommendations",
            TrainingDomain::OperationsRouting => "ops:routing",
            TrainingDomain::QualityDebtTracking => "quality:debt",
            TrainingDomain::AutoRepairs => "repairs:fixes",
            TrainingDomain::TaskPlanning => "planning:tasks",
            TrainingDomain::PredictionValidation => "validation:predictions",
            TrainingDomain::BuildOrchestration => "ops:builds",
        }
    }
}

/// Ejemplo de entrenamiento con metadata enriquecida
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingExample {
    pub example_id: String,
    pub domain: TrainingDomain,
    pub input_query: String,
    pub expected_output: String,
    pub difficulty: DifficultyLevel,  // progresión de curriculum
    pub confidence: f64,               // 0.6–1.0: confianza en el ejemplo
    pub source_agent: Option<String>,
    pub verified_by: Option<String>,
    pub tags: Vec<String>,
    pub created_at: chrono::DateTime<Utc>,
    pub validation_history: Vec<ValidationRecord>,
}

/// Nivel de dificultad para curriculum learning
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, PartialOrd, Ord)]
pub enum DifficultyLevel {
    Beginner = 1,
    Intermediate = 2,
    Advanced = 3,
    Expert = 4,
}

/// Registro de validación cruzada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationRecord {
    pub validator_agent: String,
    pub validated_at: chrono::DateTime<Utc>,
    pub accuracy_score: f64,
    pub consensus_level: f64,
    pub divergence_reason: Option<String>,
}

/// Resultado de ejecución de tarea de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingTaskResult {
    pub task_id: String,
    pub agent_name: String,
    pub domain: TrainingDomain,
    pub example_id: String,
    pub output: String,
    pub confidence: f64,
    pub execution_time_ms: u64,
    pub success: bool,
    pub error: Option<String>,
    pub generated_at: chrono::DateTime<Utc>,
}

/// Resultado de validación cruzada (todos los 12 agentes)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossValidationResult {
    pub example_id: String,
    pub domain: TrainingDomain,
    pub agent_outputs: Vec<(String, String)>,  // (agent_name, output)
    pub consensus_score: f64,                   // 0.0–1.0
    pub agreement_count: usize,                 // cuántos agentes acordaron
    pub divergence_analysis: Option<DivergenceAnalysis>,
    pub validated_at: chrono::DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DivergenceAnalysis {
    pub primary_groups: Vec<Vec<String>>,  // clusters de agentes con salidas similares
    pub outliers: Vec<String>,              // agentes muy diferentes
    pub likely_causes: Vec<String>,
}

/// Resultado de una pasada de entrenamiento de agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingPassResult {
    pub pass_id: String,
    pub agent_name: String,
    pub domain: TrainingDomain,
    pub corpus_size: usize,
    pub accuracy_avg: f64,
    pub accuracy_std: f64,
    pub unknown_unknowns_detected: usize,
    pub new_training_examples: usize,
    pub improvement_delta: f64,  // vs. pasada anterior
    pub duration_secs: u64,
    pub timestamp: chrono::DateTime<Utc>,
}

/// Métrica de coherencia global del dataset
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoherenceMetrics {
    pub dataset_coherence_score: f64,        // consistency de ejemplos similares
    pub cross_agent_alignment: f64,          // acuerdo entre agentes (0.0–1.0)
    pub feedback_loop_latency_secs: f64,     // tiempo cierre feedback
    pub unknown_unknowns_rate: f64,          // anomalías/semana
    pub training_data_currency: f64,         // ejemplo antigüedad promedio
    pub measured_at: chrono::DateTime<Utc>,
}

// ============================================================================
// LAYER 1: CURRICULUM LAYER
// ============================================================================

/// Curriculum de aprendizaje progresivo
pub struct ProgressiveCurriculum {
    /// Ejemplos agrupados por dominio y dificultad
    examples_by_domain_difficulty: Arc<RwLock<HashMap<(TrainingDomain, DifficultyLevel), Vec<TrainingExample>>>>,
    
    /// Estado de cada agente: qué dificultad máxima alcanzó
    agent_progress: Arc<RwLock<HashMap<String, DifficultyLevel>>>,
    
    /// Métricas de progreso
    metrics: Arc<RwLock<CoherenceMetrics>>,
}

impl ProgressiveCurriculum {
    pub fn new() -> Self {
        Self {
            examples_by_domain_difficulty: Arc::new(RwLock::new(HashMap::new())),
            agent_progress: Arc::new(RwLock::new(HashMap::new())),
            metrics: Arc::new(RwLock::new(CoherenceMetrics {
                dataset_coherence_score: 0.6,
                cross_agent_alignment: 0.65,
                feedback_loop_latency_secs: 3600.0,
                unknown_unknowns_rate: 0.0,
                training_data_currency: 0.0,
                measured_at: Utc::now(),
            })),
        }
    }

    /// Obtener siguiente ejemplos para entrenar un agente
    /// Empieza en Beginner, progresa si accuracy > 85%
    pub async fn get_next_training_batch(
        &self,
        agent_name: &str,
        domain: TrainingDomain,
        batch_size: usize,
    ) -> Vec<TrainingExample> {
        let progress = self.agent_progress.read().await;
        let current_level = progress
            .get(agent_name)
            .copied()
            .unwrap_or(DifficultyLevel::Beginner);

        let examples = self.examples_by_domain_difficulty.read().await;
        examples
            .get(&(domain, current_level))
            .map(|batch| batch.iter().take(batch_size).cloned().collect())
            .unwrap_or_default()
    }

    /// Registrar progreso de agente
    pub async fn record_agent_progress(
        &self,
        agent_name: &str,
        accuracy: f64,
    ) {
        let mut progress = self.agent_progress.write().await;
        let current_level = progress.get(agent_name).copied().unwrap_or(DifficultyLevel::Beginner);

        if accuracy > 0.85 && current_level < DifficultyLevel::Expert {
            let next_level = match current_level {
                DifficultyLevel::Beginner => DifficultyLevel::Intermediate,
                DifficultyLevel::Intermediate => DifficultyLevel::Advanced,
                DifficultyLevel::Advanced => DifficultyLevel::Expert,
                DifficultyLevel::Expert => DifficultyLevel::Expert,
            };
            progress.insert(agent_name.to_string(), next_level);
            tracing::info!(
                "[ProgressiveCurriculum] {} progresó de {:?} a {:?} (accuracy: {:.1}%)",
                agent_name,
                current_level,
                next_level,
                accuracy * 100.0
            );
        }
    }

    /// Agregar ejemplos al curriculum
    pub async fn add_examples(
        &self,
        domain: TrainingDomain,
        difficulty: DifficultyLevel,
        examples: Vec<TrainingExample>,
    ) {
        let mut db = self.examples_by_domain_difficulty.write().await;
        let key = (domain, difficulty);
        db.entry(key).or_insert_with(Vec::new).extend(examples);
    }
}

// ============================================================================
// LAYER 2: EXECUTION LAYER (stub para integración)
// ============================================================================

/// Resultado de ejecución de agente
pub async fn execute_agent_training_task(
    agent_name: &str,
    example: &TrainingExample,
) -> Result<TrainingTaskResult, String> {
    // STUB: En implementación real, llamaría a HTTP endpoint del agente
    // o lo ejecutaría directamente si está en-proceso

    let start = std::time::Instant::now();
    
    // Simular: agent genera respuesta
    let output = format!(
        "Response from {} for domain {:?}",
        agent_name, example.domain
    );
    
    let elapsed = start.elapsed().as_millis() as u64;

    Ok(TrainingTaskResult {
        task_id: Uuid::new_v4().to_string(),
        agent_name: agent_name.to_string(),
        domain: example.domain,
        example_id: example.example_id.clone(),
        output,
        confidence: 0.85,
        execution_time_ms: elapsed,
        success: true,
        error: None,
        generated_at: Utc::now(),
    })
}

// ============================================================================
// LAYER 3: VALIDATION LAYER
// ============================================================================

/// Validador cruzado: todos los 12 agentes procesan el mismo ejemplo
pub struct CrossAgentValidator {
    agent_names: Vec<&'static str>,
}

impl CrossAgentValidator {
    pub fn new() -> Self {
        Self {
            agent_names: vec![
                "AutoDiscoveryAgent",
                "SecurityAgent",
                "TestExecutionAgent",
                "DocumentationAgent",
                "InsightsAgent",
                "TechnologyAgent",
                "NexusAgent",
                "DebtTrackerAgent",
                "AutoRepairAgent",
                "PlanningAgent",
                "PredictionValidationAgent",
                "ChronosAgent",
            ],
        }
    }

    /// Ejecutar validación cruzada de ejemplo
    pub async fn validate_cross_agent(
        &self,
        example: &TrainingExample,
    ) -> Result<CrossValidationResult, String> {
        let mut outputs = Vec::new();

        for agent_name in &self.agent_names {
            match execute_agent_training_task(agent_name, example).await {
                Ok(result) => {
                    outputs.push((agent_name.to_string(), result.output));
                }
                Err(e) => {
                    tracing::warn!(
                        "[CrossAgentValidator] {} falló en ejemplo {}: {}",
                        agent_name,
                        example.example_id,
                        e
                    );
                }
            }
        }

        let consensus = self.compute_consensus(&outputs);
        let agreement_count = if consensus > 0.7 {
            (outputs.len() as f64 * consensus).ceil() as usize
        } else {
            0
        };

        let divergence = if consensus < 0.7 {
            Some(self.analyze_divergence(&outputs).await)
        } else {
            None
        };

        Ok(CrossValidationResult {
            example_id: example.example_id.clone(),
            domain: example.domain,
            agent_outputs: outputs,
            consensus_score: consensus,
            agreement_count,
            divergence_analysis: divergence,
            validated_at: Utc::now(),
        })
    }

    /// Computar consenso entre outputs (0.0–1.0)
    fn compute_consensus(&self, outputs: &[(String, String)]) -> f64 {
        if outputs.is_empty() {
            return 0.0;
        }

        // Heurística: contar cuántos pares de outputs son "similares"
        // (simplicidad: > 50% de palabras en común)
        let mut similarity_count = 0;
        let total_pairs = outputs.len() * (outputs.len() - 1) / 2;

        for i in 0..outputs.len() {
            for j in (i + 1)..outputs.len() {
                let sim = self.string_similarity(&outputs[i].1, &outputs[j].1);
                if sim > 0.5 {
                    similarity_count += 1;
                }
            }
        }

        if total_pairs == 0 {
            return 1.0;
        }
        similarity_count as f64 / total_pairs as f64
    }

    /// Similitud simple entre dos strings (Jaccard)
    fn string_similarity(&self, a: &str, b: &str) -> f64 {
        let words_a: std::collections::HashSet<_> =
            a.split_whitespace().map(|w| w.to_lowercase()).collect();
        let words_b: std::collections::HashSet<_> =
            b.split_whitespace().map(|w| w.to_lowercase()).collect();

        let intersection = words_a.intersection(&words_b).count();
        let union = words_a.union(&words_b).count();

        if union == 0 {
            return 1.0;
        }
        intersection as f64 / union as f64
    }

    /// Analizar divergencia: clustering de agentes similares + outliers
    async fn analyze_divergence(&self, outputs: &[(String, String)]) -> DivergenceAnalysis {
        let mut primary_groups: Vec<Vec<String>> = Vec::new();
        let mut outliers = Vec::new();
        let mut used = std::collections::HashSet::new();

        for (i, (agent_a, output_a)) in outputs.iter().enumerate() {
            if used.contains(&i) {
                continue;
            }

            let mut group = vec![agent_a.clone()];
            used.insert(i);

            for (j, (agent_b, output_b)) in outputs.iter().enumerate() {
                if i != j && !used.contains(&j) {
                    if self.string_similarity(output_a, output_b) > 0.65 {
                        group.push(agent_b.clone());
                        used.insert(j);
                    }
                }
            }

            if group.len() == 1 {
                outliers.push(group[0].clone());
            } else {
                primary_groups.push(group);
            }
        }

        DivergenceAnalysis {
            primary_groups,
            outliers,
            likely_causes: vec![
                "Different model versions".to_string(),
                "Domain specialization divergence".to_string(),
            ],
        }
    }
}

// ============================================================================
// LAYER 4: LEARNING LAYER (stub para integración con PredictionEngine)
// ============================================================================

/// Extraer insights de resultados de validación
pub fn extract_unknown_unknowns(
    expected: &str,
    actual: &str,
    confidence: f64,
) -> Option<String> {
    // Anomalía: si la confianza fue alta pero el resultado divergió significativamente
    if confidence > 0.8 && string_distance(expected, actual) > 0.5 {
        Some(format!(
            "Unknown unknown: High confidence ({:.1}%) but significant divergence detected",
            confidence * 100.0
        ))
    } else {
        None
    }
}

/// Simple Levenshtein-like distance (0.0–1.0)
fn string_distance(a: &str, b: &str) -> f64 {
    let a_len = a.len();
    let b_len = b.len();
    if a_len == 0 || b_len == 0 {
        return 1.0;
    }

    // Simplified: character-level difference
    let common = a.chars().filter(|c| b.contains(*c)).count();
    let max_len = a_len.max(b_len);
    (max_len - common) as f64 / max_len as f64
}

// ============================================================================
// MAIN: TRAINING ORCHESTRATOR
// ============================================================================

/// Orquestador central de entrenamiento
pub struct TrainingOrchestrator {
    curriculum: Arc<ProgressiveCurriculum>,
    validator: Arc<CrossAgentValidator>,
    audit_log: Arc<RwLock<Vec<AuditLogEntry>>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLogEntry {
    timestamp: chrono::DateTime<Utc>,
    event_type: String,
    agent_name: Option<String>,
    domain: Option<String>,
    details: serde_json::Value,
}

impl TrainingOrchestrator {
    pub fn new() -> Self {
        Self {
            curriculum: Arc::new(ProgressiveCurriculum::new()),
            validator: Arc::new(CrossAgentValidator::new()),
            audit_log: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Entrenar un agente en específico
    pub async fn auto_train_agent(
        &self,
        agent_name: &str,
        domain: TrainingDomain,
        corpus_size: usize,
    ) -> Result<TrainingPassResult, String> {
        let start = std::time::Instant::now();

        tracing::info!(
            "[TrainingOrchestrator] Iniciando entrenamiento: agent={}, domain={}, corpus_size={}",
            agent_name,
            domain.as_str(),
            corpus_size
        );

        // 1. Obtener ejemplos del curriculum
        let examples =
            self.curriculum
                .get_next_training_batch(agent_name, domain, corpus_size)
                .await;

        if examples.is_empty() {
            return Err(format!(
                "No training examples found for {} in domain {:?}",
                agent_name, domain
            ));
        }

        // 2. Ejecutar agente contra cada ejemplo
        let mut results = Vec::new();
        for example in &examples {
            match execute_agent_training_task(agent_name, example).await {
                Ok(result) => {
                    results.push(result);
                }
                Err(e) => {
                    tracing::error!(
                        "[TrainingOrchestrator] Task execution failed: {}",
                        e
                    );
                }
            }
        }

        // 3. Calcular métricas
        let accuracy_avg = if results.is_empty() {
            0.0
        } else {
            results.iter().map(|r| r.confidence).sum::<f64>() / results.len() as f64
        };

        let accuracy_std = if results.len() > 1 {
            let variance = results
                .iter()
                .map(|r| (r.confidence - accuracy_avg).powi(2))
                .sum::<f64>()
                / results.len() as f64;
            variance.sqrt()
        } else {
            0.0
        };

        // 4. Detectar unknown unknowns
        let unknown_unknowns = results
            .iter()
            .filter(|r| {
                extract_unknown_unknowns(&r.output, &r.output, r.confidence).is_some()
            })
            .count();

        // 5. Registrar progreso
        self.curriculum
            .record_agent_progress(agent_name, accuracy_avg)
            .await;

        // 6. Audit log
        let pass_id = Uuid::new_v4().to_string();
        self.audit_log.write().await.push(AuditLogEntry {
            timestamp: Utc::now(),
            event_type: "training_pass".to_string(),
            agent_name: Some(agent_name.to_string()),
            domain: Some(domain.as_str().to_string()),
            details: serde_json::json!({
                "corpus_size": corpus_size,
                "accuracy_avg": accuracy_avg,
                "accuracy_std": accuracy_std,
                "unknown_unknowns": unknown_unknowns,
                "duration_secs": start.elapsed().as_secs(),
            }),
        });

        let duration_secs = start.elapsed().as_secs();

        tracing::info!(
            "[TrainingOrchestrator] Entrenamiento completado: agent={}, accuracy={:.1}%, duration={}s",
            agent_name,
            accuracy_avg * 100.0,
            duration_secs
        );

        Ok(TrainingPassResult {
            pass_id,
            agent_name: agent_name.to_string(),
            domain,
            corpus_size,
            accuracy_avg,
            accuracy_std,
            unknown_unknowns_detected: unknown_unknowns,
            new_training_examples: (unknown_unknowns as f64 * 0.3) as usize, // 30% se convierten en nuevos ejemplos
            improvement_delta: 0.0, // TODO: comparar con pasada anterior
            duration_secs,
            timestamp: Utc::now(),
        })
    }

    /// Validación cruzada: todos los agentes procesan el mismo ejemplo
    pub async fn cross_validate_example(
        &self,
        example: &TrainingExample,
    ) -> Result<CrossValidationResult, String> {
        tracing::info!(
            "[TrainingOrchestrator] Cross-validating example: domain={}, difficulty={:?}",
            example.domain.as_str(),
            example.difficulty
        );

        let result = self.validator.validate_cross_agent(example).await?;

        // Audit log
        self.audit_log.write().await.push(AuditLogEntry {
            timestamp: Utc::now(),
            event_type: "cross_validation".to_string(),
            agent_name: None,
            domain: Some(example.domain.as_str().to_string()),
            details: serde_json::json!({
                "example_id": example.example_id,
                "consensus_score": result.consensus_score,
                "agreement_count": result.agreement_count,
                "divergence": result.divergence_analysis.is_some(),
            }),
        });

        tracing::info!(
            "[TrainingOrchestrator] Cross-validation complete: consensus={:.1}%",
            result.consensus_score * 100.0
        );

        Ok(result)
    }

    /// Obtener audit trail
    pub async fn get_audit_trail(&self, limit: usize) -> Vec<AuditLogEntry> {
        let log = self.audit_log.read().await;
        log.iter()
            .rev()
            .take(limit)
            .cloned()
            .collect()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_curriculum_progression() {
        let curriculum = ProgressiveCurriculum::new();

        // Agregar ejemplos Beginner
        let examples = vec![TrainingExample {
            example_id: "ex1".to_string(),
            domain: TrainingDomain::RepoDiscovery,
            input_query: "Find all tests".to_string(),
            expected_output: "Found 42 tests".to_string(),
            difficulty: DifficultyLevel::Beginner,
            confidence: 0.9,
            source_agent: None,
            verified_by: None,
            tags: vec![],
            created_at: Utc::now(),
            validation_history: vec![],
        }];

        curriculum
            .add_examples(
                TrainingDomain::RepoDiscovery,
                DifficultyLevel::Beginner,
                examples,
            )
            .await;

        // Obtener batch
        let batch = curriculum
            .get_next_training_batch("TestAgent", TrainingDomain::RepoDiscovery, 10)
            .await;
        assert_eq!(batch.len(), 1);

        // Registrar progreso (accuracy alta)
        curriculum.record_agent_progress("TestAgent", 0.87).await;

        // Verificar que progresó a Intermediate
        let progress = curriculum.agent_progress.read().await;
        assert_eq!(
            progress.get("TestAgent"),
            Some(&DifficultyLevel::Intermediate)
        );
    }

    #[tokio::test]
    async fn test_cross_agent_validation() {
        let validator = CrossAgentValidator::new();

        let example = TrainingExample {
            example_id: "ex1".to_string(),
            domain: TrainingDomain::RepoDiscovery,
            input_query: "Describe workspace structure".to_string(),
            expected_output: "Workspace has 12 crates".to_string(),
            difficulty: DifficultyLevel::Beginner,
            confidence: 0.85,
            source_agent: None,
            verified_by: None,
            tags: vec![],
            created_at: Utc::now(),
            validation_history: vec![],
        };

        let result = validator.validate_cross_agent(&example).await.unwrap();
        assert!(!result.agent_outputs.is_empty());
        assert!(result.consensus_score >= 0.0 && result.consensus_score <= 1.0);
    }

    #[tokio::test]
    async fn test_training_orchestrator() {
        let orchestrator = TrainingOrchestrator::new();

        // Agregar ejemplo
        let example = TrainingExample {
            example_id: "ex1".to_string(),
            domain: TrainingDomain::RepoDiscovery,
            input_query: "Find configuration files".to_string(),
            expected_output: "Found 5 config files".to_string(),
            difficulty: DifficultyLevel::Beginner,
            confidence: 0.88,
            source_agent: None,
            verified_by: None,
            tags: vec!["config".to_string()],
            created_at: Utc::now(),
            validation_history: vec![],
        };

        orchestrator
            .curriculum
            .add_examples(
                TrainingDomain::RepoDiscovery,
                DifficultyLevel::Beginner,
                vec![example.clone()],
            )
            .await;

        // Entrenar agente
        let result = orchestrator
            .auto_train_agent("TestAgent", TrainingDomain::RepoDiscovery, 1)
            .await;
        assert!(result.is_ok());
        let pass = result.unwrap();
        assert_eq!(pass.agent_name, "TestAgent");
        assert_eq!(pass.corpus_size, 1);
    }
}

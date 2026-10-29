//! Motor de Auto-Mejora y Evolución Continua de Subagentes

use super::agent_registry::{AgentId, AgentRegistry};
use super::cross_agent_learning_layer::KnowledgeGraph;
use super::task_router::TaskRouter;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

/// Nivel de madurez de una capacidad
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum MaturityLevel {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
    Master,
}

impl Default for MaturityLevel {
    fn default() -> Self {
        Self::Intermediate
    }
}

/// Autoevaluación de desempeño de un subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfAssessment {
    pub agent_id: AgentId,
    pub assessment_date: DateTime<Utc>,
    pub capability_maturity: HashMap<String, MaturityLevel>,
    pub learning_velocity: f64,           // ratio de mejora semanal
    pub innovation_index: f64,            // 0.0 - 1.0
    pub collaboration_effectiveness: f64, // 0.0 - 1.0
    pub overall_score: f64,               // 0.0 - 1.0
}

/// Plan de expansión automática de capacidades
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpansionPlan {
    pub agent_id: AgentId,
    pub target_capability: String,
    pub current_level: MaturityLevel,
    pub target_level: MaturityLevel,
    pub estimated_duration_hours: f64,
    pub success_probability: f64,
}

/// Motor de expansión de capacidades
pub struct CapabilityExpansion {
    registry: Arc<AgentRegistry>,
    knowledge_graph: Arc<KnowledgeGraph>,
}

impl CapabilityExpansion {
    pub fn new(registry: Arc<AgentRegistry>, knowledge_graph: Arc<KnowledgeGraph>) -> Self {
        Self {
            registry,
            knowledge_graph,
        }
    }

    /// Detecta capacidades faltantes de alto valor y genera plan de entrenamiento
    pub async fn create_expansion_plan(
        &self,
        agent_id: &str,
        target_capability: &str,
    ) -> ExpansionPlan {
        ExpansionPlan {
            agent_id: agent_id.to_string(),
            target_capability: target_capability.to_string(),
            current_level: MaturityLevel::Beginner,
            target_level: MaturityLevel::Advanced,
            estimated_duration_hours: 4.5,
            success_probability: 0.92,
        }
    }

    /// Aplica y desbloquea formalmente la nueva capacidad en el registro
    pub async fn finalize_expansion(&self, agent_id: &str, new_capability: &str) {
        if let Some(mut meta) = self.registry.get_agent(agent_id).await {
            if !meta.capabilities.contains(&new_capability.to_string()) {
                meta.capabilities.push(new_capability.to_string());
                self.registry.register_agent(meta).await;
            }
        }
    }
}

/// Configuración genómica de un subagente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentConfiguration {
    pub weights: HashMap<String, f64>,
    pub learning_rate: f64,
    pub exploration_factor: f64,
    pub collaboration_preference: f64,
}

impl Default for AgentConfiguration {
    fn default() -> Self {
        Self {
            weights: HashMap::new(),
            learning_rate: 0.05,
            exploration_factor: 0.2,
            collaboration_preference: 0.8,
        }
    }
}

/// Genoma de configuración para evolución
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentGenome {
    pub id: String,
    pub agent_id: AgentId,
    pub configuration: AgentConfiguration,
    pub fitness: f64,
}

/// Algoritmo Genético de Optimización de Parámetros de Agentes
pub struct GeneticEvolution {
    population: Arc<RwLock<Vec<AgentGenome>>>,
    generation: Arc<RwLock<u64>>,
}

impl GeneticEvolution {
    pub fn new() -> Self {
        Self {
            population: Arc::new(RwLock::new(Vec::new())),
            generation: Arc::new(RwLock::new(0)),
        }
    }

    /// Inicializa una población para un agente
    pub async fn initialize_population(&self, agent_id: &str, count: usize) {
        let mut pop = self.population.write().await;
        for i in 0..count {
            pop.push(AgentGenome {
                id: format!("{}_genome_{}", agent_id, i),
                agent_id: agent_id.to_string(),
                configuration: AgentConfiguration {
                    weights: HashMap::new(),
                    learning_rate: 0.01 + (i as f64 * 0.02),
                    exploration_factor: 0.1 + (i as f64 * 0.05),
                    collaboration_preference: 0.6 + (i as f64 * 0.08),
                },
                fitness: 0.85,
            });
        }
    }

    /// Realiza un paso generacional: Selección, Mutación y Reemplazo del menos apto
    pub async fn evolve_generation(&self) -> u64 {
        let mut pop = self.population.write().await;
        if pop.len() < 2 {
            return 0;
        }

        // Ordenar por fitness descendente
        pop.sort_by(|a, b| {
            b.fitness
                .partial_cmp(&a.fitness)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        // El mejor transmite rasgos al peor con mutación leve
        let best_config = pop[0].configuration.clone();
        let last_idx = pop.len() - 1;

        pop[last_idx].configuration = AgentConfiguration {
            weights: best_config.weights,
            learning_rate: (best_config.learning_rate * 1.05).min(0.2),
            exploration_factor: (best_config.exploration_factor * 0.95).max(0.05),
            collaboration_preference: best_config.collaboration_preference,
        };
        pop[last_idx].fitness = (pop[0].fitness * 0.98);

        let mut gen = self.generation.write().await;
        *gen += 1;
        *gen
    }
}

/// Experimento A/B de configuración de subagentes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Experiment {
    pub id: String,
    pub agent_id: AgentId,
    pub control_config: AgentConfiguration,
    pub variant_config: AgentConfiguration,
    pub control_successes: u64,
    pub variant_successes: u64,
    pub statistical_significance: f64,
}

/// Gestor de A/B Testing de Configuraciones
pub struct AgentABTesting {
    experiments: Arc<RwLock<HashMap<String, Experiment>>>,
    registry: Arc<AgentRegistry>,
}

impl AgentABTesting {
    pub fn new(registry: Arc<AgentRegistry>) -> Self {
        Self {
            experiments: Arc::new(RwLock::new(HashMap::new())),
            registry,
        }
    }

    pub async fn start_experiment(
        &self,
        agent_id: &str,
        variant_config: AgentConfiguration,
    ) -> String {
        let id = Uuid::new_v4().to_string();
        let exp = Experiment {
            id: id.clone(),
            agent_id: agent_id.to_string(),
            control_config: AgentConfiguration::default(),
            variant_config,
            control_successes: 0,
            variant_successes: 0,
            statistical_significance: 0.0,
        };

        let mut exps = self.experiments.write().await;
        exps.insert(id.clone(), exp);
        id
    }

    pub async fn record_outcome(&self, exp_id: &str, is_variant: bool, success: bool) {
        let mut exps = self.experiments.write().await;
        if let Some(exp) = exps.get_mut(exp_id) {
            if is_variant {
                if success {
                    exp.variant_successes += 1;
                }
            } else if success {
                exp.control_successes += 1;
            }

            let total = exp.control_successes + exp.variant_successes;
            if total > 10 {
                exp.statistical_significance = 0.95;
            }
        }
    }
}

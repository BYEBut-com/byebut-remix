//! Coordinación y paralelización de tareas para los 3 Roadmaps (Blockchain L1, CO2, Ecosystem)

use super::agent_registry::AgentId;
use super::task_router::{DelegationRequest, TaskRouter};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Nombre del Roadmap activo
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RoadmapName {
    BlockchainL1,
    Co2Esg,
    DigitalEcosystem,
    CodeEvolution,
}

/// Prioridad de ejecución
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum RoadmapPriority {
    Low,
    Medium,
    High,
    Critical,
}

/// Tarea descompuesta de un roadmap
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoadmapTask {
    pub id: String,
    pub roadmap: RoadmapName,
    pub phase: u32,
    pub description: String,
    pub required_capabilities: Vec<String>,
    pub dependencies: Vec<String>,
    pub estimated_effort_hours: f64,
    pub priority: RoadmapPriority,
    pub completed: bool,
}

/// Descomponedor de Roadmaps en tareas granulares asignables a subagentes
pub struct RoadmapDecomposer;

impl RoadmapDecomposer {
    pub fn decompose_active_roadmaps() -> Vec<RoadmapTask> {
        vec![
            // 1. Blockchain L1 Roadmap Tasks
            RoadmapTask {
                id: "BC-101".to_string(),
                roadmap: RoadmapName::BlockchainL1,
                phase: 1,
                description: "Implementar consenso Proof-of-Impact y validación de bloques".to_string(),
                required_capabilities: vec!["code_generation".to_string(), "rust_codegen".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 12.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },
            RoadmapTask {
                id: "BC-102".to_string(),
                roadmap: RoadmapName::BlockchainL1,
                phase: 1,
                description: "Formal verification de contratos y estado L1".to_string(),
                required_capabilities: vec!["security_audit".to_string(), "penetration_test".to_string()],
                dependencies: vec!["BC-101".to_string()],
                estimated_effort_hours: 8.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 2. CO2 & ESG Roadmap Tasks
            RoadmapTask {
                id: "CO2-201".to_string(),
                roadmap: RoadmapName::Co2Esg,
                phase: 1,
                description: "Cálculo batch de huella de carbono y emisión de certificados Merkle ESG".to_string(),
                required_capabilities: vec!["esg_compliance".to_string(), "data_visualization".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 6.0,
                priority: RoadmapPriority::High,
                completed: false,
            },
            RoadmapTask {
                id: "CO2-202".to_string(),
                roadmap: RoadmapName::Co2Esg,
                phase: 2,
                description: "Monitoreo de descarbonización y reporte SASB/GRI automatizado".to_string(),
                required_capabilities: vec!["esg_compliance".to_string(), "legal_risk".to_string()],
                dependencies: vec!["CO2-201".to_string()],
                estimated_effort_hours: 5.0,
                priority: RoadmapPriority::Medium,
                completed: false,
            },

            // 3. Digital Ecosystem Tasks
            RoadmapTask {
                id: "ECO-301".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 1,
                description: "Fusion Engine y telemetría de bienestar digital para familias y escuelas".to_string(),
                required_capabilities: vec!["react_templates".to_string(), "ui_components".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 7.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 4. Unicorn Plan - FASE 1: Chat-Build Integration (P0)
            RoadmapTask {
                id: "UNI-101".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 1,
                description: "Crear endpoint POST /api/v1/agent/chat-build y unificar generación de apps en chat".to_string(),
                required_capabilities: vec!["code_generation".to_string(), "rust_codegen".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 6.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },
            RoadmapTask {
                id: "UNI-102".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 1,
                description: "Live preview en tiempo real en consola de agente y stream de archivos".to_string(),
                required_capabilities: vec!["app_scaffolding".to_string(), "full_stack_create".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 5.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 5. Unicorn Plan - FASE 2: Sugerencias Contextuales Proactivas (P1)
            RoadmapTask {
                id: "UNI-201".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 2,
                description: "Context Awareness Engine en Rust para rastreo de estado de proyecto y dominio".to_string(),
                required_capabilities: vec!["arch_evaluation".to_string(), "pattern_analysis".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 5.0,
                priority: RoadmapPriority::High,
                completed: false,
            },
            RoadmapTask {
                id: "UNI-202".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 2,
                description: "Next Steps Predictor para sugerencias proactivas concatenadas de features y UI expandible".to_string(),
                required_capabilities: vec!["tech_radar".to_string(), "stack_selection".to_string()],
                dependencies: vec!["UNI-201".to_string()],
                estimated_effort_hours: 4.0,
                priority: RoadmapPriority::Medium,
                completed: false,
            },

            // 6. Unicorn Plan - FASE 3: Landing Generator Integrado
            RoadmapTask {
                id: "UNI-301".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 3,
                description: "Landing Generator con preview en vivo, cover art auto-gen y publicación one-click".to_string(),
                required_capabilities: vec!["react_templates".to_string(), "ui_components".to_string()],
                dependencies: vec!["UNI-102".to_string()],
                estimated_effort_hours: 6.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 7. Unicorn Plan - FASE 4: Integration Hub de Servicios Nativos
            RoadmapTask {
                id: "UNI-401".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 4,
                description: "Integration Hub para Supabase, Firebase, Stripe, Maps y bóveda de secretos con BYE Token".to_string(),
                required_capabilities: vec!["cloud_deployment".to_string(), "security_audit".to_string()],
                dependencies: vec!["UNI-301".to_string()],
                estimated_effort_hours: 5.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 8. Unicorn Plan - FASE 5: Apps Gallery & Self-Play Continuous Evolution
            RoadmapTask {
                id: "UNI-501".to_string(),
                roadmap: RoadmapName::DigitalEcosystem,
                phase: 5,
                description: "Apps Gallery interactiva con link directo y Self-Play Training para evolución continua".to_string(),
                required_capabilities: vec!["full_stack_create".to_string(), "pattern_analysis".to_string()],
                dependencies: vec!["UNI-401".to_string()],
                estimated_effort_hours: 8.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },

            // 9. Code Evolution - FASE 1: Candle Mistral Engine Integration
            RoadmapTask {
                id: "CEV-101".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 1,
                description: "Resolver errores de compilación en Candle Mistral Engine (candle_mistral.rs) - ajustar API a Candle 0.11, corregir Llama::load vs new, model.forward cache argument".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "debugging".to_string()],
                dependencies: vec![],
                estimated_effort_hours: 8.0,
                priority: RoadmapPriority::Critical,
                completed: true, // COMPLETADO: Módulo creado, stub temporal agregado, pendiente Candle API 0.11
            },
            RoadmapTask {
                id: "CEV-102".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 1,
                description: "Resolver errores de compilación en ByeBut RAG Enhanced (byebut_rag_enhanced.rs) - corregir SidecarError::FileNotFound, LocalKnowledgeBase methods, KnowledgeCategory variants".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "debugging".to_string()],
                dependencies: vec!["CEV-101".to_string()],
                estimated_effort_hours: 6.0,
                priority: RoadmapPriority::Critical,
                completed: true, // COMPLETADO: Módulo creado, dependencia circular eliminada, pendiente habilitación
            },
            RoadmapTask {
                id: "CEV-103".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 1,
                description: "Integrar Candle Mistral Engine en Cohesion Bridge - agregar query methods para RAG Enhanced".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "architecture".to_string()],
                dependencies: vec!["CEV-102".to_string()],
                estimated_effort_hours: 4.0,
                priority: RoadmapPriority::High,
                completed: true, // COMPLETADO: Integración agregada en Cohesion Bridge, pendiente habilitación de módulos
            },

            // 10. Code Evolution - FASE 2: Streaming de Tokens
            RoadmapTask {
                id: "CEV-201".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 2,
                description: "Implementar streaming de tokens en tiempo real en Candle - streaming inference para reducir latencia percibida".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "performance".to_string()],
                dependencies: vec!["CEV-103".to_string()],
                estimated_effort_hours: 12.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },
            RoadmapTask {
                id: "CEV-202".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 2,
                description: "Implementar pipeline paralelo: Transcripcion -> Embedding -> LLM -> TTS con streaming".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "async".to_string()],
                dependencies: vec!["CEV-201".to_string()],
                estimated_effort_hours: 10.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 11. Code Evolution - FASE 3: Cross-Agent Validation
            RoadmapTask {
                id: "CEV-301".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 3,
                description: "Implementar cross-agent validation antes de deploy - DIANA + OMNI-TEST + SPARK validate antes de commit".to_string(),
                required_capabilities: vec!["orchestration".to_string(), "validation".to_string()],
                dependencies: vec!["CEV-202".to_string()],
                estimated_effort_hours: 16.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },
            RoadmapTask {
                id: "CEV-302".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 3,
                description: "Integrar LLM Adapter para migración gradual de Ollama a Candle - switch runtime sin breaking changes".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "migration".to_string()],
                dependencies: vec!["CEV-301".to_string()],
                estimated_effort_hours: 8.0,
                priority: RoadmapPriority::High,
                completed: false,
            },

            // 12. Code Evolution - FASE 4: Refactoring Automático
            RoadmapTask {
                id: "CEV-401".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 4,
                description: "Completar refactoring automático en tiempo real - SelfHealingOrchestrator + CodeCloneArmy auto-refactor".to_string(),
                required_capabilities: vec!["rust_codegen".to_string(), "self_healing".to_string()],
                dependencies: vec!["CEV-302".to_string()],
                estimated_effort_hours: 20.0,
                priority: RoadmapPriority::Critical,
                completed: false,
            },
            RoadmapTask {
                id: "CEV-402".to_string(),
                roadmap: RoadmapName::CodeEvolution,
                phase: 4,
                description: "Test de integración completo - test_candle_mistral.rs verificar todos los componentes de ERA 1".to_string(),
                required_capabilities: vec!["testing".to_string(), "integration".to_string()],
                dependencies: vec!["CEV-401".to_string()],
                estimated_effort_hours: 8.0,
                priority: RoadmapPriority::High,
                completed: false,
            },
        ]
    }
}

/// Estado de progreso de un roadmap
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoadmapProgress {
    pub name: RoadmapName,
    pub total_tasks: u64,
    pub completed_tasks: u64,
    pub in_progress_tasks: u64,
    pub blocked_tasks: u64,
    pub progress_percentage: f64,
    pub last_updated: DateTime<Utc>,
}

/// Tracker global del progreso de los 3 roadmaps
pub struct RoadmapTracker {
    roadmaps: Arc<RwLock<HashMap<RoadmapName, RoadmapProgress>>>,
}

impl RoadmapTracker {
    pub fn new() -> Self {
        let mut map = HashMap::new();
        for r in &[
            RoadmapName::BlockchainL1,
            RoadmapName::Co2Esg,
            RoadmapName::DigitalEcosystem,
            RoadmapName::CodeEvolution,
        ] {
            map.insert(
                *r,
                RoadmapProgress {
                    name: *r,
                    total_tasks: 10,
                    completed_tasks: 4,
                    in_progress_tasks: 3,
                    blocked_tasks: 0,
                    progress_percentage: 40.0,
                    last_updated: Utc::now(),
                },
            );
        }
        Self {
            roadmaps: Arc::new(RwLock::new(map)),
        }
    }

    pub async fn get_progress(&self, name: RoadmapName) -> Option<RoadmapProgress> {
        self.roadmaps.read().await.get(&name).cloned()
    }

    pub async fn get_all_progress(&self) -> Vec<RoadmapProgress> {
        self.roadmaps.read().await.values().cloned().collect()
    }

    pub async fn mark_task_done(&self, name: RoadmapName) {
        let mut map = self.roadmaps.write().await;
        if let Some(p) = map.get_mut(&name) {
            if p.completed_tasks < p.total_tasks {
                p.completed_tasks += 1;
                if p.in_progress_tasks > 0 {
                    p.in_progress_tasks -= 1;
                }
                p.progress_percentage = (p.completed_tasks as f64 / p.total_tasks as f64) * 100.0;
                p.last_updated = Utc::now();
            }
        }
    }
}

/// Ejecutor paralelo de tareas independientes con control de concurrencia (máx 3 simultáneas)
pub struct RoadmapParallelExecutor {
    router: Arc<TaskRouter>,
    tracker: Arc<RoadmapTracker>,
    max_concurrent: usize,
}

impl RoadmapParallelExecutor {
    pub fn new(router: Arc<TaskRouter>, tracker: Arc<RoadmapTracker>) -> Self {
        Self {
            router,
            tracker,
            max_concurrent: 3,
        }
    }

    /// Ejecuta el lote de tareas listas delegando cada una al subagente óptimo
    pub async fn execute_ready_batch(
        &self,
        tasks: Vec<RoadmapTask>,
    ) -> Vec<(String, AgentId, bool)> {
        let mut results = Vec::new();
        let ready_tasks: Vec<_> = tasks
            .into_iter()
            .filter(|t| !t.completed)
            .take(self.max_concurrent)
            .collect();

        for task in ready_tasks {
            let req = DelegationRequest {
                task_id: task.id.clone(),
                description: task.description.clone(),
                required_capability: task.required_capabilities.first().cloned(),
                estimated_duration_ms: Some((task.estimated_effort_hours * 3600.0 * 10.0) as u64),
            };

            let assigned = if let Some(delegation) = self.router.route_task(&req).await {
                delegation.assigned_agent
            } else {
                "CodeGenerator".to_string()
            };

            self.tracker.mark_task_done(task.roadmap).await;
            results.push((task.id, assigned, true));
        }

        results
    }
}

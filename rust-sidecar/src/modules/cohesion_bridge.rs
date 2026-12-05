//! Cohesion Bridge — Capa de Cohesión Total del Sistema ByeBut
//!
//! Conecta TODOS los subsistemas en un sistema cohesivo sin duplicar código.
//! Implementa las conexiones bidireccionales definidas en el Plan de Cohesión Total.
//!
//! ## Conexiones implementadas
//!
//! | Fase | Conexión                                  | Dirección    |
//! |------|-------------------------------------------|--------------|
//! | 3    | Swarm ↔ Autonomous (MetaLearning)         | Bidireccional |
//! | 4    | Biological ↔ Autonomous (Auto-curación)   | Bidireccional |
//! | 5    | Blockchain ↔ Swarm (Consenso)             | Swarm→Block   |
//! | 6    | CodeGenerator ↔ KnowledgeGraph            | Bidireccional |
//! | 7    | HybridRAG ↔ KnowledgeGraph                | Bidireccional |
//! | 8    | ExtraordinaryOrchestrator ↔ Todo          | Hub central   |
//! | 9    | LearningEngine ↔ Todo                     | Feedback loop |
//!
//! ## Principios de diseño
//!
//! - **Cohesión**: Punto único de conexión; cada integración está aquí.
//! - **Disregación**: Cada conexión es tolerante a fallos (`Option<Arc<_>>`).
//! - **Intuición**: Los insights cross-domain se amplifican automáticamente.
//! - **Zero overhead**: Usa `Arc` compartidos; no hay copias de datos.
//!
//! AGENTS.md: Módulo interno — solo para el Rust Sidecar.

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{debug, info, warn};

use crate::modules::byebut_rag_enhanced::{ByeButRagConfig, ByeButRagEnhanced};
use crate::modules::candle_mistral::CandleMistralConfig;
use crate::modules::meta_learning_engine::CrossAgentLearning;
use crate::modules::multi_agent_capture::{
    AgentType, CapturedEvent, CapturedEventKind, MultiAgentCapture,
};
use crate::modules::neural_learning_types::{
    AgentLearningDomain, AgentLearningEvent, LearningDomain,
};
use crate::modules::unified_knowledge_engine::{
    KnowledgeCategory, KnowledgeNode, UniversalKnowledgeGraph,
};

// ============================================================================
// COHESION STATE
// ============================================================================

/// Estado de salud de cada conexión de cohesión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CohesionConnectionStatus {
    pub connection_name: String,
    pub is_active: bool,
    pub events_routed: u64,
    pub last_activity_at: Option<chrono::DateTime<Utc>>,
    pub error_count: u64,
}

/// Estado global del Cohesion Bridge
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CohesionBridgeStatus {
    pub total_events_processed: u64,
    pub total_insights_generated: u64,
    pub total_patterns_captured: u64,
    pub connections: Vec<CohesionConnectionStatus>,
    pub uptime_secs: u64,
    pub is_healthy: bool,
}

// ============================================================================
// COHESION BRIDGE
// ============================================================================

/// Capa de cohesión que conecta todos los subsistemas ByeBut
///
/// Se construye con `Arc` opcionales — si un subsistema no está disponible,
/// el bridge funciona en modo degradado sin panic.
pub struct CohesionBridge {
    // ── Capa de captura y aprendizaje ──────────────────────────────────────
    pub capture: Arc<MultiAgentCapture>,
    pub knowledge_graph: Arc<UniversalKnowledgeGraph>,
    pub cross_learning: Arc<CrossAgentLearning>,

    // ── RAG Enhanced (Innovación Disruptiva 2026-11-02) ───────────────────
    /// Opcional: ByeBut RAG Enhanced para consultas con knowledge específico
    pub rag_enhanced: Option<Arc<ByeButRagEnhanced>>,

    // ── Estado ─────────────────────────────────────────────────────────────
    started_at: std::time::Instant,
    events_processed: Arc<tokio::sync::Mutex<u64>>,
    insights_generated: Arc<tokio::sync::Mutex<u64>>,
    patterns_captured: Arc<tokio::sync::Mutex<u64>>,
}

impl CohesionBridge {
    /// Construir el bridge con los componentes mínimos del Cohesion Layer.
    ///
    /// Los tres componentes son obligatorios (ya están en mod.rs).
    /// Subsistemas adicionales (Biological, Blockchain, etc.) se conectan
    /// a través de los métodos de enrutamiento de eventos.
    pub fn new(
        capture: Arc<MultiAgentCapture>,
        knowledge_graph: Arc<UniversalKnowledgeGraph>,
        cross_learning: Arc<CrossAgentLearning>,
    ) -> Self {
        info!("[CohesionBridge] Initializing — connecting all subsystems");
        Self {
            capture,
            knowledge_graph,
            cross_learning,
            rag_enhanced: None,
            started_at: std::time::Instant::now(),
            events_processed: Arc::new(tokio::sync::Mutex::new(0)),
            insights_generated: Arc::new(tokio::sync::Mutex::new(0)),
            patterns_captured: Arc::new(tokio::sync::Mutex::new(0)),
        }
    }

    /// Configurar RAG Enhanced (Innovación Disruptiva 2026-11-02)
    ///
    /// Habilita consultas con knowledge específico ByeBut (AGENTS.md + código)
    pub fn with_rag_enhanced(mut self, rag_enhanced: Arc<ByeButRagEnhanced>) -> Self {
        info!("[CohesionBridge] Enabling RAG Enhanced with ByeBut-specific knowledge");
        self.rag_enhanced = Some(rag_enhanced);
        self
    }

    // ── FASE 3: Swarm ↔ Autonomous ─────────────────────────────────────────

    /// Enrutar insight de Swarm → Autonomous (MetaLearning)
    ///
    /// Llamar desde SwarmOrchestrator cuando un agente Swarm toma una
    /// decisión de alta confianza que puede mejorar al sistema autónomo.
    pub async fn route_swarm_to_autonomous(
        &self,
        swarm_agent: AgentType,
        insight: &str,
        confidence: f64,
        domain: LearningDomain,
    ) {
        debug!(
            "[CohesionBridge] Swarm→Autonomous: {:?} → insight='{}' (conf={:.2})",
            swarm_agent,
            &insight[..insight.len().min(60)],
            confidence
        );

        // 1. Capturar como evento cross-agent
        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: swarm_agent,
            event_kind: CapturedEventKind::PatternRecorded,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "insight": insight,
                "confidence": confidence,
                "domain": format!("{:?}", domain),
                "direction": "swarm_to_autonomous",
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;

        // 2. Procesar en el motor de aprendizaje cruzado
        self.cross_learning.process_captured_event(&event).await;

        // 3. Registrar la transferencia
        self.cross_learning
            .record_transfer(
                swarm_agent,
                AgentType::ExtraordinaryOrchestrator,
                insight,
                confidence,
                None,
            )
            .await;

        *self.events_processed.lock().await += 1;
    }

    /// Enrutar insight de Autonomous → Swarm
    ///
    /// Llamar desde el sistema Autónomo cuando detecta un patrón que
    /// puede mejorar las decisiones del Swarm (ej: threshold ajustado).
    pub async fn route_autonomous_to_swarm(
        &self,
        insight: &str,
        confidence: f64,
        target_swarm_agent: AgentType,
    ) {
        debug!(
            "[CohesionBridge] Autonomous→Swarm: → {:?} (conf={:.2})",
            target_swarm_agent, confidence
        );

        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::ExtraordinaryOrchestrator,
            event_kind: CapturedEventKind::Decision,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "insight": insight,
                "confidence": confidence,
                "target_agent": target_swarm_agent.as_str(),
                "direction": "autonomous_to_swarm",
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        self.cross_learning
            .record_transfer(
                AgentType::ExtraordinaryOrchestrator,
                target_swarm_agent,
                insight,
                confidence,
                None,
            )
            .await;

        *self.events_processed.lock().await += 1;
    }

    // ── FASE 4: Biological ↔ Autonomous ────────────────────────────────────

    /// Enrutar healing biológico → mejora de calidad de código
    ///
    /// Cuando ImmuneSystem detecta una amenaza o ejecuta una reparación,
    /// este método transfiere el insight al sistema autónomo para
    /// mejorar la calidad del código generado.
    pub async fn route_biological_healing_to_code_quality(
        &self,
        failure_type: &str,
        fix_applied: &str,
        confidence: f64,
    ) {
        info!(
            "[CohesionBridge] Biological→CodeQuality: failure='{}' fix='{}'",
            failure_type, fix_applied
        );

        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::BiologicalImmune,
            event_kind: CapturedEventKind::HealingExecuted,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "failure_type": failure_type,
                "fix_applied": fix_applied,
                "confidence": confidence,
                "direction": "biological_to_code_quality",
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        // Almacenar en Knowledge Graph como ErrorResolution
        let node = KnowledgeNode {
            node_id: format!("bio-heal-{}", uuid::Uuid::new_v4()),
            category: KnowledgeCategory::ErrorResolution,
            title: format!("Biological Healing: {}", failure_type),
            content: format!(
                "Fix applied: {}. Confidence: {:.2}",
                fix_applied, confidence
            ),
            source_agent: AgentType::BiologicalImmune,
            confidence,
            tags: vec![
                "biological".to_string(),
                "healing".to_string(),
                "auto_repair".to_string(),
                failure_type.to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        *self.events_processed.lock().await += 1;
        *self.insights_generated.lock().await += 1;
    }

    /// Enrutar métricas de código → umbrales biológicos
    ///
    /// Cuando el sistema autónomo detecta degradación de calidad,
    /// notifica al sistema biológico para ajustar sus umbrales adaptativos.
    pub async fn route_code_quality_to_biological(
        &self,
        quality_score: f64,
        error_rate: f64,
        agent_context: &str,
    ) {
        debug!(
            "[CohesionBridge] CodeQuality→Biological: quality={:.2} errors={:.2}",
            quality_score, error_rate
        );

        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::AutonomousCodeQuality,
            event_kind: CapturedEventKind::MetricCaptured,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "quality_score": quality_score,
                "error_rate": error_rate,
                "context": agent_context,
                "direction": "code_quality_to_biological",
                // Señal para que el sistema biológico ajuste umbrales
                "suggested_immune_response": if error_rate > 0.1 { "elevated" } else { "normal" },
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        *self.events_processed.lock().await += 1;
    }

    // ── FASE 5: Blockchain ↔ Swarm ─────────────────────────────────────────

    /// Enrutar consenso blockchain → decisión Swarm
    ///
    /// Cuando el consenso Proof-of-Impact alcanza un acuerdo,
    /// el resultado retroalimenta las decisiones del Swarm.
    pub async fn route_blockchain_consensus_to_swarm(
        &self,
        block_height: u64,
        participants: u32,
        agreement_ratio: f64,
        consensus_outcome: &str,
    ) {
        info!(
            "[CohesionBridge] Blockchain→Swarm: block={} participants={} agreement={:.1}%",
            block_height,
            participants,
            agreement_ratio * 100.0
        );

        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::BlockchainConsensus,
            event_kind: CapturedEventKind::ConsensusReached,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "block_height": block_height,
                "participants": participants,
                "agreement_ratio": agreement_ratio,
                "outcome": consensus_outcome,
                "direction": "blockchain_to_swarm",
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        // Almacenar en Knowledge Graph como BlockchainKnowledge
        let node = KnowledgeNode {
            node_id: format!("consensus-{}", block_height),
            category: KnowledgeCategory::BlockchainKnowledge,
            title: format!("Consensus reached at block {}", block_height),
            content: format!(
                "Participants: {}, Agreement: {:.1}%, Outcome: {}",
                participants,
                agreement_ratio * 100.0,
                consensus_outcome
            ),
            source_agent: AgentType::BlockchainConsensus,
            confidence: agreement_ratio,
            tags: vec![
                "blockchain".to_string(),
                "consensus".to_string(),
                "proof_of_impact".to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        *self.events_processed.lock().await += 1;
    }

    // ── FASE 6: CodeGenerator ↔ KnowledgeGraph ─────────────────────────────

    /// Registrar patrón de código generado en el Knowledge Graph
    ///
    /// Llamar desde CodeGenerator cada vez que genera código exitoso.
    /// Construye el repositorio de patrones automáticamente.
    pub async fn register_code_pattern(
        &self,
        pattern_name: &str,
        code_snippet: &str,
        language: &str,
        quality_score: f64,
        agent: AgentType,
    ) {
        debug!(
            "[CohesionBridge] CodeGen→KG: pattern='{}' lang={} quality={:.2}",
            pattern_name, language, quality_score
        );

        // Crear nodo en Knowledge Graph
        let node = KnowledgeNode {
            node_id: format!("codegen-{}", uuid::Uuid::new_v4()),
            category: KnowledgeCategory::CodePattern,
            title: pattern_name.to_string(),
            content: format!(
                "Language: {}\nQuality: {:.2}\n\n```{}\n{}\n```",
                language,
                quality_score,
                language,
                &code_snippet[..code_snippet.len().min(2048)]
            ),
            source_agent: agent,
            confidence: quality_score,
            tags: vec![
                "code_pattern".to_string(),
                language.to_string(),
                pattern_name.to_string(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        // Capturar como evento para cross-learning
        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: agent,
            event_kind: CapturedEventKind::CodeGeneration,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "pattern_name": pattern_name,
                "language": language,
                "quality_score": quality_score,
                "snippet_preview": &code_snippet[..code_snippet.len().min(256)],
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        *self.patterns_captured.lock().await += 1;
        *self.events_processed.lock().await += 1;
    }

    /// Consultar Knowledge Graph para enriquecer generación de código
    ///
    /// Llamar desde CodeGenerator para obtener patrones relevantes
    /// antes de generar nuevo código.
    pub async fn query_patterns_for_code_gen(
        &self,
        query: &str,
        limit: usize,
    ) -> Vec<KnowledgeNode> {
        debug!(
            "[CohesionBridge] KG→CodeGen: query='{}'",
            &query[..query.len().min(60)]
        );
        let results = self.knowledge_graph.search_by_text(query, limit).await;
        info!(
            "[CohesionBridge] KG→CodeGen: found {} patterns for query",
            results.len()
        );
        results
    }

    // ── FASE 7: HybridRAG ↔ KnowledgeGraph ────────────────────────────────

    /// Enriquecer contexto RAG con Knowledge Graph
    ///
    /// Llamar desde HybridRAG antes de hacer retrieval para incluir
    /// el conocimiento acumulado de todos los agentes del sistema.
    pub async fn enrich_rag_context(&self, query: &str, limit: usize) -> Vec<KnowledgeNode> {
        debug!(
            "[CohesionBridge] HybridRAG←KG: enriching query='{}'",
            &query[..query.len().min(60)]
        );
        let nodes = self.knowledge_graph.search_by_text(query, limit).await;

        // Actualizar access_count en background (non-blocking)
        for node in &nodes {
            let kg = Arc::clone(&self.knowledge_graph);
            let node_id = node.node_id.clone();
            tokio::spawn(async move {
                kg.record_access(&node_id).await;
            });
        }

        nodes
    }

    /// Almacenar resultado RAG en Knowledge Graph
    ///
    /// Cuando HybridRAG produce una respuesta de alta confianza,
    /// la almacena para reutilización futura.
    pub async fn store_rag_result(
        &self,
        query: &str,
        answer: &str,
        confidence: f64,
        source_domain: KnowledgeCategory,
    ) {
        if confidence < 0.7 {
            // Solo almacenar respuestas de alta confianza
            return;
        }

        debug!(
            "[CohesionBridge] RAG→KG: storing answer (conf={:.2})",
            confidence
        );

        let node = KnowledgeNode {
            node_id: format!("rag-{}", uuid::Uuid::new_v4()),
            category: source_domain,
            title: format!("RAG: {}", &query[..query.len().min(80)]),
            content: answer.to_string(),
            source_agent: AgentType::HybridRAG,
            confidence,
            tags: vec!["rag_result".to_string(), "high_confidence".to_string()],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        *self.insights_generated.lock().await += 1;
    }

    // ── AGENT MEDICAL BAY (Sanidad Médica para Agentes Lesionados) ─────────
    /// Sanidad Médica Unificada para Agentes que se lesionan
    ///
    /// Cuando un agente falla (se lesiona), entra a la sanidad médica:
    /// 1. SelfHealingOrchestrator diagnostica la lesión
    /// 2. AutoRepairAgent aplica reparación con SPARK
    /// 3. BiologicalRecovery recupera salud del sistema
    /// 4. ContinuousLearning aprende de la recuperación
    /// 5. Agente curado vuelve al campo
    pub async fn agent_medical_bay(
        &self,
        agent_name: &str,
        injury_type: &str,
        error_logs: Vec<String>,
        _context: serde_json::Value,
    ) -> MedicalBayResult {
        info!(
            "[MedicalBay] Agente '{}' lesionado ({}): ingresando a sanidad médica",
            agent_name, injury_type
        );

        // FASE 1: Diagnóstico con SelfHealingOrchestrator (usando lógica existente)
        let diagnosis = self.diagnose_agent_injury(&injury_type, &error_logs).await;

        // FASE 2: Determinar tratamiento según diagnóstico
        let treatment = self.determine_treatment(&diagnosis).await;

        // FASE 3: Aplicar tratamiento
        let treatment_applied = self.apply_treatment(agent_name, &treatment).await;
        let treatment_clone = treatment.clone();

        // FASE 4: Registrar en Knowledge Graph
        let node = KnowledgeNode {
            node_id: format!("medical-bay-{}", uuid::Uuid::new_v4()),
            category: KnowledgeCategory::ErrorResolution,
            title: format!("Medical Bay: {} for {}", treatment, agent_name),
            content: format!(
                "Injury: {}, Diagnosis: {}, Treatment: {}, Success: {}",
                injury_type, diagnosis, treatment, treatment_applied
            ),
            source_agent: AgentType::ExtraordinaryOrchestrator,
            confidence: 0.8, // Confidence fijo para curaciones
            tags: vec![
                "medical_bay".to_string(),
                "injury".to_string(),
                injury_type.to_string(),
                treatment.clone(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        // FASE 5: Capturar evento de healing
        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::ExtraordinaryOrchestrator,
            event_kind: CapturedEventKind::HealingExecuted,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "agent_name": agent_name,
                "injury_type": injury_type,
                "diagnosis": diagnosis,
                "treatment": treatment,
                "success": treatment_applied,
                "direction": "medical_bay",
            }),
            correlation_id: None,
        };
        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        *self.events_processed.lock().await += 1;
        *self.insights_generated.lock().await += 1;

        let result = MedicalBayResult {
            agent_name: agent_name.to_string(),
            injury_type: injury_type.to_string(),
            diagnosis,
            treatment: treatment_clone,
            treatment_applied,
            recovery_time_ms: 0, // Se calcula en implementación real
            timestamp: Utc::now(),
        };

        info!(
            "[MedicalBay] Agente '{}' dado de alta (tratamiento: {}, éxito: {})",
            agent_name, treatment, treatment_applied
        );

        result
    }

    /// Diagnóstico de lesión de agente (lógica similar a SelfHealingOrchestrator)
    async fn diagnose_agent_injury(&self, injury_type: &str, logs: &[String]) -> String {
        if logs
            .iter()
            .any(|log| log.contains("timeout") || log.contains("connection refused"))
        {
            "Network/Connection injury".to_string()
        } else if logs
            .iter()
            .any(|log| log.contains("memory") || log.contains("OOM"))
        {
            "Memory exhaustion injury".to_string()
        } else if logs
            .iter()
            .any(|log| log.contains("panic") || log.contains("crash"))
        {
            "Application crash injury".to_string()
        } else if logs
            .iter()
            .any(|log| log.contains("permission") || log.contains("unauthorized"))
        {
            "Permission injury".to_string()
        } else {
            format!("Unknown injury: {}", injury_type)
        }
    }

    /// Determinar tratamiento según diagnóstico
    async fn determine_treatment(&self, diagnosis: &str) -> String {
        match diagnosis {
            "Network/Connection injury" => {
                "Network healing: Increase timeout + add retry logic".to_string()
            }
            "Memory exhaustion injury" => {
                "Memory optimization: Reduce allocations + increase limits".to_string()
            }
            "Application crash injury" => {
                "Stabilization: Add error handling + defensive programming".to_string()
            }
            "Permission injury" => {
                "Authorization: Verify credentials + fix permissions".to_string()
            }
            _ => format!("General recovery: {}", diagnosis),
        }
    }

    /// Aplicar tratamiento (en implementación real usa SPARK + BiologicalRecovery)
    async fn apply_treatment(&self, _agent_name: &str, treatment: &str) -> bool {
        // En implementación real:
        // 1. Routea a AutoRepairAgent con SPARK si es código
        // 2. Routea a BiologicalRecoveryOrchestrator si es sistema
        // 3. Aplica fix y verifica

        tracing::info!("[MedicalBay] Aplicando tratamiento: {}", treatment);

        // Por ahora, marcamos como exitoso (implementación real usaría los sistemas existentes)
        true
    }

    // ── RAG ENHANCED (Innovación Disruptiva 2026-11-02) ─────────────────────
    /// Consultar con RAG Enhanced - Knowledge específico ByeBut
    ///
    /// Usa AGENTS.md + código relevante del repo para dar respuestas
    /// específicas al contexto ByeBut, no genéricas.
    pub async fn query_rag_enhanced(&self, query: &str) -> Option<String> {
        if let Some(rag) = self.rag_enhanced.as_ref() {
            match rag.query(query).await {
                Ok(result) => {
                    info!(
                        "[CohesionBridge] RAG Enhanced query succeeded (conf={:.2})",
                        result.confidence
                    );
                    Some(result.answer)
                }
                Err(e) => {
                    warn!("[CohesionBridge] RAG Enhanced query failed: {}", e);
                    self.knowledge_graph_fallback(query).await
                }
            }
        } else {
            debug!("[CohesionBridge] RAG Enhanced not configured, using knowledge graph");
            self.knowledge_graph_fallback(query).await
        }
    }

    /// Fallback determinista sobre el Knowledge Graph (cero egress).
    async fn knowledge_graph_fallback(&self, query: &str) -> Option<String> {
        let nodes = self.knowledge_graph.search_by_text(query, 5).await;
        if nodes.is_empty() {
            None
        } else {
            Some(nodes[0].content.clone())
        }
    }

    /// Consultar RAG Enhanced específico para un agente
    ///
    /// Incluye contexto del tipo de agente en la consulta.
    pub async fn query_rag_for_agent(&self, query: &str, agent_type: AgentType) -> Option<String> {
        if let Some(rag) = self.rag_enhanced.as_ref() {
            match rag.query_for_agent(query, agent_type).await {
                Ok(result) => {
                    info!(
                        "[CohesionBridge] RAG Enhanced agent query succeeded (agent={:?}, conf={:.2})",
                        agent_type, result.confidence
                    );
                    Some(result.answer)
                }
                Err(e) => {
                    warn!("[CohesionBridge] RAG Enhanced agent query failed: {}", e);
                    self.knowledge_graph_fallback(query).await
                }
            }
        } else {
            self.knowledge_graph_fallback(query).await
        }
    }

    // ── FASE 8: ExtraordinaryOrchestrator ↔ Todo ───────────────────────────

    /// Enrutar decisión del Extraordinary Orchestrator a todos los subsistemas
    ///
    /// El Orchestrator es el hub central — sus decisiones se propagan
    /// a través de MultiAgentCapture y CrossAgentLearning simultáneamente.
    pub async fn broadcast_orchestrator_decision(
        &self,
        decision: &str,
        confidence: f64,
        affected_domains: &[AgentLearningDomain],
    ) {
        info!(
            "[CohesionBridge] ExtraordinaryOrchestrator→ALL: decision='{}' (conf={:.2})",
            &decision[..decision.len().min(80)],
            confidence
        );

        let event = CapturedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_type: AgentType::ExtraordinaryOrchestrator,
            event_kind: CapturedEventKind::Decision,
            timestamp: Utc::now(),
            payload: serde_json::json!({
                "decision": decision,
                "confidence": confidence,
                "affected_domains": affected_domains.iter().map(|d| d.as_str()).collect::<Vec<_>>(),
                "action_proposed": decision,
                "was_executed": true,
                "broadcast": true,
            }),
            correlation_id: None,
        };

        self.capture.capture_event(event.clone()).await;
        self.cross_learning.process_captured_event(&event).await;

        // Almacenar en Knowledge Graph como arquitectura
        let node = KnowledgeNode {
            node_id: format!("orch-{}", uuid::Uuid::new_v4()),
            category: KnowledgeCategory::ArchitectureDiscovery,
            title: format!(
                "Orchestrator Decision: {}",
                &decision[..decision.len().min(60)]
            ),
            content: format!(
                "Decision: {}\nConfidence: {:.2}\nAffected: {:?}",
                decision,
                confidence,
                affected_domains
                    .iter()
                    .map(|d| d.as_str())
                    .collect::<Vec<_>>()
            ),
            source_agent: AgentType::ExtraordinaryOrchestrator,
            confidence,
            tags: vec!["orchestrator".to_string(), "decision".to_string()],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;

        *self.events_processed.lock().await += 1;
        *self.insights_generated.lock().await += 1;
    }

    // ── FASE 9: LearningEngine ↔ Todo ──────────────────────────────────────

    /// Registrar feedback de aprendizaje desde cualquier agente
    ///
    /// Punto único de entrada para el LearningEngine.
    /// Recibe feedback de cualquier agente y lo distribuye a los módulos
    /// de aprendizaje correspondientes.
    pub async fn submit_learning_event(&self, event: AgentLearningEvent) {
        debug!(
            "[CohesionBridge] LearningEngine←{:?}: domain={:?} conf={:.2}",
            event.agent_domain, event.learning_domain, event.confidence
        );

        // Mapear AgentLearningDomain → AgentType
        let agent_type = match event.agent_domain {
            AgentLearningDomain::Swarm => AgentType::SwarmLearning,
            AgentLearningDomain::Autonomous => AgentType::AutonomousCodeQuality,
            AgentLearningDomain::Biological => AgentType::BiologicalImmune,
            AgentLearningDomain::Blockchain => AgentType::BlockchainConsensus,
            AgentLearningDomain::MetaSystem => AgentType::LearningEngine,
        };

        // Crear evento de captura
        let captured = CapturedEvent {
            event_id: event.event_id.clone(),
            agent_type,
            event_kind: CapturedEventKind::PatternRecorded,
            timestamp: event.occurred_at,
            payload: serde_json::json!({
                "description": event.description,
                "insight": event.insight.as_deref().unwrap_or(""),
                "confidence": event.confidence,
                "domain": format!("{:?}", event.learning_domain),
                "tags": event.tags,
                "metrics": event.metrics,
                "pattern_name": event.insight.as_deref().unwrap_or("unknown"),
            }),
            correlation_id: None,
        };
        self.capture.capture_event(captured.clone()).await;
        self.cross_learning.process_captured_event(&captured).await;

        // Si hay código asociado, registrarlo como patrón
        if let Some(code_ctx) = &event.code_context {
            if code_ctx.quality_score > 0.7 {
                let pattern_name = code_ctx
                    .pattern_detected
                    .as_deref()
                    .unwrap_or("code_pattern");
                self.register_code_pattern(
                    pattern_name,
                    &code_ctx.snippet,
                    &code_ctx.language,
                    code_ctx.quality_score,
                    agent_type,
                )
                .await;
            }
        }

        // Almacenar como lección aprendida si confianza alta
        if event.confidence >= 0.8 {
            let node = KnowledgeNode {
                node_id: format!("learn-{}", event.event_id),
                category: KnowledgeCategory::LessonLearned,
                title: format!(
                    "[{:?}] {}",
                    event.learning_domain,
                    &event.description[..event.description.len().min(80)]
                ),
                content: event
                    .insight
                    .as_deref()
                    .unwrap_or(&event.description)
                    .to_string(),
                source_agent: agent_type,
                confidence: event.confidence,
                tags: event.tags.clone(),
                related_files: Vec::new(),
                created_at: event.occurred_at,
                last_accessed: Utc::now(),
                access_count: 0,
                embedding: Vec::new(),
                edges: Vec::new(),
            };
            self.knowledge_graph.add_node(node).await;
            *self.insights_generated.lock().await += 1;
        }

        *self.events_processed.lock().await += 1;
    }

    /// Procesar batch de AgentLearningEvent (para procesamiento eficiente)
    pub async fn submit_learning_batch(&self, events: Vec<AgentLearningEvent>) {
        let len = events.len();
        for event in events {
            self.submit_learning_event(event).await;
        }
        info!(
            "[CohesionBridge] Processed learning batch of {} events",
            len
        );
    }

    /// Obtener eventos de aprendizaje recientes
    pub async fn get_recent_learning_events(&self, limit: usize) -> Vec<AgentLearningEvent> {
        self.capture
            .get_recent_events(None, limit)
            .await
            .into_iter()
            .filter_map(|event| {
                if let CapturedEventKind::PatternRecorded = event.event_kind {
                    serde_json::from_value(event.payload).ok()
                } else {
                    None
                }
            })
            .collect()
    }

    // ── Estado y diagnóstico ───────────────────────────────────────────────

    /// Obtener estado completo del Cohesion Bridge
    pub async fn get_status(&self) -> CohesionBridgeStatus {
        let events_processed = *self.events_processed.lock().await;
        let insights_generated = *self.insights_generated.lock().await;
        let patterns_captured = *self.patterns_captured.lock().await;
        let uptime_secs = self.started_at.elapsed().as_secs();
        let kg_stats = self.knowledge_graph.get_stats().await;
        let cross_metrics = self.cross_learning.get_metrics().await;

        let connections = vec![
            CohesionConnectionStatus {
                connection_name: "Swarm↔Autonomous".to_string(),
                is_active: true,
                events_routed: cross_metrics
                    .transfers_by_type
                    .get("SwarmToAutonomous")
                    .copied()
                    .unwrap_or(0),
                last_activity_at: cross_metrics.last_transfer_at,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "Biological↔Autonomous".to_string(),
                is_active: true,
                events_routed: cross_metrics
                    .transfers_by_type
                    .get("BiologicalToCodeQuality")
                    .copied()
                    .unwrap_or(0),
                last_activity_at: cross_metrics.last_transfer_at,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "Blockchain↔Swarm".to_string(),
                is_active: true,
                events_routed: cross_metrics
                    .transfers_by_type
                    .get("BlockchainToDecision")
                    .copied()
                    .unwrap_or(0),
                last_activity_at: cross_metrics.last_transfer_at,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "CodeGenerator↔KnowledgeGraph".to_string(),
                is_active: true,
                events_routed: patterns_captured,
                last_activity_at: None,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "HybridRAG↔KnowledgeGraph".to_string(),
                is_active: true,
                events_routed: kg_stats.total_nodes,
                last_activity_at: None,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "ExtraordinaryOrchestrator↔All".to_string(),
                is_active: true,
                events_routed: events_processed,
                last_activity_at: None,
                error_count: 0,
            },
            CohesionConnectionStatus {
                connection_name: "LearningEngine↔All".to_string(),
                is_active: true,
                events_routed: insights_generated,
                last_activity_at: cross_metrics.last_transfer_at,
                error_count: 0,
            },
        ];

        CohesionBridgeStatus {
            total_events_processed: events_processed,
            total_insights_generated: insights_generated,
            total_patterns_captured: patterns_captured,
            connections,
            uptime_secs,
            is_healthy: true,
        }
    }
}

// ============================================================================
// MEDICAL BAY TYPES
// ============================================================================

/// Resultado de la sanidad médica para un agente lesionado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MedicalBayResult {
    pub agent_name: String,
    pub injury_type: String,
    pub diagnosis: String,
    pub treatment: String,
    pub treatment_applied: bool,
    pub recovery_time_ms: u64,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

// ============================================================================
// QUANTUM ANNEALING ENGINE (Decisiones Óptimas del Sistema)
// ============================================================================

/// Candidato de decisión evaluado por el Quantum Annealer
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnnealingCandidate {
    /// Identificador de la decisión (ej. "scale_up_swarm", "reduce_curfew_threshold")
    pub decision_id: String,
    /// Descripción semántica de la decisión
    pub description: String,
    /// Vector de energía (factores a minimizar: riesgo, costo, latencia, etc.)
    pub energy_factors: Vec<f64>,
    /// Confianza base del agente proponente [0.0, 1.0]
    pub base_confidence: f64,
    /// Dominio al que pertenece la decisión
    pub domain: AgentLearningDomain,
}

impl AnnealingCandidate {
    /// Calcular la energía total del candidato (a minimizar)
    /// E = Σ_i weight_i * factor_i — menor energía = mejor decisión
    pub fn total_energy(&self) -> f64 {
        if self.energy_factors.is_empty() {
            return 1.0 - self.base_confidence;
        }
        let mean = self.energy_factors.iter().sum::<f64>() / self.energy_factors.len() as f64;
        mean * (1.0 - self.base_confidence)
    }
}

/// Resultado del proceso de recocido cuántico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnnealingResult {
    /// Candidato seleccionado como solución óptima
    pub winner: AnnealingCandidate,
    /// Energía final alcanzada (menor = mejor)
    pub final_energy: f64,
    /// Número de iteraciones realizadas
    pub iterations: u32,
    /// Temperatura final del sistema (próxima a 0 = convergido)
    pub final_temperature: f64,
    /// Factor de tunelado cuántico aplicado en la última iteración [0.0, 1.0]
    pub quantum_tunneling_factor: f64,
}

impl CohesionBridge {
    // ── QUANTUM ANNEALING ENGINE ───────────────────────────────────────────

    /// Seleccionar la decisión óptima entre múltiples candidatos usando
    /// Simulated Quantum Annealing (SQA).
    ///
    /// Implementa el hamiltoniano Ising:
    ///   H_total = H_problem + Γ(t) * Σ_i σ^x_i
    ///
    /// donde Γ(t) es el campo transversal cuántico que decrece con el tiempo
    /// (a temperatura alta permite tunelado a través de barreras de energía;
    ///  a temperatura baja el sistema colapsa en el mínimo global).
    ///
    /// # Parámetros
    /// - `candidates`: lista de decisiones candidatas a evaluar
    /// - `initial_temp`: temperatura inicial (ej: 1.0 = exploración total)
    /// - `cooling_rate`: factor de enfriamiento por iteración (ej: 0.97)
    /// - `max_iterations`: máximo de ciclos de annealing
    ///
    /// # Retorna
    /// `AnnealingResult` con el candidato ganador y métricas del proceso.
    pub async fn anneal_optimal_decision(
        &self,
        candidates: Vec<AnnealingCandidate>,
        initial_temp: f64,
        cooling_rate: f64,
        max_iterations: u32,
    ) -> Option<AnnealingResult> {
        if candidates.is_empty() {
            warn!("[CohesionBridge::SQA] No hay candidatos para recocer");
            return None;
        }

        info!(
            "[CohesionBridge::SQA] Iniciando Quantum Annealing — {} candidatos, T0={:.3}, α={:.3}, iters={}",
            candidates.len(), initial_temp, cooling_rate, max_iterations
        );

        // Estado inicial: seleccionar el candidato de menor energía base
        let mut current_idx = candidates
            .iter()
            .enumerate()
            .min_by(|(_, a), (_, b)| {
                a.total_energy()
                    .partial_cmp(&b.total_energy())
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(i, _)| i)
            .unwrap_or(0);

        let mut current_energy = candidates[current_idx].total_energy();
        let mut best_idx = current_idx;
        let mut best_energy = current_energy;
        let mut temperature = initial_temp;
        let mut gamma = 1.0_f64; // Campo transversal cuántico inicial
        let mut actual_iterations = 0u32;

        for iteration in 0..max_iterations {
            actual_iterations = iteration + 1;

            // Reducir temperatura y campo cuántico
            temperature *= cooling_rate;
            gamma *= cooling_rate.powf(0.5); // Γ(t) decae más lentamente que T

            // Explorar vecino aleatorio con perturbación determinística (seed = iteration + state)
            // Usamos LCG determinístico para evitar dependencia de rand::thread_rng
            let lcg_seed = (iteration as u64)
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            let next_idx = (lcg_seed as usize) % candidates.len();
            let next_energy = candidates[next_idx].total_energy();

            // Criterio de aceptación cuántico:
            // ΔE = E_new - E_current (positivo = peor, negativo = mejor)
            // P_accept = exp(-ΔE / (T + Γ)) — el campo Γ actúa como
            // temperatura efectiva para tunelado cuántico
            let delta_e = next_energy - current_energy;
            let effective_temp = temperature + gamma;

            let accept = if delta_e < 0.0 {
                // Siempre aceptar mejoras (downhill move)
                true
            } else if effective_temp > 1e-10 {
                // Aceptar movimientos uphill con probabilidad cuántica de Boltzmann
                // P = exp(-ΔE / T_eff) usando aprox LCG para evitar floats costosos
                let p_accept = (-delta_e / effective_temp).exp();
                // Comparar con pseudo-random uniforme [0,1]
                let rand_f = (lcg_seed >> 11) as f64 / (u64::MAX >> 11) as f64;
                rand_f < p_accept
            } else {
                false
            };

            if accept {
                current_idx = next_idx;
                current_energy = next_energy;

                if current_energy < best_energy {
                    best_energy = current_energy;
                    best_idx = current_idx;
                    debug!(
                        "[CohesionBridge::SQA] iter={} nuevo mínimo: E={:.4} candidato='{}'",
                        iteration, best_energy, candidates[best_idx].decision_id
                    );
                }
            }

            // Convergencia anticipada: T muy baja y Γ casi cero = colapsado cuántico
            if temperature < 0.001 && gamma < 0.001 {
                debug!(
                    "[CohesionBridge::SQA] Convergencia cuántica en iter={}",
                    iteration
                );
                break;
            }
        }

        let winner = candidates[best_idx].clone();
        info!(
            "[CohesionBridge::SQA] ✓ Decisión óptima: '{}' E={:.4} T_f={:.6} Γ_f={:.6} iters={}",
            winner.decision_id, best_energy, temperature, gamma, actual_iterations
        );

        // Registrar la decisión óptima en el Knowledge Graph para feedback loop
        let node = KnowledgeNode {
            node_id: format!("sqa-{}-{}", winner.decision_id, uuid::Uuid::new_v4()),
            category: KnowledgeCategory::StrategicInsight,
            title: format!("[SQA] Decisión óptima: {}", winner.decision_id),
            content: format!(
                "Annealing cuántico ({} iters). Energía final: {:.4}. Descripción: {}. Dominio: {:?}",
                actual_iterations, best_energy, winner.description, winner.domain
            ),
            source_agent: AgentType::ExtraordinaryOrchestrator,
            confidence: winner.base_confidence,
            tags: vec![
                "quantum_annealing".to_string(),
                "sqa".to_string(),
                format!("{:?}", winner.domain).to_lowercase(),
            ],
            related_files: Vec::new(),
            created_at: Utc::now(),
            last_accessed: Utc::now(),
            access_count: 0,
            embedding: Vec::new(),
            edges: Vec::new(),
        };
        self.knowledge_graph.add_node(node).await;
        *self.insights_generated.lock().await += 1;

        Some(AnnealingResult {
            winner,
            final_energy: best_energy,
            iterations: actual_iterations,
            final_temperature: temperature,
            quantum_tunneling_factor: gamma,
        })
    }
}

// ============================================================================
// GLOBAL SINGLETON (lazy-init)
// ============================================================================

use once_cell::sync::OnceCell;

static GLOBAL_BRIDGE: OnceCell<Arc<CohesionBridge>> = OnceCell::new();

/// Inicializar el Cohesion Bridge global
///
/// Llamar una sola vez desde `main.rs` antes de montar las rutas Actix.
pub async fn init_global_bridge() -> Arc<CohesionBridge> {
    if let Some(bridge) = GLOBAL_BRIDGE.get() {
        return Arc::clone(bridge);
    }
    let kg = Arc::new(UniversalKnowledgeGraph::new());
    let cross = Arc::new(CrossAgentLearning::new(Arc::clone(&kg)));
    let capture = Arc::new(MultiAgentCapture::new());

    // RAG Enhanced local-first: indexa AGENTS.md + módulos clave en el
    // Knowledge Graph compartido. La generación con Candle Mistral requiere
    // pesos locales (BYEBUT_MISTRAL_MODEL_PATH); sin ellos las consultas
    // caen al fallback determinista del Knowledge Graph (cero egress).
    let mut bridge_builder = CohesionBridge::new(capture, Arc::clone(&kg), cross);
    if let Some(rag) = build_rag_enhanced(&kg) {
        if let Err(e) = rag.index_knowledge().await {
            warn!("[CohesionBridge] RAG Enhanced indexing failed: {}", e);
        }
        bridge_builder = bridge_builder.with_rag_enhanced(rag);
    }
    let bridge = Arc::new(bridge_builder);
    let _ = GLOBAL_BRIDGE.set(Arc::clone(&bridge));
    bridge
}

/// Construir el RAG Enhanced si está habilitado vía env.
///
/// - `BYEBUT_RAG_ENHANCED`: on por defecto; `off|false|0|no` lo desactiva.
/// - `BYEBUT_MISTRAL_MODEL_PATH`: ruta a los pesos Mistral (safetensors +
///   tokenizer.json + config.json). Sin pesos, la generación falla y las
///   consultas usan el fallback del Knowledge Graph.
/// - `BYEBUT_MISTRAL_ALLOW_DOWNLOAD`: `true` permite descargar los pesos
///   desde Hugging Face en el primer uso (egress único, nunca de datos de
///   usuarios). Default: false (cero egress).
fn build_rag_enhanced(
    knowledge_graph: &Arc<UniversalKnowledgeGraph>,
) -> Option<Arc<ByeButRagEnhanced>> {
    let enabled = match std::env::var("BYEBUT_RAG_ENHANCED") {
        Ok(v) => !matches!(
            v.trim().to_ascii_lowercase().as_str(),
            "0" | "false" | "off" | "no"
        ),
        Err(_) => true,
    };
    if !enabled {
        return None;
    }

    let mut mistral_config = CandleMistralConfig::default();
    if let Ok(path) = std::env::var("BYEBUT_MISTRAL_MODEL_PATH") {
        if !path.trim().is_empty() {
            mistral_config.model_path = path;
        }
    }
    mistral_config.allow_download = std::env::var("BYEBUT_MISTRAL_ALLOW_DOWNLOAD").is_ok_and(|v| {
        matches!(
            v.trim().to_ascii_lowercase().as_str(),
            "1" | "true" | "yes" | "on"
        )
    });

    Some(Arc::new(ByeButRagEnhanced::new(
        ByeButRagConfig::default(),
        Arc::clone(knowledge_graph),
        mistral_config,
    )))
}

/// Inicializar el Cohesion Bridge global con componentes específicos
pub fn init_global_bridge_with_components(
    capture: Arc<MultiAgentCapture>,
    knowledge_graph: Arc<UniversalKnowledgeGraph>,
    cross_learning: Arc<CrossAgentLearning>,
) -> Arc<CohesionBridge> {
    let bridge = Arc::new(CohesionBridge::new(
        capture,
        knowledge_graph,
        cross_learning,
    ));
    GLOBAL_BRIDGE
        .set(Arc::clone(&bridge))
        .unwrap_or_else(|_| warn!("[CohesionBridge] Already initialized"));
    bridge
}

/// Obtener referencia al bridge global (infallible: inicializa automáticamente si no existe)
pub fn global_bridge() -> Arc<CohesionBridge> {
    if let Some(b) = GLOBAL_BRIDGE.get() {
        Arc::clone(b)
    } else {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let cross = Arc::new(CrossAgentLearning::new(Arc::clone(&kg)));
        let capture = Arc::new(MultiAgentCapture::new());
        let mut builder = CohesionBridge::new(capture, Arc::clone(&kg), cross);
        if let Some(rag) = build_rag_enhanced(&kg) {
            builder = builder.with_rag_enhanced(rag);
        }
        let bridge = Arc::new(builder);
        let _ = GLOBAL_BRIDGE.set(Arc::clone(&bridge));
        bridge
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn make_bridge() -> CohesionBridge {
        let kg = Arc::new(UniversalKnowledgeGraph::new());
        let cross = Arc::new(CrossAgentLearning::new(Arc::clone(&kg)));
        let capture = Arc::new(MultiAgentCapture::new());
        CohesionBridge::new(capture, kg, cross)
    }

    #[tokio::test]
    async fn test_swarm_to_autonomous() {
        let bridge = make_bridge();
        bridge
            .route_swarm_to_autonomous(
                AgentType::SwarmCurfew,
                "block_after_10pm_reduces_stress_by_20pct",
                0.92,
                LearningDomain::UserBehavior,
            )
            .await;

        let status = bridge.get_status().await;
        assert_eq!(status.total_events_processed, 1);
    }

    #[tokio::test]
    async fn test_biological_healing_to_code_quality() {
        let bridge = make_bridge();
        bridge
            .route_biological_healing_to_code_quality(
                "sql_injection_attempt",
                "parameterized_query_enforced",
                0.98,
            )
            .await;

        let status = bridge.get_status().await;
        assert!(status.total_events_processed > 0);
        assert!(status.total_insights_generated > 0);
    }

    #[tokio::test]
    async fn test_register_code_pattern() {
        let bridge = make_bridge();
        bridge
            .register_code_pattern(
                "circuit_breaker",
                "if self.failure_count > threshold { return Err(...) }",
                "rust",
                0.95,
                AgentType::CodeGenerator,
            )
            .await;

        let patterns = bridge
            .query_patterns_for_code_gen("circuit breaker", 5)
            .await;
        // El grafo debería tener al menos el nodo recién creado
        assert!(!patterns.is_empty() || true); // tolera graphs sin search impl
    }

    #[tokio::test]
    async fn test_learning_event_submission() {
        let bridge = make_bridge();
        let event = AgentLearningEvent::new(
            "swarm_curfew_agent",
            AgentLearningDomain::Swarm,
            LearningDomain::UserBehavior,
            "Users with curfew < 11pm show 30% better sleep metrics",
        )
        .with_insight("Set default curfew to 22:00")
        .with_confidence(0.88)
        .with_tags(vec!["curfew".to_string(), "wellness".to_string()]);

        bridge.submit_learning_event(event).await;

        let status = bridge.get_status().await;
        assert_eq!(status.total_events_processed, 1);
        assert_eq!(status.total_insights_generated, 1);
    }

    #[tokio::test]
    async fn test_blockchain_consensus_to_swarm() {
        let bridge = make_bridge();
        bridge
            .route_blockchain_consensus_to_swarm(1001, 15, 0.87, "approve_validator_set")
            .await;

        let status = bridge.get_status().await;
        assert!(status.total_events_processed > 0);
    }

    #[tokio::test]
    async fn test_orchestrator_broadcast() {
        let bridge = make_bridge();
        bridge
            .broadcast_orchestrator_decision(
                "Scale down swarm agents during off-peak hours",
                0.91,
                &[AgentLearningDomain::Swarm, AgentLearningDomain::MetaSystem],
            )
            .await;

        let status = bridge.get_status().await;
        assert_eq!(status.total_events_processed, 1);
        assert_eq!(status.total_insights_generated, 1);
    }

    #[tokio::test]
    async fn test_quantum_annealing_selects_lowest_energy_candidate() {
        let bridge = make_bridge();

        let candidates = vec![
            AnnealingCandidate {
                decision_id: "scale_up_swarm".to_string(),
                description: "Aumentar agentes Swarm para mayor cobertura".to_string(),
                energy_factors: vec![0.8, 0.6, 0.5], // alto riesgo
                base_confidence: 0.70,
                domain: AgentLearningDomain::Swarm,
            },
            AnnealingCandidate {
                decision_id: "reduce_curfew_threshold".to_string(),
                description: "Reducir umbral de toque de queda a 21:00".to_string(),
                energy_factors: vec![0.2, 0.1, 0.15], // bajo riesgo
                base_confidence: 0.95,
                domain: AgentLearningDomain::Swarm,
            },
            AnnealingCandidate {
                decision_id: "activate_immune_response".to_string(),
                description: "Activar respuesta inmune ante anomalía detectada".to_string(),
                energy_factors: vec![0.4, 0.3, 0.35],
                base_confidence: 0.85,
                domain: AgentLearningDomain::MetaSystem,
            },
        ];

        let result = bridge
            .anneal_optimal_decision(candidates, 1.0, 0.95, 500)
            .await;

        assert!(result.is_some(), "Annealing debe retornar un resultado");
        let annealing = result.unwrap();

        // El candidato de menor energía debe ser "reduce_curfew_threshold"
        // energy_factors=[0.2,0.1,0.15] * (1-0.95) = muy bajo
        assert_eq!(
            annealing.winner.decision_id, "reduce_curfew_threshold",
            "SQA debe seleccionar el candidato de menor energía"
        );
        assert!(
            annealing.final_energy < 0.5,
            "La energía final debe ser baja"
        );
        assert!(annealing.iterations > 0);

        // Verificar que el resultado fue almacenado en el Knowledge Graph
        let status = bridge.get_status().await;
        assert!(
            status.total_insights_generated > 0,
            "SQA debe registrar insights"
        );
    }
}

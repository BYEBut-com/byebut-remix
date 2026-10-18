//! Neural Learning Types - Tipos base para el sistema de aprendizaje neural
//!
//! Este módulo define los tipos core para el sistema de aprendizaje que permite
//! al código Rust aprender del agente (Devin, Kiro, etc.) de forma programática.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

// ============================================================================
// DOMINIOS DE APRENDIZAJE
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LearningDomain {
    RoadmapBlockchain,  // ByeBut Chain L1 - Proof-of-Impact
    RoadmapCO2,         // Carbon Credits y ESG
    RoadmapEcosystem,   // Bienestar Digital + Ecosistema
    CodebasePatterns,   // Patrones de código y arquitectura
    TechnicalKnowledge, // Conocimiento técnico (Rust, React, Supabase, etc.)
    SystemOptimization, // Optimización de sistemas
    Security,           // Seguridad y compliance
    Performance,        // Performance y scalabilidad
    BusinessLogic,      // Lógica de negocio de ByeBut
    UserBehavior,       // Comportamiento de usuario
}

impl LearningDomain {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "roadmap_blockchain" | "blockchain" | "byebut_chain" => {
                Some(LearningDomain::RoadmapBlockchain)
            }
            "roadmap_co2" | "co2" | "carbon" | "esg" => Some(LearningDomain::RoadmapCO2),
            "roadmap_ecosystem" | "ecosystem" | "wellbeing" => {
                Some(LearningDomain::RoadmapEcosystem)
            }
            "codebase" | "patterns" | "architecture" => Some(LearningDomain::CodebasePatterns),
            "technical" | "rust" | "react" | "supabase" => Some(LearningDomain::TechnicalKnowledge),
            "optimization" | "system" => Some(LearningDomain::SystemOptimization),
            "security" | "compliance" => Some(LearningDomain::Security),
            "performance" | "scalability" => Some(LearningDomain::Performance),
            "business" | "logic" => Some(LearningDomain::BusinessLogic),
            "user" | "behavior" => Some(LearningDomain::UserBehavior),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            LearningDomain::RoadmapBlockchain => "roadmap_blockchain",
            LearningDomain::RoadmapCO2 => "roadmap_co2",
            LearningDomain::RoadmapEcosystem => "roadmap_ecosystem",
            LearningDomain::CodebasePatterns => "codebase_patterns",
            LearningDomain::TechnicalKnowledge => "technical_knowledge",
            LearningDomain::SystemOptimization => "system_optimization",
            LearningDomain::Security => "security",
            LearningDomain::Performance => "performance",
            LearningDomain::BusinessLogic => "business_logic",
            LearningDomain::UserBehavior => "user_behavior",
        }
    }
}

// ============================================================================
// NIVELES DE URGENCIA
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UrgencyLevel {
    Critical, // 0.8-1.0 - Requiere respuesta inmediata (WebSocket)
    High,     // 0.6-0.8 - Alta prioridad (HTTP)
    Medium,   // 0.4-0.6 - Prioridad media (Queue o HTTP)
    Low,      // 0.0-0.4 - Prioridad baja (Queue o Local)
}

impl UrgencyLevel {
    pub fn score(&self) -> f64 {
        match self {
            UrgencyLevel::Critical => 0.9,
            UrgencyLevel::High => 0.7,
            UrgencyLevel::Medium => 0.5,
            UrgencyLevel::Low => 0.2,
        }
    }

    pub fn from_score(score: f64) -> Self {
        if score >= 0.8 {
            UrgencyLevel::Critical
        } else if score >= 0.6 {
            UrgencyLevel::High
        } else if score >= 0.4 {
            UrgencyLevel::Medium
        } else {
            UrgencyLevel::Low
        }
    }
}

// ============================================================================
// MODALIDADES DE APRENDIZAJE
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Modality {
    WebSocket,    // Real-time bidireccional
    Http,         // REST API
    Queue,        // Batch processing
    LocalScraper, // Scraping local-first
}

impl Modality {
    pub fn as_str(&self) -> &'static str {
        match self {
            Modality::WebSocket => "websocket",
            Modality::Http => "http",
            Modality::Queue => "queue",
            Modality::LocalScraper => "local_scraper",
        }
    }
}

// ============================================================================
// TIPOS DE RESPUESTA
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResponseType {
    Guidance,       // Guía general
    CodeSnippet,    // Snippet de código
    StepByStep,     // Pasos secuenciales
    Explanation,    // Explicación conceptual
    Validation,     // Validación de decisiones
    Recommendation, // Recomendación de acción
}

// ============================================================================
// REQUEST DE APRENDIZAJE
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningRequest {
    pub request_id: String,
    pub domain: LearningDomain,
    pub question: String,
    pub context: LearningContext,
    pub urgency: UrgencyLevel,
    pub modalities_allowed: Vec<Modality>,
    pub expected_response_type: ResponseType,
    pub metadata: HashMap<String, String>,
    pub created_at: DateTime<Utc>,
}

impl LearningRequest {
    pub fn new(domain: LearningDomain, question: String) -> Self {
        Self {
            request_id: Uuid::new_v4().to_string(),
            domain,
            question,
            context: LearningContext::default(),
            urgency: UrgencyLevel::Medium,
            modalities_allowed: vec![Modality::Http, Modality::Queue],
            expected_response_type: ResponseType::Guidance,
            metadata: HashMap::new(),
            created_at: Utc::now(),
        }
    }

    pub fn with_urgency(mut self, urgency: UrgencyLevel) -> Self {
        self.urgency = urgency;
        self
    }

    pub fn with_context(mut self, context: LearningContext) -> Self {
        self.context = context;
        self
    }

    pub fn with_modality(mut self, modality: Modality) -> Self {
        self.modalities_allowed = vec![modality];
        self
    }

    pub fn with_metadata(mut self, key: String, value: String) -> Self {
        self.metadata.insert(key, value);
        self
    }
}

// ============================================================================
// CONTEXTO DE APRENDIZAJE
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningContext {
    pub current_file: Option<String>,
    pub current_function: Option<String>,
    pub code_snippet: Option<String>,
    pub execution_state: Option<String>,
    pub roadmap_id: Option<String>,
    pub roadmap_step: Option<String>,
    pub error_message: Option<String>,
    pub related_files: Vec<String>,
    pub metrics: HashMap<String, f64>,
}

impl Default for LearningContext {
    fn default() -> Self {
        Self {
            current_file: None,
            current_function: None,
            code_snippet: None,
            execution_state: None,
            roadmap_id: None,
            roadmap_step: None,
            error_message: None,
            related_files: Vec::new(),
            metrics: HashMap::new(),
        }
    }
}

impl LearningContext {
    pub fn from_roadmap(roadmap_id: String, step: String) -> Self {
        Self {
            roadmap_id: Some(roadmap_id),
            roadmap_step: Some(step),
            ..Default::default()
        }
    }

    pub fn from_code(file: String, function: String, snippet: String) -> Self {
        Self {
            current_file: Some(file),
            current_function: Some(function),
            code_snippet: Some(snippet),
            ..Default::default()
        }
    }
}

// ============================================================================
// RESPUESTA DE APRENDIZAJE
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningResponse {
    pub request_id: String,
    pub answer: String,
    pub confidence: f64,
    pub sources: Vec<Source>,
    pub reasoning: Vec<String>,
    pub action_items: Vec<ActionItem>,
    pub learned_at: DateTime<Utc>,
    pub modality_used: Modality,
    pub latency_ms: u64,
    pub modality_score: f64,
    pub metadata: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Source {
    pub name: String,
    pub url: Option<String>,
    pub relevance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionItem {
    pub description: String,
    pub priority: UrgencyLevel,
    pub estimated_effort: Option<String>,
}

impl LearningResponse {
    pub fn new(request_id: String, answer: String, modality: Modality) -> Self {
        Self {
            request_id,
            answer,
            confidence: 0.5,
            sources: Vec::new(),
            reasoning: Vec::new(),
            action_items: Vec::new(),
            learned_at: Utc::now(),
            modality_used: modality,
            latency_ms: 0,
            modality_score: 0.5,
            metadata: HashMap::new(),
        }
    }

    pub fn with_confidence(mut self, confidence: f64) -> Self {
        self.confidence = confidence.clamp(0.0, 1.0);
        self
    }

    pub fn with_source(mut self, source: Source) -> Self {
        self.sources.push(source);
        self
    }

    pub fn with_reasoning(mut self, reasoning: String) -> Self {
        self.reasoning.push(reasoning);
        self
    }

    pub fn with_action_item(mut self, action: ActionItem) -> Self {
        self.action_items.push(action);
        self
    }

    pub fn with_latency(mut self, latency_ms: u64) -> Self {
        self.latency_ms = latency_ms;
        self
    }
}

// ============================================================================
// SCORE DE CONTEXTO (para decisiones adaptativas)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextScore {
    pub urgency: f64,          // 0-1
    pub complexity: f64,       // 0-1
    pub cost_sensitivity: f64, // 0-1
    pub recommended_modality: Modality,
    pub confidence: f64, // 0-1
}

// ============================================================================
// ROADMAP CONTEXT (específico para roadmaps)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoadmapContext {
    pub roadmap_id: String,
    pub current_step: String,
    pub completed_steps: Vec<String>,
    pub pending_steps: Vec<String>,
    pub execution_metrics: HashMap<String, f64>,
    pub last_execution_result: Option<String>,
}

impl RoadmapContext {
    pub fn summary(&self) -> String {
        format!(
            "Roadmap '{}': paso '{}', {} completados, {} pendientes",
            self.roadmap_id,
            self.current_step,
            self.completed_steps.len(),
            self.pending_steps.len()
        )
    }
}

// ============================================================================
// ROADMAP GUIDANCE (respuesta específica para roadmaps)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoadmapGuidance {
    pub roadmap_id: String,
    pub current_step: String,
    pub next_steps: Vec<String>,
    pub code_examples: Vec<String>,
    pub potential_issues: Vec<String>,
    pub recommendations: Vec<String>,
    pub estimated_effort: Option<String>,
    pub confidence: f64,
}

// ============================================================================
// LEARNING INSIGHT (para persistencia)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningInsight {
    pub id: String,
    pub domain: LearningDomain,
    pub question: String,
    pub answer: String,
    pub confidence: f64,
    pub sources: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub last_accessed: DateTime<Utc>,
    pub access_count: u64,
    pub tags: Vec<String>,
    pub roadmap_context: Option<RoadmapContext>,
}

impl LearningInsight {
    pub fn new(domain: LearningDomain, question: String, answer: String) -> Self {
        let now = Utc::now();
        Self {
            id: Uuid::new_v4().to_string(),
            domain,
            question,
            answer,
            confidence: 0.5,
            sources: Vec::new(),
            created_at: now,
            last_accessed: now,
            access_count: 0,
            tags: Vec::new(),
            roadmap_context: None,
        }
    }

    pub fn with_tags(mut self, tags: Vec<String>) -> Self {
        self.tags = tags;
        self
    }

    pub fn with_roadmap_context(mut self, context: RoadmapContext) -> Self {
        self.roadmap_context = Some(context);
        self
    }

    pub fn record_access(&mut self) {
        self.last_accessed = Utc::now();
        self.access_count += 1;
    }
}

// ============================================================================
// AGENT LEARNING TYPES (Cohesion Layer — 2026-10-16)
// ============================================================================

/// Dominios de agente para aprendizaje cross-agent
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AgentLearningDomain {
    Swarm,      // Agentes Swarm (Curfew, CO2, Security, etc.)
    Autonomous, // Agentes Autónomos (Discovery, Frontend, Backend, etc.)
    Biological, // Agentes Biológicos (Immune, Shark, Octopus, etc.)
    Blockchain, // Consenso blockchain (Proof-of-Impact)
    MetaSystem, // Orchestrators y Meta-learning
}

impl AgentLearningDomain {
    pub fn as_str(&self) -> &'static str {
        match self {
            AgentLearningDomain::Swarm => "swarm",
            AgentLearningDomain::Autonomous => "autonomous",
            AgentLearningDomain::Biological => "biological",
            AgentLearningDomain::Blockchain => "blockchain",
            AgentLearningDomain::MetaSystem => "meta_system",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "swarm" => Some(AgentLearningDomain::Swarm),
            "autonomous" => Some(AgentLearningDomain::Autonomous),
            "biological" => Some(AgentLearningDomain::Biological),
            "blockchain" => Some(AgentLearningDomain::Blockchain),
            "meta_system" => Some(AgentLearningDomain::MetaSystem),
            _ => None,
        }
    }
}

/// Evento de aprendizaje generado por un agente
///
/// Estructura unificada que cualquier agente del sistema puede emitir
/// para contribuir al grafo de conocimiento compartido.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentLearningEvent {
    pub event_id: String,
    pub agent_id: String,
    pub agent_domain: AgentLearningDomain,
    /// Dominio de aprendizaje neural aplicable
    pub learning_domain: LearningDomain,
    /// Descripción del evento
    pub description: String,
    /// Insight extraído (si aplica)
    pub insight: Option<String>,
    /// Confianza del evento (0.0 - 1.0)
    pub confidence: f64,
    /// Tags para clasificación y búsqueda
    pub tags: Vec<String>,
    /// Métricas asociadas al evento
    pub metrics: HashMap<String, f64>,
    /// Contexto de código (si aplica)
    pub code_context: Option<CodeLearningContext>,
    pub occurred_at: DateTime<Utc>,
}

impl AgentLearningEvent {
    pub fn new(
        agent_id: impl Into<String>,
        agent_domain: AgentLearningDomain,
        learning_domain: LearningDomain,
        description: impl Into<String>,
    ) -> Self {
        Self {
            event_id: uuid::Uuid::new_v4().to_string(),
            agent_id: agent_id.into(),
            agent_domain,
            learning_domain,
            description: description.into(),
            insight: None,
            confidence: 0.5,
            tags: Vec::new(),
            metrics: HashMap::new(),
            code_context: None,
            occurred_at: Utc::now(),
        }
    }

    pub fn with_insight(mut self, insight: impl Into<String>) -> Self {
        self.insight = Some(insight.into());
        self
    }

    pub fn with_confidence(mut self, confidence: f64) -> Self {
        self.confidence = confidence.clamp(0.0, 1.0);
        self
    }

    pub fn with_tags(mut self, tags: Vec<String>) -> Self {
        self.tags = tags;
        self
    }

    pub fn with_metric(mut self, key: impl Into<String>, value: f64) -> Self {
        self.metrics.insert(key.into(), value);
        self
    }

    pub fn with_code_context(mut self, ctx: CodeLearningContext) -> Self {
        self.code_context = Some(ctx);
        self
    }
}

/// Contexto de código para aprendizaje cross-agent
///
/// Permite que el Code Generator aprenda de patrones generados
/// por cualquier agente del sistema.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeLearningContext {
    /// Lenguaje de programación
    pub language: String,
    /// Snippet de código (max 4KB)
    pub snippet: String,
    /// Archivo de origen (si aplica)
    pub file_path: Option<String>,
    /// Función o módulo de origen
    pub function_name: Option<String>,
    /// Puntuación de calidad del código (0.0 - 1.0)
    pub quality_score: f64,
    /// Patrón detectado (ej: "retry_with_backoff", "circuit_breaker")
    pub pattern_detected: Option<String>,
    /// Si fue generado automáticamente o escrito por humano
    pub auto_generated: bool,
}

impl CodeLearningContext {
    pub fn new(language: impl Into<String>, snippet: impl Into<String>) -> Self {
        Self {
            language: language.into(),
            snippet: snippet.into(),
            file_path: None,
            function_name: None,
            quality_score: 0.5,
            pattern_detected: None,
            auto_generated: false,
        }
    }

    pub fn with_file(mut self, path: impl Into<String>) -> Self {
        self.file_path = Some(path.into());
        self
    }

    pub fn with_pattern(mut self, pattern: impl Into<String>) -> Self {
        self.pattern_detected = Some(pattern.into());
        self
    }

    pub fn with_quality(mut self, score: f64) -> Self {
        self.quality_score = score.clamp(0.0, 1.0);
        self
    }
}

/// Repositorio de patrones detectados por agentes
///
/// Almacena patrones cross-domain descubiertos por el sistema completo.
/// Alimenta al Code Generator y al Hybrid RAG con conocimiento emergente.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentPatternRepository {
    pub pattern_id: String,
    pub pattern_name: String,
    pub pattern_description: String,
    pub agent_domain: AgentLearningDomain,
    pub learning_domain: LearningDomain,
    /// Número de veces que el patrón fue detectado
    pub occurrence_count: u64,
    /// Confianza acumulada (promedio ponderado)
    pub accumulated_confidence: f64,
    /// Ejemplos de código (max 5)
    pub code_examples: Vec<CodeLearningContext>,
    /// Tags para búsqueda
    pub tags: Vec<String>,
    /// Métricas de impacto del patrón
    pub impact_metrics: HashMap<String, f64>,
    pub first_seen: DateTime<Utc>,
    pub last_seen: DateTime<Utc>,
}

impl AgentPatternRepository {
    pub fn new(
        pattern_name: impl Into<String>,
        description: impl Into<String>,
        domain: AgentLearningDomain,
        learning_domain: LearningDomain,
    ) -> Self {
        let now = Utc::now();
        Self {
            pattern_id: uuid::Uuid::new_v4().to_string(),
            pattern_name: pattern_name.into(),
            pattern_description: description.into(),
            agent_domain: domain,
            learning_domain,
            occurrence_count: 1,
            accumulated_confidence: 0.5,
            code_examples: Vec::new(),
            tags: Vec::new(),
            impact_metrics: HashMap::new(),
            first_seen: now,
            last_seen: now,
        }
    }

    /// Registrar nueva ocurrencia del patrón (actualiza stats con EMA)
    pub fn record_occurrence(&mut self, confidence: f64, example: Option<CodeLearningContext>) {
        self.occurrence_count += 1;
        self.last_seen = Utc::now();
        // Exponential moving average con α=0.1
        self.accumulated_confidence = self.accumulated_confidence * 0.9 + confidence * 0.1;
        if let Some(ex) = example {
            if self.code_examples.len() < 5 {
                self.code_examples.push(ex);
            }
        }
    }

    /// Calcular score de relevancia (uso × confianza)
    pub fn relevance_score(&self) -> f64 {
        let usage_factor = (self.occurrence_count as f64).log2().min(10.0) / 10.0;
        usage_factor * self.accumulated_confidence
    }
}

// ============================================================================
// ERROR TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LearningError {
    RequestTimeout(String),
    ModalityUnavailable(String),
    InvalidRequest(String),
    AgentError(String),
    StorageError(String),
    SyncError(String),
    NetworkError(String),
    ContextAnalysisError(String),
}

impl std::fmt::Display for LearningError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LearningError::RequestTimeout(msg) => write!(f, "Request timeout: {}", msg),
            LearningError::ModalityUnavailable(msg) => write!(f, "Modality unavailable: {}", msg),
            LearningError::InvalidRequest(msg) => write!(f, "Invalid request: {}", msg),
            LearningError::AgentError(msg) => write!(f, "Agent error: {}", msg),
            LearningError::StorageError(msg) => write!(f, "Storage error: {}", msg),
            LearningError::SyncError(msg) => write!(f, "Sync error: {}", msg),
            LearningError::NetworkError(msg) => write!(f, "Network error: {}", msg),
            LearningError::ContextAnalysisError(msg) => {
                write!(f, "Context analysis error: {}", msg)
            }
        }
    }
}

impl std::error::Error for LearningError {}

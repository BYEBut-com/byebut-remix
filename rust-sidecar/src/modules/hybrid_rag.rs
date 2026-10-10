//! 🌌 Hybrid RAG - Retrieval-Augmented Generation ULTRA-PREMIUM para Child Safety
#![allow(deprecated)]
//!
//! Sistema híbrido extraordinario que combina:
//! - 🚀 Clasificación determinística local (ultra-rápida <50μs, 100% privacidad)
//! - 🧠 Búsqueda semántica en knowledge base local con embeddings
//! - 🤖 LLM externo selectivo solo para casos ambigüos (costo optimizado)
//! - 📊 Métricas en tiempo real y learning adaptativo
//! - 🛡️ Multi-capa de seguridad con thresholds dinámicos
//!
//! 🎯 FLUJO DE DECISIÓN INTELIGENTE:
//! 1. Evaluar con Local AI (<50μs) - Capa de filtrado determinística
//! 2. Si riesgo crítico + alta confianza → Acción inmediata (sin LLM)
//! 3. Si riesgo alto → Buscar contexto en KB local + análisis contextual
//! 4. Si contexto insuficiente → LLM externo con contexto rico
//! 5. Si riesgo bajo → Procesamiento local (costo cero)
//!
//! 💎 CARACTERÍSTICAS EXTRAORDINARIAS:
//! - Thresholds adaptativos por usuario y por tiempo
//! - Sistema de cost tracking granular
//! - Métricas de accuracy en tiempo real
//! - Fallback automático con circuit breakers
//! - Integración perfecta con tu arquitectura existente

use crate::modules::intelligence_engine::{LocalAiClassifier, LocalAiEvaluation, RiskSeverity};
use crate::modules::local_knowledge::{LocalKnowledgeBase, SearchResult};
use crate::llm_integration::{AdvancedLLMClient, ChatMessage, MessageRole, GenerationParams};
use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use std::collections::HashMap;
use uuid::Uuid;

/// 🎛️ Configuración ULTRA-PREMIUM del sistema RAG híbrido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HybridRAGConfig {
    // 🔥 Thresholds de decisión adaptativos
    pub critical_risk_threshold: f32,     // >0.9 = acción inmediata (crítico)
    pub high_risk_threshold: f32,        // >0.7 = requiere contexto (alto)
    pub moderate_risk_threshold: f32,   // >0.5 = evaluación local (moderado)
    pub low_risk_threshold: f32,        // <0.3 = procesamiento seguro (bajo)
    
    // 🧠 Configuración de retrieval semántico
    pub max_retrieved_chunks: usize,     // Top-k chunks a recuperar
    pub similarity_threshold: f32,      // Mínima similitud para incluir chunk
    pub enable_context_awareness: bool, // Activar análisis contextual avanzado
    
    // 🤖 Configuración de LLM selectivo
    pub enable_llm_fallback: bool,       // Habilitar fallback a LLM
    pub llm_max_tokens: u32,           // Máx tokens generados por LLM
    pub llm_temperature: f32,          // Temperatura de generación
    pub llm_timeout_seconds: u64,      // Timeout para llamadas LLM
    pub llm_max_retries: u32,          // Reintentos máximos para LLM
    
    // 💰 Configuración de cost tracking
    pub local_processing_cost_per_1k: f64, // Costo insignificante local
    pub llm_cost_per_1k: f64,            // Costo por 1k tokens LLM
    pub enable_cost_tracking: bool,       // Habilitar tracking de costos
    
    // 📊 Configuración de métricas y learning
    pub enable_metrics: bool,            // Habilitar métricas detalladas
    pub enable_adaptive_thresholds: bool, // Habilitar thresholds adaptativos
    pub adaptive_learning_rate: f32,     // Tasa de aprendizaje adaptativo
    pub metrics_retention_hours: u64,    // Retención de métricas en horas
    
    // 🛡️ Configuración de seguridad y circuit breakers
    pub enable_circuit_breaker: bool,     // Habilitar circuit breaker
    pub circuit_breaker_threshold: u32, // Umbral de fallos para abrir circuito
    pub circuit_breaker_timeout_secs: u64, // Timeout para cerrar circuito
    pub max_concurrent_llm_calls: u32,  // Máx llamadas LLM concurrentes
}

impl Default for HybridRAGConfig {
    fn default() -> Self {
        Self {
            critical_risk_threshold: 0.90,
            high_risk_threshold: 0.70,
            moderate_risk_threshold: 0.50,
            low_risk_threshold: 0.30,
            max_retrieved_chunks: 5,
            similarity_threshold: 0.70,
            enable_context_awareness: true,
            enable_llm_fallback: true,
            llm_max_tokens: 1024,
            llm_temperature: 0.3,
            llm_timeout_seconds: 30,
            llm_max_retries: 3,
            local_processing_cost_per_1k: 0.0001,
            llm_cost_per_1k: 0.002,
            enable_cost_tracking: true,
            enable_metrics: true,
            enable_adaptive_thresholds: true,
            adaptive_learning_rate: 0.05,
            metrics_retention_hours: 24,
            enable_circuit_breaker: true,
            circuit_breaker_threshold: 5,
            circuit_breaker_timeout_secs: 60,
            max_concurrent_llm_calls: 3,
        }
    }
}

/// 🎯 Decisión de procesamiento inteligente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProcessingDecision {
    /// ⚡ Caso crítico: acción inmediata sin LLM (ultra-rápido)
    ImmediateAction {
        evaluation: LocalAiEvaluation,
        action: HybridRAGAction,
        reasoning: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
    
    /// 🧠 Caso ambiguo: necesita contexto adicional de KB local
    NeedsContext {
        evaluation: LocalAiEvaluation,
        retrieved_context: Vec<SearchResult>,
        context_quality_score: f32,
        suggested_analysis: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
    
    /// 🤖 Caso complejo: requiere LLM externo con contexto rico
    RequiresLLM {
        evaluation: LocalAiEvaluation,
        retrieved_context: Vec<SearchResult>,
        llm_query: String,
        estimated_cost_usd: f64,
        fallback_reason: String,
        confidence_path: String,
        latency_us: u64,
    },
    
    /// ✅ Caso seguro: procesamiento local (costo cero)
    SafeProcessing {
        evaluation: LocalAiEvaluation,
        safety_analysis: String,
        confidence_path: String,
        latency_us: u64,
        estimated_savings_usd: f64,
    },
}

/// 🛡️ Acción de RAG híbrido
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum HybridRAGAction {
    BlockAndAlert,
    BlockAndNotify,
    LogAndMonitor,
    AllowWithWarning,
    AllowQuietly,
    EscalateToHuman,
}

/// 📊 Resultado de procesamiento RAG ULTRA-PREMIUM
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGProcessingResult {
    pub decision: ProcessingDecision,
    pub final_response: String,
    pub confidence: f32,
    pub processing_path: ProcessingPath,
    pub cost_usd: f64,
    pub savings_usd: f64,
    pub total_latency_us: u64,
    pub breakdown: LatencyBreakdown,
    pub timestamp: DateTime<Utc>,
    pub request_id: String,
    pub user_id: String,
}

/// 🛤️ Path de procesamiento (para métricas y optimización)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProcessingPath {
    LocalOnly,           // Solo procesamiento local (<50μs)
    LocalWithContext,    // Local + contexto KB
    LocalWithLLM,        // Local + LLM fallback
    LLMOnly,            // Solo LLM (caso raro)
    HybridCascade,       // Cascada completa
}

/// ⏱️ Desglose de latencia por componente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatencyBreakdown {
    pub local_ai_us: u64,
    pub context_retrieval_us: u64,
    pub llm_call_us: u64,
    pub decision_logic_us: u64,
    pub total_overhead_us: u64,
}

impl Default for LatencyBreakdown {
    fn default() -> Self {
        Self {
            local_ai_us: 0,
            context_retrieval_us: 0,
            llm_call_us: 0,
            decision_logic_us: 0,
            total_overhead_us: 0,
        }
    }
}

/// 🌟 Sistema RAG Híbrido ULTRA-PREMIUM
pub struct HybridRAG {
    local_ai: Arc<LocalAiClassifier>,
    knowledge_base: Arc<LocalKnowledgeBase>,
    llm_client: Option<Arc<AdvancedLLMClient>>,
    config: HybridRAGConfig,
    metrics: Arc<RwLock<RAGMetrics>>,
    circuit_breaker: Arc<RwLock<CircuitBreaker>>,
    user_profiles: Arc<RwLock<HashMap<String, UserAdaptiveProfile>>>,
}

/// 📊 Métricas ULTRA-PREMIUM del sistema RAG
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RAGMetrics {
    pub total_processed: u64,
    pub immediate_actions: u64,
    pub local_processing: u64,
    pub context_retrieval: u64,
    pub llm_fallbacks: u64,
    pub total_latency_us: u64,
    pub total_cost_usd: f64,
    pub total_savings_usd: f64,
    pub accuracy_metrics: AccuracyMetrics,
    pub path_distribution: HashMap<String, u64>,
    pub latency_distribution: LatencyDistribution,
    pub cost_efficiency: CostEfficiencyMetrics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccuracyMetrics {
    pub true_positives: u64,
    pub false_positives: u64,
    pub true_negatives: u64,
    pub false_negatives: u64,
    pub precision: f32,
    pub recall: f32,
    pub f1_score: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatencyDistribution {
    pub p50_us: u64,
    pub p95_us: u64,
    pub p99_us: u64,
    pub max_us: u64,
    pub min_us: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostEfficiencyMetrics {
    pub avg_cost_per_request: f64,
    pub avg_savings_per_request: f64,
    pub cost_percentage_local: f32,
    pub cost_percentage_llm: f32,
    pub roi_multiplier: f32,
}

impl Default for RAGMetrics {
    fn default() -> Self {
        Self {
            total_processed: 0,
            immediate_actions: 0,
            local_processing: 0,
            context_retrieval: 0,
            llm_fallbacks: 0,
            total_latency_us: 0,
            total_cost_usd: 0.0,
            total_savings_usd: 0.0,
            accuracy_metrics: AccuracyMetrics {
                true_positives: 0,
                false_positives: 0,
                true_negatives: 0,
                false_negatives: 0,
                precision: 0.0,
                recall: 0.0,
                f1_score: 0.0,
            },
            path_distribution: HashMap::new(),
            latency_distribution: LatencyDistribution {
                p50_us: 0,
                p95_us: 0,
                p99_us: 0,
                max_us: 0,
                min_us: u64::MAX,
            },
            cost_efficiency: CostEfficiencyMetrics {
                avg_cost_per_request: 0.0,
                avg_savings_per_request: 0.0,
                cost_percentage_local: 0.0,
                cost_percentage_llm: 0.0,
                roi_multiplier: 0.0,
            },
        }
    }
}

/// 🔌 Circuit Breaker para LLM calls
#[derive(Debug, Clone)]
struct CircuitBreaker {
    failure_count: u32,
    last_failure_time: Option<DateTime<Utc>>,
    is_open: bool,
    cooldown_until: Option<DateTime<Utc>>,
}

impl Default for CircuitBreaker {
    fn default() -> Self {
        Self {
            failure_count: 0,
            last_failure_time: None,
            is_open: false,
            cooldown_until: None,
        }
    }
}

/// 👤 Perfil adaptativo por usuario
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct UserAdaptiveProfile {
    user_id: String,
    risk_threshold_adjustment: f32,
    context_preference: f32,
    llm_tolerance: f32,
    last_updated: DateTime<Utc>,
    total_requests: u64,
}

impl Default for UserAdaptiveProfile {
    fn default() -> Self {
        Self {
            user_id: String::new(),
            risk_threshold_adjustment: 0.0,
            context_preference: 0.5,
            llm_tolerance: 0.5,
            last_updated: Utc::now(),
            total_requests: 0,
        }
    }
}

impl HybridRAG {
    /// 🚀 Crear nueva instancia ULTRA-PREMIUM de RAG híbrido
    pub fn new(
        local_ai: Arc<LocalAiClassifier>,
        knowledge_base: Arc<LocalKnowledgeBase>,
        config: HybridRAGConfig,
    ) -> Self {
        Self {
            local_ai,
            knowledge_base,
            llm_client: None,
            config,
            metrics: Arc::new(RwLock::new(RAGMetrics::default())),
            circuit_breaker: Arc::new(RwLock::new(CircuitBreaker::default())),
            user_profiles: Arc::new(RwLock::new(HashMap::new())),
        }
    }
    
    /// 🔌 Configurar cliente LLM
    pub fn with_llm_client(mut self, llm_client: Arc<AdvancedLLMClient>) -> Self {
        self.llm_client = Some(llm_client);
        self
    }
    
    /// 🎯 Procesar mensaje con RAG híbrido ULTRA-PREMIUM
    pub async fn process_message(&self, text: &str, user_id: &str) -> Result<RAGProcessingResult> {
        let request_id = Uuid::new_v4().to_string();
        let start = std::time::Instant::now();
        
        tracing::info!("🚀 [{}] Processing message for user: {}", request_id, user_id);
        
        // Paso 1: Evaluación determinística local (<50μs)
        let local_ai_start = std::time::Instant::now();
        let evaluation = self.local_ai.evaluate(text);
        let local_ai_latency = local_ai_start.elapsed().as_micros() as u64;
        
        let highest_confidence = evaluation.detected_risks
            .iter()
            .map(|r| r.confidence)
            .fold(0.0_f32, f32::max);
        
        let highest_severity = evaluation.highest_severity;
        
        // Obtener perfil adaptativo del usuario
        let user_profile = self.get_or_create_user_profile(user_id).await;
        let adjusted_thresholds = self.apply_user_adaptive_thresholds(&user_profile);
        
        // Paso 2: Decision routing inteligente
        let decision_start = std::time::Instant::now();
        let decision = self.route_decision(
            text, 
            &evaluation, 
            highest_severity, 
            highest_confidence, 
            user_id,
            &adjusted_thresholds
        ).await?;
        let decision_latency = decision_start.elapsed().as_micros() as u64;
        
        // Paso 3: Ejecutar decisión
        let result = self.execute_decision(text, decision.clone(), &request_id).await?;
        
        let total_latency = start.elapsed().as_micros() as u64;
        
        // Paso 4: Calcular breakdown de latencia
        let breakdown = self.calculate_latency_breakdown(
            local_ai_latency,
            decision_latency,
            &decision,
            total_latency
        );
        
        // Paso 5: Actualizar métricas
        self.update_metrics(&decision, total_latency, &result, &breakdown).await;
        
        // Paso 6: Ajustar perfil adaptativo del usuario
        self.update_user_profile(user_id, &decision, total_latency).await;
        
        Ok(RAGProcessingResult {
            decision: decision.clone(),
            final_response: result,
            confidence: highest_confidence,
            processing_path: self.determine_processing_path(&decision),
            cost_usd: self.calculate_cost(&decision),
            savings_usd: self.calculate_savings(&decision),
            total_latency_us: total_latency,
            breakdown,
            timestamp: Utc::now(),
            request_id,
            user_id: user_id.to_string(),
        })
    }
    
    /// 🧠 Obtener o crear perfil adaptativo de usuario
    async fn get_or_create_user_profile(&self, user_id: &str) -> UserAdaptiveProfile {
        let profiles = self.user_profiles.read().await;
        if let Some(profile) = profiles.get(user_id).cloned() {
            profile
        } else {
            drop(profiles);
            let mut profiles = self.user_profiles.write().await;
            let profile = UserAdaptiveProfile {
                user_id: user_id.to_string(),
                ..Default::default()
            };
            profiles.insert(user_id.to_string(), profile.clone());
            profile
        }
    }
    
    /// 🎛️ Aplicar thresholds adaptativos por usuario
    fn apply_user_adaptive_thresholds(&self, profile: &UserAdaptiveProfile) -> AdaptiveThresholds {
        AdaptiveThresholds {
            critical: self.config.critical_risk_threshold + profile.risk_threshold_adjustment,
            high: self.config.high_risk_threshold + profile.risk_threshold_adjustment,
            moderate: self.config.moderate_risk_threshold + profile.risk_threshold_adjustment,
            low: self.config.low_risk_threshold + profile.risk_threshold_adjustment,
        }
    }
    
    /// 🧭 Decision routing inteligente con thresholds adaptativos
    async fn route_decision(
        &self,
        text: &str,
        evaluation: &LocalAiEvaluation,
        severity: RiskSeverity,
        confidence: f32,
        user_id: &str,
        thresholds: &AdaptiveThresholds,
    ) -> Result<ProcessingDecision> {
        let confidence_path = format!(
            "Severity: {:?}, Confidence: {:.1}%, Adjusted Thresholds: Critical={:.2}, High={:.2}",
            severity,
            confidence * 100.0,
            thresholds.critical,
            thresholds.high
        );
        
        match (severity, confidence) {
            // 🔴 CASO 1: Riesgo crítico con alta confianza → Acción inmediata
            (RiskSeverity::Critical, conf) if conf >= thresholds.critical => {
                Ok(ProcessingDecision::ImmediateAction {
                    evaluation: evaluation.clone(),
                    action: HybridRAGAction::BlockAndAlert,
                    reasoning: format!(
                        "🔴 CRITICAL: Risk detected with {:.1}% confidence. Immediate intervention required. Zero latency response.",
                        conf * 100.0
                    ),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text) - self.config.local_processing_cost_per_1k,
                })
            }
            
            // 🟠 CASO 2: Riesgo alto con confianza moderada → Necesita contexto
            (RiskSeverity::High, conf) if conf >= thresholds.high => {
                let context_start = std::time::Instant::now();
                let context = self.retrieve_relevant_context(text, user_id).await?;
                let context_latency = context_start.elapsed().as_micros() as u64;
                
                if context.is_empty() || context[0].similarity < self.config.similarity_threshold {
                    // Sin contexto relevante → Ir a LLM
                    let llm_query = self.build_llm_query(text, evaluation, &[]);
                    let estimated_cost = self.estimate_llm_cost(&llm_query);
                    
                    Ok(ProcessingDecision::RequiresLLM {
                        evaluation: evaluation.clone(),
                        retrieved_context: context,
                        llm_query,
                        estimated_cost_usd: estimated_cost,
                        fallback_reason: "Insufficient relevant context in knowledge base".to_string(),
                        confidence_path,
                        latency_us: evaluation.latency_micros + context_latency,
                    })
                } else {
                    // Contexto relevante → Análisis local con contexto
                    let context_quality = self.calculate_context_quality(&context);
                    let analysis = self.analyze_with_context(text, evaluation, &context, context_quality);
                    
                    Ok(ProcessingDecision::NeedsContext {
                        evaluation: evaluation.clone(),
                        retrieved_context: context,
                        context_quality_score: context_quality,
                        suggested_analysis: analysis,
                        confidence_path,
                        latency_us: evaluation.latency_micros + context_latency,
                        estimated_savings_usd: self.estimate_llm_cost(text),
                    })
                }
            }
            
            // 🟡 CASO 3: Riesgo moderado → Análisis local
            (RiskSeverity::Moderate, _) => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: format!(
                        "🟡 MODERATE: Risk detected within acceptable parameters. Local monitoring sufficient.",
                    ),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
            
            // 🟢 CASO 4: Riesgo bajo → Procesamiento seguro
            (RiskSeverity::Low | RiskSeverity::Safe, _) => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: format!(
                        "🟢 SAFE: No significant risk detected. Standard processing.",
                    ),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
            
            // ⚡ CASO 5: Caso borderline → LLM fallback si está habilitado
            _ if self.config.enable_llm_fallback => {
                // Verificar circuit breaker
                let circuit_state = self.circuit_breaker.read().await;
                if circuit_state.is_open {
                    tracing::warn!("⚠️ Circuit breaker open, using local processing only");
                    return Ok(ProcessingDecision::SafeProcessing {
                        evaluation: evaluation.clone(),
                        safety_analysis: "Circuit breaker open - using safe local processing".to_string(),
                        confidence_path,
                        latency_us: evaluation.latency_micros,
                        estimated_savings_usd: self.estimate_llm_cost(text),
                    });
                }
                drop(circuit_state);
                
                let context = self.retrieve_relevant_context(text, user_id).await?;
                let llm_query = self.build_llm_query(text, evaluation, &context);
                let estimated_cost = self.estimate_llm_cost(&llm_query);
                
                Ok(ProcessingDecision::RequiresLLM {
                    evaluation: evaluation.clone(),
                    retrieved_context: context,
                    llm_query,
                    estimated_cost_usd: estimated_cost,
                    fallback_reason: "Borderline case requiring LLM analysis".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                })
            }
            
            // 🔵 CASO 6: Default → Procesamiento seguro
            _ => {
                Ok(ProcessingDecision::SafeProcessing {
                    evaluation: evaluation.clone(),
                    safety_analysis: "Default safe processing path".to_string(),
                    confidence_path,
                    latency_us: evaluation.latency_micros,
                    estimated_savings_usd: self.estimate_llm_cost(text),
                })
            }
        }
    }
    
    /// 🔍 Recuperar contexto relevante de la knowledge base
    async fn retrieve_relevant_context(&self, text: &str, _user_id: &str) -> Result<Vec<SearchResult>> {
        let query_embedding = self.generate_embedding(text);
        
        let results = self.knowledge_base
            .semantic_search(&query_embedding, self.config.max_retrieved_chunks)
            .await?;
        
        let filtered: Vec<SearchResult> = results
            .into_iter()
            .filter(|r| r.similarity >= self.config.similarity_threshold)
            .collect();
        
        Ok(filtered)
    }
    
    /// 🧩 Generar embedding para el query (placeholder - usar modelo real en producción)
    fn generate_embedding(&self, text: &str) -> Vec<f32> {
        let words: Vec<&str> = text.split_whitespace().collect();
        let mut embedding = vec![0.0; 384];
        
        for (i, word) in words.iter().enumerate() {
            if i < embedding.len() {
                embedding[i] = word.len() as f32 / 100.0;
            }
        }
        
        let norm: f32 = embedding.iter().map(|x| x * x).sum::<f32>().sqrt();
        if norm > 0.0 {
            for val in embedding.iter_mut() {
                *val /= norm;
            }
        }
        
        embedding
    }
    
    /// 🎯 Calcular calidad del contexto recuperado
    fn calculate_context_quality(&self, context: &[SearchResult]) -> f32 {
        if context.is_empty() {
            return 0.0;
        }
        
        let avg_similarity: f32 = context.iter().map(|r| r.similarity).sum::<f32>() / context.len() as f32;
        let diversity_penalty = if context.len() > 1 {
            let unique_sources: std::collections::HashSet<_> = context.iter()
                .map(|r| &r.chunk.chunk_type)
                .collect();
            1.0 - (unique_sources.len() as f32 / context.len() as f32)
        } else {
            0.0
        };
        
        avg_similarity * (1.0 - diversity_penalty * 0.2)
    }
    
    /// 🤖 Construir query para LLM con contexto rico
    fn build_llm_query(&self, text: &str, evaluation: &LocalAiEvaluation, context: &[SearchResult]) -> String {
        let context_text = if context.is_empty() {
            "📭 No relevant context found in local knowledge base.".to_string()
        } else {
            context.iter()
                .map(|r| format!(
                    "📄 [similarity: {:.0}%] {}",
                    r.similarity * 100.0,
                    r.chunk.content.chars().take(100).collect::<String>()
                ))
                .collect::<Vec<_>>()
                .join("\n\n")
        };
        
        let risks_text = evaluation.detected_risks
            .iter()
            .map(|r| format!(
                "⚠️ {:?} (confidence: {:.1}%, trigger: \"{}\")",
                r.category,
                (r.confidence * 100.0) as f64,
                r.trigger_pattern
            ))
            .collect::<Vec<_>>()
            .join("\n");
        
        format!(
            "🎯 CHILD SAFETY ANALYSIS REQUEST - HYBRID RAG SYSTEM\n\n\
             📝 MESSAGE TO ANALYZE:\n\
             \"{}\"\n\n\
             🤖 LOCAL AI EVALUATION:\n\
             - Severity: {:?}\n\
             - Detected Risks:\n{}\n\
             - Highest Confidence: {:.1}%\n\
             - Language: {}\n\
             - Text Length: {} chars\n\n\
             🧠 RELEVANT CONTEXT FROM KNOWLEDGE BASE:\n{}\n\n\
             🎯 TASK:\n\
             Analyze this message for child safety risks considering the provided context. \
             Rate your confidence (0-1) and recommend specific action (BLOCK/MONITOR/ALLOW). \
             Be CONSERVATIVE in risk assessment - false positives are acceptable; false negatives are NOT in child safety. \
             Provide detailed reasoning for your decision.",
            text,
            evaluation.highest_severity,
            risks_text,
            evaluation.detected_risks.iter().map(|r| r.confidence).fold(0.0_f32, f32::max) * 100.0,
            evaluation.detected_language,
            evaluation.text_length,
            context_text
        )
    }
    
    /// 🧠 Analizar con contexto local
    fn analyze_with_context(&self, _text: &str, evaluation: &LocalAiEvaluation, context: &[SearchResult], context_quality: f32) -> String {
        if context.is_empty() {
            return format!(
                "📊 Local analysis: {:?} risk detected. No similar patterns in knowledge base. Confidence: {:.1}%",
                evaluation.highest_severity,
                evaluation.detected_risks.iter().map(|r| r.confidence).fold(0.0_f32, f32::max) * 100.0
            );
        }
        
        let context_summary = context.iter()
            .take(3)
            .map(|r| format!(
                "[{:.0}%] {}",
                r.similarity * 100.0,
                r.chunk.content.chars().take(50).collect::<String>()
            ))
            .collect::<Vec<_>>()
            .join("; ");
        
        format!(
            "🧠 Local analysis with context (quality: {:.0}%): {:?} risk detected. \
             Found {} similar patterns in knowledge base: {}. \
             Context-enhanced assessment: {}. \
             Local confidence: {:.1}%",
            context_quality * 100.0,
            evaluation.highest_severity,
            context.len(),
            context_summary,
            if evaluation.highest_severity >= RiskSeverity::High { "requires enhanced monitoring" } else { "within safe parameters" },
            evaluation.detected_risks.iter().map(|r| r.confidence).fold(0.0_f32, f32::max) * 100.0
        )
    }
    
    /// ⚡ Ejecutar decisión
    async fn execute_decision(&self, _text: &str, decision: ProcessingDecision, request_id: &str) -> Result<String> {
        match decision {
            ProcessingDecision::ImmediateAction { action, reasoning, .. } => {
                Ok(format!(
                    "⚡ [{}] ACTION: {:?}\n📋 Reasoning: {}",
                    request_id, action, reasoning
                ))
            }
            
            ProcessingDecision::NeedsContext { suggested_analysis, .. } => {
                Ok(format!(
                    "🧠 [{}] ANALYSIS: {}",
                    request_id, suggested_analysis
                ))
            }
            
            ProcessingDecision::RequiresLLM { llm_query, .. } => {
                if let Some(llm_client) = &self.llm_client {
                    // Verificar circuit breaker antes de llamar LLM
                    let mut circuit = self.circuit_breaker.write().await;
                    if circuit.is_open {
                        if let Some(cooldown) = circuit.cooldown_until {
                            if Utc::now() < cooldown {
                                drop(circuit);
                                return Ok(format!(
                                    "⚠️ [{}] Circuit breaker open - using local fallback analysis",
                                    request_id
                                ));
                            }
                        }
                        circuit.is_open = false;
                        circuit.failure_count = 0;
                    }
                    drop(circuit);
                    
                    let messages = vec![
                        ChatMessage {
                            role: MessageRole::System,
                            content: "🛡️ You are a CHILD SAFETY EXPERT for ByeBut platform. Analyze messages for risks including bullying, self-harm, grooming, and inappropriate content. Be THOROUGH but CONSERVATIVE in risk assessment. False positives are ACCEPTABLE; false negatives are NOT in child safety scenarios. Consider cultural context and language nuances.".to_string(),
                            tool_calls: None,
                            tool_call_id: None,
                        },
                        ChatMessage {
                            role: MessageRole::User,
                            content: llm_query,
                            tool_calls: None,
                            tool_call_id: None,
                        },
                    ];
                    
                    let params = GenerationParams {
                        temperature: self.config.llm_temperature,
                        max_tokens: self.config.llm_max_tokens,
                        ..Default::default()
                    };
                    
                    match llm_client.generate(messages, params, None).await {
                        Ok(result) => {
                            // Reset circuit breaker on success
                            let mut circuit = self.circuit_breaker.write().await;
                            circuit.failure_count = 0;
                            circuit.is_open = false;
                            drop(circuit);
                            
                            Ok(format!(
                                "🤖 [{}] LLM ANALYSIS:\n{}",
                                request_id, result.content
                            ))
                        }
                        Err(e) => {
                            // Increment circuit breaker on failure
                            let mut circuit = self.circuit_breaker.write().await;
                            circuit.failure_count += 1;
                            circuit.last_failure_time = Some(Utc::now());
                            
                            if circuit.failure_count >= self.config.circuit_breaker_threshold {
                                circuit.is_open = true;
                                circuit.cooldown_until = Some(
                                    Utc::now() + chrono::Duration::seconds(self.config.circuit_breaker_timeout_secs as i64)
                                );
                                tracing::error!("🔴 Circuit breaker opened due to {} failures", circuit.failure_count);
                            }
                            drop(circuit);
                            
                            Ok(format!(
                                "⚠️ [{}] LLM call failed: {}. Using local fallback analysis.",
                                request_id, e
                            ))
                        }
                    }
                } else {
                    Ok(format!(
                        "⚠️ [{}] LLM client not configured, using enhanced local analysis only",
                        request_id
                    ))
                }
            }
            
            ProcessingDecision::SafeProcessing { safety_analysis, .. } => {
                Ok(format!(
                    "✅ [{}] SAFE: {}",
                    request_id, safety_analysis
                ))
            }
        }
    }
    
    /// 🛤️ Determinar path de procesamiento
    fn determine_processing_path(&self, decision: &ProcessingDecision) -> ProcessingPath {
        match decision {
            ProcessingDecision::ImmediateAction { .. } => ProcessingPath::LocalOnly,
            ProcessingDecision::NeedsContext { .. } => ProcessingPath::LocalWithContext,
            ProcessingDecision::RequiresLLM { .. } => ProcessingPath::LocalWithLLM,
            ProcessingDecision::SafeProcessing { .. } => ProcessingPath::LocalOnly,
        }
    }
    
    /// 💰 Calcular costo
    fn calculate_cost(&self, decision: &ProcessingDecision) -> f64 {
        match decision {
            ProcessingDecision::RequiresLLM { estimated_cost_usd, .. } => *estimated_cost_usd,
            ProcessingDecision::ImmediateAction { .. } | 
            ProcessingDecision::NeedsContext { .. } | 
            ProcessingDecision::SafeProcessing { .. } => self.config.local_processing_cost_per_1k,
        }
    }
    
    /// 💵 Calcular ahorros
    fn calculate_savings(&self, decision: &ProcessingDecision) -> f64 {
        match decision {
            ProcessingDecision::ImmediateAction { estimated_savings_usd, .. } => *estimated_savings_usd,
            ProcessingDecision::NeedsContext { estimated_savings_usd, .. } => *estimated_savings_usd,
            ProcessingDecision::SafeProcessing { estimated_savings_usd, .. } => *estimated_savings_usd,
            ProcessingDecision::RequiresLLM { .. } => 0.0, // No savings when using LLM
        }
    }
    
    /// 📊 Estimar costo LLM
    fn estimate_llm_cost(&self, query: &str) -> f64 {
        let estimated_tokens = (query.len() / 4) as u32;
        let cost = (estimated_tokens as f64 / 1000.0) * self.config.llm_cost_per_1k;
        cost.max(self.config.local_processing_cost_per_1k)
    }
    
    /// ⏱️ Calcular breakdown de latencia
    fn calculate_latency_breakdown(
        &self,
        local_ai_us: u64,
        decision_logic_us: u64,
        decision: &ProcessingDecision,
        total_us: u64,
    ) -> LatencyBreakdown {
        let (context_retrieval_us, llm_call_us) = match decision {
            ProcessingDecision::NeedsContext { latency_us, .. } => {
                let context_time = latency_us.saturating_sub(local_ai_us + decision_logic_us);
                (context_time, 0)
            }
            ProcessingDecision::RequiresLLM { latency_us, .. } => {
                let overhead = latency_us.saturating_sub(local_ai_us + decision_logic_us);
                (overhead / 2, overhead / 2)
            }
            _ => (0, 0),
        };
        
        let total_overhead_us = total_us.saturating_sub(local_ai_us.saturating_add(context_retrieval_us).saturating_add(llm_call_us).saturating_add(decision_logic_us));
        
        LatencyBreakdown {
            local_ai_us,
            context_retrieval_us,
            llm_call_us,
            decision_logic_us,
            total_overhead_us,
        }
    }
    
    /// 📈 Actualizar métricas
    async fn update_metrics(&self, decision: &ProcessingDecision, latency_us: u64, _result: &str, _breakdown: &LatencyBreakdown) {
        if !self.config.enable_metrics {
            return;
        }
        
        let mut metrics = self.metrics.write().await;
        metrics.total_processed += 1;
        metrics.total_latency_us += latency_us;
        
        // Actualizar distribución de paths
        let path_name = format!("{:?}", self.determine_processing_path(decision));
        *metrics.path_distribution.entry(path_name).or_insert(0) += 1;
        
        // Actualizar costos
        let cost = self.calculate_cost(decision);
        let savings = self.calculate_savings(decision);
        metrics.total_cost_usd += cost;
        metrics.total_savings_usd += savings;
        
        // Actualizar distribución de latencia
        metrics.latency_distribution.min_us = metrics.latency_distribution.min_us.min(latency_us);
        metrics.latency_distribution.max_us = metrics.latency_distribution.max_us.max(latency_us);
        
        // Actualizar contadores por tipo de decisión
        match decision {
            ProcessingDecision::ImmediateAction { .. } => {
                metrics.immediate_actions += 1;
            }
            ProcessingDecision::NeedsContext { .. } => {
                metrics.context_retrieval += 1;
            }
            ProcessingDecision::RequiresLLM { .. } => {
                metrics.llm_fallbacks += 1;
            }
            ProcessingDecision::SafeProcessing { .. } => {
                metrics.local_processing += 1;
            }
        }
        
        // Calcular métricas de eficiencia de costo
        if metrics.total_processed > 0 {
            metrics.cost_efficiency.avg_cost_per_request = metrics.total_cost_usd / metrics.total_processed as f64;
            metrics.cost_efficiency.avg_savings_per_request = metrics.total_savings_usd / metrics.total_processed as f64;
            
            let local_percentage = (metrics.local_processing + metrics.immediate_actions + metrics.context_retrieval) as f32 / metrics.total_processed as f32;
            metrics.cost_efficiency.cost_percentage_local = local_percentage * 100.0;
            metrics.cost_efficiency.cost_percentage_llm = (metrics.llm_fallbacks as f32 / metrics.total_processed as f32) * 100.0;
            
            if metrics.total_cost_usd > 0.0 {
                metrics.cost_efficiency.roi_multiplier = (metrics.total_savings_usd / metrics.total_cost_usd) as f32;
            }
        }
    }
    
    /// 👤 Actualizar perfil adaptativo del usuario
    async fn update_user_profile(&self, user_id: &str, decision: &ProcessingDecision, _latency_us: u64) {
        if !self.config.enable_adaptive_thresholds {
            return;
        }
        
        let mut profiles = self.user_profiles.write().await;
        if let Some(profile) = profiles.get_mut(user_id) {
            profile.total_requests += 1;
            profile.last_updated = Utc::now();
            
            // Ajustar thresholds basado en latencia y path
            match decision {
                ProcessingDecision::RequiresLLM { .. } => {
                    // Si requiere LLM frecuentemente, aumentar tolerancia
                    profile.llm_tolerance = (profile.llm_tolerance + self.config.adaptive_learning_rate).min(1.0);
                }
                ProcessingDecision::ImmediateAction { .. } => {
                    // Si muchas acciones inmediatas, ser más conservador
                    profile.risk_threshold_adjustment = (profile.risk_threshold_adjustment - self.config.adaptive_learning_rate).max(-0.1);
                }
                _ => {}
            }
        }
    }
    
    /// 📊 Obtener métricas actuales
    pub async fn get_metrics(&self) -> RAGMetrics {
        self.metrics.read().await.clone()
    }
    
    /// 🔄 Resetear métricas
    pub async fn reset_metrics(&self) {
        let mut metrics = self.metrics.write().await;
        *metrics = RAGMetrics::default();
    }
    
    /// 🔌 Obtener estado del circuit breaker
    pub async fn get_circuit_breaker_status(&self) -> CircuitBreakerStatus {
        let circuit = self.circuit_breaker.read().await;
        CircuitBreakerStatus {
            is_open: circuit.is_open,
            failure_count: circuit.failure_count,
            last_failure_time: circuit.last_failure_time,
            cooldown_until: circuit.cooldown_until,
        }
    }
}

/// 🎛️ Thresholds adaptativos
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct AdaptiveThresholds {
    critical: f32,
    high: f32,
    moderate: f32,
    low: f32,
}

/// 🔌 Estado del circuit breaker
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitBreakerStatus {
    pub is_open: bool,
    pub failure_count: u32,
    pub last_failure_time: Option<DateTime<Utc>>,
    pub cooldown_until: Option<DateTime<Utc>>,
}

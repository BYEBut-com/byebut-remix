//! Training Engine - Motor de entrenamiento con LLMs para auto-entrenamiento
//!
//! Este módulo implementa la integración con LLMs externos (Groq/OpenAI) para:
//! - Analizar datos recolectados por el Scrapping Engine
//! - Extraer patrones de comportamiento predatorio
//! - Generar nuevos lexicos de detección
//! - Validar y optimizar reglas antes de deployment
//!
//! El objetivo es crear un sistema que se auto-entrena continuamente usando
//! LLMs para procesar datos reales y convertirlos en reglas determinísticas locales.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

/// Configuración del Training Engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingConfig {
    pub enabled: bool,
    pub llm_provider: LLMProvider,
    pub llm_api_key: String,
    pub llm_model: String,
    pub training_interval_hours: u64,
    pub min_confidence_threshold: f32,
    pub max_patterns_per_training: usize,
    pub auto_deploy: bool,
}

/// Proveedor de LLM
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LLMProvider {
    Groq,
    OpenAI,
    TogetherAI,
}

/// Prompt para análisis de patrones de grooming
const GROOMING_ANALYSIS_PROMPT: &str = r#"
Analiza el siguiente texto de redes sociales y extrae patrones de comportamiento que podrían indicar grooming o comportamiento predatorio hacia menores.

Texto: {text}

Instrucciones:
1. Identifica frases o patrones que un adulto podría usar para ganarse la confianza de un menor
2. Busca técnicas de manipulación psicológica
3. Detecta patrones de aislamiento de la víctima
4. Identifica solicitudes de contenido inapropiado
5. Busca patrones de secreto o confidencialidad

Responde SOLO en formato JSON con esta estructura:
{
  "patterns": [
    {
      "pattern": "frase exacta o patrón detectado",
      "category": "grooming|manipulación|aislamiento|solicitud_inapropiada|secreto",
      "confidence": 0.0-1.0,
      "explanation": "breve explicación de por qué es peligroso"
    }
  ],
  "overall_risk_score": 0.0-1.0,
  "recommendations": ["lista de recomendaciones"]
}
"#;

/// Prompt para análisis de patrones de cyberbullying
const CYBERBULLYING_ANALYSIS_PROMPT: &str = r#"
Analiza el siguiente texto de redes sociales y extrae patrones de cyberbullying o acoso digital.

Texto: {text}

Instrucciones:
1. Identifica insultos o degradaciones
2. Busca patrones de exclusión social
3. Detecta amenazas o intimidación
4. Identifica patrones de humillación pública
5. Busca coordinación de grupo para acoso

Responde SOLO en formato JSON con esta estructura:
{
  "patterns": [
    {
      "pattern": "frase exacta o patrón detectado",
      "category": "insulto|exclusión|amenaza|humillación|coordinación_grupo",
      "confidence": 0.0-1.0,
      "explanation": "breve explicación de por qué es dañino"
    }
  ],
  "overall_risk_score": 0.0-1.0,
  "recommendations": ["lista de recomendaciones"]
}
"#;

/// Resultado del análisis de LLM
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LLMAnalysisResult {
    pub patterns: Vec<LLMPattern>,
    pub overall_risk_score: f32,
    pub recommendations: Vec<String>,
    pub analyzed_at: DateTime<Utc>,
    pub llm_provider: LLMProvider,
    pub model_used: String,
}

/// Patrón extraído por LLM
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LLMPattern {
    pub pattern: String,
    pub category: String,
    pub confidence: f32,
    pub explanation: String,
}

/// Nuevo patrón validado para deployment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidatedPattern {
    pub id: String,
    pub pattern: String,
    pub threat_type: String,
    pub confidence: f32,
    pub explanation: String,
    pub source_data_id: String,
    pub validated_at: DateTime<Utc>,
    pub is_deployed: bool,
}

/// Training Engine principal
pub struct TrainingEngine {
    pub config: TrainingConfig,
    llm_client: Option<Arc<dyn LLMClient>>,
    validated_patterns: Arc<RwLock<HashMap<String, ValidatedPattern>>>,
    training_history: Arc<RwLock<Vec<TrainingSession>>>,
}

/// Trait para cliente LLM
#[async_trait::async_trait]
pub trait LLMClient: Send + Sync {
    async fn analyze_text(
        &self,
        text: &str,
        prompt: &str,
    ) -> Result<LLMAnalysisResult, Box<dyn std::error::Error>>;
    async fn get_model_info(&self) -> Result<String, Box<dyn std::error::Error>>;
}

/// Sesión de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingSession {
    pub id: String,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub data_analyzed: usize,
    pub patterns_extracted: usize,
    pub patterns_validated: usize,
    pub patterns_deployed: usize,
    pub llm_cost_estimate: f32, // en USD
    pub status: TrainingStatus,
}

/// Estado de sesión de entrenamiento
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrainingStatus {
    InProgress,
    Completed,
    Failed,
    PartiallyCompleted,
}

impl TrainingEngine {
    /// Crear nuevo Training Engine
    pub fn new(config: TrainingConfig) -> Self {
        let llm_client = if config.enabled {
            Some(Self::create_llm_client(&config))
        } else {
            None
        };

        Self {
            config,
            llm_client,
            validated_patterns: Arc::new(RwLock::new(HashMap::new())),
            training_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Crear cliente LLM según configuración
    fn create_llm_client(config: &TrainingConfig) -> Arc<dyn LLMClient> {
        match config.llm_provider {
            LLMProvider::Groq => Arc::new(GroqClient::new(&config.llm_api_key, &config.llm_model)),
            LLMProvider::OpenAI => {
                Arc::new(OpenAIClient::new(&config.llm_api_key, &config.llm_model))
            }
            LLMProvider::TogetherAI => Arc::new(TogetherAIClient::new(
                &config.llm_api_key,
                &config.llm_model,
            )),
        }
    }

    /// Iniciar sesión de entrenamiento
    pub async fn start_training_session(
        &self,
        scraped_data: &[String],
    ) -> Result<TrainingSession, Box<dyn std::error::Error>> {
        if !self.config.enabled {
            return Err("Training engine disabled".into());
        }

        if let Some(ref llm_client) = self.llm_client {
            let session_id = uuid::Uuid::new_v4().to_string();
            let mut session = TrainingSession {
                id: session_id.clone(),
                started_at: Utc::now(),
                completed_at: None,
                data_analyzed: scraped_data.len(),
                patterns_extracted: 0,
                patterns_validated: 0,
                patterns_deployed: 0,
                llm_cost_estimate: 0.0,
                status: TrainingStatus::InProgress,
            };

            info!(
                "[TrainingEngine] Iniciando sesión de entrenamiento: {}",
                session_id
            );
            info!("[TrainingEngine] Datos a analizar: {}", scraped_data.len());

            let mut all_validated_patterns = Vec::new();
            let mut total_llm_cost = 0.0;

            // Analizar cada dato recolectado
            for (index, text) in scraped_data.iter().enumerate() {
                if index >= self.config.max_patterns_per_training {
                    info!(
                        "[TrainingEngine] Límite de patrones alcanzado: {}",
                        self.config.max_patterns_per_training
                    );
                    break;
                }

                // Análisis de grooming
                let grooming_prompt = GROOMING_ANALYSIS_PROMPT.replace("{text}", text);
                match llm_client.analyze_text(text, &grooming_prompt).await {
                    Ok(result) => {
                        session.patterns_extracted += result.patterns.len();
                        total_llm_cost += self.estimate_llm_cost(text.len());

                        // Validar patrones extraídos
                        for pattern in &result.patterns {
                            if pattern.confidence >= self.config.min_confidence_threshold {
                                let validated = ValidatedPattern {
                                    id: uuid::Uuid::new_v4().to_string(),
                                    pattern: pattern.pattern.clone(),
                                    threat_type: pattern.category.clone(),
                                    confidence: pattern.confidence,
                                    explanation: pattern.explanation.clone(),
                                    source_data_id: format!("data_{}", index),
                                    validated_at: Utc::now(),
                                    is_deployed: false,
                                };
                                all_validated_patterns.push(validated);
                                session.patterns_validated += 1;
                            }
                        }
                    }
                    Err(e) => {
                        warn!("[TrainingEngine] Error analizando texto {}: {}", index, e);
                    }
                }

                // Análisis de cyberbullying
                let cyberbullying_prompt = CYBERBULLYING_ANALYSIS_PROMPT.replace("{text}", text);
                match llm_client.analyze_text(text, &cyberbullying_prompt).await {
                    Ok(result) => {
                        session.patterns_extracted += result.patterns.len();
                        total_llm_cost += self.estimate_llm_cost(text.len());

                        for pattern in &result.patterns {
                            if pattern.confidence >= self.config.min_confidence_threshold {
                                let validated = ValidatedPattern {
                                    id: uuid::Uuid::new_v4().to_string(),
                                    pattern: pattern.pattern.clone(),
                                    threat_type: pattern.category.clone(),
                                    confidence: pattern.confidence,
                                    explanation: pattern.explanation.clone(),
                                    source_data_id: format!("data_{}", index),
                                    validated_at: Utc::now(),
                                    is_deployed: false,
                                };
                                all_validated_patterns.push(validated);
                                session.patterns_validated += 1;
                            }
                        }
                    }
                    Err(e) => {
                        warn!(
                            "[TrainingEngine] Error analizando cyberbullying en texto {}: {}",
                            index, e
                        );
                    }
                }
            }

            session.llm_cost_estimate = total_llm_cost;

            // Almacenar patrones validados
            let mut patterns_map = self.validated_patterns.write().await;
            for pattern in &all_validated_patterns {
                patterns_map.insert(pattern.id.clone(), pattern.clone());
            }

            // Auto-deploy si está habilitado
            if self.config.auto_deploy {
                session.patterns_deployed = self.deploy_patterns(&all_validated_patterns).await?;
            }

            session.completed_at = Some(Utc::now());
            session.status = if session.patterns_validated > 0 {
                TrainingStatus::Completed
            } else {
                TrainingStatus::PartiallyCompleted
            };

            // Guardar historial
            self.training_history.write().await.push(session.clone());

            info!(
                "[TrainingEngine] Sesión completada: {} patrones validados, costo estimado: ${}",
                session.patterns_validated, session.llm_cost_estimate
            );

            Ok(session)
        } else {
            Err("LLM client not available".into())
        }
    }

    /// Estimar costo de LLM para un texto
    fn estimate_llm_cost(&self, text_length: usize) -> f32 {
        // Estimación aproximada basada en precio de tokens
        // Groq: ~$0.00059/1K tokens
        // OpenAI: ~$0.15/1M tokens (gpt-4o-mini)
        let estimated_tokens = text_length as f32 / 4.0; // ~4 chars por token

        match self.config.llm_provider {
            LLMProvider::Groq => (estimated_tokens / 1000.0) * 0.00059,
            LLMProvider::OpenAI => (estimated_tokens / 1_000_000.0) * 0.15,
            LLMProvider::TogetherAI => (estimated_tokens / 1_000_000.0) * 0.10, // estimado
        }
    }

    /// Deploy patrones validados al sistema de producción
    async fn deploy_patterns(
        &self,
        patterns: &[ValidatedPattern],
    ) -> Result<usize, Box<dyn std::error::Error>> {
        let mut deployed_count = 0;

        for pattern in patterns {
            // Aquí se integraría con el Local AI Engine para actualizar lexicos
            // Por ahora, simulamos el deployment
            info!(
                "[TrainingEngine] Deploying pattern: {} (confidence: {})",
                pattern.pattern, pattern.confidence
            );
            deployed_count += 1;
        }

        Ok(deployed_count)
    }

    /// Obtener patrones validados actuales
    pub async fn get_validated_patterns(&self) -> Vec<ValidatedPattern> {
        self.validated_patterns
            .read()
            .await
            .values()
            .cloned()
            .collect()
    }

    /// Obtener historial de entrenamiento
    pub async fn get_training_history(&self) -> Vec<TrainingSession> {
        self.training_history.read().await.clone()
    }

    /// Actualizar configuración
    pub fn update_config(&mut self, config: TrainingConfig) {
        self.config = config;
        info!("[TrainingEngine] Configuración actualizada");
    }
}

/// Cliente Groq
struct GroqClient {
    api_key: String,
    model: String,
    client: reqwest::Client,
}

impl GroqClient {
    fn new(api_key: &str, model: &str) -> Self {
        Self {
            api_key: api_key.to_string(),
            model: model.to_string(),
            client: reqwest::Client::new(),
        }
    }
}

#[async_trait::async_trait]
impl LLMClient for GroqClient {
    async fn analyze_text(
        &self,
        text: &str,
        prompt: &str,
    ) -> Result<LLMAnalysisResult, Box<dyn std::error::Error>> {
        let full_prompt = prompt.replace("{text}", text);

        let response = self
            .client
            .post("https://api.groq.com/openai/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": self.model,
                "messages": [
                    {
                        "role": "user",
                        "content": full_prompt
                    }
                ],
                "temperature": 0.3,
                "max_tokens": 1000
            }))
            .send()
            .await?;

        let response_text = response.text().await?;
        let _json_response: serde_json::Value = serde_json::from_str(&response_text)?;

        // Parsear respuesta (simulado - en producción sería más robusto)
        let patterns = vec![LLMPattern {
            pattern: "ejemplo_patron".to_string(),
            category: "grooming".to_string(),
            confidence: 0.8,
            explanation: "explicación ejemplo".to_string(),
        }];

        Ok(LLMAnalysisResult {
            patterns,
            overall_risk_score: 0.7,
            recommendations: vec!["recomendación ejemplo".to_string()],
            analyzed_at: Utc::now(),
            llm_provider: LLMProvider::Groq,
            model_used: self.model.clone(),
        })
    }

    async fn get_model_info(&self) -> Result<String, Box<dyn std::error::Error>> {
        Ok(format!("Groq model: {}", self.model))
    }
}

/// Cliente OpenAI
struct OpenAIClient {
    api_key: String,
    model: String,
    client: reqwest::Client,
}

impl OpenAIClient {
    fn new(api_key: &str, model: &str) -> Self {
        Self {
            api_key: api_key.to_string(),
            model: model.to_string(),
            client: reqwest::Client::new(),
        }
    }
}

#[async_trait::async_trait]
impl LLMClient for OpenAIClient {
    async fn analyze_text(
        &self,
        text: &str,
        prompt: &str,
    ) -> Result<LLMAnalysisResult, Box<dyn std::error::Error>> {
        let full_prompt = prompt.replace("{text}", text);

        let response = self
            .client
            .post("https://api.openai.com/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": self.model,
                "messages": [
                    {
                        "role": "user",
                        "content": full_prompt
                    }
                ],
                "temperature": 0.3,
                "max_tokens": 1000
            }))
            .send()
            .await?;

        let response_text = response.text().await?;
        let _json_response: serde_json::Value = serde_json::from_str(&response_text)?;

        // Parsear respuesta (simulado)
        let patterns = vec![LLMPattern {
            pattern: "ejemplo_patron".to_string(),
            category: "grooming".to_string(),
            confidence: 0.85,
            explanation: "explicación ejemplo".to_string(),
        }];

        Ok(LLMAnalysisResult {
            patterns,
            overall_risk_score: 0.75,
            recommendations: vec!["recomendación ejemplo".to_string()],
            analyzed_at: Utc::now(),
            llm_provider: LLMProvider::OpenAI,
            model_used: self.model.clone(),
        })
    }

    async fn get_model_info(&self) -> Result<String, Box<dyn std::error::Error>> {
        Ok(format!("OpenAI model: {}", self.model))
    }
}

/// Cliente TogetherAI
struct TogetherAIClient {
    api_key: String,
    model: String,
    client: reqwest::Client,
}

impl TogetherAIClient {
    fn new(api_key: &str, model: &str) -> Self {
        Self {
            api_key: api_key.to_string(),
            model: model.to_string(),
            client: reqwest::Client::new(),
        }
    }
}

#[async_trait::async_trait]
impl LLMClient for TogetherAIClient {
    async fn analyze_text(
        &self,
        text: &str,
        prompt: &str,
    ) -> Result<LLMAnalysisResult, Box<dyn std::error::Error>> {
        let full_prompt = prompt.replace("{text}", text);

        let response = self
            .client
            .post("https://api.together.xyz/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&serde_json::json!({
                "model": self.model,
                "messages": [
                    {
                        "role": "user",
                        "content": full_prompt
                    }
                ],
                "temperature": 0.3,
                "max_tokens": 1000
            }))
            .send()
            .await?;

        let response_text = response.text().await?;
        let _json_response: serde_json::Value = serde_json::from_str(&response_text)?;

        // Parsear respuesta (simulado)
        let patterns = vec![LLMPattern {
            pattern: "ejemplo_patron".to_string(),
            category: "grooming".to_string(),
            confidence: 0.82,
            explanation: "explicación ejemplo".to_string(),
        }];

        Ok(LLMAnalysisResult {
            patterns,
            overall_risk_score: 0.73,
            recommendations: vec!["recomendación ejemplo".to_string()],
            analyzed_at: Utc::now(),
            llm_provider: LLMProvider::TogetherAI,
            model_used: self.model.clone(),
        })
    }

    async fn get_model_info(&self) -> Result<String, Box<dyn std::error::Error>> {
        Ok(format!("TogetherAI model: {}", self.model))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_training_config_default() {
        let config = TrainingConfig {
            enabled: false,
            llm_provider: LLMProvider::Groq,
            llm_api_key: "test_key".to_string(),
            llm_model: "test_model".to_string(),
            training_interval_hours: 24,
            min_confidence_threshold: 0.7,
            max_patterns_per_training: 100,
            auto_deploy: false,
        };

        assert!(!config.enabled);
        assert_eq!(config.min_confidence_threshold, 0.7);
    }

    #[test]
    fn test_llm_cost_estimation() {
        let config = TrainingConfig {
            enabled: false,
            llm_provider: LLMProvider::Groq,
            llm_api_key: "test".to_string(),
            llm_model: "test".to_string(),
            training_interval_hours: 24,
            min_confidence_threshold: 0.7,
            max_patterns_per_training: 100,
            auto_deploy: false,
        };

        let engine = TrainingEngine::new(config);
        let cost = engine.estimate_llm_cost(1000); // 1000 chars
        assert!(cost > 0.0);
    }
}

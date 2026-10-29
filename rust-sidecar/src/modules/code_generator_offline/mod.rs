//! CodeGenerator Offline - Autonomous Code Synthesis (ACS)
//!
//! Sistema de síntesis de código autónomo que NO depende de LLM externos.
//! Combinación de:
//! - Static Analysis Engine (AST parsing)
//! - Pattern Matcher Engine (transformación de código)
//! - Template Engine (generación procedimental)
//! - Code Synthesis Engine (fusión de componentes)
//! - Code Context DB (caché de código)
//! - Scrapping Integration (aprendizaje de código)

pub mod code_context_db;
pub mod code_synthesis;
pub mod pattern_matcher;
pub mod scrapping_integration;
pub mod static_analysis;
pub mod template_engine;

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;

pub use code_context_db::{CodeContextDB, GeneratedCodeCache, StoredPattern};
pub use code_synthesis::{CodeSynthesisEngine, SynthesisConfig, SynthesisResult};
pub use pattern_matcher::{CodePattern, PatternMatcher, PatternTransformation};
pub use static_analysis::{CodeFingerprint, DependencyAnalysis, StaticAnalysisEngine};
pub use template_engine::{Template, TemplateEngine, TemplateVariable};

/// Alias público para compatibilidad con Executor
pub type OfflineGenerationRequest = GenerateRequest;

/// Configuración del modo offline
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OfflineConfig {
    pub enable_static_analysis: bool,
    pub enable_pattern_matching: bool,
    pub enable_template_engine: bool,
    pub enable_code_synthesis: bool,
    pub enable_caching: bool,
    pub cache_size_mb: usize,
    pub learning_enabled: bool,
}

impl Default for OfflineConfig {
    fn default() -> Self {
        Self {
            enable_static_analysis: true,
            enable_pattern_matching: true,
            enable_template_engine: true,
            enable_code_synthesis: true,
            enable_caching: true,
            cache_size_mb: 100,
            learning_enabled: true,
        }
    }
}

/// CodeGenerator Offline - Entry point
pub struct OfflineCodeGenerator {
    config: OfflineConfig,
    static_analysis: Arc<StaticAnalysisEngine>,
    pattern_matcher: Arc<PatternMatcher>,
    template_engine: Arc<TemplateEngine>,
    code_synthesis: Arc<CodeSynthesisEngine>,
    context_db: Arc<RwLock<CodeContextDB>>,
}

impl OfflineCodeGenerator {
    pub fn new(config: OfflineConfig) -> Self {
        let context_db = Arc::new(RwLock::new(CodeContextDB::new(config.cache_size_mb)));

        Self {
            config: config.clone(),
            static_analysis: Arc::new(StaticAnalysisEngine::new()),
            pattern_matcher: Arc::new(PatternMatcher::new(context_db.clone())),
            template_engine: Arc::new(TemplateEngine::new()),
            code_synthesis: Arc::new(CodeSynthesisEngine::new(config.clone(), context_db.clone())),
            context_db,
        }
    }

    /// Generar código en modo offline
    pub async fn generate(&self, request: &GenerateRequest) -> Result<GenerateResult, String> {
        tracing::info!(
            "[ACS] Generating code in offline mode for: {}",
            request.prompt
        );

        // STEP 1: Static Analysis (si está habilitado)
        let code_fingerprint = if self.config.enable_static_analysis {
            Some(
                self.static_analysis
                    .analyze_project(&request.project_path)
                    .await?,
            )
        } else {
            None
        };

        // STEP 2: Pattern Matching (si está habilitado)
        let matched_patterns = if self.config.enable_pattern_matching {
            let lang = request.language.as_deref().unwrap_or("rust");
            self.pattern_matcher
                .find_patterns(&request.prompt, lang)
                .await?
        } else {
            vec![]
        };

        // STEP 3: Template Selection (si está habilitado)
        let templates = if self.config.enable_template_engine {
            let lang = request.language.as_deref().unwrap_or("rust");
            self.template_engine
                .select_templates(&request.prompt, lang)
                .await?
        } else {
            vec![]
        };

        // STEP 4: Code Synthesis (si está habilitado)
        let synthesis_config = SynthesisConfig {
            prompt: request.prompt.clone(),
            language: request.language.clone(),
            context: request.context.clone(),
            code_fingerprint,
            matched_patterns,
            templates,
            offline_mode: true,
        };

        let synthesis_result = if self.config.enable_code_synthesis {
            self.code_synthesis.synthesize(synthesis_config).await?
        } else {
            return Err("Code synthesis is disabled".to_string());
        };

        // Convertir SynthesisResult a GenerateResult
        let result = GenerateResult {
            code: synthesis_result.code,
            language: synthesis_result.language,
            explanation: synthesis_result.explanation,
            quality_score: synthesis_result.quality_score,
            patterns_used: synthesis_result.patterns_used,
            templates_used: synthesis_result.templates_used,
            confidence: synthesis_result.confidence,
        };

        // STEP 5: Caching (si está habilitado)
        if self.config.enable_caching {
            let mut db = self.context_db.write().await;
            db.cache_generated_code(&request.prompt, &result.code, result.quality_score)
                .await?;
        }

        Ok(result)
    }

    /// Aprender de código nuevo (Learning Loop)
    pub async fn learn_from_code(&self, code: &str, language: &str) -> Result<(), String> {
        if !self.config.learning_enabled {
            return Ok(());
        }

        tracing::info!("[ACS] Learning from {} code", language);

        // Analizar código y extraer patterns
        let fingerprint = self.static_analysis.analyze_code(code, language).await?;

        // Almacenar patterns en DB
        let mut db = self.context_db.write().await;
        db.store_pattern(language, &fingerprint).await?;

        Ok(())
    }
}

/// Request de generación offline
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerateRequest {
    pub prompt: String,
    pub language: Option<String>,
    pub context: Option<String>,
    pub project_path: Option<String>,
    pub offline_mode: bool,
}

/// Resultado de generación offline
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerateResult {
    pub code: String,
    pub language: String,
    pub explanation: String,
    pub quality_score: f64,
    pub patterns_used: Vec<String>,
    pub templates_used: Vec<String>,
    pub confidence: f64,
}

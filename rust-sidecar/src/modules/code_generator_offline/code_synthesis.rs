//! Code Synthesis Engine - Fusión de componentes
//!
//! Combina análisis, patterns y templates para sintetizar código.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

use super::{
    code_context_db::CodeContextDB,
    pattern_matcher::CodePattern,
    static_analysis::CodeFingerprint,
    template_engine::Template,
    OfflineConfig,
};

/// Configuración de síntesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesisConfig {
    pub prompt: String,
    pub language: Option<String>,
    pub context: Option<String>,
    pub code_fingerprint: Option<CodeFingerprint>,
    pub matched_patterns: Vec<CodePattern>,
    pub templates: Vec<Template>,
    pub offline_mode: bool,
}

/// Resultado de síntesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthesisResult {
    pub code: String,
    pub language: String,
    pub explanation: String,
    pub quality_score: f64,
    pub patterns_used: Vec<String>,
    pub templates_used: Vec<String>,
    pub confidence: f64,
}

/// Code Synthesis Engine
pub struct CodeSynthesisEngine {
    config: OfflineConfig,
    context_db: Arc<RwLock<CodeContextDB>>,
}

impl CodeSynthesisEngine {
    pub fn new(config: OfflineConfig, context_db: Arc<RwLock<CodeContextDB>>) -> Self {
        Self { config, context_db }
    }
    
    /// Sintetizar código combinando todos los componentes
    pub async fn synthesize(&self, config: SynthesisConfig) -> Result<SynthesisResult, String> {
        tracing::info!("[CodeSynthesis] Synthesizing code for: {}", config.prompt);
        
        let language = config.language.clone().unwrap_or("rust".to_string());
        
        // STEP 1: Determinar estrategia de síntesis
        let strategy = self.determine_strategy(&config);
        
        // STEP 2: Generar código según estrategia
        let (code, explanation) = match strategy.as_str() {
            "template_fusion" => self.synthesize_from_templates(&config).await?,
            "pattern_based" => self.synthesize_from_patterns(&config).await?,
            "hybrid" => self.synthesize_hybrid(&config).await?,
            _ => self.synthesize_fallback(&config).await?,
        };
        
        // STEP 3: Calcular quality score
        let quality_score = self.calculate_quality_score(&code, &language);
        
        // STEP 4: Calcular confidence
        let confidence = self.calculate_confidence(&config, quality_score);
        
        Ok(SynthesisResult {
            code,
            language,
            explanation,
            quality_score,
            patterns_used: config.matched_patterns.iter().map(|p| p.id.clone()).collect(),
            templates_used: config.templates.iter().map(|t| t.id.clone()).collect(),
            confidence,
        })
    }
    
    /// Determinar estrategia de síntesis
    fn determine_strategy(&self, config: &SynthesisConfig) -> String {
        if !config.templates.is_empty() && !config.matched_patterns.is_empty() {
            "hybrid".to_string()
        } else if !config.templates.is_empty() {
            "template_fusion".to_string()
        } else if !config.matched_patterns.is_empty() {
            "pattern_based".to_string()
        } else {
            "fallback".to_string()
        }
    }
    
    /// Sintetizar desde templates
    async fn synthesize_from_templates(&self, config: &SynthesisConfig) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using template fusion strategy");
        
        let mut generated_code = String::new();
        let mut explanation = String::from("Código generado fusionando templates:\n");
        
        for template in &config.templates {
            let variables = self.extract_variables_from_context(config);
            let template_code = self.apply_template(template, &variables);
            generated_code.push_str(&template_code);
            generated_code.push_str("\n\n");
            explanation.push_str(&format!("- Template: {}\n", template.name));
        }
        
        Ok((generated_code, explanation))
    }
    
    /// Sintetizar desde patterns
    async fn synthesize_from_patterns(&self, config: &SynthesisConfig) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using pattern-based strategy");
        
        let mut generated_code = String::new();
        let mut explanation = String::from("Código generado basado en patterns detectados:\n");
        
        for pattern in &config.matched_patterns {
            generated_code.push_str(&pattern.code_snippet);
            generated_code.push_str("\n\n");
            explanation.push_str(&format!("- Pattern: {} ({})\n", pattern.id, pattern.pattern_type));
        }
        
        Ok((generated_code, explanation))
    }
    
    /// Sintetizar híbrido (templates + patterns)
    async fn synthesize_hybrid(&self, config: &SynthesisConfig) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using hybrid strategy");
        
        let (template_code, template_explanation) = self.synthesize_from_templates(config).await?;
        let (pattern_code, pattern_explanation) = self.synthesize_from_patterns(config).await?;
        
        let combined_code = format!("// ====== TEMPLATES ======\n{}\n\n// ====== PATTERNS ======\n{}", template_code, pattern_code);
        let combined_explanation = format!("{}\n{}", template_explanation, pattern_explanation);
        
        Ok((combined_code, combined_explanation))
    }
    
    /// Sintetizar fallback (código básico)
    async fn synthesize_fallback(&self, config: &SynthesisConfig) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using fallback strategy");
        
        let language = config.language.clone().unwrap_or("rust".to_string());
        
        let code = format!(r#"
// Fallback code generation for: {}
// Language: {}

// Placeholder implementation - requires manual completion
pub struct Placeholder {{
    // TODO: Implement based on prompt: {}
}}

impl Placeholder {{
    pub fn new() -> Self {{
        Self {{}}
    }}
}}
"#, config.prompt, language, config.prompt);
        
        let explanation = format!("Código placeholder generado (sin templates ni patterns detectados). Requiere implementación manual.");
        
        Ok((code, explanation))
    }
    
    /// Extraer variables del contexto
    fn extract_variables_from_context(&self, config: &SynthesisConfig) -> HashMap<String, String> {
        let mut variables = HashMap::new();
        
        if let Some(context) = &config.context {
            // Extraer variables simples del contexto
            if context.contains("Proof-of-Impact") {
                variables.insert("consensus_type".to_string(), "ProofOfImpact".to_string());
            }
            if context.contains("ByeBut") {
                variables.insert("network_name".to_string(), "ByeBut".to_string());
                variables.insert("rpc_name".to_string(), "ByeButChain".to_string());
            }
        }
        
        variables
    }
    
    /// Aplicar template con variables
    fn apply_template(&self, template: &Template, variables: &HashMap<String, String>) -> String {
        let mut code = template.template_code.clone();
        
        for var in &template.variables {
            let value = variables.get(&var.name).unwrap_or(&var.value);
            code = code.replace(&format!("{{{{{}}}}}", var.name), value);
        }
        
        code
    }
    
    /// Calcular quality score del código generado
    fn calculate_quality_score(&self, code: &str, language: &str) -> f64 {
        let mut score: f64 = 0.5; // Base score
        
        // Validaciones básicas
        if code.len() > 100 {
            score += 0.1;
        }
        if code.contains("pub struct") || code.contains("pub fn") {
            score += 0.1;
        }
        if code.contains("impl") {
            score += 0.1;
        }
        if code.contains("use ") {
            score += 0.1;
        }
        
        // Validaciones específicas por lenguaje
        if language == "rust" {
            if code.contains("Result<") {
                score += 0.05;
            }
            if code.contains("Option<") {
                score += 0.05;
            }
        }
        
        score.min(1.0_f64)
    }
    
    /// Calcular confidence de la síntesis
    fn calculate_confidence(&self, config: &SynthesisConfig, quality_score: f64) -> f64 {
        let mut confidence = quality_score * 0.7;
        
        if !config.templates.is_empty() {
            confidence += 0.15;
        }
        if !config.matched_patterns.is_empty() {
            confidence += 0.15;
        }
        
        confidence.min(1.0)
    }
}

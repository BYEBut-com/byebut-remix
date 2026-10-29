//! Code Synthesis Engine - Fusión de componentes con Self-Questioning
//!
//! Combina análisis, patterns, templates y Self-Questioning Engine para sintetizar código.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

use super::{
    code_context_db::CodeContextDB, pattern_matcher::CodePattern, static_analysis::CodeFingerprint,
    template_engine::Template, OfflineConfig,
};

use crate::modules::interactive_training_bot::self_questioning_engine::SelfQuestioningEngine;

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
    #[allow(dead_code)]
    config: OfflineConfig,
    #[allow(dead_code)]
    context_db: Arc<RwLock<CodeContextDB>>,
    self_questioning_engine: Arc<SelfQuestioningEngine>,
}

impl CodeSynthesisEngine {
    pub fn new(config: OfflineConfig, context_db: Arc<RwLock<CodeContextDB>>) -> Self {
        Self {
            config,
            context_db,
            self_questioning_engine: Arc::new(SelfQuestioningEngine::new()),
        }
    }

    /// Sintetizar código combinando todos los componentes con Self-Questioning
    pub async fn synthesize(&self, config: SynthesisConfig) -> Result<SynthesisResult, String> {
        tracing::info!("[CodeSynthesis] Synthesizing code for: {}", config.prompt);

        let language = config.language.clone().unwrap_or("rust".to_string());

        // STEP 0: Self-Questioning - El agente se pregunta a sí mismo sobre el enfoque óptimo
        let self_question = format!(
            "¿Cuál es el mejor enfoque para implementar {} en {}? Considera: arquitectura, patrones de diseño, eficiencia, y mejores prácticas.",
            config.prompt, language
        );

        let questioning_result = self.self_questioning_engine.ask_self(&self_question).await;

        let (_enhanced_prompt, strategy_guidance) = match questioning_result {
            Ok(answer) => {
                tracing::info!(
                    "[CodeSynthesis] Self-Questioning response: {} (confidence: {:.2})",
                    answer.answer,
                    answer.confidence_score
                );

                // Integrar la respuesta del Self-Questioning en el prompt
                let enhanced = format!(
                    "{}\n\n=== GUIDANCE FROM SELF-QUESTIONING ===\nEnfoque recomendado: {}\nImpacto del dominio: {:.2}\nConfianza: {:.2}\n",
                    config.prompt, answer.answer, answer.impact_analysis.impact_score, answer.confidence_score
                );

                let guidance = format!(
                    "Strategy: {} | Domain Impact: {:.2} | Confidence: {:.2}",
                    answer.answer, answer.impact_analysis.impact_score, answer.confidence_score
                );

                (enhanced, Some(guidance))
            }
            Err(e) => {
                tracing::warn!(
                    "[CodeSynthesis] Self-Questioning failed: {}, using fallback",
                    e
                );
                (config.prompt.clone(), None)
            }
        };

        // STEP 1: Determinar estrategia de síntesis (ahora con guidance del Self-Questioning)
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

        // STEP 4: Calcular confidence (aumentado por Self-Questioning)
        let base_confidence = self.calculate_confidence(&config, quality_score);
        let confidence = if let Some(ref _guidance) = strategy_guidance {
            // Boost confidence si Self-Questioning tuvo éxito
            (base_confidence * 0.7) + 0.3 // 70% base + 30% boost por questioning
        } else {
            base_confidence
        };

        // STEP 5: Refinar código basado en guidance del Self-Questioning
        let refined_code = if let Some(ref guidance) = strategy_guidance {
            self.refine_code_with_guidance(&code, guidance, &language)
        } else {
            code
        };

        let final_explanation = if let Some(guidance) = strategy_guidance {
            format!(
                "{}\n\n=== SELF-QUESTIONING GUIDANCE ===\n{}",
                explanation, guidance
            )
        } else {
            explanation
        };

        Ok(SynthesisResult {
            code: refined_code,
            language,
            explanation: final_explanation,
            quality_score,
            patterns_used: config
                .matched_patterns
                .iter()
                .map(|p| p.id.clone())
                .collect(),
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
    async fn synthesize_from_templates(
        &self,
        config: &SynthesisConfig,
    ) -> Result<(String, String), String> {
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
    async fn synthesize_from_patterns(
        &self,
        config: &SynthesisConfig,
    ) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using pattern-based strategy");

        let mut generated_code = String::new();
        let mut explanation = String::from("Código generado basado en patterns detectados:\n");

        for pattern in &config.matched_patterns {
            generated_code.push_str(&pattern.code_snippet);
            generated_code.push_str("\n\n");
            explanation.push_str(&format!(
                "- Pattern: {} ({})\n",
                pattern.id, pattern.pattern_type
            ));
        }

        Ok((generated_code, explanation))
    }

    /// Sintetizar híbrido (templates + patterns) con separación por componente
    async fn synthesize_hybrid(
        &self,
        config: &SynthesisConfig,
    ) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using hybrid strategy with component separation");

        let prompt_lower = config.prompt.to_lowercase();

        // Determinar componentes separados basado en el goal
        let components = self.determine_components(&prompt_lower);

        if components.len() > 1 {
            // Generar código separado por componente
            let mut component_codes = vec![];
            let mut component_explanations = vec![];

            for component in &components {
                let component_config = SynthesisConfig {
                    prompt: format!("{} - {}", config.prompt, component),
                    language: config.language.clone(),
                    context: config.context.clone(),
                    code_fingerprint: config.code_fingerprint.clone(),
                    matched_patterns: config.matched_patterns.clone(),
                    templates: config.templates.clone(),
                    offline_mode: config.offline_mode,
                };

                let (code, _explanation) =
                    self.synthesize_from_templates(&component_config).await?;
                component_codes.push(format!(
                    "// ====== COMPONENT: {} ======\n{}",
                    component, code
                ));
                component_explanations.push(format!("- Component: {}", component));
            }

            let combined_code = component_codes.join("\n\n");
            let combined_explanation = format!(
                "Código generado con separación por componente:\n{}\n\nTemplate fusion:\n{}",
                component_explanations.join("\n"),
                self.synthesize_from_templates(config).await?.1
            );

            Ok((combined_code, combined_explanation))
        } else {
            // Fallback a híbrido simple
            let (template_code, template_explanation) =
                self.synthesize_from_templates(config).await?;
            let (pattern_code, pattern_explanation) = self.synthesize_from_patterns(config).await?;

            let combined_code = format!(
                "// ====== TEMPLATES ======\n{}\n\n// ====== PATTERNS ======\n{}",
                template_code, pattern_code
            );
            let combined_explanation = format!("{}\n{}", template_explanation, pattern_explanation);

            Ok((combined_code, combined_explanation))
        }
    }

    /// Determinar componentes separados basado en el goal
    fn determine_components(&self, prompt_lower: &str) -> Vec<String> {
        let mut components = vec![];

        if prompt_lower.contains("p2p") || prompt_lower.contains("network") {
            components.push("P2P Network".to_string());
        }
        if prompt_lower.contains("rpc") || prompt_lower.contains("json-rpc") {
            components.push("RPC Server".to_string());
        }
        if prompt_lower.contains("state") || prompt_lower.contains("rocksdb") {
            components.push("State DB".to_string());
        }
        if prompt_lower.contains("wasm") || prompt_lower.contains("vm") {
            components.push("WASM VM".to_string());
        }
        if prompt_lower.contains("genesis") {
            components.push("Genesis Block".to_string());
        }
        if prompt_lower.contains("consensus") || prompt_lower.contains("impact") {
            components.push("Consensus Engine".to_string());
        }
        if prompt_lower.contains("block") && !prompt_lower.contains("blockchain") {
            components.push("Block Structure".to_string());
        }
        if prompt_lower.contains("merkle") || prompt_lower.contains("trie") {
            components.push("Merkle Patricia Trie".to_string());
        }

        components
    }

    /// Sintetizar fallback (código básico desde archivos del proyecto)
    async fn synthesize_fallback(
        &self,
        config: &SynthesisConfig,
    ) -> Result<(String, String), String> {
        tracing::info!("[CodeSynthesis] Using fallback strategy - reading project files");

        let language = config.language.clone().unwrap_or("rust".to_string());
        let prompt_lower = config.prompt.to_lowercase();

        // Lista de archivos del proyecto blockchain
        let project_files = vec![
            "rust-sidecar/src/modules/blockchain/consensus_engine.rs",
            "rust-sidecar/src/modules/blockchain/block.rs",
            "rust-sidecar/src/modules/blockchain/impact_proof.rs",
            "rust-sidecar/src/modules/blockchain/merkle_patricia_trie.rs",
        ];

        let mut code_snippets = vec![];
        let mut explanation_parts = vec![];

        for file_path in project_files {
            if let Ok(content) = std::fs::read_to_string(file_path) {
                // Extraer snippet relevante basado en el prompt
                let snippet = self.extract_relevant_snippet(&content, &prompt_lower, &language);
                if !snippet.is_empty() {
                    code_snippets.push(snippet);
                    explanation_parts.push(format!("Extraído de: {}", file_path));
                }
            }
        }

        // Si no se encontraron snippets, generar código básico
        if code_snippets.is_empty() {
            let fallback_code = format!(
                r#"
// Auto-generated code for: {}
// Language: {}

// Implementation placeholder
pub struct GeneratedModule {{
    // Add fields based on: {}
}}

impl GeneratedModule {{
    pub fn new() -> Self {{
        Self {{}}
    }}
    
    pub fn execute(&self) -> Result<(), String> {{
        // Implement logic for: {}
        Ok(())
    }}
}}
"#,
                config.prompt, language, config.prompt, config.prompt
            );

            let explanation = format!("Código generado (sin patterns detectados del proyecto). Requiere implementación manual para: {}", config.prompt);
            return Ok((fallback_code, explanation));
        }

        let synthesized_code = code_snippets.join("\n\n");
        let explanation = explanation_parts.join("\n");

        Ok((synthesized_code, explanation))
    }

    /// Extraer snippet relevante del código existente
    fn extract_relevant_snippet(
        &self,
        content: &str,
        prompt_lower: &str,
        language: &str,
    ) -> String {
        if language == "rust" {
            // Buscar palabras clave en el prompt
            if prompt_lower.contains("consensus")
                || prompt_lower.contains("validator")
                || prompt_lower.contains("impact")
            {
                // Extraer lógica de validación
                if let Some(start) = content.find("pub fn validate_impact") {
                    if let Some(end) = content[start..].find("\n\n") {
                        return content[start..start + end].to_string();
                    }
                }
                // Extraer struct de ProofOfImpactConsensus
                if let Some(start) = content.find("pub struct ProofOfImpactConsensus") {
                    if let Some(end) = content[start..].find('}') {
                        return content[start..start + end + 1].to_string();
                    }
                }
            } else if prompt_lower.contains("block") || prompt_lower.contains("blockchain") {
                // Extraer estructura de bloque
                if let Some(start) = content.find("pub struct Block") {
                    if let Some(end) = content[start..].find('}') {
                        return content[start..start + end + 1].to_string();
                    }
                }
                // Extraer BlockHeader
                if let Some(start) = content.find("pub struct BlockHeader") {
                    if let Some(end) = content[start..].find('}') {
                        return content[start..start + end + 1].to_string();
                    }
                }
            } else if prompt_lower.contains("p2p") || prompt_lower.contains("network") {
                // Extraer código de red
                if let Some(start) = content.find("pub struct P2PNetwork") {
                    if let Some(end) = content[start..].find('}') {
                        return content[start..start + end + 1].to_string();
                    }
                }
            } else if prompt_lower.contains("trie") || prompt_lower.contains("merkle") {
                // Extraer código de trie
                if let Some(start) = content.find("pub struct MerklePatriciaTrie") {
                    if let Some(end) = content[start..].find('}') {
                        return content[start..start + end + 1].to_string();
                    }
                }
            }
        }

        String::new()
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

    /// Refinar código basado en guidance del Self-Questioning
    fn refine_code_with_guidance(&self, code: &str, guidance: &str, language: &str) -> String {
        tracing::info!("[CodeSynthesis] Refining code with guidance: {}", guidance);

        let mut refined = code.to_string();

        // Aplicar mejoras basadas en guidance
        if guidance.contains("efficiency") || guidance.contains("performance") {
            // Agregar optimizaciones de rendimiento
            if language == "rust" {
                if !refined.contains("use std::time::Instant") {
                    refined = format!("{}\n\n// Performance optimization: use Instant for timing\nuse std::time::Instant;", refined);
                }
            }
        }

        if guidance.contains("architecture") || guidance.contains("design") {
            // Agregar comentarios de arquitectura
            let architecture_comment = format!(
                "\n\n// Architecture Guidance: {}\n// This module follows the ByeBut Chain L1 architecture",
                guidance
            );
            refined = format!("{}{}", architecture_comment, refined);
        }

        if guidance.contains("best practices") {
            // Agregar error handling robusto
            if language == "rust" && !refined.contains("Result<") {
                refined = refined.replace(
                    "pub fn execute(&self)",
                    "pub fn execute(&self) -> Result<(), String>",
                );
            }
        }

        refined
    }
}

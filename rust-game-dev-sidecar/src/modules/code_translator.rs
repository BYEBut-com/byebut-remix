//! Code Translator - Cross-platform code generation
//!
//! Traduce código entre Unity C#, Unreal C++ y Godot GDScript.
//! LLM-first (Ollama byebut-mistral) con fallback a pattern-matching.

use crate::modules::llm::GameDevLlm;
use serde::{Deserialize, Serialize};
use tracing::{info, warn};

const TRANSLATE_SYSTEM_PROMPT: &str = "Sos un experto en portabilidad de código para game engines. Traducís código entre C# (Unity), C++ (Unreal) y GDScript (Godot) preservando la semántica. Respondé SOLO con el código traducido, sin explicaciones, sin markdown, sin fences. Si el código fuente es muy ambiguo, devolvé el mejor equivalente posible.";

#[derive(Debug, Serialize, Deserialize)]
pub struct CodeTranslationRequest {
    pub source_code: String,
    pub source_language: String, // "csharp", "cpp", "gdscript"
    pub target_language: String,
    pub context: String,
    /// Asset-aware prompting: assets ya generados disponibles para referenciar.
    #[serde(default)]
    pub asset_context: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CodeTranslationResponse {
    pub translated_code: String,
    pub confidence: f32,
    pub warnings: Vec<String>,
    /// "ollama:<model>" si respondió el LLM, "pattern-match" si cayó al fallback.
    pub source: String,
    /// Some(reason) cuando se usó el fallback en vez del LLM.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub degraded: Option<String>,
}

pub struct CodeTranslator {
    llm: GameDevLlm,
}

impl CodeTranslator {
    /// `fast=true` usa el modelo chico; si no, BYEBUT_GAME_DEV_TRANSLATE_MODEL
    /// (default qwen2.5-coder:7b — code-specialized, mejor que mistral para esto).
    pub fn new(fast: bool) -> Self {
        let model = if fast {
            GameDevLlm::fast_model()
        } else {
            GameDevLlm::task_model("BYEBUT_GAME_DEV_TRANSLATE_MODEL", "qwen2.5-coder:7b")
        };
        Self {
            llm: GameDevLlm::with_model(model),
        }
    }

    pub async fn translate(
        &self,
        request: CodeTranslationRequest,
    ) -> Result<CodeTranslationResponse, String> {
        info!(
            "[CodeTranslator] Translating from {} to {}. Context: {} (model={})",
            request.source_language,
            request.target_language,
            request.context,
            self.llm.model_name()
        );

        let prompt = format!(
            "Traducí este código de {} a {}.\nContexto: {}\n\nCódigo fuente:\n```\n{}\n```{}",
            request.source_language,
            request.target_language,
            request.context,
            request.source_code,
            crate::modules::asset_context_section(&request.asset_context)
        );

        match self
            .llm
            .generate(TRANSLATE_SYSTEM_PROMPT, &prompt, 3000)
            .await
        {
            Ok(raw) => {
                let code = strip_code_fences(raw.trim());
                if code.is_empty() {
                    warn!("[CodeTranslator] LLM devolvió código vacío — usando fallback");
                    return Ok(self.pattern_fallback(&request, "empty LLM response"));
                }
                let warnings =
                    language_warnings(&request.source_language, &request.target_language);
                Ok(CodeTranslationResponse {
                    translated_code: code,
                    confidence: calculate_translation_confidence(&request.source_code),
                    warnings,
                    source: format!("ollama:{}", self.llm.model_name()),
                    degraded: None,
                })
            }
            Err(e) => {
                warn!("[CodeTranslator] LLM unavailable ({e}) — usando pattern-match fallback");
                Ok(self.pattern_fallback(&request, &e))
            }
        }
    }

    /// Fallback determinista por pattern-matching cuando Ollama no responde.
    fn pattern_fallback(
        &self,
        request: &CodeTranslationRequest,
        reason: &str,
    ) -> CodeTranslationResponse {
        let warnings = language_warnings(&request.source_language, &request.target_language);
        let assets_note = match request.asset_context.as_ref() {
            Some(items) if !items.is_empty() => {
                format!("\n// Assets disponibles: {}", items.len())
            }
            _ => String::new(),
        };
        let translated_code = format!(
            "// Translated from {} to {}\n// Context: {}\n// Original length: {} lines\n// WARNING: FALLBACK translation — review generated code for semantic correctness\n{}\n\n{}",
            request.source_language,
            request.target_language,
            request.context,
            request.source_code.lines().count(),
            assets_note,
            apply_language_translation(&request.source_code, &request.target_language)
        );
        CodeTranslationResponse {
            translated_code,
            confidence: calculate_translation_confidence(&request.source_code) * 0.5,
            warnings,
            source: "pattern-match".to_string(),
            degraded: Some(reason.to_string()),
        }
    }
}

fn language_warnings(source: &str, target: &str) -> Vec<String> {
    match (source, target) {
        ("csharp", "cpp") => vec![
            "Garbage collection behavior differs between C# and C++".to_string(),
            "Manual memory management required in C++".to_string(),
        ],
        ("cpp", "gdscript") => vec![
            "Type system differences between C++ and GDScript".to_string(),
            "Consider performance implications for GDScript".to_string(),
        ],
        ("gdscript", "csharp") => {
            vec!["GDScript is dynamically typed, ensure type safety in C#".to_string()]
        }
        _ => vec!["Translation may require manual review".to_string()],
    }
}

/// Quita fences markdown ```lang ... ``` si el LLM los incluyó.
fn strip_code_fences(text: &str) -> String {
    let trimmed = text.trim();
    if let Some(stripped) = trimmed.strip_prefix("```") {
        let without_lang = stripped.split_once('\n').map(|x| x.1).unwrap_or(stripped);
        if let Some(end) = without_lang.rfind("```") {
            return without_lang[..end].trim().to_string();
        }
        return without_lang.trim().to_string();
    }
    trimmed.to_string()
}

/// Apply language-specific transformations to code
fn apply_language_translation(source: &str, target_lang: &str) -> String {
    match target_lang {
        "cpp" => {
            // Add C++ specific includes and namespace
            format!("#include <iostream>\nusing namespace std;\n\n{}", source)
        }
        "gdscript" => {
            // Add GDScript specific extends
            format!("extends Node\n\n{}", source)
        }
        "csharp" => {
            // Add C# namespace
            format!(
                "using System;\nusing UnityEngine;\n\nnamespace ByeBut\n{{\n{}\n}}",
                source
            )
        }
        _ => source.to_string(),
    }
}

/// Calculate translation confidence based on code complexity
fn calculate_translation_confidence(code: &str) -> f32 {
    let complexity_indicators = code.matches("unsafe").count() as f32
        + code.matches("ptr").count() as f32
        + code.matches("goto").count() as f32;

    // Higher complexity reduces confidence
    let base_confidence = 0.90;
    let complexity_penalty = (complexity_indicators * 0.05).min(0.3);

    (base_confidence - complexity_penalty).max(0.5)
}

//! Game Designer - AI-assisted game design document generation
//!
//! LLM-first (Ollama byebut-mistral) con fallback a template determinista.
//! El campo `source` declara qué motor respondió; `degraded` explica el
//! fallback cuando el LLM no está disponible.

use crate::modules::llm::GameDevLlm;
use serde::{Deserialize, Serialize};
use tracing::{info, warn};

const DESIGN_SYSTEM_PROMPT: &str = "Sos un game designer senior. Generás documentos de diseño de juegos completos, concretos y accionables. Estructura tu respuesta en Markdown con estas secciones: Visión, Core Mechanics, Progresión, Balance, QA/Test Cases. Sé específico: nombres de mecánicas, valores concretos cuando aplique, y casos de prueba testeables. Respondé en el idioma del prompt.";

#[derive(Debug, Serialize, Deserialize)]
pub struct GameDesignRequest {
    pub prompt: String,
    pub genre: String,
    pub platform: String,
    pub target_audience: String,
    /// Asset-aware prompting: assets ya generados disponibles para referenciar.
    #[serde(default)]
    pub asset_context: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GameDesignResponse {
    pub game_design_doc: String,
    pub mechanics: Vec<String>,
    pub balance_curves: serde_json::Value,
    pub qa_test_cases: Vec<String>,
    /// "ollama:<model>" si respondió el LLM, "template" si cayó al fallback.
    pub source: String,
    /// Some(reason) cuando se usó el fallback en vez del LLM.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub degraded: Option<String>,
}

pub struct GameDesigner {
    llm: GameDevLlm,
}

impl GameDesigner {
    /// `fast=true` usa el modelo chico (BYEBUT_GAME_DEV_FAST_MODEL) para
    /// drafts rápidos; si no, BYEBUT_GAME_DEV_DESIGN_MODEL o byebut-mistral.
    pub fn new(fast: bool) -> Self {
        let model = if fast {
            GameDevLlm::fast_model()
        } else {
            GameDevLlm::task_model("BYEBUT_GAME_DEV_DESIGN_MODEL", "byebut-mistral:latest")
        };
        Self {
            llm: GameDevLlm::with_model(model),
        }
    }

    pub async fn generate_design(
        &self,
        request: GameDesignRequest,
    ) -> Result<GameDesignResponse, String> {
        info!(
            "[GameDesigner] Generating design for genre='{}', platform='{}', audience='{}' (model={})",
            request.genre, request.platform, request.target_audience, self.llm.model_name()
        );

        let prompt = format!(
            "Diseñá un juego con estas especificaciones:\n- Concepto: {}\n- Género: {}\n- Plataforma: {}\n- Audiencia objetivo: {}\n\nIncluí mecánicas concretas, curva de progresión, enfoque de balance y casos de QA.{}",
            request.prompt,
            request.genre,
            request.platform,
            request.target_audience,
            crate::modules::asset_context_section(&request.asset_context)
        );

        match self.llm.generate(DESIGN_SYSTEM_PROMPT, &prompt, 3000).await {
            Ok(doc) => {
                let doc = doc.trim().to_string();
                if doc.is_empty() {
                    warn!("[GameDesigner] LLM devolvió respuesta vacía — usando fallback");
                    return Ok(self.template_fallback(&request, "empty LLM response"));
                }
                let (mechanics, qa) = extract_lists(&doc);
                info!(
                    "[GameDesigner] LLM design complete. {} mechanics, {} QA cases",
                    mechanics.len(),
                    qa.len()
                );
                Ok(GameDesignResponse {
                    game_design_doc: doc,
                    mechanics,
                    balance_curves: serde_json::Value::Null,
                    qa_test_cases: qa,
                    source: format!("ollama:{}", self.llm.model_name()),
                    degraded: None,
                })
            }
            Err(e) => {
                warn!("[GameDesigner] LLM unavailable ({e}) — usando template fallback");
                Ok(self.template_fallback(&request, &e))
            }
        }
    }

    /// Fallback determinista cuando Ollama no responde.
    fn template_fallback(
        &self,
        request: &GameDesignRequest,
        reason: &str,
    ) -> GameDesignResponse {
        let assets_note = match request.asset_context.as_ref() {
            Some(items) if !items.is_empty() => {
                format!("\n\nAssets disponibles: {}", items.len())
            }
            _ => String::new(),
        };
        let design_doc = format!(
            "# Game Design Document\n\n## Project: {}\n\n### Core Information\n- **Genre:** {}\n- **Platform:** {}\n- **Target Audience:** {}\n\n### Vision\n\n{}\n\n### Core Mechanics\nThe game will feature engaging gameplay mechanics tailored to the {} audience on {}.\n\n### Art Style\nVisually optimized for the target platform with consistent aesthetic throughout the game.{}\n\n### Progression System\nPlayers advance through challenges that scale in difficulty and complexity.",
            request.prompt, request.genre, request.platform, request.target_audience, request.prompt, request.target_audience, request.platform, assets_note
        );

        let mechanics = match request.genre.to_lowercase().as_str() {
            "action" => vec![
                "Combat system with combo chains".to_string(),
                "Real-time dodging and blocking".to_string(),
                "Dynamic difficulty scaling".to_string(),
                "Boss battles with phases".to_string(),
            ],
            "adventure" => vec![
                "World exploration".to_string(),
                "Puzzle solving".to_string(),
                "Character progression".to_string(),
                "Story branching".to_string(),
            ],
            "strategy" => vec![
                "Turn-based or real-time tactical gameplay".to_string(),
                "Resource management".to_string(),
                "Unit composition".to_string(),
                "Map control mechanics".to_string(),
            ],
            "rpg" => vec![
                "Character leveling and skill trees".to_string(),
                "Inventory and equipment systems".to_string(),
                "NPC dialogue and questing".to_string(),
                "Party management".to_string(),
            ],
            _ => vec![
                "Player movement".to_string(),
                "Interaction system".to_string(),
                "Progression tracking".to_string(),
                "Win/lose conditions".to_string(),
            ],
        };

        let qa_test_cases = vec![
            "Test core mechanics under all conditions".to_string(),
            "Verify balance across difficulty levels".to_string(),
            "Test progression system completion".to_string(),
            "Verify platform-specific features".to_string(),
            "Performance profiling on target devices".to_string(),
        ];

        GameDesignResponse {
            game_design_doc: design_doc,
            mechanics,
            balance_curves: serde_json::json!({
                "damage_curve": "exponential",
                "economy_curve": "logarithmic",
                "progression_curve": "sigmoid",
                "difficulty_scaling": "adaptive"
            }),
            qa_test_cases,
            source: "template".to_string(),
            degraded: Some(reason.to_string()),
        }
    }
}

/// Extrae bullets de secciones "Core Mechanics" y "QA"/"Test" del doc LLM.
fn extract_lists(doc: &str) -> (Vec<String>, Vec<String>) {
    let mut mechanics = Vec::new();
    let mut qa = Vec::new();
    let mut section = String::new();

    for line in doc.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('#') {
            let lower = trimmed.to_lowercase();
            section = if lower.contains("mechanic") || lower.contains("gameplay") {
                "mechanics".to_string()
            } else if lower.contains("qa") || lower.contains("test") {
                "qa".to_string()
            } else {
                String::new()
            };
            continue;
        }
        if (trimmed.starts_with("- ") || trimmed.starts_with("* ")) && !section.is_empty() {
            let item = trimmed[2..].trim().to_string();
            if !item.is_empty() {
                match section.as_str() {
                    "mechanics" => mechanics.push(item),
                    "qa" => qa.push(item),
                    _ => {}
                }
            }
        }
    }

    // Si el LLM no usó bullets en esas secciones, devolver listas vacías es
    // honesto — el doc completo ya va en game_design_doc.
    (mechanics, qa)
}

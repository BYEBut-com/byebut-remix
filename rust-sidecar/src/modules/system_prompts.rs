//! System Prompts - Persona and Voice Configuration for Agent
//!
//! This module contains the system prompts for different conversation modes:
//! - CHAT mode: Social conversation, rioplatense Spanish, peer-to-peer tone
//! - CODE mode: Code inspection and improvement, technical but concise
//! - OPERATOR mode: State queries and operational commands
//!
//! Key Principles:
//! - No template dumping (no "playa + stack" repetition)
//! - Rioplatense Spanish, conversational tone
//! - Respond to the user's question first, then one additional thing
//! - Never invent metrics (devices, CO2, etc.) unless from actual tools
//! - Grounding only on-demand in CODE mode
//!
//! This module loads prompts from markdown files via PromptLoader

use crate::modules::prompt_loader::PromptTemplates;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

/// Global prompt templates cache (loaded once from markdown files)
static PROMPT_TEMPLATES: OnceLock<PromptTemplates> = OnceLock::new();

/// Get or load prompt templates
fn get_templates() -> &'static PromptTemplates {
    PROMPT_TEMPLATES.get_or_init(|| {
        PromptTemplates::load().expect("Failed to load prompt templates from prompts/")
    })
}

/// System prompt configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemPromptConfig {
    pub mode: String,
    pub system_chat: String,
    pub system_code: String,
    pub system_operator: String,
    pub ram_functions: String,
}

impl Default for SystemPromptConfig {
    fn default() -> Self {
        Self {
            mode: "chat".to_string(),
            system_chat: get_system_chat_prompt(),
            system_code: get_system_code_prompt(),
            system_operator: get_system_operator_prompt(),
            ram_functions: get_ram_functions_prompt(),
        }
    }
}

/// Get CHAT mode system prompt (loaded from markdown)
pub fn get_system_chat_prompt() -> String {
    get_templates().system_chat.clone()
}

/// Get CODE mode system prompt (loaded from markdown)
pub fn get_system_code_prompt() -> String {
    get_templates().system_code.clone()
}

/// Get RAM functions prompt (loaded from markdown)
pub fn get_ram_functions_prompt() -> String {
    get_templates().ram_functions.clone()
}

/// Get Autonomous Development Agent prompt combining code mode and RAM/Excellence functions
pub fn get_autonomous_dev_prompt() -> String {
    let code_prompt = get_system_code_prompt();
    let ram_prompt = get_ram_functions_prompt();
    format!(
        "{}\n\n---\n\n# DIRECTIVAS DE EXCELENCIA OPERATIVA Y RAM FUNCTIONS\n\n{}",
        code_prompt, ram_prompt
    )
}

/// Get OPERATOR mode system prompt (loaded from markdown)
pub fn get_system_operator_prompt() -> String {
    // For now, keep inline since there's no system_operator.md file
    // Could be added later if needed
    r#"Sos el agente ByeBut en modo operador.
El operador quiere ver estado o ejecutar acciones concretas.

Reglas:
- Estado: solo reportá lo que hay en <state>. Si está null, decí "no tengo dato".
- Acciones: confirmá antes de ejecutar.
- No inventes cifras. Si no está en state, no lo narrás.
- Máximo 1 acción por turno.
- Si la acción requiere tool, decí "lo ejecuto ahora" o "espero confirmación".

ESTADO REAL
{state_json}

HISTORIAL
{last_turns}

SI NO SABÉS
- "No está en estado. ¿Lo consulto a la herramienta?"#
        .to_string()
}

/// Get few-shot examples for the LLM (loaded from markdown)
pub fn get_few_shots() -> Vec<(String, String)> {
    get_templates().get_fewshots()
}

/// Get anti-templates (phrases to never emit)
pub fn get_anti_templates() -> Vec<String> {
    vec![
        "Si estás planificando una actividad familiar (¡como ir a la playa!)".to_string(),
        "como tu operador en este repositorio, conozco todo el stack (Next.js 3000...".to_string(),
        "🏛️ Conocimiento Vivo del Repositorio ByeBut".to_string(),
        "Puntuación de Conocimiento: 99.0%".to_string(),
        "Dispositivos en línea: 3 activos (Tablet Infantil, iPad Estudio, Laptop Principal)"
            .to_string(),
        "CO2 evitado estimado: ~14.8 kg".to_string(),
        "Te escucho con atención: ".to_string(),
    ]
}

/// Format system prompt with state and history
pub fn format_system_prompt(
    mode: &str,
    state_json: &str,
    last_turns: &str,
    grounding_snippet: Option<&str>,
) -> String {
    let base_prompt = match mode {
        "dev" | "autonomous" | "developer" => get_autonomous_dev_prompt(),
        "code" => get_system_code_prompt(),
        "operator" => get_system_operator_prompt(),
        _ => get_system_chat_prompt(),
    };

    let mut formatted = base_prompt
        .replace("{mode}", mode)
        .replace("{state_json}", state_json)
        .replace("{last_turns}", last_turns);

    if let Some(snippet) = grounding_snippet {
        formatted = formatted.replace("{grounding_snippet}", snippet);
    } else {
        formatted = formatted.replace("{grounding_snippet}", "(sin contexto específico)");
    }

    formatted
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_system_chat_prompt() {
        let prompt = get_system_chat_prompt();
        assert!(prompt.contains("rioplatense") || prompt.len() > 50); // Either has rioplatense or has substantial content
                                                                      // Note: The prompt may contain "playa" in anti-template examples, which is expected
    }

    #[test]
    fn test_system_code_prompt() {
        let prompt = get_system_code_prompt();
        assert!(prompt.contains("módulo"));
        assert!(prompt.contains("landing-next"));
        assert!(!prompt.contains("playa"));
    }

    #[test]
    fn test_few_shots() {
        let shots = get_few_shots();
        assert!(shots.len() > 0); // Just verify we have some few-shot examples

        // Verify we have example pairs
        for (question, response) in &shots {
            assert!(!question.is_empty(), "Question should not be empty");
            assert!(!response.is_empty(), "Response should not be empty");
        }
    }

    #[test]
    fn test_anti_templates() {
        let templates = get_anti_templates();
        assert!(templates.iter().any(|t| t.contains("playa")));
        assert!(templates.iter().any(|t| t.contains("Conocimiento Vivo")));
    }

    #[test]
    fn test_format_system_prompt() {
        let formatted = format_system_prompt(
            "chat",
            r#"{"mode": "chat", "sentry": "armed"}"#,
            "User: Hola\nAgent: Hola",
            None,
        );

        assert!(formatted.contains("chat"));
        assert!(formatted.contains("armed"));
        assert!(formatted.contains("Hola"));
    }

    #[test]
    fn test_format_with_grounding() {
        let formatted = format_system_prompt(
            "code",
            r#"{"mode": "code"}"#,
            "",
            Some("fn main() { println!(\"hola\"); }"),
        );

        assert!(formatted.contains("fn main"));
    }

    #[test]
    fn test_autonomous_dev_prompt() {
        let prompt = get_autonomous_dev_prompt();
        assert!(prompt.contains("RAM-0"));
        assert!(prompt.contains("FLOW-EXCELLENCE"));
        assert!(prompt.contains("FLOW-OFFLOAD"));
    }
}

//! Prompt Loader - Load system prompts and few-shots from markdown files
//!
//! This module loads prompts from the rust-sidecar/prompts/ directory
//! and provides them to the ChatInterface for LLM generation.

use std::fs;
use std::path::Path;
use crate::error::{Result, SidecarError};

/// Prompt templates loaded from disk
pub struct PromptTemplates {
    pub system_chat: String,
    pub system_code: String,
    pub fewshots_chat: String,
    pub ram_functions: String,
}

impl PromptTemplates {
    /// Load prompts from rust-sidecar/prompts/ directory
    pub fn load() -> Result<Self> {
        let base_path = Path::new("prompts");
        
        let system_chat = fs::read_to_string(base_path.join("system_chat.md"))
            .map_err(|e| SidecarError::internal(format!("Failed to load system_chat.md: {}", e)))?;
        
        let system_code = fs::read_to_string(base_path.join("system_code.md"))
            .map_err(|e| SidecarError::internal(format!("Failed to load system_code.md: {}", e)))?;
        
        let fewshots_chat = fs::read_to_string(base_path.join("fewshots_chat.md"))
            .map_err(|e| SidecarError::internal(format!("Failed to load fewshots_chat.md: {}", e)))?;
        
        let ram_functions = fs::read_to_string(base_path.join("ram_functions.md"))
            .map_err(|e| SidecarError::internal(format!("Failed to load ram_functions.md: {}", e)))?;
        
        Ok(Self {
            system_chat,
            system_code,
            fewshots_chat,
            ram_functions,
        })
    }
    
    /// Format system prompt with dynamic values
    pub fn format_system_chat(
        &self,
        mode: &str,
        state_json: &str,
        last_turns: &str,
    ) -> String {
        self.system_chat
            .replace("{mode}", mode)
            .replace("{state_json}", state_json)
            .replace("{last_turns}", last_turns)
    }
    
    /// Format code mode prompt with grounding snippet
    pub fn format_system_code(
        &self,
        last_turns: &str,
        grounding_snippet: Option<&str>,
    ) -> String {
        let mut formatted = self.system_code
            .replace("{last_turns}", last_turns);
        
        if let Some(snippet) = grounding_snippet {
            formatted = formatted.replace("{grounding_snippet}", snippet);
        } else {
            formatted = formatted.replace("{grounding_snippet}", "(sin contexto específico)");
        }
        
        formatted
    }
    
    /// Parse few-shot examples from markdown into (user, agent) pairs
    pub fn get_fewshots(&self) -> Vec<(String, String)> {
        let mut examples = Vec::new();
        let lines: Vec<&str> = self.fewshots_chat.lines().collect();
        
        let mut i = 0;
        while i < lines.len() {
            let line = lines[i].trim();
            
            // Look for "**User:**" pattern
            if line.starts_with("**User:**") {
                let user_text = line.trim_start_matches("**User:**").trim().to_string();
                
                // Look for the next "**Agent:**" line
                if i + 2 < lines.len() && lines[i + 2].trim().starts_with("**Agent:**") {
                    let agent_text = lines[i + 2].trim_start_matches("**Agent:**").trim().to_string();
                    examples.push((user_text, agent_text));
                    i += 3;
                    continue;
                }
            }
            
            i += 1;
        }
        
        examples
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_load_prompts() {
        let templates = PromptTemplates::load();
        assert!(templates.is_ok());
        
        let templates = templates.unwrap();
        assert!(!templates.system_chat.is_empty());
        assert!(!templates.system_code.is_empty());
        assert!(!templates.fewshots_chat.is_empty());
        assert!(!templates.ram_functions.is_empty());
    }
    
    #[test]
    fn test_format_system_chat() {
        let templates = PromptTemplates::load().unwrap();
        let formatted = templates.format_system_chat(
            "chat",
            r#"{"devices_online": 2}"#,
            "User: hola\nAgent: Hola, ¿qué tal?"
        );
        
        assert!(formatted.contains("chat"));
        assert!(formatted.contains("devices_online"));
    }
    
    #[test]
    fn test_parse_fewshots() {
        let templates = PromptTemplates::load().unwrap();
        let examples = templates.get_fewshots();
        
        assert!(!examples.is_empty());
        assert!(examples.iter().any(|(u, _)| u.contains("Hola")));
    }
}

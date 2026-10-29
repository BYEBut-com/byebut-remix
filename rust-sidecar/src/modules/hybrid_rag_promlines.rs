//! Hybrid RAG Prompt Lines Module
//! Placeholder for prompt line management in hybrid RAG systems

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PromptLine {
    pub id: String,
    pub content: String,
    pub category: String,
}

impl PromptLine {
    pub fn new(id: String, content: String, category: String) -> Self {
        Self {
            id,
            content,
            category,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PromptLineManager {
    lines: Vec<PromptLine>,
}

impl PromptLineManager {
    pub fn new() -> Self {
        Self {
            lines: Vec::new(),
        }
    }

    pub fn add_line(&mut self, line: PromptLine) {
        self.lines.push(line);
    }

    pub fn get_lines(&self) -> &[PromptLine] {
        &self.lines
    }
}

impl Default for PromptLineManager {
    fn default() -> Self {
        Self::new()
    }
}

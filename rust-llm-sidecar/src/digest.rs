//! Spec Digestion: chunking inteligente de specs grandes (>2KB) por secciones markdown.
//!
//! Algoritmo:
//! 1. Detectar headers markdown (##, ###, ####)
//! 2. Agrupar por sección coherente
//! 3. Si sección >max_chunk_bytes: subdividir por párrafos
//! 4. Generar metadata: section="1. Requirements", instruction="implement requirements section"

use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct DigestRequest {
    pub spec: String,
    #[serde(default = "default_max_chunk_bytes")]
    pub max_chunk_bytes: usize,
}

fn default_max_chunk_bytes() -> usize {
    2048
}

#[derive(Debug, Serialize)]
pub struct DigestResponse {
    pub chunks: Vec<SpecChunk>,
    pub total_chunks: usize,
    pub total_bytes: usize,
}

#[derive(Debug, Serialize, Clone)]
pub struct SpecChunk {
    pub index: usize,
    pub section: String,
    pub content: String,
    pub instruction: String,
    pub bytes: usize,
}

/// Detecta nivel de header markdown (##, ###, etc.)
fn header_level(line: &str) -> Option<usize> {
    let trimmed = line.trim_start();
    if !trimmed.starts_with('#') {
        return None;
    }
    let count = trimmed.chars().take_while(|c| *c == '#').count();
    if count > 0 && trimmed.chars().nth(count).map(|c| c.is_whitespace()).unwrap_or(false) {
        Some(count)
    } else {
        None
    }
}

/// Extrae el texto del header sin los símbolos #
fn extract_header_text(line: &str) -> String {
    let trimmed = line.trim_start();
    let count = trimmed.chars().take_while(|c| *c == '#').count();
    trimmed[count..].trim().to_string()
}

/// Divide el spec en secciones por headers markdown
fn split_by_sections(spec: &str) -> Vec<(String, String)> {
    let mut sections = Vec::new();
    let mut current_header = String::from("Introduction");
    let mut current_content = String::new();
    
    for line in spec.lines() {
        if let Some(_level) = header_level(line) {
            // Guardar sección anterior si tiene contenido
            if !current_content.trim().is_empty() {
                sections.push((current_header.clone(), current_content.trim().to_string()));
            }
            
            // Iniciar nueva sección
            current_header = extract_header_text(line);
            current_content = String::new();
            current_content.push_str(line);
            current_content.push('\n');
        } else {
            current_content.push_str(line);
            current_content.push('\n');
        }
    }
    
    // Guardar última sección
    if !current_content.trim().is_empty() {
        sections.push((current_header, current_content.trim().to_string()));
    }
    
    sections
}

/// Subdivide una sección grande por párrafos
fn split_by_paragraphs(section_name: &str, content: &str, max_bytes: usize) -> Vec<(String, String)> {
    let mut chunks = Vec::new();
    let paragraphs: Vec<&str> = content.split("\n\n").collect();
    
    let mut current_chunk = String::new();
    let mut chunk_index = 1;
    
    for paragraph in paragraphs {
        let para_with_newlines = format!("{}\n\n", paragraph);
        
        // Si agregar este párrafo excede el límite y ya tenemos contenido, guardar chunk
        if !current_chunk.is_empty() && 
           (current_chunk.len() + para_with_newlines.len()) > max_bytes {
            let chunk_name = if chunk_index == 1 {
                section_name.to_string()
            } else {
                format!("{} (part {})", section_name, chunk_index)
            };
            chunks.push((chunk_name, current_chunk.trim().to_string()));
            current_chunk = String::new();
            chunk_index += 1;
        }
        
        current_chunk.push_str(&para_with_newlines);
    }
    
    // Guardar último chunk
    if !current_chunk.is_empty() {
        let chunk_name = if chunk_index == 1 {
            section_name.to_string()
        } else {
            format!("{} (part {})", section_name, chunk_index)
        };
        chunks.push((chunk_name, current_chunk.trim().to_string()));
    }
    
    chunks
}

/// Genera instrucción contextual para un chunk
fn generate_instruction(section: &str, index: usize, total: usize) -> String {
    let base_instruction = format!("Implement the '{}' section", section);
    
    if total == 1 {
        base_instruction
    } else {
        format!("{} (chunk {}/{})", base_instruction, index + 1, total)
    }
}

/// Procesa el spec completo y genera chunks
pub fn digest_spec(spec: &str, max_chunk_bytes: usize) -> DigestResponse {
    let sections = split_by_sections(spec);
    let mut all_chunks = Vec::new();
    
    tracing::debug!("digest_spec: found {} sections", sections.len());
    
    for (section_name, section_content) in sections {
        let section_bytes = section_content.as_bytes().len();
        
        tracing::debug!(
            "Processing section '{}': {} bytes (max: {})",
            section_name,
            section_bytes,
            max_chunk_bytes
        );
        
        if section_bytes <= max_chunk_bytes {
            // Sección cabe en un chunk
            all_chunks.push((section_name, section_content));
        } else {
            // Subdividir por párrafos
            tracing::debug!("Section '{}' exceeds max_chunk_bytes, subdividing...", section_name);
            let sub_chunks = split_by_paragraphs(&section_name, &section_content, max_chunk_bytes);
            tracing::debug!("Subdivided into {} sub-chunks", sub_chunks.len());
            all_chunks.extend(sub_chunks);
        }
    }
    
    let total_chunks = all_chunks.len();
    let total_bytes: usize = all_chunks.iter().map(|(_, c)| c.as_bytes().len()).sum();
    
    let chunks: Vec<SpecChunk> = all_chunks
        .into_iter()
        .enumerate()
        .map(|(idx, (section, content))| {
            let bytes = content.as_bytes().len();
            SpecChunk {
                index: idx,
                section: section.clone(),
                content,
                instruction: generate_instruction(&section, idx, total_chunks),
                bytes,
            }
        })
        .collect();
    
    DigestResponse {
        chunks,
        total_chunks,
        total_bytes,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_header_detection() {
        assert_eq!(header_level("## Section 1"), Some(2));
        assert_eq!(header_level("### Subsection"), Some(3));
        assert_eq!(header_level("#### Details"), Some(4));
        assert_eq!(header_level("Not a header"), None);
        assert_eq!(header_level("##NoSpace"), None);
    }
    
    #[test]
    fn test_extract_header_text() {
        assert_eq!(extract_header_text("## Section 1"), "Section 1");
        assert_eq!(extract_header_text("### Subsection 2.1"), "Subsection 2.1");
    }
    
    #[test]
    fn test_small_spec() {
        let spec = r#"## Introduction
This is a small spec.

## Requirements
- Requirement 1
- Requirement 2"#;
        
        let result = digest_spec(spec, 2048);
        assert_eq!(result.total_chunks, 2);
        assert!(result.chunks[0].section.contains("Introduction"));
        assert!(result.chunks[1].section.contains("Requirements"));
    }
    
    #[test]
    fn test_large_section_splitting() {
        // Simular una sección grande que necesita subdivisión
        let large_content = "x".repeat(3000);
        let spec = format!("## Large Section\n\n{}\n\n{}", large_content, large_content);
        
        let result = digest_spec(&spec, 2048);
        // Debería generar múltiples chunks
        assert!(result.total_chunks > 1);
        // Cada chunk no debe exceder el límite (con margen para metadata)
        for chunk in &result.chunks {
            assert!(chunk.bytes <= 2048 + 500); // margen para headers/newlines
        }
    }
}

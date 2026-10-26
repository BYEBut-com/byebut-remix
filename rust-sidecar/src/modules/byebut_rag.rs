//! ByeBut RAG - Retrieval-Augmented Generation
//!
//! Sistema RAG para conocimiento del código ByeBut
//! Usa el dataset generado por code_trainer
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;

/// Entrada del dataset (formato Alpaca)
#[derive(Debug, Clone, Serialize, Deserialize)]
struct DatasetEntry {
    instruction: String,
    input: String,
    output: String,
}

/// Entrada del dataset (formato ChatML)
#[derive(Debug, Clone, Serialize, Deserialize)]
struct ChatMLEntry {
    messages: Vec<ChatMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ChatMessage {
    role: String,
    content: String,
}

/// Documento RAG con embedding
#[derive(Debug, Clone)]
pub struct RagDocument {
    id: String,
    content: String,
    embedding: Vec<f32>,
    metadata: HashMap<String, String>,
}

impl RagDocument {
    pub fn get_content(&self) -> &str {
        &self.content
    }
}

/// Sistema RAG
pub struct ByeButRag {
    documents: Vec<RagDocument>,
    index: HashMap<String, usize>, // id -> index in documents
}

impl ByeButRag {
    /// Crear nuevo sistema RAG
    pub fn new() -> Self {
        Self {
            documents: Vec::new(),
            index: HashMap::new(),
        }
    }

    /// Cargar dataset desde archivo JSONL (formato Alpaca)
    pub fn load_dataset(&mut self, path: &str) -> Result<usize, String> {
        println!("📂 Cargando dataset (Alpaca) desde: {}", path);

        let content =
            fs::read_to_string(path).map_err(|e| format!("Error leyendo archivo: {}", e))?;

        let mut count = 0;

        for line in content.lines() {
            if line.is_empty() {
                continue;
            }

            match serde_json::from_str::<DatasetEntry>(line) {
                Ok(entry) => {
                    // Crear documento RAG
                    let doc_id = format!("doc_{}", count);
                    let full_content = format!(
                        "Instruction: {}\n\nCode:\n{}\n\nExplanation:\n{}",
                        entry.instruction, entry.input, entry.output
                    );

                    // Generar embedding simple (MVP: character frequencies)
                    let embedding = self.generate_simple_embedding(&full_content);

                    let mut metadata = HashMap::new();
                    metadata.insert("instruction".to_string(), entry.instruction);
                    metadata.insert("file".to_string(), "unknown".to_string());

                    let doc = RagDocument {
                        id: doc_id.clone(),
                        content: full_content,
                        embedding,
                        metadata,
                    };

                    self.documents.push(doc);
                    self.index.insert(doc_id, count);
                    count += 1;
                }
                Err(e) => {
                    println!("   ⚠️ Error parseando línea: {}", e);
                }
            }
        }

        println!("✅ Dataset cargado: {} documentos", count);
        Ok(count)
    }

    /// Cargar dataset desde archivo JSONL (formato ChatML)
    pub fn load_chatml_dataset(&mut self, path: &str) -> Result<usize, String> {
        println!("📂 Cargando dataset (ChatML) desde: {}", path);

        let content =
            fs::read_to_string(path).map_err(|e| format!("Error leyendo archivo: {}", e))?;

        let mut count = 0;

        for line in content.lines() {
            if line.is_empty() {
                continue;
            }

            match serde_json::from_str::<ChatMLEntry>(line) {
                Ok(entry) => {
                    // Crear documento RAG desde ChatML
                    let doc_id = format!("doc_{}", count);
                    let full_content = entry
                        .messages
                        .iter()
                        .map(|msg| format!("{}: {}", msg.role, msg.content))
                        .collect::<Vec<_>>()
                        .join("\n");

                    // Generar embedding simple
                    let embedding = self.generate_simple_embedding(&full_content);

                    let mut metadata = HashMap::new();
                    if let Some(first_msg) = entry.messages.first() {
                        metadata.insert("role".to_string(), first_msg.role.clone());
                    }

                    let doc = RagDocument {
                        id: doc_id.clone(),
                        content: full_content,
                        embedding,
                        metadata,
                    };

                    self.documents.push(doc);
                    self.index.insert(doc_id, count);
                    count += 1;
                }
                Err(e) => {
                    println!("   ⚠️ Error parseando línea: {}", e);
                }
            }
        }

        println!("✅ Dataset ChatML cargado: {} documentos", count);
        Ok(count)
    }

    /// Cargar dataset automáticamente (detecta formato)
    pub fn load_dataset_auto(&mut self, path: &str) -> Result<usize, String> {
        let content =
            fs::read_to_string(path).map_err(|e| format!("Error leyendo archivo: {}", e))?;

        // Detectar formato por primera línea
        let first_line = content.lines().next().unwrap_or("");

        if first_line.contains("\"messages\"") {
            self.load_chatml_dataset(path)
        } else if first_line.contains("\"instruction\"") {
            self.load_dataset(path)
        } else {
            Err("Formato de dataset no reconocido".to_string())
        }
    }

    /// Generar embedding simple (MVP: character frequencies)
    /// En producción, usar modelo de embeddings real
    fn generate_simple_embedding(&self, text: &str) -> Vec<f32> {
        // MVP: Usar frecuencia de caracteres como embedding
        // 256-dim vector (ASCII)
        let mut embedding = vec![0.0f32; 256];

        for byte in text.bytes() {
            let idx = (byte as usize) % 256;
            embedding[idx] += 1.0;
        }

        // Normalizar
        let sum: f32 = embedding.iter().sum();
        if sum > 0.0 {
            for val in embedding.iter_mut() {
                *val /= sum;
            }
        }

        embedding
    }

    /// Buscar documentos relevantes (similarity search)
    pub fn search(&self, query: &str, top_k: usize) -> Vec<&RagDocument> {
        let query_embedding = self.generate_simple_embedding(query);

        let mut similarities: Vec<(usize, f32)> = self
            .documents
            .iter()
            .enumerate()
            .map(|(idx, doc)| {
                let similarity = self.cosine_similarity(&query_embedding, &doc.embedding);
                (idx, similarity)
            })
            .collect();

        // Ordenar por similarity descendente
        similarities.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

        // Retornar top_k documentos
        similarities
            .into_iter()
            .take(top_k)
            .filter_map(|(idx, sim)| {
                if sim > 0.0 {
                    Some(&self.documents[idx])
                } else {
                    None
                }
            })
            .collect()
    }

    /// Calcular cosine similarity entre dos embeddings
    fn cosine_similarity(&self, a: &[f32], b: &[f32]) -> f32 {
        if a.len() != b.len() {
            return 0.0;
        }

        let dot_product: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
        let norm_a: f32 = a.iter().map(|x| x * x).sum::<f32>().sqrt();
        let norm_b: f32 = b.iter().map(|x| x * x).sum::<f32>().sqrt();

        if norm_a == 0.0 || norm_b == 0.0 {
            return 0.0;
        }

        dot_product / (norm_a * norm_b)
    }

    /// Generar respuesta con RAG
    pub async fn generate_with_rag(
        &self,
        query: &str,
        ollama_client: &crate::modules::ollama_client::OllamaClient,
    ) -> Result<String, String> {
        println!("🔍 Buscando documentos relevantes para: {}", query);

        // Buscar top 3 documentos
        let relevant_docs = self.search(query, 3);

        println!(
            "   Encontrados {} documentos relevantes",
            relevant_docs.len()
        );

        // Construir contexto
        let context = if relevant_docs.is_empty() {
            "No se encontró contexto relevante.".to_string()
        } else {
            relevant_docs
                .iter()
                .map(|doc| doc.content.clone())
                .collect::<Vec<_>>()
                .join("\n\n---\n\n")
        };

        // Construir prompt con contexto
        let prompt = format!(
            "Contexto relevante del código ByeBut:\n{}\n\nPregunta: {}\n\nResponde basándote en el contexto.",
            context, query
        );

        // Generar respuesta con Ollama
        println!("🤖 Generando respuesta con contexto...");
        ollama_client.generate(&prompt).await
    }

    /// Obtener estadísticas del índice
    pub fn stats(&self) -> RagStats {
        RagStats {
            total_documents: self.documents.len(),
            embedding_dim: 256, // MVP: 256-dim embeddings
        }
    }
}

/// Estadísticas del sistema RAG
#[derive(Debug, Clone)]
pub struct RagStats {
    pub total_documents: usize,
    pub embedding_dim: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rag_creation() {
        let rag = ByeButRag::new();
        assert_eq!(rag.documents.len(), 0);
    }

    #[test]
    fn test_simple_embedding() {
        let rag = ByeButRag::new();
        let emb1 = rag.generate_simple_embedding("hello");
        let emb2 = rag.generate_simple_embedding("hello");
        let sim = rag.cosine_similarity(&emb1, &emb2);
        assert!(sim > 0.9); // Mismo texto debe tener alta similitud
    }
}

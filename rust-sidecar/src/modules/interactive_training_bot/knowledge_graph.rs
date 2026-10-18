//! Knowledge Graph - Grafo de conocimiento entrenado

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

/// Nodo de conocimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeNode {
    pub id: String,
    pub concept: String,
    pub code_pattern: String,
    pub explanation: String,
    pub related_concepts: Vec<String>,
    pub confidence: f64,
    pub usage_count: usize,
    pub last_used: chrono::DateTime<chrono::Utc>,
}

/// Grafo de conocimiento
pub struct KnowledgeGraph {
    pub nodes: HashMap<String, KnowledgeNode>,
    edges: HashMap<String, Vec<String>>, // concept -> related concepts
    base_path: PathBuf,
}

impl KnowledgeGraph {
    pub fn new(base_path: &str) -> Self {
        let base_path = PathBuf::from(base_path);

        // Crear directorio si no existe
        fs::create_dir_all(&base_path).ok();

        let mut graph = Self {
            nodes: HashMap::new(),
            edges: HashMap::new(),
            base_path,
        };

        // Cargar conocimiento existente
        graph.load_from_disk().ok();

        graph
    }

    /// Agregar un nodo de conocimiento
    pub fn add_node(&mut self, node: KnowledgeNode) {
        let id = node.id.clone();

        // Agregar relaciones
        for related in &node.related_concepts {
            self.edges
                .entry(related.clone())
                .or_insert_with(Vec::new)
                .push(id.clone());
        }

        self.nodes.insert(id, node);
    }

    /// Obtener un nodo por concepto
    pub fn get_node(&self, concept: &str) -> Option<&KnowledgeNode> {
        self.nodes.values().find(|n| n.concept == concept)
    }

    /// Buscar conceptos relacionados
    pub fn find_related(&self, concept: &str) -> Vec<&KnowledgeNode> {
        let related_ids = self.edges.get(concept).cloned().unwrap_or_default();

        related_ids
            .iter()
            .filter_map(|id| self.nodes.get(id))
            .collect()
    }

    /// Generar código basado en knowledge graph
    pub async fn generate_code(&self, prompt: &str) -> Result<String, String> {
        // Extraer conceptos del prompt
        let concepts = self.extract_concepts(prompt);

        if concepts.is_empty() {
            return Err("No matching concepts found in knowledge graph".to_string());
        }

        // Buscar nodos relevantes
        let mut relevant_nodes: Vec<&KnowledgeNode> =
            concepts.iter().filter_map(|c| self.get_node(c)).collect();

        // Agregar conceptos relacionados
        for concept in &concepts {
            let related = self.find_related(concept);
            relevant_nodes.extend(related);
        }

        // Ordenar por confidence y usage
        relevant_nodes.sort_by(|a, b| {
            b.confidence
                .partial_cmp(&a.confidence)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(b.usage_count.cmp(&a.usage_count))
        });

        // Tomar los top 5 nodos
        let top_nodes = relevant_nodes.into_iter().take(5).collect::<Vec<_>>();

        if top_nodes.is_empty() {
            return Err("No relevant knowledge found".to_string());
        }

        // Generar código fusionando patterns
        let code = self.fuse_code_patterns(&top_nodes, prompt);

        Ok(code)
    }

    /// Extraer conceptos del prompt
    fn extract_concepts(&self, prompt: &str) -> Vec<String> {
        let prompt_lower = prompt.to_lowercase();

        self.nodes
            .values()
            .filter(|node| {
                prompt_lower.contains(&node.concept.to_lowercase())
                    || node.explanation.to_lowercase().contains(&prompt_lower)
            })
            .map(|node| node.concept.clone())
            .collect()
    }

    /// Fusionar patrones de código
    fn fuse_code_patterns(&self, nodes: &[&KnowledgeNode], prompt: &str) -> String {
        let mut code = String::new();

        // Header generado
        code.push_str("// Generated from trained knowledge\n");
        code.push_str(&format!("// Prompt: {}\n\n", prompt));

        // Fusionar patrones
        for node in nodes {
            code.push_str(&format!("// Concept: {}\n", node.concept));
            code.push_str(&node.code_pattern);
            code.push_str("\n\n");
        }

        code
    }

    /// Contar conceptos
    pub fn concept_count(&self) -> usize {
        self.nodes.len()
    }

    /// Contar patrones de código
    pub fn pattern_count(&self) -> usize {
        self.nodes
            .values()
            .filter(|n| !n.code_pattern.is_empty())
            .count()
    }

    /// Calcular cobertura de dominio
    pub fn coverage(&self, domain: &str) -> f64 {
        let domain_nodes = self
            .nodes
            .values()
            .filter(|n| {
                n.explanation
                    .to_lowercase()
                    .contains(&domain.to_lowercase())
            })
            .count();

        if self.nodes.is_empty() {
            0.0
        } else {
            (domain_nodes as f64) / (self.nodes.len() as f64)
        }
    }

    /// Actualizar confianza de un nodo
    pub fn update_node_confidence(&mut self, node_id: &str, new_confidence: f64) {
        if let Some(node) = self.nodes.get_mut(node_id) {
            node.confidence = new_confidence;
            node.last_used = chrono::Utc::now();
        }
    }

    /// Incrementar usage count de un nodo
    pub fn increment_node_usage(&mut self, node_id: &str) {
        if let Some(node) = self.nodes.get_mut(node_id) {
            node.usage_count += 1;
            node.last_used = chrono::Utc::now();
        }
    }

    /// Guardar a disco
    #[allow(dead_code)]
    fn save_to_disk(&self) -> Result<(), String> {
        let file_path = self.base_path.join("knowledge_graph.json");
        let data = serde_json::to_string_pretty(&self.nodes)
            .map_err(|e| format!("Failed to serialize: {}", e))?;

        fs::write(file_path, data).map_err(|e| format!("Failed to write: {}", e))?;

        Ok(())
    }

    /// Cargar desde disco
    fn load_from_disk(&mut self) -> Result<(), String> {
        let file_path = self.base_path.join("knowledge_graph.json");

        if !file_path.exists() {
            return Ok(());
        }

        let data = fs::read_to_string(file_path).map_err(|e| format!("Failed to read: {}", e))?;

        let nodes: HashMap<String, KnowledgeNode> =
            serde_json::from_str(&data).map_err(|e| format!("Failed to deserialize: {}", e))?;

        self.nodes = nodes;

        // Reconstruir edges
        self.edges.clear();
        for node in self.nodes.values() {
            for related in &node.related_concepts {
                self.edges
                    .entry(related.clone())
                    .or_insert_with(Vec::new)
                    .push(node.id.clone());
            }
        }

        Ok(())
    }
}

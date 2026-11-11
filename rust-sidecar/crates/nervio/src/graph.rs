//! Grafo de tareas del sistema nervioso
//!
//! Representa la red neuronal de tareas pendientes y sus conexiones.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Estado de una neurona/tarea en el sistema nervioso
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum NodeStatus {
    /// Tarea abierta/pending
    Open,
    /// Tarea en progreso
    InProgress,
    /// Tarea completada
    Closed,
    /// Tarea bloqueada
    Blocked,
}

impl NodeStatus {
    pub fn as_str(&self) -> &str {
        match self {
            NodeStatus::Open => "open",
            NodeStatus::InProgress => "in_progress",
            NodeStatus::Closed => "closed",
            NodeStatus::Blocked => "blocked",
        }
    }
}

/// Nodo individual en el grafo neuronal (representa una tarea)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Node {
    pub id: String,
    pub title: String,
    pub status: String,
    pub owner: String,
    pub created_at: String,
    pub updated_at: String,
    pub connections: Vec<String>, // IDs de nodos conectados
}

/// Grafo del sistema nervioso (red neuronal de tareas)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Graph {
    pub nodes: Vec<Node>,
    pub connections: HashMap<String, Vec<String>>, // Mapeo nodo -> vecinos
}

impl Graph {
    pub fn new() -> Self {
        Self {
            nodes: vec![],
            connections: HashMap::new(),
        }
    }

    /// Agregar un nodo al grafo
    pub fn add_node(&mut self, node: Node) {
        self.nodes.push(node.clone());
        self.connections.insert(node.id, vec![]);
    }

    /// Conectar dos nodos en el grafo
    pub fn connect(&mut self, from: String, to: String) {
        self.connections
            .entry(from.clone())
            .or_default()
            .push(to.clone());
        self.connections.entry(to).or_default().push(from);
    }

    /// Obtener nodos por estado
    pub fn nodes_by_status(&self, status: &str) -> Vec<&Node> {
        self.nodes.iter().filter(|n| n.status == status).collect()
    }
}

impl Default for Graph {
    fn default() -> Self {
        Self::new()
    }
}

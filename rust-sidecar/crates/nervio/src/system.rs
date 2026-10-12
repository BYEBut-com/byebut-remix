//! Sistema Nervioso Central - Cerebro de Nervio
//!
//! Coordina eventos, tareas y configuración del sistema biológico

use crate::{Event, Graph, NervioDir, NervioDirError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Write};

/// Configuración del sistema nervioso
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NervioConfig {
    pub cells: HashMap<String, CellConfig>,
    pub enabled: bool,
    pub log_rotation_threshold: usize,
}

/// Configuración de una célula/agente individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CellConfig {
    pub name: String,
    pub role: String,
    pub enabled: bool,
    pub sensitivity: f64, // 0.0 - 1.0, nivel de sensibilidad a estímulos
}

impl Default for NervioConfig {
    fn default() -> Self {
        Self {
            cells: HashMap::new(),
            enabled: true,
            log_rotation_threshold: 1000,
        }
    }
}

/// Sistema Nervioso Central - Cerebro
#[derive(Debug, Clone)]
pub struct System {
    pub dir: NervioDir,
    pub events: Vec<Event>,
    pub graph: Graph,
    pub config: NervioConfig,
}

impl System {
    /// Abrir sistema existente o crear uno nuevo
    pub fn open(dir: NervioDir) -> Result<Self, NervioDirError> {
        // Cargar configuración
        let config = Self::load_config(&dir)?;

        // Cargar grafo
        let graph = Self::load_graph(&dir)?;

        // Cargar eventos
        let events = Self::load_events(&dir)?;

        Ok(Self {
            dir,
            events,
            graph,
            config,
        })
    }

    /// Agregar un evento al sistema
    pub fn append_event(&mut self, event: Event) -> Result<(), NervioDirError> {
        self.events.push(event.clone());
        self.save_event(&event)?;
        Ok(())
    }

    /// Enviar pulso al sistema (procesar eventos pendientes)
    pub fn pulse(&mut self) -> Result<(), NervioDirError> {
        // Procesar eventos y actualizar grafo
        let events_to_process = self.events.clone();
        for event in &events_to_process {
            self.process_event(event)?;
        }
        self.save_graph()?;
        Ok(())
    }

    /// Procesar un evento individual
    fn process_event(&mut self, event: &Event) -> Result<(), NervioDirError> {
        match event.kind.as_str() {
            "boot" => {
                // Evento de boot: inicializar sistema
                let node = crate::graph::Node {
                    id: event.id.clone(),
                    title: format!("Boot: {}", event.from),
                    status: "closed".to_string(),
                    owner: event.from.clone(),
                    created_at: event.ts.clone(),
                    updated_at: event.ts.clone(),
                    connections: event.paths.clone(),
                };
                self.graph.add_node(node);
            }
            "implement" => {
                // Evento de implementación: crear tarea
                let node = crate::graph::Node {
                    id: event.id.clone(),
                    title: format!("Implement: {}", event.from),
                    status: "open".to_string(),
                    owner: event.from.clone(),
                    created_at: event.ts.clone(),
                    updated_at: event.ts.clone(),
                    connections: event.paths.clone(),
                };
                self.graph.add_node(node);
            }
            _ => {
                // Otros eventos: registro general
            }
        }
        Ok(())
    }

    /// Cargar configuración desde archivo
    fn load_config(dir: &NervioDir) -> Result<NervioConfig, NervioDirError> {
        let config_path = dir.config_path();
        if config_path.exists() {
            let file = File::open(config_path)?;
            let config: NervioConfig = serde_json::from_reader(file)?;
            Ok(config)
        } else {
            Ok(NervioConfig::default())
        }
    }

    /// Guardar configuración a archivo
    #[allow(dead_code)]
    fn save_config(&self) -> Result<(), NervioDirError> {
        let config_path = self.dir.config_path();
        let file = File::create(config_path)?;
        serde_json::to_writer_pretty(file, &self.config)?;
        Ok(())
    }

    /// Cargar grafo desde archivo
    fn load_graph(dir: &NervioDir) -> Result<Graph, NervioDirError> {
        let graph_path = dir.graph_path();
        if graph_path.exists() {
            let file = File::open(graph_path)?;
            match serde_json::from_reader(file) {
                Ok(graph) => Ok(graph),
                Err(e) => {
                    tracing::warn!(
                        "[Nervio] Error al cargar grafo existente: {}, creando nuevo grafo",
                        e
                    );
                    Ok(Graph::new())
                }
            }
        } else {
            Ok(Graph::new())
        }
    }

    /// Guardar grafo a archivo
    fn save_graph(&self) -> Result<(), NervioDirError> {
        let graph_path = self.dir.graph_path();
        let file = File::create(graph_path)?;
        serde_json::to_writer_pretty(file, &self.graph)?;
        Ok(())
    }

    /// Cargar eventos desde archivo JSONL
    fn load_events(dir: &NervioDir) -> Result<Vec<Event>, NervioDirError> {
        let events_path = dir.events_path();
        if !events_path.exists() {
            return Ok(vec![]);
        }

        let file = File::open(events_path)?;
        let reader = BufReader::new(file);
        let mut events = Vec::new();

        for line in reader.lines() {
            let line = line?;
            if let Ok(event) = serde_json::from_str::<Event>(&line) {
                events.push(event);
            }
        }

        Ok(events)
    }

    /// Guardar un evento individual al archivo JSONL
    fn save_event(&self, event: &Event) -> Result<(), NervioDirError> {
        let events_path = self.dir.events_path();
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(events_path)?;

        let line = serde_json::to_string(event)?;
        writeln!(file, "{}", line)?;
        Ok(())
    }
}

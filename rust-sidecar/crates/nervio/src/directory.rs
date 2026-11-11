//! Directorio del sistema nervioso Nervio
//!
//! Maneja el descubrimiento y acceso al directorio .nervio

use std::path::{Path, PathBuf};
use thiserror::Error;

/// Errores relacionados con el directorio Nervio
#[derive(Debug, Error)]
pub enum NervioDirError {
    #[error("Directorio .nervio no encontrado en {0}")]
    NotFound(String),
    #[error("Error de I/O: {0}")]
    Io(#[from] std::io::Error),
    #[error("Error de serialización: {0}")]
    Serialization(#[from] serde_json::Error),
}

/// Directorio del sistema nervioso Nervio
#[derive(Debug, Clone)]
pub struct NervioDir {
    pub path: PathBuf,
}

impl NervioDir {
    /// Descubrir el directorio .nervio automáticamente
    pub fn discover(base_path: impl AsRef<Path>) -> Result<Self, NervioDirError> {
        let base = base_path.as_ref();
        let nervio_path = base.join(".nervio");

        if !nervio_path.exists() {
            // Crear directorio si no existe
            std::fs::create_dir_all(&nervio_path)?;
        }

        Ok(Self { path: nervio_path })
    }

    /// Crear directorio Nervio en una ruta específica
    pub fn new(path: impl AsRef<Path>) -> Self {
        Self {
            path: path.as_ref().to_path_buf(),
        }
    }

    /// Obtener path al archivo de eventos
    pub fn events_path(&self) -> PathBuf {
        self.path.join("events.jsonl")
    }

    /// Obtener path al archivo de configuración
    pub fn config_path(&self) -> PathBuf {
        self.path.join("config.json")
    }

    /// Obtener path al archivo del grafo
    pub fn graph_path(&self) -> PathBuf {
        self.path.join("graph.json")
    }
}

#[allow(dead_code)]
pub mod paths {
    use super::NervioDir as OriginalNervioDir;

    /// Wrapper para compatibilidad con el código existente
    pub type NervioDir = OriginalNervioDir;
}

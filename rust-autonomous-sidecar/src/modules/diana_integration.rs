//! DIANA Integration Module
//!
//! Este módulo proporciona una capa de integración con DIANA engine
//! desde rust-shared-modules para uso en DebtTrackerAgent y otros agentes.

use rust_shared_modules::diana::{DianaEngine, DianaReport, ScannerConfig};
use std::path::Path;

pub struct DianaIntegration {
    engine: DianaEngine,
}

impl DianaIntegration {
    pub fn new() -> Self {
        Self {
            engine: DianaEngine::default(),
        }
    }

    pub fn with_config(config: ScannerConfig) -> Self {
        Self {
            engine: DianaEngine::new(config),
        }
    }

    pub fn analyze_directory<P: AsRef<Path>>(&self, path: P) -> DianaReport {
        self.engine.analyze_directory(path)
    }

    pub fn analyze_content(&self, file_path: &str, content: &str) -> DianaReport {
        self.engine.analyze_content(file_path, content)
    }
}

impl Default for DianaIntegration {
    fn default() -> Self {
        Self::new()
    }
}

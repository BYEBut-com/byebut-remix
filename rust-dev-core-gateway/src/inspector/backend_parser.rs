// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Backend Route Parser
// STUB Phase-1: extracción de rutas backend (Express server/routes, sidecars Rust, FastAPI) a DiscoveredBackendRoute — hoy devuelve Vec::new() siempre — no listo para producción

use std::path::Path;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredBackendRoute {
    pub service_name: String,
    pub path: String,
    pub http_method: String,
    pub file_path: String,
}

pub struct BackendParser;

impl BackendParser {
    pub fn scan_directory<P: AsRef<Path>>(_dir: P) -> Vec<DiscoveredBackendRoute> {
        // Phase 1 stub: placeholder for route extraction over server/routes and sidecars
        Vec::new()
    }
}

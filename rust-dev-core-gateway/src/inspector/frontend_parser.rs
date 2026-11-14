// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Frontend Route Parser
// STUB Phase-1: scanner AST/regex de rutas frontend (landing-next/src, app router) a DiscoveredFrontendRoute — hoy devuelve Vec::new() siempre — no listo para producción

use std::path::Path;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoveredFrontendRoute {
    pub file_path: String,
    pub api_endpoint: String,
    pub http_method: String,
}

pub struct FrontendParser;

impl FrontendParser {
    pub fn scan_directory<P: AsRef<Path>>(_dir: P) -> Vec<DiscoveredFrontendRoute> {
        // Phase 1 stub: placeholder for AST/regex scanner over landing-next/src
        Vec::new()
    }
}

//! Static Analysis Engine - AST Parsing y Code Fingerprinting
//!
//! Analiza código existente para entender estructura, dependencias y patterns.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// Resultado del análisis estático
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeFingerprint {
    pub language: String,
    pub file_count: usize,
    pub function_count: usize,
    pub struct_count: usize,
    pub trait_count: usize,
    pub impl_count: usize,
    pub dependencies: HashSet<String>,
    pub patterns: Vec<String>,
    pub complexity_score: f64,
}

/// Análisis de dependencias
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyAnalysis {
    pub external_crates: HashSet<String>,
    pub internal_modules: HashSet<String>,
    pub circular_dependencies: Vec<String>,
}

/// Static Analysis Engine
pub struct StaticAnalysisEngine {
    // En producción, usar syn para Rust AST parsing
    // Por ahora, implementación básica con regex
}

impl StaticAnalysisEngine {
    pub fn new() -> Self {
        Self {}
    }

    /// Analizar un proyecto completo
    pub async fn analyze_project(
        &self,
        project_path: &Option<String>,
    ) -> Result<CodeFingerprint, String> {
        // Convertir ruta relativa a absoluta
        let manifest_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let base_path = manifest_dir
            .parent()
            .expect("Could not find workspace root");

        let path = if let Some(p) = project_path {
            base_path.join(p)
        } else {
            base_path.to_path_buf()
        };

        let path_str = path.to_str().unwrap_or(".");
        tracing::info!(
            "[StaticAnalysis] Analyzing project at: {} (absolute)",
            path_str
        );

        // Implementación básica: SOLO analizar archivos blockchain para acelerar
        let blockchain_path = path.join("src/modules/blockchain");
        let blockchain_path_str = blockchain_path.to_str().unwrap_or("src/modules/blockchain");

        let rust_files = if std::path::Path::new(blockchain_path_str).exists() {
            self.find_rust_files(blockchain_path_str)?
        } else {
            // Fallback: si no existe blockchain, usar el path original
            self.find_rust_files(path_str)?
        };

        tracing::info!(
            "[StaticAnalysis] Found {} Rust files to analyze",
            rust_files.len()
        );

        let mut fingerprint = CodeFingerprint {
            language: "rust".to_string(),
            file_count: rust_files.len(),
            function_count: 0,
            struct_count: 0,
            trait_count: 0,
            impl_count: 0,
            dependencies: HashSet::new(),
            patterns: vec![],
            complexity_score: 0.0,
        };

        // Analizar cada archivo (implementación básica)
        for file in &rust_files {
            let content = std::fs::read_to_string(file)
                .map_err(|e| format!("Failed to read file {}: {}", file, e))?;

            let file_analysis = self.analyze_code(&content, "rust").await?;

            fingerprint.function_count += file_analysis.function_count;
            fingerprint.struct_count += file_analysis.struct_count;
            fingerprint.trait_count += file_analysis.trait_count;
            fingerprint.impl_count += file_analysis.impl_count;

            fingerprint.dependencies.extend(file_analysis.dependencies);
            fingerprint.patterns.extend(file_analysis.patterns);
        }

        fingerprint.complexity_score = self.calculate_complexity(&fingerprint);

        Ok(fingerprint)
    }

    /// Analizar código individual
    pub async fn analyze_code(
        &self,
        code: &str,
        language: &str,
    ) -> Result<CodeFingerprint, String> {
        tracing::info!(
            "[StaticAnalysis] Analyzing {} code ({} bytes)",
            language,
            code.len()
        );

        let mut fingerprint = CodeFingerprint {
            language: language.to_string(),
            file_count: 1,
            function_count: 0,
            struct_count: 0,
            trait_count: 0,
            impl_count: 0,
            dependencies: HashSet::new(),
            patterns: vec![],
            complexity_score: 0.0,
        };

        // Análisis básico con regex (para Rust)
        if language == "rust" {
            fingerprint.function_count = code.matches("pub fn ").count();
            fingerprint.struct_count = code.matches("pub struct ").count();
            fingerprint.trait_count = code.matches("pub trait ").count();
            fingerprint.impl_count = code.matches("impl ").count();

            // Extraer dependencies (use statements)
            for line in code.lines() {
                if line.starts_with("use ") {
                    if let Some(dep) = line.split("::").next() {
                        fingerprint
                            .dependencies
                            .insert(dep.trim_start_matches("use ").to_string());
                    }
                }
            }

            // Detectar patterns básicos
            if code.contains("async fn") {
                fingerprint.patterns.push("async_function".to_string());
            }
            if code.contains("pub struct") && code.contains("Clone") {
                fingerprint.patterns.push("cloneable_struct".to_string());
            }
            if code.contains("tokio::spawn") {
                fingerprint.patterns.push("async_spawn".to_string());
            }
            if code.contains("actix_web::") {
                fingerprint.patterns.push("actix_handler".to_string());
            }
        }

        fingerprint.complexity_score = self.calculate_complexity(&fingerprint);

        Ok(fingerprint)
    }

    /// Calcular score de complejidad
    fn calculate_complexity(&self, fingerprint: &CodeFingerprint) -> f64 {
        let function_complexity = fingerprint.function_count as f64 * 0.1;
        let struct_complexity = fingerprint.struct_count as f64 * 0.2;
        let trait_complexity = fingerprint.trait_count as f64 * 0.3;
        let impl_complexity = fingerprint.impl_count as f64 * 0.15;
        let dep_complexity = fingerprint.dependencies.len() as f64 * 0.05;

        function_complexity
            + struct_complexity
            + trait_complexity
            + impl_complexity
            + dep_complexity
    }

    /// Encontrar archivos Rust en un directorio
    fn find_rust_files(&self, path: &str) -> Result<Vec<String>, String> {
        let mut rust_files = vec![];

        let entries = std::fs::read_dir(path)
            .map_err(|e| format!("Failed to read directory {}: {}", path, e))?;

        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
            let path = entry.path();

            if path.is_dir() {
                // Recursivamente buscar en subdirectorios
                if let Ok(sub_files) = self.find_rust_files(path.to_str().unwrap_or("")) {
                    rust_files.extend(sub_files);
                }
            } else if path.extension().map_or(false, |ext| ext == "rs") {
                rust_files.push(path.to_string_lossy().to_string());
            }
        }

        Ok(rust_files)
    }
}

//! AI Innovation Predictor (Rust + Ollama + RAG canónico)
//!
//! Binario que usa Ollama `byebut-mistral` + `CanonicalDataset` (el mismo
//! corpus que los subagentes del rust-autonomous-sidecar) para generar
//! predicciones específicas del proyecto.

use rust_shared_modules::llm::canonical_rag::CanonicalDataset;
use rust_shared_modules::llm::ollama::{OllamaClient, OllamaConfig};
use std::path::PathBuf;
use std::time::Duration;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("[AI] Architecture Innovation Predictor iniciado");
    println!("Modelo: byebut-mistral:latest (RAG canónico + SYSTEM prompt de dominio)");
    println!("[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Repo root = ai_predictor/.. (workspace root, donde vive .agents/)
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");

    // Cargar dataset canónico + docs del repo (mismo corpus que los agentes)
    println!("[RAG] Cargando CanonicalDataset desde .agents/training/canonical + docs...");
    let dataset = CanonicalDataset::load_repo(&root)
        .map_err(|e| format!("CanonicalDataset no disponible: {e}"))?;
    println!("[OK] {} ejemplos indexados", dataset.len());

    // Cliente Ollama domain-adapted
    let mut config = OllamaConfig::default();
    config.model = "byebut-mistral:latest".to_string();
    config.timeout = Duration::from_secs(300);
    let client = OllamaClient::new(config);

    // Generar predicciones con RAG: los k ejemplos más relevantes se
    // inyectan como few-shot + BYEBUT_SYSTEM_PROMPT.
    println!("[AI] Generando predicciones con Ollama + RAG canónico...");
    let query = "Generá 1 predicción ESPECÍFICA para integrar Unified Prediction Engine con Meta-Orchestrator. Respondé SOLO en JSON: {\"title\":\"Nombre\",\"description\":\"Que hace\",\"priority\":80,\"steps\":[\"rust-sidecar/src/archivo.rs:linea\"]}";

    match client.generate_with_rag(&dataset, query, 5, 1024).await {
        Ok(response) => {
            println!("[OK] Predicciones generadas:");
            println!("\n{}", response);
            println!("\n[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
        }
        Err(e) => {
            eprintln!("[ERROR] Generando predicciones: {}", e);
            eprintln!("[HINT] ¿Ollama corriendo? ollama serve && ollama list (debe existir byebut-mistral:latest)");
        }
    }

    Ok(())
}

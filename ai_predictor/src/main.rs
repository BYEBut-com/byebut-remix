//! AI Innovation Predictor (Rust + Ollama + RAG)
//!
//! Binario que usa Ollama + RAG (AGENTS.md) para generar predicciones específicas del proyecto

use std::time::Duration;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("[AI] Architecture Innovation Predictor iniciado");
    println!("Modelo: byebut-mistral:latest (RAG + AGENTS.md)");
    println!("[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Verificar Ollama
    println!("[CHECK] Verificando Ollama...");
    if !check_ollama().await {
        eprintln!("[ERROR] Ollama no esta corriendo. Ejecuta: ollama serve");
        return Ok(());
    }
    println!("[OK] Ollama corriendo");

    // Leer AGENTS.md completo para RAG
    println!("[READ] Leyendo AGENTS.md para RAG...");
    let agents_md = std::fs::read_to_string("C:\\Users\\byebu\\Desktop\\ByeBut Remix\\AGENTS.md")
        .unwrap_or_else(|_| String::new());
    println!("[OK] AGENTS.md cargado ({} caracteres)", agents_md.len());

    // Usar RAG: extraer chunks relevantes de AGENTS.md según query
    println!("[RAG] Extrayendo conocimiento relevante de AGENTS.md...");
    let relevant_chunks = extract_relevant_chunks(&agents_md, "predictores orquestadores");
    println!("[OK] {} chunks relevantes extraídos", relevant_chunks.len());

    // Generar predicciones con Ollama usando solo chunks relevantes
    println!("[AI] Generando predicciones con Ollama + RAG...");
    let prompt = format!(
        r#"Contexto: {}

Genera 1 predicción ESPECÍFICA para integrar Unified Prediction Engine con Meta-Orchestrator.

Responde SOLO en JSON:
{{"title":"Nombre","description":"Que hace","priority":80,"steps":["rust-sidecar/src/archivo.rs:linea"]}}"#,
        relevant_chunks[0] // Solo usar el primer chunk para velocidad
    );

    match generate_with_ollama(&prompt).await {
        Ok(response) => {
            println!("[OK] Predicciones generadas:");
            println!("\n{}", response);
            println!("\n[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
        }
        Err(e) => {
            eprintln!("[ERROR] Generando predicciones: {}", e);
        }
    }

    Ok(())
}

async fn check_ollama() -> bool {
    match reqwest::get("http://localhost:11434/api/tags").await {
        Ok(response) => response.status().is_success(),
        Err(_) => false,
    }
}

async fn generate_with_ollama(prompt: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| format!("Error creando cliente HTTP: {}", e))?;

    let response = client
        .post("http://localhost:11434/api/generate")
        .json(&serde_json::json!({
            "model": "byebut-mistral:latest",
            "prompt": prompt,
            "stream": false,
            "options": {
                "temperature": 0.7,
                "top_p": 0.9,
                "num_predict": 1024
            }
        }))
        .send()
        .await
        .map_err(|e| format!("Error enviando request: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Error de Ollama: {}", response.status()));
    }

    let result: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Error parseando respuesta: {}", e))?;

    result
        .get("response")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .ok_or_else(|| "Respuesta invalida".to_string())
}

fn get_project_context() -> String {
    let mut context = String::new();

    // Leer AGENTS.md del proyecto
    if let Ok(content) = std::fs::read_to_string("../AGENTS.md") {
        context.push_str("\n=== ESTADO DEL PROYECTO ===\n");
        context.push_str(&content.chars().take(4000).collect::<String>());
        context.push_str("\n...\n");
    }

    // Leer directorios principales
    context.push_str("\n=== ESTRUCTURA ===\n");
    if let Ok(entries) = std::fs::read_dir("..") {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if entry.path().is_dir() && !name.starts_with('.') {
                    context.push_str(&format!("- {}\n", name));
                }
            }
        }
    }

    context
}

fn get_code_examples() -> String {
    let mut examples = String::new();

    if let Ok(content) = std::fs::read_to_string("byebut_training_data.jsonl") {
        let lines: Vec<&str> = content.lines().take(10).collect();
        for line in lines {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(line) {
                if let Some(input) = json.get("input").and_then(|v| v.as_str()) {
                    examples.push_str(&format!("---\n{}\n", input.chars().take(600).collect::<String>()));
                }
            }
        }
    }

    examples
}

fn extract_relevant_chunks(agents_md: &str, query: &str) -> Vec<String> {
    let mut chunks = Vec::new();
    
    // Dividir AGENTS.md en chunks de 1500 caracteres
    let chunk_size = 1500;
    let query_lower = query.to_lowercase();
    
    for (i, chunk) in agents_md.as_bytes().chunks(chunk_size).enumerate() {
        let content = String::from_utf8_lossy(chunk).to_string();
        
        // RAG simple: incluir chunk si contiene palabras clave del query
        let is_relevant = query_lower.split_whitespace()
            .any(|word| content.to_lowercase().contains(word));
        
        if is_relevant || i < 3 {
            // Siempre incluir los primeros 3 chunks (sección de predictores/orchestadores)
            chunks.push(format!("[Chunk {}] {}", i, content));
        }
    }
    
    chunks
}

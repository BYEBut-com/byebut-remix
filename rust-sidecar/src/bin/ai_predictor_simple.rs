//! AI Innovation Predictor (Rust + Ollama)
//!
//! Simplificado para evitar dependencias de workspace
//! Usa Ollama directamente via HTTP

use std::time::Duration;
use tokio::time::sleep;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("[AI] Architecture Innovation Predictor iniciado");
    println!("Modelo: mistral:7b-instruct-q4_K_M (CPU-only)");
    println!("[!] ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Verificar Ollama
    println!("[CHECK] Verificando Ollama...");
    if !check_ollama().await {
        eprintln!("[ERROR] Ollama no esta corriendo. Ejecuta: ollama serve");
        return Ok(());
    }
    println!("[OK] Ollama corriendo");

    // Leer contexto del proyecto
    println!("[READ] Leyendo contexto del proyecto...");
    let context = get_project_context();
    println!("[OK] Contexto cargado ({} caracteres)", context.len());

    // Generar predicciones
    println!("[AI] Generando predicciones con Ollama...");
    let prompt = format!(
        r#"Analiza este proyecto: {}

Genera 3 innovaciones arquitectonicas que hagan el sistema mas eficiente.
Responde SOLO en JSON array con este formato:
[{{"title":"Nombre","description":"Que hace","priority":50,"steps":["paso1"]}}]
Sin texto extra."#,
        &context[..1000.min(context.len())]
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
    match reqwest::get("http://127.0.0.1:11434/api/tags").await {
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
        .post("http://127.0.0.1:11434/api/generate")
        .json(&serde_json::json!({
            "model": "mistral:7b-instruct-q4_K_M",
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

    // Leer AGENTS.md
    if let Ok(content) = std::fs::read_to_string("AGENTS.md") {
        context.push_str(&content.chars().take(2000).collect::<String>());
    }

    // Listar directorios
    context.push_str("\nDirectorios: ");
    if let Ok(entries) = std::fs::read_dir(".") {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if entry.path().is_dir() && !name.starts_with('.') {
                    context.push_str(&format!("{}, ", name));
                }
            }
        }
    }

    context
}

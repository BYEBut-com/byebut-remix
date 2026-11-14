//! Architecture Innovation Predictor con IA Real (Ollama)
//!
//! Binario que usa Ollama (Mistral 7B Q4_K_M) para analizar el proyecto
//! y generar predicciones de innovación específicas.
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use std::path::Path;
use tokio::fs;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("🧠 Architecture Innovation Predictor con IA Real iniciado");
    println!("Modelo: Mistral 7B Q4_K_M (CPU-only, 24GB RAM)");
    println!("\n💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Inicializar cliente Ollama
    use byebut_sidecar::modules::ollama_client::OllamaClient;
    let ollama_client = OllamaClient::default();

    // Verificar que Ollama esté corriendo
    println!("🔍 Verificando conexión con Ollama...");
    match ollama_client.health_check().await {
        Ok(true) => println!("✅ Ollama está corriendo"),
        Ok(false) => {
            eprintln!(
                "❌ Ollama no responde. Asegúrate de tener Ollama corriendo en localhost:11434"
            );
            return Ok(());
        }
        Err(e) => {
            eprintln!("❌ Error conectando a Ollama: {}", e);
            return Ok(());
        }
    }

    // Verificar que el modelo esté disponible
    println!("🔍 Verificando modelo...");
    match ollama_client.check_model().await {
        Ok(true) => println!("✅ Modelo mistral:7b-instruct-q4_K_M disponible"),
        Ok(false) => {
            eprintln!("❌ Modelo no encontrado. Ejecuta: ollama pull mistral:7b-instruct-q4_K_M");
            return Ok(());
        }
        Err(e) => {
            eprintln!("❌ Error verificando modelo: {}", e);
            return Ok(());
        }
    }

    println!();

    // Leer contexto del proyecto
    println!("📖 Leyendo contexto del proyecto...");
    let project_context = get_project_context().await;
    println!("✅ Contexto cargado ({} caracteres)", project_context.len());

    // Generar predicciones con IA
    println!("\n🤖 Generando predicciones de innovación con IA...");
    let prompt = format!(
        r#"Eres un arquitecto de software experto analizando el proyecto ByeBut. 

CONTEXTO DEL PROYECTO:
{}

Tu tarea: Generar 3-5 predicciones de innovación arquitectónica que ayuden a hacer el sistema más eficiente, escalable o innovador.

Para cada predicción, responde en este formato JSON:
```json
{{
  "title": "Título corto",
  "description": "Descripción detallada de la innovación",
  "impact_score": 0.0-100.0,
  "risk_score": 0.0-100.0,
  "effort_score": 0.0-100.0,
  "priority_score": 0.0-100.0,
  "estimated_cost_usd": 0.0,
  "estimated_time_hours": 0.0,
  "confidence_pct": 0.0-100.0,
  "implementation_steps": ["paso 1", "paso 2", "paso 3"]
}}
```

Genera únicamente el JSON array, sin texto adicional:"#,
        project_context
    );

    match ollama_client.generate(&prompt).await {
        Ok(response) => {
            println!("✅ Predicciones generadas");
            println!("\n{}", response);

            // Intentar parsear como JSON
            if let Ok(predictions_json) = serde_json::from_str::<serde_json::Value>(&response) {
                println!("\n📊 Predicciones estructuradas:");
                if let Some(predictions) = predictions_json.as_array() {
                    for (i, pred) in predictions.iter().enumerate() {
                        println!("\n🔍 Predicción #{}", i + 1);
                        if let Some(title) = pred.get("title").and_then(|v| v.as_str()) {
                            println!("   Título: {}", title);
                        }
                        if let Some(desc) = pred.get("description").and_then(|v| v.as_str()) {
                            println!("   Descripción: {}", desc);
                        }
                        if let Some(priority) = pred.get("priority_score").and_then(|v| v.as_f64())
                        {
                            println!("   Prioridad: {}", priority);
                        }
                        if let Some(confidence) =
                            pred.get("confidence_pct").and_then(|v| v.as_f64())
                        {
                            println!("   Confianza: {}%", confidence);
                        }
                    }
                }
            }
        }
        Err(e) => {
            eprintln!("❌ Error generando predicciones: {}", e);
        }
    }

    println!("\n💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");

    Ok(())
}

async fn get_project_context() -> String {
    let mut context = String::new();

    // Leer AGENTS.md para entender el estado del proyecto
    if let Ok(content) = fs::read_to_string("AGENTS.md").await {
        context.push_str("\n=== ESTADO DEL PROYECTO (AGENTS.md) ===\n");
        context.push_str(&content.chars().take(5000).collect::<String>());
        context.push_str("\n...\n");
    }

    // Leer Cargo.toml del workspace para entender dependencias
    if let Ok(content) = fs::read_to_string("Cargo.toml").await {
        context.push_str("\n=== DEPENDENCIAS DEL WORKSPACE ===\n");
        context.push_str(&content);
    }

    // Listar estructura de directorios
    context.push_str("\n=== ESTRUCTURA DEL PROYECTO ===\n");
    if let Ok(mut entries) = fs::read_dir(".").await {
        while let Ok(Some(entry)) = entries.next_entry().await {
            if let Ok(name) = entry.file_name().into_string() {
                if Path::new(&name).is_dir() && !name.starts_with('.') {
                    context.push_str(&format!("- Directorio: {}\n", name));
                }
            }
        }
    }

    context
}

//! Test Ollama Client
//!
//! Binario de prueba para el cliente Ollama CPU-only LLM
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use byebut_sidecar::modules::ollama_client::OllamaClient;

#[tokio::main]
async fn main() {
    println!("🧪 Test Ollama Client");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Crear cliente Ollama
    let client = OllamaClient::default();

    println!("📡 Health check...");
    match client.health_check().await {
        Ok(true) => println!("✅ Ollama está corriendo"),
        Ok(false) => println!("❌ Ollama no está corriendo"),
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();

    println!("🔍 Verificando modelo...");
    match client.check_model().await {
        Ok(true) => println!("✅ Modelo mistral:7b-instruct-q4_K_M descargado"),
        Ok(false) => println!("❌ Modelo no encontrado"),
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();

    println!("📊 Información del modelo...");
    match client.model_info().await {
        Ok(info) => {
            println!("   Nombre: {}", info.name);
            println!("   Tamaño: {} GB", info.size / 1024 / 1024 / 1024);
            println!("   Modificado: {}", info.modified);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();

    println!("🤖 Generando texto de prueba...");
    let prompt = "Hola, soy Andrés. ¿Podés presentarme ByeBut en 3 frases?";
    match client.generate(prompt).await {
        Ok(response) => {
            println!("✅ Respuesta:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}

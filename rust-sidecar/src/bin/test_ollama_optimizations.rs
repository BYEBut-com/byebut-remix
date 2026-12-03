//! Test Ollama Optimizations
//!
//! Binario de prueba para optimizaciones de batching y streaming
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use byebut_sidecar::modules::ollama_client::OllamaClient;

#[tokio::main]
async fn main() {
    println!("🧪 Test Ollama Optimizations");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    let client = OllamaClient::default();

    println!("📡 Health check...");
    match client.health_check().await {
        Ok(true) => println!("✅ Ollama está corriendo"),
        Ok(false) => println!("❌ Ollama no está corriendo"),
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("📊 TEST 1: GENERACIÓN NORMAL");
    println!("─────────────────────────────────────────");
    let prompt = "Presenta ByeBut en 3 frases en español.";
    match client.generate(prompt).await {
        Ok(response) => {
            println!("✅ Respuesta:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("📊 TEST 2: GENERACIÓN CON STREAMING");
    println!("─────────────────────────────────────────");
    let prompt = "Explica ByeBut en 2 frases en español.";
    match client
        .generate_stream(prompt, |chunk| {
            print!("{}", chunk);
            std::io::Write::flush(&mut std::io::stdout()).expect("stdout flush failed");
        })
        .await
    {
        Ok(_response) => {
            println!("\n✅ Streaming completado");
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("📊 TEST 3: GENERACIÓN EN BATCH");
    println!("─────────────────────────────────────────");
    let prompts = vec![
        "ByeBut en 1 frase en español.".to_string(),
        "ByeBut en 1 frase en inglés.".to_string(),
        "ByeBut en 1 frase en portugués.".to_string(),
    ];
    match client.generate_batch(prompts).await {
        Ok(responses) => {
            println!("✅ Batch completado");
            for (i, response) in responses.iter().enumerate() {
                println!("   Respuesta {}: {}", i + 1, response);
            }
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("📊 TEST 4: GENERACIÓN CON CONTEXTO");
    println!("─────────────────────────────────────────");
    let prompt = "¿Qué es ByeBut?";
    let context = vec![
        "ByeBut es una plataforma de bienestar digital.".to_string(),
        "Ayuda a familias a gestionar el tiempo de pantalla.".to_string(),
    ];
    match client.generate_with_context(prompt, context).await {
        Ok(response) => {
            println!("✅ Respuesta con contexto:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}

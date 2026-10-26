//! Test ByeBut RAG
//!
//! Binario de prueba para el sistema RAG
//!
//! 💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ

use byebut_sidecar::modules::byebut_rag::ByeButRag;
use byebut_sidecar::modules::ollama_client::OllamaClient;

#[tokio::main]
async fn main() {
    println!("🧪 Test ByeBut RAG");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
    println!();

    // Crear sistema RAG
    let mut rag = ByeButRag::new();

    // Cargar dataset
    println!("─────────────────────────────────────────");
    println!("Cargando dataset...");
    println!("─────────────────────────────────────────");
    match rag.load_dataset("byebut_code_dataset.jsonl") {
        Ok(count) => println!("✅ Dataset cargado: {} documentos", count),
        Err(e) => {
            println!("❌ Error cargando dataset: {}", e);
            return;
        }
    }

    // Mostrar estadísticas
    println!();
    println!("─────────────────────────────────────────");
    println!("Estadísticas del índice RAG");
    println!("─────────────────────────────────────────");
    let stats = rag.stats();
    println!("   Total documentos: {}", stats.total_documents);
    println!("   Dimensión embeddings: {}", stats.embedding_dim);

    // Crear cliente Ollama
    let ollama_client = OllamaClient::default();

    // Prueba 1: Pregunta sobre Presentation Agent
    println!();
    println!("─────────────────────────────────────────");
    println!("TEST 1: Pregunta sobre Presentation Agent");
    println!("─────────────────────────────────────────");
    let query = "Qué es el Presentation Agent de ByeBut?";
    match rag.generate_with_rag(query, &ollama_client).await {
        Ok(response) => {
            println!("✅ Respuesta:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    // Prueba 2: Pregunta sobre Ollama Client
    println!();
    println!("─────────────────────────────────────────");
    println!("TEST 2: Pregunta sobre Ollama Client");
    println!("─────────────────────────────────────────");
    let query = "Cómo funciona el Ollama Client?";
    match rag.generate_with_rag(query, &ollama_client).await {
        Ok(response) => {
            println!("✅ Respuesta:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    // Prueba 3: Pregunta sobre Meta-Orchestrator
    println!();
    println!("─────────────────────────────────────────");
    println!("TEST 3: Pregunta sobre Meta-Orchestrator");
    println!("─────────────────────────────────────────");
    let query = "Qué hace el Meta-Orchestrator?";
    match rag.generate_with_rag(query, &ollama_client).await {
        Ok(response) => {
            println!("✅ Respuesta:");
            println!("{}", response);
        }
        Err(e) => println!("❌ Error: {}", e),
    }

    println!();
    println!("─────────────────────────────────────────");
    println!("💡 ESTA IDEA ES TUYA, LOCAL, CERRADA - NO SALE DE ACÁ");
}

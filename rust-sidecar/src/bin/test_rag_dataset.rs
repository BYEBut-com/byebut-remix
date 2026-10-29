//! Test RAG con Dataset ByeBut
//!
//! Script para probar el sistema RAG con el dataset de código ByeBut

use byebut_sidecar::modules::byebut_rag::ByeButRag;
use byebut_sidecar::modules::ollama_client::OllamaClient;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("🚀 Test RAG con Dataset ByeBut\n");

    // Crear sistema RAG
    let mut rag = ByeButRag::new();

    // Cargar dataset ChatML
    let dataset_path = "byebut_code_dataset_chat.jsonl";
    println!("📂 Cargando dataset desde: {}", dataset_path);

    match rag.load_dataset_auto(dataset_path) {
        Ok(count) => {
            println!("✅ Dataset cargado: {} documentos\n", count);
        }
        Err(e) => {
            println!("❌ Error cargando dataset: {}", e);
            return Err(e.into());
        }
    }

    // Mostrar estadísticas
    let stats = rag.stats();
    println!("📊 Estadísticas RAG:");
    println!("   - Total documentos: {}", stats.total_documents);
    println!("   - Dimensión embedding: {}\n", stats.embedding_dim);

    // Crear cliente Ollama
    println!("🤖 Conectando a Ollama...");
    let ollama_client = OllamaClient::default();

    // Verificar health check
    match ollama_client.health_check().await {
        Ok(healthy) => {
            if healthy {
                println!("✅ Ollama está corriendo\n");
            } else {
                println!("⚠️ Ollama no responde correctamente\n");
            }
        }
        Err(e) => {
            println!("❌ Error conectando a Ollama: {}\n", e);
            println!("⚠️ Continuando sin Ollama (solo retrieval)...\n");
        }
    }

    // Test queries
    let queries = vec![
        "¿Cómo funciona el módulo de meta-learning?",
        "Explica la arquitectura del Rust sidecar",
        "¿Cómo se implementa el crypto envelope?",
    ];

    for query in queries {
        println!("🔍 Query: {}", query);

        // Buscar documentos relevantes
        let relevant_docs = rag.search(query, 3);
        println!(
            "   Encontrados {} documentos relevantes",
            relevant_docs.len()
        );

        if !relevant_docs.is_empty() {
            println!("   Top documento:");
            let top_doc = &relevant_docs[0];
            let preview = top_doc.get_content().chars().take(200).collect::<String>();
            println!("   \"{}...\"\n", preview);
        } else {
            println!("   No se encontraron documentos relevantes\n");
        }
    }

    // Test generación con RAG (si Ollama está disponible)
    println!("🤖 Test generación con RAG...");
    let test_query = "¿Cómo funciona el módulo de meta-learning en ByeBut?";
    match rag.generate_with_rag(test_query, &ollama_client).await {
        Ok(response) => {
            println!("✅ Respuesta generada:");
            println!("{}\n", response);
        }
        Err(e) => {
            println!("⚠️ Error generando respuesta: {}\n", e);
        }
    }

    println!("✅ Test completado");
    Ok(())
}

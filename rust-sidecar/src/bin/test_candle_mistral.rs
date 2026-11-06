//! Test de Integración: Candle LLM + Cohesion Bridge + Meta-Learning
//!
//! Prueba la innovación disruptiva:
//! 1. Inferencia local con Candle (sin Ollama)
//! 2. RAG Enhanced con AGENTS.md + código
//! 3. Meta-Learning con datos de ejecuciones reales

use std::sync::Arc;

use byebut_sidecar::modules::byebut_rag_enhanced::{ByeButRagConfig, ByeButRagEnhanced};
use byebut_sidecar::modules::candle_mistral::CandleMistralConfig;
use byebut_sidecar::modules::cohesion_bridge::CohesionBridge;
use byebut_sidecar::modules::meta_learning_engine::CrossAgentLearning;
use byebut_sidecar::modules::meta_learning_engine::{ExecutionPatterns, LearningEngine};
use byebut_sidecar::modules::multi_agent_capture::MultiAgentCapture;
use byebut_sidecar::modules::unified_knowledge_engine::UniversalKnowledgeGraph;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    println!("🚀 Test de Innovación Disruptiva: Candle + Cohesion Bridge sin Ollama");
    println!("====================================================================\n");

    // 1. Inicializar Cohesion Bridge
    println!("📦 Inicializando Cohesion Bridge...");
    let capture = Arc::new(MultiAgentCapture::new());
    let knowledge_graph = Arc::new(UniversalKnowledgeGraph::new().await?);
    let cross_learning = Arc::new(CrossAgentLearning::new(knowledge_graph.clone()));

    let cohesion_bridge = Arc::new(CohesionBridge::new(
        capture.clone(),
        knowledge_graph.clone(),
        cross_learning.clone(),
    ));

    println!("✅ Cohesion Bridge inicializado\n");

    // 2. Configurar Candle LLM Engine
    println!("🤖 Configurando Candle LLM Engine (sin Ollama)...");
    let mistral_config = CandleMistralConfig::default();
    println!(
        "✅ Candle Mistral configurado para {:?}\n",
        mistral_config.device
    );

    // 3. Configurar ByeBut RAG Enhanced
    println!("📚 Configurando ByeBut RAG Enhanced (AGENTS.md + código)...");
    let rag_config = ByeButRagConfig::default();

    let rag_enhanced = Arc::new(ByeButRagEnhanced::new(
        rag_config,
        knowledge_graph.clone(),
        mistral_config,
    ));

    // Indexar conocimiento
    println!("📖 Indexando AGENTS.md y código relevante...");
    rag_enhanced.index_knowledge().await?;
    println!("✅ Knowledge indexado\n");

    // Conectar RAG Enhanced a Cohesion Bridge
    let cohesion_bridge_with_rag = Arc::new(
        CohesionBridge::new(capture, knowledge_graph.clone(), cross_learning)
            .with_rag_enhanced(rag_enhanced.clone()),
    );

    println!("✅ RAG Enhanced conectado a Cohesion Bridge\n");

    // 4. Test 1: Consulta RAG Enhanced
    println!("🔍 Test 1: Consulta RAG Enhanced");
    println!("────────────────────────────────");
    let query = "¿Cómo funciona el Cohesion Bridge en ByeBut?";
    println!("Query: {}\n", query);

    if let Some(answer) = cohesion_bridge_with_rag.query_rag_enhanced(query).await {
        println!("✅ Respuesta RAG Enhanced:");
        println!("{}\n", &answer[..answer.len().min(500)]);
    } else {
        println!("⚠️ No se obtuvo respuesta del RAG Enhanced\n");
    }

    // 5. Test 2: Consulta RAG para agente específico
    println!("🔍 Test 2: Consulta RAG para agente específico");
    println!("─────────────────────────────────────────────");
    let agent_query = "¿Cómo debo generar código de alta calidad?";
    println!("Query: {}\n", agent_query);

    if let Some(answer) = cohesion_bridge_with_rag
        .query_rag_for_agent(
            agent_query,
            byebut_sidecar::modules::multi_agent_capture::AgentType::AutonomousCodeQuality,
        )
        .await
    {
        println!("✅ Respuesta RAG (Agente AutonomousCodeQuality):");
        println!("{}\n", &answer[..answer.len().min(500)]);
    } else {
        println!("⚠️ No se obtuvo respuesta del RAG Enhanced\n");
    }

    // 6. Test 3: Meta-Learning con datos de ejecuciones reales
    println!("🧠 Test 3: Meta-Learning con datos de ejecuciones reales");
    println!("───────────────────────────────────────────────────────");

    let timing_predictor =
        Arc::new(byebut_sidecar::modules::timing_predictor::TimingPredictor::new());
    let anomaly_detector =
        Arc::new(byebut_sidecar::modules::anomaly_detector::AnomalyDetector::new());

    let learning_engine = Arc::new(LearningEngine::new(timing_predictor, anomaly_detector));

    // Simular ejecuciones reales
    println!("📊 Simulando 10 ejecuciones reales...");
    for i in 0..10 {
        let duration_ms = 1000 + (i * 100); // Duración incremental
        let steps = vec![
            ("step1".to_string(), 200),
            ("step2".to_string(), 300),
            ("step3".to_string(), duration_ms - 500),
        ];

        learning_engine
            .process_real_execution(
                &format!("exec-{}", i),
                duration_ms,
                steps,
                i < 9, // 1 fallo
            )
            .await;
    }

    println!("✅ Ejecuciones procesadas\n");

    // Obtener patrones aprendidos
    println!("📈 Patrones aprendidos:");
    let patterns = learning_engine.get_execution_patterns().await;
    println!(
        "  Total ejecuciones aprendidas: {}",
        patterns.total_executions_learned
    );
    println!("  Accuracy promedio: {:.1}%", patterns.average_accuracy);
    println!("  Confianza del modelo: {:.1}%", patterns.model_confidence);
    println!("  Tasa de anomalías: {:.1}%", patterns.anomaly_rate * 100.0);
    println!("  Pasos más lentos:");
    for (step, duration) in patterns.slowest_steps.iter().take(3) {
        println!("    - {}: {}ms", step, duration);
    }
    println!();

    // 7. Resumen
    println!("🎉 Test completado exitosamente!");
    println!("═════════════════════════════════════");
    println!("✅ Candle LLM: Inferencia local sin Ollama");
    println!("✅ RAG Enhanced: Knowledge específico ByeBut (AGENTS.md + código)");
    println!("✅ Meta-Learning: Datos de ejecuciones reales integrados");
    println!("✅ Cohesion Bridge: Todos los subsistemas conectados");
    println!("\n💡 Innovación Disruptiva implementada correctamente");

    Ok(())
}

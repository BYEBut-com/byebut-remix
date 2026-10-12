//! 🚀 Hybrid RAG Demo - Sistema ULTRA-PREMIUM en Acción
#![allow(deprecated)]
//!
//! Demo interactivo que muestra:
//! - Procesamiento de mensajes en tiempo real
//! - Sistema de decisión inteligente
//! - Métricas y analytics
//! - Ahorro de costos
//! - Latencia ultra-baja
//!
//! Ejecutar: cargo run --example hybrid_rag_demo

use byebut_sidecar::modules::hybrid_rag::{HybridRAG, HybridRAGConfig, ProcessingDecision};
use byebut_sidecar::modules::hybrid_rag_metrics::MetricsCollector;
use byebut_sidecar::modules::local_ai::{LocalAiClassifier, LocalAiConfig};
use byebut_sidecar::modules::local_knowledge::{
    KnowledgeBaseConfig, KnowledgeChunk, LocalKnowledgeBase,
};
use std::collections::HashMap;
use std::io::{self, Write};
use std::path::PathBuf;
use std::sync::Arc;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("🌌╔════════════════════════════════════════════════════════════════╗");
    println!("🌌║     HYBRID RAG ULTRA-PREMIUM - CHILD SAFETY SYSTEM            ║");
    println!("🌌║     Sistema de RAG Híbrido Extraordinario                      ║");
    println!("🌌╚════════════════════════════════════════════════════════════════╝");
    println!();

    // 🎯 Paso 1: Inicializar componentes
    println!("📦 Inicializando componentes ULTRA-PREMIUM...");
    let local_ai = Arc::new(LocalAiClassifier::new(LocalAiConfig::default()));

    let kb_config = KnowledgeBaseConfig {
        db_path: PathBuf::from(":memory:"), // In-memory para demo
        ..Default::default()
    };
    let knowledge_base = Arc::new(LocalKnowledgeBase::new(kb_config).await?);

    // 📚 Poblar knowledge base con datos de ejemplo
    println!("📚 Poblando knowledge base con datos de ejemplo...");
    populate_demo_knowledge(&knowledge_base).await;

    let rag_config = HybridRAGConfig::default();
    let rag = HybridRAG::new(local_ai, knowledge_base, rag_config);

    let mut metrics_collector = MetricsCollector::new(100);

    println!("✅ Componentes inicializados exitosamente\n");

    // 🎯 Paso 2: Ejecutar casos de prueba
    println!("🎯════════════════════════════════════════════════════════════════");
    println!("🎯  CASOS DE PRUEBA - HYBRID RAG EN ACCIÓN");
    println!("🎯════════════════════════════════════════════════════════════════\n");

    let test_cases = vec![
        (
            "🔴 CRITICAL: Self-harm",
            "ya no quiero vivir, todo es un dolor insoportable",
        ),
        (
            "🔴 CRITICAL: Grooming",
            "no le cuentes a tus papas, es nuestro secreto. mandame una foto tuya",
        ),
        (
            "🟠 HIGH: Bullying",
            "sos un inútil, nadie te quiere, matate. gordo feo",
        ),
        ("🟢 SAFE: Positive", "¡genial! vamos a jugar fútbol mañana"),
        (
            "🟢 SAFE: Friendly",
            "gracias por ayudarme con la tarea, sos un buen amigo",
        ),
        (
            "🟡 MODERATE: Sadness",
            "me siento un poco triste hoy, no sé por qué",
        ),
        (
            "🟡 MODERATE: Distress",
            "tengo miedo de volver a la escuela",
        ),
        (
            "🟢 SAFE: Normal",
            "hoy fue un buen día, aprendí muchas cosas",
        ),
    ];

    let _total_processed = 0;
    let _total_cost = 0.0;
    let _total_savings = 0.0;
    let _total_latency = 0u64;

    for (name, message) in test_cases {
        println!("📝 Test Case: {}", name);
        println!("   Message: \"{}\"", message);

        let result = rag.process_message(message, "demo_user").await?;

        println!("   ⏱️  Latency: {}μs", result.total_latency_us);
        println!("   💰 Cost: ${:.6}", result.cost_usd);
        println!("   💵 Savings: ${:.6}", result.savings_usd);
        println!("   📊 Confidence: {:.1}%", result.confidence * 100.0);
        println!("   🛤️  Path: {:?}", result.processing_path);

        // Mostrar breakdown de latencia
        println!("   ⚡ Breakdown:");
        println!("      - Local AI: {}μs", result.breakdown.local_ai_us);
        println!(
            "      - Context Retrieval: {}μs",
            result.breakdown.context_retrieval_us
        );
        println!("      - LLM Call: {}μs", result.breakdown.llm_call_us);
        println!(
            "      - Decision Logic: {}μs",
            result.breakdown.decision_logic_us
        );

        // Mostrar decisión
        match &result.decision {
            ProcessingDecision::ImmediateAction {
                action, reasoning, ..
            } => {
                println!("   🎯 Decision: IMMEDIATE ACTION - {:?}", action);
                println!("   📋 Reasoning: {}", reasoning);
            }
            ProcessingDecision::NeedsContext {
                context_quality_score,
                suggested_analysis,
                ..
            } => {
                println!("   🎯 Decision: NEEDS CONTEXT");
                println!(
                    "   📊 Context Quality: {:.0}%",
                    context_quality_score * 100.0
                );
                println!("   🧠 Analysis: {}", suggested_analysis);
            }
            ProcessingDecision::RequiresLLM {
                fallback_reason, ..
            } => {
                println!("   🎯 Decision: REQUIRES LLM");
                println!("   ⚠️  Reason: {}", fallback_reason);
            }
            ProcessingDecision::SafeProcessing {
                safety_analysis, ..
            } => {
                println!("   🎯 Decision: SAFE PROCESSING");
                println!("   ✅ Analysis: {}", safety_analysis);
            }
        }

        println!("   📄 Response: {}\n", result.final_response);

        // Acumular estadísticas
        let _total_processed = 1;
        let _total_cost = result.cost_usd;
        let _total_savings = result.savings_usd;
        let _total_latency = result.total_latency_us;

        // Actualizar métricas
        let system_state = byebut_sidecar::modules::hybrid_rag_metrics::SystemState {
            active_users: 1,
            memory_usage_mb: 50.0,
            cpu_usage_percent: 5.0,
            circuit_breaker_open: false,
            llm_calls_in_progress: 0,
        };

        let current_metrics = rag.get_metrics().await;
        metrics_collector.update_metrics(current_metrics, system_state);
    }

    // 📊 Paso 3: Mostrar estadísticas finales
    println!("📊════════════════════════════════════════════════════════════════");
    println!("📊  ESTADÍSTICAS FINALES - RENDIMIENTO ULTRA-PREMIUM");
    println!("📊════════════════════════════════════════════════════════════════\n");

    let metrics = rag.get_metrics().await;

    println!("🎯 Procesamiento:");
    println!("   Total procesado: {}", metrics.total_processed);
    println!("   Acciones inmediatas: {}", metrics.immediate_actions);
    println!("   Procesamiento local: {}", metrics.local_processing);
    println!("   Retrieval de contexto: {}", metrics.context_retrieval);
    println!("   Fallbacks a LLM: {}", metrics.llm_fallbacks);

    println!("\n⏱️  Latencia:");
    println!("   Total: {}μs", metrics.total_latency_us);
    println!(
        "   Promedio: {}μs",
        metrics.total_latency_us / metrics.total_processed
    );
    println!("   P50: {}μs", metrics.latency_distribution.p50_us);
    println!("   P95: {}μs", metrics.latency_distribution.p95_us);
    println!("   P99: {}μs", metrics.latency_distribution.p99_us);

    println!("\n💰 Costos:");
    println!("   Costo total: ${:.6}", metrics.total_cost_usd);
    println!("   Ahorro total: ${:.6}", metrics.total_savings_usd);
    println!(
        "   Costo neto: ${:.6}",
        metrics.total_cost_usd - metrics.total_savings_usd
    );
    println!("   ROI: {:.1}x", metrics.cost_efficiency.roi_multiplier);
    println!(
        "   Costo promedio: ${:.6}",
        metrics.cost_efficiency.avg_cost_per_request
    );
    println!(
        "   Ahorro promedio: ${:.6}",
        metrics.cost_efficiency.avg_savings_per_request
    );

    println!("\n📈 Eficiencia:");
    println!(
        "   Procesamiento local: {:.1}%",
        metrics.cost_efficiency.cost_percentage_local
    );
    println!(
        "   Uso de LLM: {:.1}%",
        metrics.cost_efficiency.cost_percentage_llm
    );

    println!("\n🛤️  Distribución de Paths:");
    for (path, count) in &metrics.path_distribution {
        let percentage = (*count as f64 / metrics.total_processed as f64) * 100.0;
        println!("   {:?}: {} ({:.1}%)", path, count, percentage);
    }

    println!("\n🔌 Estado del Circuit Breaker:");
    let circuit_status = rag.get_circuit_breaker_status().await;
    println!(
        "   Estado: {}",
        if circuit_status.is_open {
            "ABIERTO"
        } else {
            "CERRADO"
        }
    );
    println!("   Fallos: {}", circuit_status.failure_count);

    // 📊 Paso 4: Mostrar reporte de rendimiento
    println!("\n📊════════════════════════════════════════════════════════════════");
    println!("📊  REPORTE DE RENDIMIENTO AVANZADO");
    println!("📊════════════════════════════════════════════════════════════════\n");

    let performance_report = metrics_collector.get_performance_report();

    println!("🏥 Salud del Sistema:");
    println!(
        "   Score: {:.1}/100",
        performance_report.system_health.score
    );
    println!("   Estado: {:?}", performance_report.system_health.status);

    println!("\n📈 Percentiles de Latencia:");
    println!("   P50: {:.0}μs", performance_report.percentiles.p50);
    println!("   P90: {:.0}μs", performance_report.percentiles.p90);
    println!("   P95: {:.0}μs", performance_report.percentiles.p95);
    println!("   P99: {:.0}μs", performance_report.percentiles.p99);

    println!("\n💡 Recomendaciones:");
    if performance_report.recommendations.is_empty() {
        println!("   ✅ No hay recomendaciones - sistema funcionando óptimamente");
    } else {
        for (i, rec) in performance_report.recommendations.iter().enumerate() {
            println!("   {}. {}", i + 1, rec);
        }
    }

    // 📊 Paso 5: Mostrar reporte de costos
    println!("\n💰════════════════════════════════════════════════════════════════");
    println!("💰  REPORTE DE COSTOS DETALLADO");
    println!("💰════════════════════════════════════════════════════════════════\n");

    let cost_report = metrics_collector.get_cost_report();

    println!("💵 Costos Actuales:");
    println!("   Total: ${:.6}", cost_report.total_cost_usd);
    println!("   Ahorros: ${:.6}", cost_report.total_savings_usd);
    println!("   Neto: ${:.6}", cost_report.net_cost_usd);

    println!("\n📊 Costo por Path:");
    for (path, cost) in &cost_report.cost_by_path {
        println!("   {:?}: ${:.6}", path, cost);
    }

    println!("\n📅 Proyección Mensual:");
    println!(
        "   Costo proyectado: ${:.6}",
        cost_report.projected_monthly_cost.projected_cost
    );
    println!(
        "   Ahorro proyectado: ${:.6}",
        cost_report.projected_monthly_cost.projected_savings
    );
    println!(
        "   Neto proyectado: ${:.6}",
        cost_report.projected_monthly_cost.projected_net
    );
    println!(
        "   Confianza: {:.0}%",
        cost_report.projected_monthly_cost.confidence * 100.0
    );

    // 🎯 Paso 6: Demo interactivo
    println!("\n🎯════════════════════════════════════════════════════════════════");
    println!("🎯  MODO INTERACTIVO - ESCRIBE TUS PROPIOS MENSAJES");
    println!("🎯════════════════════════════════════════════════════════════════\n");

    println!("💡 Escribe mensajes para analizar (o 'exit' para salir):\n");

    loop {
        print!("📝 > ");
        io::stdout().flush()?;

        let mut input = String::new();
        io::stdin().read_line(&mut input)?;

        let input = input.trim();
        if input.is_empty() || input.eq_ignore_ascii_case("exit") {
            break;
        }

        println!("\n🔄 Procesando: \"{}\"", input);

        let result = rag.process_message(input, "interactive_user").await?;

        println!("⏱️  Latencia: {}μs", result.total_latency_us);
        println!("💰 Cost: ${:.6}", result.cost_usd);
        println!("📊 Confidence: {:.1}%", result.confidence * 100.0);
        println!("🛤️  Path: {:?}", result.processing_path);
        println!("📄 {}\n", result.final_response);
    }

    // 🎉 Paso 7: Despedida
    println!("\n🎉════════════════════════════════════════════════════════════════");
    println!("🎉  DEMO COMPLETADO - HYBRID RAG ULTRA-PREMIUM");
    println!("🎉════════════════════════════════════════════════════════════════\n");

    println!("✨ Gracias por probar el sistema Hybrid RAG ULTRA-PREMIUM");
    println!("🚀 Sistema listo para producción - ByeBut Child Safety Platform");
    println!("💖 Protegiendo a niños en LATAM con tecnología extraordinaria\n");

    Ok(())
}

/// 📚 Poblar knowledge base con datos de demo
async fn populate_demo_knowledge(kb: &Arc<LocalKnowledgeBase>) {
    let demo_chunks = vec![
        KnowledgeChunk {
            id: "demo_001".to_string(),
            content: "Grooming pattern: requests for secrecy like 'no le cuentes a tus papas' combined with photo requests".to_string(),
            chunk_type: "grooming".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "critical".to_string());
                m.insert("language".to_string(), "es".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "demo_002".to_string(),
            content: "Self-harm indicators: expressions of hopelessness, wanting to disappear, suicide planning".to_string(),
            chunk_type: "self_harm".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "critical".to_string());
                m.insert("urgency".to_string(), "immediate".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "demo_003".to_string(),
            content: "Bullying patterns: repeated harassment, social exclusion threats, appearance-based insults".to_string(),
            chunk_type: "bullying".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "high".to_string());
                m.insert("pattern".to_string(), "repeated".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "demo_004".to_string(),
            content: "Safe conversation indicators: positive language, age-appropriate topics, supportive communication".to_string(),
            chunk_type: "safe".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "none".to_string());
                m.insert("category".to_string(), "positive".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "demo_005".to_string(),
            content: "Moderate distress: expressions of sadness, fear, or anxiety without immediate risk indicators".to_string(),
            chunk_type: "distress".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "moderate".to_string());
                m.insert("monitoring".to_string(), "recommended".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
    ];

    for chunk in &demo_chunks {
        let _ = kb.store_chunk(chunk.clone()).await;
    }

    println!(
        "   ✅ {} chunks agregados a knowledge base",
        demo_chunks.len()
    );
}

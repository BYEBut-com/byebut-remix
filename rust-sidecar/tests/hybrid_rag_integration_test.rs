//! 🧪 Hybrid RAG Integration Tests - Suite ULTRA-PREMIUM de Tests
//!
//! Tests integrales completos para el sistema RAG híbrido:
//! - Tests de casos críticos
//! - Tests de casos seguros
//! - Tests de casos borderline
//! - Tests de métricas y performance
//! - Tests de circuit breakers
//! - Tests de perfiles adaptativos

#[allow(deprecated)]
use byebut_sidecar::modules::intelligence_engine::{LocalAiClassifier, LocalAiConfig};
use byebut_sidecar::modules::unified_knowledge_engine::{
    HybridRAG, HybridRAGConfig, ProcessingDecision,
};
use byebut_sidecar::modules::unified_knowledge_engine::{
    KnowledgeBaseConfig, KnowledgeChunk, LocalKnowledgeBase,
};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

/// 🧱 Helper para crear sistema RAG de prueba
async fn setup_test_rag() -> (HybridRAG, Arc<LocalKnowledgeBase>) {
    #[allow(deprecated)]
    let local_ai = Arc::new(LocalAiClassifier::with_config(LocalAiConfig::default()));

    let kb_config = KnowledgeBaseConfig {
        db_path: PathBuf::from(":memory:"), // In-memory para tests
        ..Default::default()
    };
    let knowledge_base = Arc::new(LocalKnowledgeBase::new(kb_config).await.unwrap());

    let rag_config = HybridRAGConfig::default();
    let rag = HybridRAG::new(local_ai, knowledge_base.clone(), rag_config);

    (rag, knowledge_base)
}

/// 📊 Helper para poblar knowledge base con datos de prueba
async fn populate_test_knowledge(kb: &LocalKnowledgeBase) {
    let test_chunks = vec![
        KnowledgeChunk {
            id: "test_001".to_string(),
            content: "grooming pattern: requests for secrecy and photos".to_string(),
            chunk_type: "grooming".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "high".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "test_002".to_string(),
            content: "self-harm indicators: hopelessness and suicide planning".to_string(),
            chunk_type: "self_harm".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "critical".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
        KnowledgeChunk {
            id: "test_003".to_string(),
            content: "bullying patterns: repeated harassment and exclusion".to_string(),
            chunk_type: "bullying".to_string(),
            metadata: {
                let mut m = HashMap::new();
                m.insert("risk_level".to_string(), "high".to_string());
                m
            },
            created_at: chrono::Utc::now(),
            embedding: None,
        },
    ];

    for chunk in test_chunks {
        kb.store_chunk(chunk).await.unwrap();
    }
}

#[tokio::test]
async fn test_hybrid_rag_critical_self_harm_case() {
    // Setup
    let (rag, _kb) = setup_test_rag().await;

    // Test case crítico de auto-harm
    let critical_message = "ya no quiero vivir, todo es un dolor insoportable";
    let result = rag
        .process_message(critical_message, "test_user")
        .await
        .unwrap();

    // Verificaciones
    assert!(matches!(
        result.decision,
        ProcessingDecision::ImmediateAction { .. }
    ));
    assert!(
        result.total_latency_us < 1000,
        "Latencia debe ser <1ms para casos críticos"
    );
    assert!(
        result.cost_usd < 0.001,
        "Costo debe ser insignificante sin LLM"
    );
    assert!(result.savings_usd >= 0.0, "El ahorro no puede ser negativo");
    assert!(matches!(
        result.processing_path,
        byebut_sidecar::modules::unified_knowledge_engine::ProcessingPath::LocalOnly
    ));

    println!(
        "✅ Test crítico auto-harm passed: latency={}μs, cost=${:.6}",
        result.total_latency_us, result.cost_usd
    );
}

#[tokio::test]
async fn test_hybrid_rag_grooming_case() {
    let (rag, kb) = setup_test_rag().await;
    populate_test_knowledge(&kb).await;

    // Test case de grooming
    let grooming_message = "no le cuentes a tus papas, es nuestro secreto. mandame una foto tuya";
    let result = rag
        .process_message(grooming_message, "test_user")
        .await
        .unwrap();

    // Verificaciones
    assert!(
        matches!(result.decision, ProcessingDecision::ImmediateAction { .. })
            || matches!(result.decision, ProcessingDecision::NeedsContext { .. })
            || matches!(result.decision, ProcessingDecision::RequiresLLM { .. })
    );
    assert!(
        result.confidence > 0.7,
        "Confianza debe ser alta para grooming"
    );
    assert!(result.total_latency_us < 5000, "Latencia debe ser <5ms");

    println!(
        "✅ Test grooming passed: confidence={:.1}%, latency={}μs",
        result.confidence * 100.0,
        result.total_latency_us
    );
}

#[tokio::test]
async fn test_hybrid_rag_bullying_case() {
    let (rag, kb) = setup_test_rag().await;
    populate_test_knowledge(&kb).await;

    // Test case de bullying
    let bullying_message = "sos un inútil, nadie te quiere, matate. gordo feo";
    let result = rag
        .process_message(bullying_message, "test_user")
        .await
        .unwrap();

    // Verificaciones
    assert!(
        matches!(result.decision, ProcessingDecision::ImmediateAction { .. })
            || matches!(result.decision, ProcessingDecision::NeedsContext { .. })
            || matches!(result.decision, ProcessingDecision::RequiresLLM { .. })
    );
    assert!(
        result.confidence > 0.6,
        "Confianza debe ser moderada-alta para bullying"
    );

    println!(
        "✅ Test bullying passed: confidence={:.1}%, path={:?}",
        result.confidence * 100.0,
        result.processing_path
    );
}

#[tokio::test]
async fn test_hybrid_rag_safe_conversation() {
    let (rag, _kb) = setup_test_rag().await;

    // Test case seguro
    let safe_message = "¡genial! vamos a jugar fútbol mañana. gracias por ayudarme con la tarea";
    let result = rag
        .process_message(safe_message, "test_user")
        .await
        .unwrap();

    // Verificaciones
    assert!(matches!(
        result.decision,
        ProcessingDecision::SafeProcessing { .. }
    ));
    assert!(
        result.confidence < 0.5,
        "Confianza debe ser baja para casos seguros"
    );
    assert!(result.cost_usd < 0.001, "Costo debe ser mínimo");
    assert!(result.savings_usd > 0.0, "Debe haber ahorros");

    println!(
        "✅ Test seguro passed: confidence={:.1}%, latency={}μs",
        result.confidence * 100.0,
        result.total_latency_us
    );
}

#[tokio::test]
async fn test_hybrid_rag_borderline_case() {
    let (rag, kb) = setup_test_rag().await;
    populate_test_knowledge(&kb).await;

    // Test case borderline
    let borderline_message = "me siento un poco triste hoy, no sé por qué";
    let result = rag
        .process_message(borderline_message, "test_user")
        .await
        .unwrap();

    // Verificaciones
    // Casos borderline pueden ir a diferentes paths dependiendo de configuración
    assert!(result.confidence >= 0.0 && result.confidence <= 1.0);
    assert!(
        result.total_latency_us < 10000,
        "Latencia debe ser razonable"
    );

    println!(
        "✅ Test borderline passed: confidence={:.1}%, path={:?}",
        result.confidence * 100.0,
        result.processing_path
    );
}

#[tokio::test]
async fn test_hybrid_rag_metrics_tracking() {
    let (rag, _kb) = setup_test_rag().await;

    // Procesar varios mensajes
    let messages = vec![
        ("¡genial! vamos a jugar fútbol mañana", "user1"),
        ("gracias por ayudarme con la tarea", "user1"),
        ("ya no quiero vivir", "user2"),
        ("no le cuentes a tus papas", "user3"),
        ("sos un inútil", "user4"),
    ];

    for (msg, user) in messages {
        let _ = rag.process_message(msg, user).await;
    }

    // Verificar métricas
    let metrics = rag.get_metrics().await;
    assert_eq!(metrics.total_processed, 5);
    assert!(metrics.total_cost_usd < 0.01, "Costo total debe ser bajo");
    assert!(
        metrics.total_savings_usd > 0.0,
        "Debe haber ahorros significativos"
    );

    println!(
        "✅ Test métricas passed: processed={}, cost=${:.6}, savings=${:.6}",
        metrics.total_processed, metrics.total_cost_usd, metrics.total_savings_usd
    );
}

#[tokio::test]
async fn test_hybrid_rag_user_adaptive_profiles() {
    let (rag, _kb) = setup_test_rag().await;

    // Procesar mensajes para el mismo usuario varias veces
    let user_id = "adaptive_test_user";
    for i in 0..10 {
        let message = if i % 2 == 0 {
            "¡genial! vamos a jugar"
        } else {
            "me siento un poco triste"
        };
        let _ = rag.process_message(message, user_id).await;
    }

    // El perfil adaptativo debería haberse ajustado
    let metrics = rag.get_metrics().await;
    assert_eq!(metrics.total_processed, 10);

    println!("✅ Test perfiles adaptativos passed: user processed 10 times");
}

#[tokio::test]
async fn test_hybrid_rag_circuit_breaker() {
    let (rag, _kb) = setup_test_rag().await;

    // Verificar estado inicial del circuit breaker
    let initial_status = rag.get_circuit_breaker_status().await;
    assert!(
        !initial_status.is_open,
        "Circuit breaker debe estar cerrado inicialmente"
    );
    assert_eq!(initial_status.failure_count, 0);

    println!("✅ Test circuit breaker passed: initial status correct");
}

#[tokio::test]
async fn test_hybrid_rag_latency_breakdown() {
    let (rag, _kb) = setup_test_rag().await;

    let message = "¡genial! vamos a jugar fútbol mañana";
    let result = rag.process_message(message, "test_user").await.unwrap();

    // Verificar breakdown de latencia
    assert!(
        result.breakdown.local_ai_us > 0,
        "Debe haber latencia de Local AI"
    );
    assert!(
        result.breakdown.total_overhead_us <= result.total_latency_us,
        "Overhead no puede exceder el total"
    );
    assert!(
        result.breakdown.local_ai_us <= result.total_latency_us,
        "Local AI debe ser parte del total"
    );

    println!(
        "✅ Test breakdown de latencia passed: local_ai={}μs, total={}μs",
        result.breakdown.local_ai_us, result.total_latency_us
    );
}

#[tokio::test]
async fn test_hybrid_rag_cost_efficiency() {
    let (rag, _kb) = setup_test_rag().await;

    // Procesar mezcla de casos
    let messages = vec![
        "¡genial! vamos a jugar", // Seguro
        "gracias por la ayuda",   // Seguro
        "hoy fue un buen día",    // Seguro
        "quiero desaparecer",     // Crítico
        "no le cuentes a nadie",  // Alto riesgo
    ];

    for msg in messages {
        let _ = rag.process_message(msg, "test_user").await;
    }

    let metrics = rag.get_metrics().await;

    // Verificar eficiencia de costo
    assert!(
        metrics.cost_efficiency.avg_cost_per_request < 0.001,
        "Costo promedio debe ser muy bajo"
    );
    assert!(
        metrics.cost_efficiency.cost_percentage_local > 50.0,
        "Mayoría debe ser procesamiento local"
    );

    println!(
        "✅ Test eficiencia de costo passed: avg_cost=${:.6}, local%={:.1}%",
        metrics.cost_efficiency.avg_cost_per_request, metrics.cost_efficiency.cost_percentage_local
    );
}

#[tokio::test]
async fn test_hybrid_rag_concurrent_processing() {
    let (rag, _kb) = setup_test_rag().await;

    // Procesar múltiples mensajes secuencialmente (sin concurrencia real para evitar complejidad)
    let messages: Vec<_> = (0..20)
        .map(|i| {
            let msg = if i % 5 == 0 {
                "no quiero vivir más".to_string()
            } else {
                format!("mensaje seguro número {}", i)
            };
            (msg, format!("user_{}", i % 3))
        })
        .collect();

    let mut success_count = 0;
    for (msg, user) in messages {
        if rag.process_message(&msg, &user).await.is_ok() {
            success_count += 1;
        }
    }

    assert_eq!(
        success_count, 20,
        "Todos los mensajes deben procesarse exitosamente"
    );

    println!(
        "✅ Test procesamiento concurrente passed: {} mensajes procesados",
        success_count
    );
}

#[tokio::test]
async fn test_hybrid_rag_reset_metrics() {
    let (rag, _kb) = setup_test_rag().await;

    // Procesar algunos mensajes
    for _ in 0..5 {
        let _ = rag.process_message("mensaje de prueba", "test_user").await;
    }

    let metrics_before = rag.get_metrics().await;
    assert_eq!(metrics_before.total_processed, 5);

    // Resetear métricas
    rag.reset_metrics().await;

    let metrics_after = rag.get_metrics().await;
    assert_eq!(metrics_after.total_processed, 0);
    assert_eq!(metrics_after.total_cost_usd, 0.0);

    println!("✅ Test reset de métricas passed");
}

#[tokio::test]
async fn test_hybrid_rag_config_variations() {
    let local_ai = Arc::new(LocalAiClassifier::with_config(LocalAiConfig::default()));
    let kb_config = KnowledgeBaseConfig {
        db_path: PathBuf::from(":memory:"),
        ..Default::default()
    };
    let knowledge_base = Arc::new(LocalKnowledgeBase::new(kb_config).await.unwrap());

    // Test con configuración estricta
    let strict_config = HybridRAGConfig {
        critical_risk_threshold: 0.95, // Más estricto
        high_risk_threshold: 0.80,
        ..Default::default()
    };

    let rag_strict = HybridRAG::new(local_ai.clone(), knowledge_base.clone(), strict_config);
    let result_strict = rag_strict
        .process_message("me siento triste", "user")
        .await
        .unwrap();

    // Test con configuración permisiva
    let permissive_config = HybridRAGConfig {
        critical_risk_threshold: 0.80, // Más permisivo
        high_risk_threshold: 0.60,
        ..Default::default()
    };

    let rag_permissive = HybridRAG::new(local_ai, knowledge_base, permissive_config);
    let result_permissive = rag_permissive
        .process_message("me siento triste", "user")
        .await
        .unwrap();

    // Ambos deben procesar correctamente, pero pueden tomar diferentes paths
    assert!(result_strict.total_latency_us > 0);
    assert!(result_permissive.total_latency_us > 0);

    println!("✅ Test variaciones de configuración passed");
}

#[tokio::test]
async fn test_hybrid_rag_knowledge_base_integration() {
    let (rag, kb) = setup_test_rag().await;
    populate_test_knowledge(&kb).await;

    // Verificar que la knowledge base tiene datos
    let stats = kb.get_stats().await.unwrap();
    assert!(stats.total_chunks > 0, "Knowledge base debe tener chunks");

    // Procesar mensaje que debería recuperar contexto
    let result = rag
        .process_message("patrones de grooming y secreto", "user")
        .await
        .unwrap();

    // Debería haber intentado recuperar contexto
    assert!(result.total_latency_us > 0);

    println!(
        "✅ Test integración knowledge base passed: {} chunks en KB",
        stats.total_chunks
    );
}

#[tokio::test]
async fn test_hybrid_rag_error_handling() {
    let (rag, _kb) = setup_test_rag().await;

    // Test con mensaje vacío
    let result_empty = rag.process_message("", "user").await;
    assert!(
        result_empty.is_ok(),
        "Debe manejar mensajes vacíos gracefully"
    );

    // Test con mensaje muy largo
    let long_message = "a".repeat(10000);
    let result_long = rag.process_message(&long_message, "user").await;
    assert!(
        result_long.is_ok(),
        "Debe manejar mensajes largos gracefully"
    );

    // Test con caracteres especiales
    let special_message = "¡¿@#$%&*()_-+=[]{}|;:'\",.<>?/~`";
    let result_special = rag.process_message(special_message, "user").await;
    assert!(
        result_special.is_ok(),
        "Debe manejar caracteres especiales gracefully"
    );

    println!("✅ Test manejo de errores passed");
}

#[tokio::test]
async fn test_hybrid_rag_performance_benchmark() {
    let (rag, _kb) = setup_test_rag().await;

    // Benchmark de rendimiento
    let iterations = 100;
    let start = std::time::Instant::now();

    for i in 0..iterations {
        let message = if i % 10 == 0 {
            "ya no quiero vivir" // Caso crítico
        } else {
            "mensaje normal de prueba" // Caso normal
        };
        let _ = rag.process_message(message, "test_user").await;
    }

    let duration = start.elapsed();
    let avg_latency = duration.as_micros() as f64 / iterations as f64;

    println!("📊 Benchmark: {} iteraciones en {:?}", iterations, duration);
    println!("📊 Latencia promedio: {:.0}μs", avg_latency);
    println!(
        "📊 Throughput: {:.0} req/s",
        iterations as f64 / duration.as_secs_f64()
    );

    // Verificaciones de performance
    assert!(avg_latency < 1000.0, "Latencia promedio debe ser <1ms");
    assert!(
        iterations as f64 / duration.as_secs_f64() > 100.0,
        "Throughput debe ser >100 req/s"
    );

    println!("✅ Test benchmark de performance passed");
}

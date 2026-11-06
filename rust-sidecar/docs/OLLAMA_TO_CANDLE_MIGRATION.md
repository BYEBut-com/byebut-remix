# Migración de Ollama a Candle Mistral

## Innovación Disruptiva (2026-11-02)

Este documento explica cómo migrar de OllamaClient a Candle Mistral para inferencia local sin Ollama.

## Motivación

**Problema**: Dependencia de Ollama que no tiene conocimiento específico ByeBut.

**Solución**:

1. Usar Candle para inferencia local directa (Mistral 7B GGUF)
2. Potenciar Cohesion Bridge para RAG real con AGENTS.md + código
3. Usar los 19 sistemas de training con datos reales

## Arquitectura

```
┌─────────────────────────────────────────────────────────────┐
│                    LLM Adapter                              │
│  ┌──────────────┐         ┌────────────────────────────┐  │
│  │   Ollama     │         │      Candle Mistral         │  │
│  │   (Legacy)   │         │      (Innovation)           │  │
│  └──────────────┘         └────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Cohesion Bridge                            │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  RAG Enhanced (AGENTS.md + código relevante)        │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Meta-Learning Engine                           │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Datos de ejecuciones reales + feedback loop         │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Migración Paso a Paso

### Paso 1: Reemplazar OllamaClient con LlmAdapter

**Antes (Ollama)**:

```rust
use byebut_sidecar::modules::ollama_client::{OllamaClient, OllamaConfig};

let config = OllamaConfig::default();
let client = OllamaClient::new(config);
let response = client.generate(prompt).await?;
```

**Después (Candle Mistral)**:

```rust
use byebut_sidecar::modules::llm_adapter::{LlmAdapter, LlmAdapterConfig};

let config = LlmAdapterConfig::default(); // Usa Candle Mistral por default
let adapter = LlmAdapter::new(config);
let response = adapter.generate(prompt).await?;
```

### Paso 2: Configurar Backend (Opcional)

Si necesitas cambiar entre Ollama y Candle:

```rust
// Usar Candle Mistral (default - innovación)
let adapter = LlmAdapter::with_candle();

// Usar Ollama (legacy)
let ollama_config = OllamaConfig::default();
let adapter = LlmAdapter::with_ollama(ollama_config);

// Cambiar backend en runtime
adapter.switch_backend(LlmBackend::CandleMistral).await;
```

### Paso 3: Integrar con Cohesion Bridge (RAG Enhanced)

```rust
use byebut_sidecar::modules::cohesion_bridge::CohesionBridge;
use byebut_sidecar::modules::byebut_rag_enhanced::{ByeButRagConfig, ByeButRagEnhanced};

// Configurar RAG Enhanced
let rag_config = ByeButRagConfig {
    agents_md_path: "AGENTS.md".into(),
    codebase_path: ".".into(),
    max_context_chunks: 10,
    similarity_threshold: 0.7,
};

let rag_enhanced = Arc::new(
    ByeButRagEnhanced::new(
        rag_config,
        knowledge_graph.clone(),
        cohesion_bridge.clone(),
        mistral_config,
    )
);

// Indexar conocimiento
rag_enhanced.index_knowledge().await?;

// Conectar a Cohesion Bridge
let cohesion_bridge = CohesionBridge::new(capture, knowledge_graph, cross_learning)
    .with_rag_enhanced(rag_enhanced);

// Usar RAG Enhanced
let answer = cohesion_bridge.query_rag_enhanced(query).await;
```

### Paso 4: Integrar con Meta-Learning Engine

```rust
use byebut_sidecar::modules::meta_learning_engine::LearningEngine;

// Procesar datos de ejecuciones reales
learning_engine.process_real_execution(
    execution_id,
    duration_ms,
    steps,
    success,
).await;

// Obtener patrones aprendidos
let patterns = learning_engine.get_execution_patterns().await;
println!("Accuracy: {:.1}%", patterns.average_accuracy);
println!("Anomaly rate: {:.1}%", patterns.anomaly_rate * 100.0);
```

## Archivos a Migrar

Los siguientes archivos usan OllamaClient y deberían migrarse a LlmAdapter:

1. `src/bin/architecture_innovation_ai.rs`
2. `src/interactive/voice_pipeline.rs`
3. `src/autonomous/subagents/code_generation_agent.rs`
4. `src/modules/media_generation/chat_editor.rs`
5. `src/modules/byebut_rag.rs`
6. `src/bin/test_rag_dataset.rs`
7. `src/bin/expand_dataset.rs`
8. `src/modules/presentation_agent/llm_client.rs`
9. `src/bin/test_byebut_rag.rs`
10. `src/bin/test_ollama_optimizations.rs`
11. `src/bin/test_ollama_client.rs`

## Estrategia de Migración

### Fase 1: Non-Breaking (Recommended)

- Crear LlmAdapter como wrapper compatible
- Dejar OllamaClient como dependencia legacy
- Configurar Candle Mistral como default para nuevos endpoints
- Permitir switch runtime entre backends

### Fase 2: Gradual Migration

- Migrar endpoints uno por uno
- Validar cada migración con tests
- Monitorear métricas de latencia y calidad

### Fase 3: Cleanup

- Remover OllamaClient cuando todos los endpoints estén migrados
- Deprecar código Ollama legacy
- Actualizar documentación

## Testing

Test de integración completo:

```bash
cd rust-sidecar
cargo run --bin test_candle_mistral
```

Este test verifica:

1. ✅ Candle Mistral: Inferencia local sin Ollama
2. ✅ RAG Enhanced: Knowledge específico ByeBut (AGENTS.md + código)
3. ✅ Meta-Learning: Datos de ejecuciones reales integrados
4. ✅ Cohesion Bridge: Todos los subsistemas conectados

## Beneficios

1. **Zero Ollama Dependency**: Inferencia 100% local con Candle
2. **Knowledge Específico ByeBut**: AGENTS.md + código relevante indexado
3. **Meta-Learning Potenciado**: Datos de ejecuciones reales integrados
4. **RAG Real**: Contexto específico del repo, no genérico
5. **Performance**: Elimina overhead de HTTP requests a Ollama
6. **Data Sovereignty**: Todo permanece local, zero egress

## Referencias

- `src/modules/candle_mistral.rs` - Motor de inferencia Candle
- `src/modules/byebut_rag_enhanced.rs` - RAG con knowledge ByeBut
- `src/modules/llm_adapter.rs` - Adapter para migración
- `src/modules/cohesion_bridge.rs` - Bridge de cohesión con RAG Enhanced
- `src/modules/meta_learning_engine.rs` - Meta-learning con datos reales
- `src/bin/test_candle_mistral.rs` - Test de integración completo

# Análisis de Dependencias - 42 Subagentes

**Fecha**: 2026-10-24
**Contexto**: Identificar dependencias entre rust-sidecar monolito y 42 subagentes para crear rust-shared-modules

---

## Estado Actual

**Evidencia**: `rust-autonomous-sidecar/src/subagents/mod.rs`

````rust
// NOTE: MVP - Subagents files copied but not yet integrated due to dependencies
// from rust-sidecar monolith. Will be integrated in Phase 2.

// pub mod agent_evolution;
// pub mod agent_mesh;
// pub mod agent_registry;
// ... (42 módulos comentados)

```text
**Conclusión**: Los 42 subagentes están copiados pero comentados porque dependen del monolito `rust-sidecar`.

---

## Análisis de Dependencias por Categoría

### 1. Módulos Core Compartidos (Alta Prioridad)

Estos módulos son usados por múltiples subagentes y deben ser movidos a `rust-shared-modules`:

#### 1.1 Intelligence Engine

- **Usado por**: CodeAnalysisAgent, InsightsAgent, CreativityAgent
- **Dependencias**: `rust-sidecar/src/modules/intelligence_engine.rs`
- **Funciones**: NLP child safety, análisis de sentimiento, detección de contenido
- **Prioridad**: ALTA

#### 1.2 Crypto Envelope

- **Usado por**: SecurityAgent, SecurityTestAgent
- **Dependencias**: `rust-sidecar/src/modules/crypto_envelope.rs`
- **Funciones**: ZK proofs, AES-256-GCM encryption, anti-replay
- **Prioridad**: ALTA

#### 1.3 CO2 Tracker

- **Usado por**: ESGImpactMarketingAgent (futuro)
- **Dependencias**: `rust-sidecar/src/modules/co2_tracker.rs`
- **Funciones**: Batch CO2 tracking, Merkle ESG certificates
- **Prioridad**: MEDIA

#### 1.4 Common Utils

- **Usado por**: Todos los subagentes
- **Dependencias**: `rust-sidecar/src/modules/common.rs`
- **Funciones**: Tipos comunes, utilidades, errores
- **Prioridad**: ALTA

#### 1.5 Web Search Bridge

- **Usado por**: InvestigationAgent, WebSearchAgent, StackOverflowAgent
- **Dependencias**: `rust-sidecar/src/modules/web_search_bridge.rs`
- **Funciones**: Búsqueda web con LRU cache, Brave Search API
- **Prioridad**: ALTA

#### 1.6 LLM Integration

- **Usado por**: CodeGenerationAgent, CreativityAgent, TechnologyAgent
- **Dependencias**: `rust-sidecar/src/modules/ollama_client.rs`
- **Funciones**: Ollama Client para CPU-only LLM
- **Prioridad**: ALTA

#### 1.7 Prediction Engine

- **Usado por**: PredictionsAgent, BusinessPredictor, PerformancePredictor
- **Dependencias**: `rust-sidecar/src/modules/unified_prediction_engine.rs`
- **Funciones**: Predicciones multi-dominio, learning loop
- **Prioridad**: ALTA

#### 1.8 Unified Knowledge Engine

- **Usado por**: InsightsAgent, TechnologyAgent, CreativityAgent
- **Dependencias**: `rust-sidecar/src/modules/unified_knowledge_engine.rs`
- **Funciones**: Fusión de conocimiento local + cloud
- **Prioridad**: ALTA

---

### 2. Módulos Específicos por Categoría de Subagentes

#### 2.1 Generator Subagents

- **CodeGeneratorAgent**: `code_generator.rs`, `code_generator_offline/`
- **FrontendGeneratorAgent**: `landing_generator.rs`
- **BackendGeneratorAgent**: `code_generator.rs`
- **TestGeneratorAgent**: `test_generator.rs`
- **DocGeneratorAgent**: `documentation_generator.rs`

#### 2.2 Prediction Subagents

- **CodeAnalysisAgent**: `typescript_analyzer.rs`
- **PredictionsAgent**: `prediction_engine.rs` (legacy)
- **InsightsAgent**: `imperial_intelligence_engine.rs`
- **WorkflowAgent**: `executor.rs`
- **CreativityAgent**: `unified_knowledge_engine.rs`
- **TechnologyAgent**: `technology_fusion_engine.rs`
- **MarketAgent**: `market_research_engine.rs`

#### 2.3 Testing Subagents

- **UnitTestAgent**: `testing.rs`
- **IntegrationTestAgent**: `testing.rs`
- **E2ETestAgent**: `testing.rs`
- **PerformanceTestAgent**: `perf_profiler.rs`
- **SecurityTestAgent**: `security_scanner.rs`

#### 2.4 Investigation Subagents

- **CodeSearchAgent**: `investigation.rs`
- **WebSearchAgent**: `web_search_bridge.rs`
- **StackOverflowAgent**: `web_search_bridge.rs`

#### 2.5 Learning Subagents

- **CrossAgentLearning**: `meta_learning_engine.rs`
- **PatternMiningAgent**: `learning_engine.rs`
- **EvolutionAgent**: `self_play_training.rs`

---

## Arquitectura de rust-shared-modules

### Estructura Propuesta

```rust-shared-modules/
├── Cargo.toml
├── src/
│   ├── lib.rs
│   ├── intelligence/
│   │   ├── mod.rs
│   │   └── engine.rs          # Mover desde rust-sidecar/src/modules/intelligence_engine.rs
│   ├── crypto/
│   │   ├── mod.rs
│   │   └── envelope.rs        # Mover desde rust-sidecar/src/modules/crypto_envelope.rs
│   ├── co2/
│   │   ├── mod.rs
│   │   └── tracker.rs         # Mover desde rust-sidecar/src/modules/co2_tracker.rs
│   ├── common/
│   │   ├── mod.rs
│   │   └── utils.rs           # Mover desde rust-sidecar/src/modules/common.rs
│   ├── web_search/
│   │   ├── mod.rs
│   │   └── bridge.rs          # Mover desde rust-sidecar/src/modules/web_search_bridge.rs
│   ├── llm/
│   │   ├── mod.rs
│   │   └── ollama.rs          # Mover desde rust-sidecar/src/modules/ollama_client.rs
│   ├── prediction/
│   │   ├── mod.rs
│   │   └── unified.rs         # Mover desde rust-sidecar/src/modules/unified_prediction_engine.rs
│   └── knowledge/
│       ├── mod.rs
│   └── unified.rs             # Mover desde rust-sidecar/src/modules/unified_knowledge_engine.rs
└── tests/
    └── integration_tests.rs

```text
### Cargo.toml

```toml
[package]
name = "rust-shared-modules"
version = "0.1.0"
edition = "2021"

[dependencies]
tokio = { version = "1.35", features = ["full"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
chrono = "0.4"
uuid = { version = "1.0", features = ["v4", "serde"] }
sqlx = { version = "0.7", features = ["runtime-tokio", "postgres", "uuid", "chrono", "json"] }
tracing = "0.1"
tracing-subscriber = "0.3"
regex = "1"
walkdir = "2"
async-trait = "0.1"

```text
---

## Plan de Acción Inmediato

### Paso 1: Crear rust-shared-modules

1. Crear directorio `rust-shared-modules/`
2. Crear `Cargo.toml` con dependencias base
3. Mover módulos core desde `rust-sidecar/src/modules/` a `rust-shared-modules/src/`
4. Implementar API pública para cada módulo
5. Escribir tests unitarios

### Paso 2: Actualizar rust-sidecar

1. Remover módulos movidos a `rust-shared-modules`
2. Agregar `rust-shared-modules` como dependencia en `rust-sidecar/Cargo.toml`
3. Actualizar imports en rust-sidecar para usar `rust_shared_modules::`
4. Verificar que rust-sidecar compila

### Paso 3: Descomentar subagentes en rust-autonomous-sidecar

1. Descomentar módulos en `rust-autonomous-sidecar/src/subagents/mod.rs`
2. Agregar `rust-shared-modules` como dependencia en `rust-autonomous-sidecar/Cargo.toml`
3. Actualizar imports en subagentes para usar `rust_shared_modules::`
4. Resolver compilation errors uno por uno
5. Verificar que rust-autonomous-sidecar compila

### Paso 4: Integrar Agent Registry

1. Integrar los 42 subagentes con Agent Registry
2. Actualizar registry para incluir todos los subagentes
3. Verificar que API `/api/v1/autonomous/agents` retorna 42 agentes

---

## Prioridad de Migración

### Fase 1: Core Modules (Semana 1-2)

1. `common.rs` - Base para todo
2. `intelligence_engine.rs` - Usado por múltiples subagentes
3. `crypto_envelope.rs` - Seguridad crítica
4. `web_search_bridge.rs` - Búsqueda web

### Fase 2: LLM & Prediction (Semana 3)

1. `ollama_client.rs` - LLM integration
2. `unified_prediction_engine.rs` - Predicciones
3. `unified_knowledge_engine.rs` - Conocimiento

### Fase 3: Domain-Specific (Semana 4)

1. `co2_tracker.rs` - ESG
2. `typescript_analyzer.rs` - Code analysis
3. Otros módulos específicos según necesidad

---

## Métricas de Éxito

- ✅ `rust-shared-modules` compila sin errores
- ✅ `rust-sidecar` compila sin errores después de migración
- ✅ `rust-autonomous-sidecar` compila sin errores después de migración
- ✅ Tests unitarios pasan con >90% coverage
- ✅ API `/api/v1/autonomous/agents` retorna 42 agentes

---

**Documento generado por**: Devin AI Agent
**Fecha**: 2026-10-24
**Estado**: DRAFT - Pendiente aprobación para implementación
````

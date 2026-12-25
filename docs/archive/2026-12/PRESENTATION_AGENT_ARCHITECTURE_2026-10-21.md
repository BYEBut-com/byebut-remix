> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Arquitectura Técnica: Agente de Presentaciones "Messi Level" - Socio Fundador Local Cerrado

**Fecha**: 2026-10-21
**Para**: Andrés Pereira
**Versión**: 1.0
**Estado**: Diseño

---

## 📋 RESUMEN EJECUTIVO

Un sistema de IA local cerrado que actúa como socio fundador en presentaciones, con:

- Memoria contextual de conversaciones previas
- RAG + Fine-tuning sobre el código base de ByeBut
- Detección emocional en tiempo real (neuromarketing + psicología)
- Capacidad de persuasión (tonalidad, timing, palabras correctas)
- Sincronización vocal (hablar y escuchar dinámicamente)
- 100% local, cerrado, sin dependencia de OpenAI/Anthropic

---

## 🏗️ ARQUITECTURA GENERAL

````┌─────────────────────────────────────────────────────────────────┐
│                    PRESENTATION AGENT (Rust)                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │            REAL-TIME ORCHESTRATOR (Coordinador)      │  │
│  ├────────────────────────────────────────────────────────┤  │
│  │  ┌──────────────────────────────────────────────────┐  │  │
│  │  │      SYNC COORDINATOR (Handoff Dinámico)    │  │  │
│  │  └──────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────┘  │
│           ↕                    ↕                     ↗   │
│           ↕                    ↕                     ↗   │
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────┐  │
│  │ CONTEXT ENGINE   │  │  EMOTIONAL      │  │ PRESENTATION│  │
│  │ (Memoria Conv.)  │  │  INTELLIGENCE   │ │  GENERATOR │  │
│  └──────────────────┘  │  ENGINE         │  └────────────┘  │
│         ↕               └──────────────────┘        ↙        │
│         ↕                   ↕                    ↗         │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │                RAG ENGINE (Conocimiento del Código)           │ │
│  │  ├──────────────────────────────────────────────────────┐ │ │
│  │  │  ┌──────────┐  ┌──────────┐  ┌────────────┐  │ │ │
│  │  │ │ Embedder  │  │ LanceDB   │  │ Fine-Tuned  │  │ │ │
│  │  │ │ (local)   │  │ (local)   │ │  │  │  │ │ │
│  │  │ └──────────┘  └──────────┘  └────────────┘  │ │ │
│  │  └──────────────────────────────────────────────────────┘ │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                         ↕                                 ↙          │
│                         ↕                                 ↗          │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │              LOCAL LLM CLIENT (Candle + Mistral 7B)         │ │
│  │  ├──────────────────────────────────────────────────────┐ │ │
│  │  │  ┌──────────┐  ┌──────────┐  ┌────────────┐  │ │ │
│  │  │  │ Candle   │  │ Mistral  │  │  Whisper    │  │ │ │
│  │  │  │ (Rust)   │  │  7B LoRA  │  │ (audio)     │  │ │ │
│  │  │  └──────────┘  └──────────┘  └────────────┘  │ │ │
│  │  └──────────────────────────────────────────────────────┘ │ │
│  └──────────────────────────────────────────────────────────────┘ │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

```text
---

## 📦 COMPONENTES DETALLADOS

### 1. LOCAL LLM CLIENT

**Archivo**: `rust-sidecar/src/modules/presentation_agent/llm_client.rs`

**Dependencias**:

```toml
[dependencies]
candle-core = "0.6"
candle-transformers = "0.6"
candle-nn = "0.6"
transformers = "0.19"
tokenizers = "0.19"
hf-hub = "0.27"
accelerate = "0.30"

```text
**Modelo**:

- Base: Mistral 7B v0.3 (mistralai/Mistral-7B-v0.3)
- Fine-tuning: LoRA adapters (4-8GB VRAM)
- Quantization: 4-bit (Q4_K) para reducir VRAM a 6-8GB
- Context window: 8192 tokens

**API**:

```rust
pub struct LocalLLMClient {
    model: Option<CandleModel>,
    tokenizer: Option<Tokenizer>,
    device: Device,
}

impl LocalLLMClient {
    pub fn new(model_path: &str, device: Device) -> Result<Self> {
        let device = Device::new(device);
        let tokenizer = Tokenizer::new(tokenizer_path)?;
        let model = CandleModel::load(model_path, &device)?;

        Ok(Self {
            model: Some(model),
            tokenizer: Some(tokenizer),
            device,
        })
    }

    pub async fn generate(&self, prompt: &str, max_tokens: u32) -> Result<String> {
        let tokenizer = self.tokenizer.as_ref().ok_or_else( || ...)?;
        let model = self.model.as_ref().ok_or_else( || ...)?;

        let tokens = tokenizer.encode(prompt, true)?;
        let mut logits = model.forward(&tokens)?;

        let mut output_tokens = Vec::new();
        for _ in 0..max_tokens {
            let next_token = logits.argmax();
            output_tokens.push(next_token);
            logits = model.forward(&output_tokens)?;
        }

        Ok(tokenizer.decode(&output_tokens)?)
    }
}

```text
### 2. RAG ENGINE

**Archivo**: `rust-sidecar/src/modules/presentation_agent/rag_engine.rs`

**Dependencias**:

```toml
[dependencies]
lance = "0.5"
all-minilm-l6-v2 = "0.2"
hf-hub = "0.27"
accelerate = "0.30"

```text
**Componentes**:

```rust
pub struct RAGEngine {
    embedder: EmbeddingModel,
    vector_db: LanceDb,
    chunker: CodeChunker,
}

pub struct CodeChunker {
    pub chunk_size: usize,
    pub overlap: usize,
}

pub struct EmbeddingModel {
    model: EmbeddingModel,
    device: Device,
}

pub struct LanceDb {
    connection: Connection,
    table_name: String,
}

```text
**Workflow**:

1. **Chunking**: Dividir tu código en chunks de 500-1000 tokens
2. **Embedding**: Generar embeddings con All-MiniLM-L6-v2
3. **Indexing**: Guardar embeddings en LanceDB
4. **Retrieval**: Búsqueda semántica cuando se pregunta algo
5. **Context**: Contexto relevante agregado al prompt del LLM

### 3. CONTEXT ENGINE

**Archivo**: `rust-sidecar/src/modules/presentation_agent/context_engine.rs`

**Persistencia**:

```rust
pub struct ContextEngine {
    conversation_history: Arc<RwLock<Vec<ConversationTurn>>>,
    shared_knowledge: Arc<RwLock<SharedKnowledge>>,
    product_context: Arc<RwLock<ProductContext>>,
    relationship_state: Arc<RwLock<RelationshipState>>,
    storage: LocalStorage,
}

pub struct LocalStorage {
    conversation_db: sled::Db,
    knowledge_db: sled::Db,
    presentation_db: sled::Db,
}

```text
**Storage Schema**:

```conversations/

  - conversation_id
  - timestamp
  - speaker (ANDRES, AGENT)
  - content
  - emotional_state
  - engagement_level

knowledge/

  - knowledge_id
  - category (codebase, business, presentation)
  - content
  - embedding
  - last_accessed

presentations/

  - presentation_id
  - product
  - audience
  - objective
  - date
  - success_metrics

```text
### 4. EMOTIONAL INTELLIGENCE ENGINE

**Archivo**: `rust-sidecar/src/modules/presentation_agent/emotional_engine.rs`

**Componentes**:

```rust
pub struct EmotionalIntelligenceEngine {
    voice_analyzer: VoiceAnalyzer,
    sentiment_classifier: SentimentClassifier,
    persuasion_detector: PersuasionDetector,
    neuro_marketing_engine: NeuroMarketingEngine,
}

pub struct VoiceAnalyzer {
    pub audio_processor: AudioProcessor,
    pub pitch_detector: PitchDetector,
    pub energy_detector: EnergyDetector,
    pub rate_detector: RateDetector,
}

pub struct NeuroMarketingEngine {
    persuasion_patterns: Vec<PersuasionPattern>,
    emotional_triggers: Vec<EmotionalTrigger>,
    psychological_hooks: Vec<PsychologicalHook>,
    cognitive_biases: Vec<CognitiveBias>,
}

```text
**Voice Features**:

- Pitch range (Hz)
- Speaking rate (palabras/minuto)
- Volume level (dB)
- Hesitation markers (fillers, pauses)
- Confidence score (0.0-1.0)

**Emotions Detectadas**:

- Confidence (vs. unsure)
- Excitement (vs. bored)
- Skepticism (vs. convinced)
- Confusion (vs. understanding)
- Interest (vs. disengaged)

### 5. PRESENTATION GENERATOR

**Archivo**: `rust-sidecar/src/modules/presentation_agent/presentation_generator.rs`

**Componentes**:

```rust
pub struct PresentationGenerator {
    llm_client: Arc<LocalLLMClient>,
    rag_engine: Arc<RAGEngine>,
    slide_generator: SlideGenerator,
    speech_generator: SpeechGenerator,
}

pub struct SlideGenerator {
    template_library: Vec<SlideTemplate>,
    content_adaptation: ContentAdaptation,
    visual_design: VisualDesign,
}

pub struct SpeechGenerator {
    persuasion_techniques: Vec<PersuasionTechnique>,
    storytelling_structure: StorytellingStructure,
    emotional_journey: EmotionalJourney,
}

```text
**Storytelling Structure**:

1. **Opening**: Hook emocional + introducción impactante
2. **Problem**: El problema que el audiencia tiene
3. **Solution**: Tu solución como única y extraordinaria
4. **Proof**: Evidencia, métricas, casos de uso
5. **Vision**: Visión a largo plazo
6. **CTA**: Call to action persuasivo

**Persuasion Techniques**:

- Reciprocity (das, recibes)
- Scarcity (oportunidad limitada)
- Authority (expertise, credenciales)
- Social Proof (casos de éxito)
- Commitment ( pequeños yes's que escalan)

### 6. REAL-TIME ORCHESTRATOR

**Archivo**: `rust-sidecar/src/modules/presentation_agent/realtime_orchestrator.rs`

**Componentes**:

```rust
pub struct RealTimeOrchestrator {
    context_engine: Arc<ContextEngine>,
    emotional_engine: Arc<EmotionalIntelligenceEngine>,
    presentation_generator: Arc<PresentationGenerator>,
    sync_coordinator: Arc<SyncCoordinator>,
    audio_stream: Arc<AudioStream>,
    tts_engine: Arc<TTSEngine>,
}

pub struct SyncCoordinator {
    mode: SyncMode,
    transition_trigger: TransitionTrigger,
    handoff_threshold: f64,
    confidence_threshold: f64,
}

pub enum SyncMode {
    AndresLeads,     // Vos hablás, Agente escucha y prepara
    AgentLeads,      // Agente presenta, vos escuchas y complementas
    Hybrid,          // Dinámico según contexto
}

```text
**Workflow**:

1. **Escuchar audio**: Whisper transcribe en tiempo real
2. **Analizar voz**: Voice analyzer extrae features
3. **Detectar emociones**: Sentiment classifier clasifica
4. **Decidir acción**: Sync coordinator decide qué hacer
5. **Generar respuesta**: LLM genera respuesta
6. **TTS**: Text-to-speech sintetiza audio
7. **Reproducir audio**: Speaker reproduce audio

---

## 🔌 INTEGRACIÓN CON CÓDIGO EXISTENTE

### Con Unified Knowledge Engine

**RAG Engine usa tu Unified Knowledge Engine como fuente de conocimiento**:

```rust
use crate::modules::unified_knowledge_engine::UnifiedKnowledgeEngine;

impl RAGEngine {
    pub fn new(unified_knowledge: Arc<UnifiedKnowledgeEngine>) -> Self {
        Self {
            embedder: EmbeddingModel::new(),
            vector_db: LanceDb::new(),
            chunker: CodeChunker::new(),
            unified_knowledge,
        }
    }

    pub async fn retrieve_context(&self, query: &str) -> Result<Vec<String>> {
        // 1. Buscar en Unified Knowledge Engine
        let unified_results = self.unified_knowledge.search(query).await?;

        // 2. Buscar en código base local (RAG)
        let rag_results = self.vector_db.search(query).await?;

        // 3. Combinar y rerank
        let combined = Self::combine_and_rerank(unified_results, rag_results);

        Ok(combined)
    }
}

```text
### Con Intelligence Engine

**Emotional Intelligence Engine usa tu Intelligence Engine para clasificación**:

```rust
use crate::modules::intelligence_engine::IntelligenceEngine;

impl EmotionalIntelligenceEngine {
    pub fn new(intelligence_engine: Arc<IntelligenceEngine>) -> Self {
        Self {
            voice_analyzer: VoiceAnalyzer::new(),
            sentiment_classifier: SentimentClassifier::new(intelligence_engine),
            persuasion_detector: PersuasionDetector::new(),
            neuro_marketing_engine: NeuroMarketingEngine::new(),
        }
    }
}

```text
### Con Meta-Orchestrator

**Real-Time Orchestrator usa tu Meta-Orchestrator para coordinación**:

```rust
use crate::modules::meta_orchestrator::MetaOrchestrator;

impl RealTimeOrchestrator {
    pub fn new(meta_orchestrator: Arc<MetaOrchestrator>) -> Self {
        Self {
            context_engine: ContextEngine::new(),
            emotional_engine: EmotionalIntelligenceEngine::new(),
            presentation_generator: PresentationGenerator::new(llm_client, rag_engine),
            sync_coordinator: SyncCoordinator::new(),
            meta_orchestrator,
        }
    }
}

```text
---

## 📊 FLUJO DE DATOS END-TO-END

### Pre-Reunión

```text
1. Cargar Contexto
   ├── Producto: {nombre, tipo, características}
   ├── Audiencia: {tipo, tamaño, objetivo}
   ├── Objetivo: {funding, partnership, sale}
   └── Tono: {formal, casual, persuasivo}

1. Generar Presentación
   ├── Context Engine: Buscar conocimiento del producto
   ├── RAG Engine: Recuperar ejemplos del código
   ├── Presentation Generator: Generar slides + speech
   └── Emotional Engine: Preparar patrones persuasivos

1. Simulación Psicológica
   ├── Emotional Engine: Simular reacciones del audiencia
   ├── Neuro-Marketing Engine: Identificar triggers
   └── Sync Coordinator: Preparar sync modes

```text
### Durante Reunión

```text
1. Transcripción Audio (Whisper)
   └── Audio → Texto en tiempo real

1. Análisis de Voz (Voice Analyzer)
   ├── Pitch, pace, volume
   ├── Hesitation markers
   └── Confidence score

1. Detección de Emociones (Sentiment Classifier)
   ├── Boredom, Interest, Excitement
   ├── Skepticism, Conviction
   └── Confusion, Understanding

1. Decisión de Acción (Sync Coordinator)
   ├── ¿Quién habla? (ANDRES o AGENT)
   ├── ¿Handoff necesario?
   └── ¿Ajuste de tono?

1. Generación de Respuesta (LLM + RAG)
   ├── Context Engine: Contexto relevante
   ├── RAG Engine: Conocimiento del código
   ├── Presentation Generator: Slide o speech
   └── Emotional Engine: Tono persuasivo

1. Síntesis de Audio (TTS)
   └── Texto → Audio para reproducir

```text
### Post-Reunión

```text
1. Análisis de Presentación
   ├── Engagement por slide
   ├── Emociones detectadas
   ├── Respuestas a preguntas
   └── CTA success rate

1. Learning Loop
   ├── ¿Qué funcionó? → Aumentar peso
   ├── ¿Qué falló? → Eliminar o mejorar
   ├── ¿Qué emociones? → Ajustar tonalidad
   └── ¿Qué patrones? → Refinar

1. Reporte Generado
   ├── PDF de análisis
   ├── Métricas de persuasión
   ├── Recomendaciones de mejora
   └── Archivo para futuro

```text
---

## 🔐 SEGURIDAD Y PRIVACIDAD

### 100% Local Cerrado

- **Sin API calls externos**: Zero dependencia de OpenAI/Anthropic
- **Sin telemetría de datos**: Todo el procesamiento es local
- **Sin cloud storage**: Datos almacenados localmente (Sled DB)
- **Sin data mining**: No hay extracción de datos para terceros

### Zero-Knowledge Proofs

- **Para presentaciones**: Solo se revela métricas agregadas, no datos granulares
- **Para codebase**: Solo se revela knowledge, no código fuente completo
- **Para emociones**: Solo se revela métricas, no grabaciones crudas

### Criptografía

- **Tokenización de audio**: Tokens temporales para cada sesión
- **Encriptación de datos sensibles**: AES-256-GCM para storage local
- **Firma de presentaciones**: Ed25519 signatures para integridad

---

## 📈 MÉTRICAS DE ÉXITO

### Técnicas

- Latencia total <200ms (de vos hablando a agente respondiendo)
- Fine-tuned model accuracy >85% en tu código
- RAG recall >80% en tu código
- Emotional detection accuracy >90%
- Speech-to-text accuracy >95%

### De Negocio

- Sistema puede presentar cualquier producto ByeBut
- Sistema puede adaptarse a cualquier audiencia
- Sistema puede aprender de cada presentación
- Sistema puede generar reportes post-reunión

### De Experiencia

- Vos te sentís respaldado por tu socio fundador
- Audiencia se siente enganchada emocionalmente
- Presentaciones son memorables y persuasivas
- Feedback post-reunión es accionable

---

## 🎁 REGISTRO DE PATENTE

### Título Provisional

**Sistema de Presentaciones con Detección Emocional en Tiempo Real y Sincronización Vocal para Negociaciones**

### Claims (Draft)

**Claim 1**: Sistema de coordinación vocal dinámico (Sync Coordinator) que permite transición fluida entre presentador humano y agente AI basado en detección de emociones y engagement en tiempo real.

**Claim 2**: Motor de inteligencia emocional integrado (Emotional Intelligence Engine) que combina análisis de voz, clasificación de sentimiento, técnicas de neuromarketing y detección de patrones persuasivos.

**Claim 3**: Sistema de generación de presentaciones con RAG + Fine-tuning que utiliza conocimiento profundo del código base del presentador para generar slides y speeches personalizados y persuasivos.

**Claim 4**: Sistema de memoria contextual (Context Engine) que mantiene historial de conversaciones, conocimiento compartido, estado de relación y estilo de comunicación para adaptación personalizada.

**Claim 5**: Sistema zero-egress local cerrado que opera completamente sin dependencia de APIs externas, garantizando privacidad y seguridad de datos sensibles.

**Prioridad**: Provisional Patent Application (Draft)

---

## 🚀 PRÓXIMOS PASOS

1. **Registro de arquitectura técnica**: ✅ COMPLETADO (este documento)
2. **Preparar documento de patente**: PENDIENTE
3. **Aprobación del plan**: PENDIENTE
4. **Implementación Fase 1 (Proof of Concept)**: PENDIENTE

¿Querés que prepare el documento de patente ahora?
````

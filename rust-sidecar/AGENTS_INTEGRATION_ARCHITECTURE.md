# Arquitectura de Integración Multiagente - ByeBut

**Visión:** Sistema autónomo unificado donde agentes tienen acceso completo al conocimiento del proyecto, aprenden del historial, se comunican entre sí, y evolucionan el código.

## Estado Actual (Gap Analysis)

### Sistemas Existentes (No Conectados)

1. **ProjectKnowledgeBase** (`src/project_knowledge.rs`)
   - ✅ Escanea documentación del proyecto
   - ✅ Clasifica documentos por categoría
   - ✅ Indexa topics y módulos relevantes
   - ❌ NO está conectado a los sistemas de agentes
   - ❌ NO tiene acceso al código fuente
   - ❌ NO aprende del historial de commits

2. **MultiAgentSystem** (`src/swarm/multi_agent_system.rs`)
   - ✅ Agentes especializados (Architect, Developer, Reviewer, Security, etc.)
   - ✅ Sistema de comunicación entre agentes
   - ✅ Patrones de colaboración (Hierarchical, PeerToPeer, Swarm, etc.)
   - ❌ NO tiene acceso al ProjectKnowledgeBase
   - ❌ NO conoce el código del proyecto
   - ❌ NO tiene contexto del historial

3. **SwarmOrchestrator** (`src/swarm/orchestrator.rs`)
   - ✅ Sistema de enjambre funcionando
   - ✅ Agentes específicos (CurfewAgent, Co2Agent, SecurityAgent, etc.)
   - ✅ Control de nivel de autonomía
   - ❌ NO integrado con MultiAgentSystem
   - ❌ Sin acceso al conocimiento del proyecto

## Arquitectura Propuesta

### Componentes Principales

```
┌─────────────────────────────────────────────────────────────┐
│                   UNIFIED AGENT SYSTEM                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         KNOWLEDGE LAYER (Context & Memory)           │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │  • ProjectKnowledgeBase (Docs + Architecture)        │  │
│  │  • CodeKnowledgeBase (Source code + AST analysis)     │  │
│  │  • HistoryKnowledgeBase (Commits + Decisions)        │  │
│  │  • RuntimeMemory (Agent experiences + Learnings)     │  │
│  └──────────────────────────────────────────────────────┘  │
│                           ↓                                  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         INTEGRATION LAYER (Bridges & Orchestration)  │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │  • KnowledgeBridge (KB ↔ Agent Systems)              │  │
│  │  • UnifiedOrchestrator (Swarm + MultiAgent coordination)│
│  │  • CommunicationBus (Inter-agent messaging)           │  │
│  │  • DecisionEngine (Autonomous decision making)       │  │
│  └──────────────────────────────────────────────────────┘  │
│                           ↓                                  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         AGENT LAYER (Specialized Agents)              │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │  • MultiAgentSystem (Architect, Developer, Security) │  │
│  │  • SwarmOrchestrator (Curfew, CO2, Domain agents)    │  │
│  │  • AutonomousAgents (Self-improvement, Learning)    │  │
│  │  • CodeEvolutionAgents (Refactoring, Optimization)   │  │
│  └──────────────────────────────────────────────────────┘  │
│                           ↓                                  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         EXECUTION LAYER (Code & System Actions)       │  │
│  ├──────────────────────────────────────────────────────┤  │
│  │  • CodeExecutor (Safe code execution)                 │  │
│  │  • FileWatcher (Detect code changes)                  │  │
│  │  • GitIntegration (Commit history analysis)           │  │
│  │  • SystemActions (Controlled system operations)      │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 1. Knowledge Layer (Capa de Conocimiento)

#### 1.1 ProjectKnowledgeBase (Expandir)
- **Actual:** Solo documentación markdown
- **Expandir a:**
  - Código fuente (análisis AST)
  - Historial de git (commits, decisiones)
  - Archivos de configuración
  - Tests y especificaciones

```rust
pub struct UnifiedKnowledgeBase {
    pub docs: ProjectKnowledgeBase,
    pub code: CodeKnowledgeBase,      // NUEVO
    pub history: HistoryKnowledgeBase, // NUEVO
    pub runtime: RuntimeMemory,        // NUEVO
}
```

#### 1.2 CodeKnowledgeBase (NUEVO)
```rust
pub struct CodeKnowledgeBase {
    // Indexar todo el código fuente
    pub modules: HashMap<String, CodeModule>,
    pub functions: HashMap<String, FunctionInfo>,
    pub dependencies: HashMap<String, DependencyInfo>,
    pub ast_index: ASTIndex,
    pub relationships: CodeRelationshipGraph,
}

pub struct CodeModule {
    pub path: String,
    pub language: String,
    pub functions: Vec<FunctionInfo>,
    pub types: Vec<TypeInfo>,
    pub imports: Vec<String>,
    pub complexity: f64,
    pub test_coverage: f64,
}
```

#### 1.3 HistoryKnowledgeBase (NUEVO)
```rust
pub struct HistoryKnowledgeBase {
    pub commits: Vec<CommitInfo>,
    pub decisions: Vec<DecisionRecord>,
    pub patterns: Vec<CodePattern>,
    pub author_profiles: HashMap<String, AuthorProfile>,
}

pub struct CommitInfo {
    pub hash: String,
    pub message: String,
    pub changes: Vec<FileChange>,
    pub timestamp: DateTime<Utc>,
    pub author: String,
    pub decisions: Vec<String>, // What decisions were made
}
```

#### 1.4 RuntimeMemory (NUEVO)
```rust
pub struct RuntimeMemory {
    pub agent_experiences: Vec<AgentExperience>,
    pub successful_patterns: Vec<SuccessfulPattern>,
    pub failed_attempts: Vec<FailedAttempt>,
    pub learned_thresholds: HashMap<String, f64>,
}
```

### 2. Integration Layer (Capa de Integración)

#### 2.1 KnowledgeBridge (NUEVO)
```rust
pub struct KnowledgeBridge {
    knowledge_base: Arc<UnifiedKnowledgeBase>,
    llm_client: Arc<AdvancedLLMClient>,
}

impl KnowledgeBridge {
    // Dar contexto a agentes desde el knowledge base
    pub async fn get_context_for_agent(&self, 
        agent_role: AgentRole, 
        task: &AgentTask
    ) -> DecisionContext {
        // Consultar todas las fuentes de conocimiento
        // y generar contexto enriquecido para el agente
    }
    
    // Aprender de las decisiones de los agentes
    pub async fn learn_from_decision(&self, 
        decision: &AgentDecision
    ) {
        // Actualizar RuntimeMemory con experiencias
    }
}
```

#### 2.2 UnifiedOrchestrator (NUEVO)
```rust
pub struct UnifiedOrchestrator {
    swarm_orchestrator: SwarmOrchestrator,
    multi_agent_system: MultiAgentSystem,
    knowledge_bridge: Arc<KnowledgeBridge>,
    communication_bus: Arc<CommunicationBus>,
}

impl UnifiedOrchestrator {
    // Coordinar ambos sistemas de agentes
    pub async fn coordinate_task(&self, task: UnifiedTask) -> Vec<AgentDecision> {
        // 1. Obtener contexto del KnowledgeBridge
        let context = self.knowledge_bridge.get_context_for_task(&task).await;
        
        // 2. Decidir qué sistema usar (Swarm vs MultiAgent)
        let system = self.select_agent_system(&task, &context);
        
        // 3. Ejecutar con contexto enriquecido
        match system {
            AgentSystem::Swarm => self.swarm_orchestrator.dispatch(...).await,
            AgentSystem::MultiAgent => self.multi_agent_system.execute_task(...).await,
        }
    }
}
```

#### 2.3 CommunicationBus (NUEVO)
```rust
pub struct CommunicationBus {
    channels: HashMap<String, mpsc::UnboundedSender<AgentMessage>>,
    message_history: Arc<RwLock<Vec<MessageHistory>>>,
}

impl CommunicationBus {
    // Comunicación entre agentes de diferentes sistemas
    pub async fn send_cross_system_message(&self, 
        from: AgentId, 
        to: AgentId, 
        message: UnifiedMessage
    ) {
        // SwarmOrchestrator ↔ MultiAgentSystem communication
    }
}
```

### 3. Agent Layer (Capa de Agentes)

#### 3.1 Agentes Conectados al Knowledge Base

**Architect Agent:**
```rust
pub async fn process_architect_task(&self, task: &AgentTask) -> Result<String> {
    // ANTES: Solo usaba LLM genérico
    // AHORA: Tiene acceso a toda la arquitectura del proyecto
    
    let context = self.knowledge_bridge
        .get_context_for_agent(AgentRole::Architect, task)
        .await;
    
    // Conoce la arquitectura existente, patrones, restricciones
    let system_prompt = format!(
        "You are the architect of ByeBut. Here is the current architecture:\n{}\n
         Here are relevant decisions from history:\n{}\n
         Design considering these constraints.",
        context.architectural_overview,
        context.historical_decisions
    );
    
    self.llm_client.generate_with_context(system_prompt, &task.description).await
}
```

**Developer Agent:**
```rust
pub async fn process_developer_task(&self, task: &AgentTask) -> Result<String> {
    let context = self.knowledge_bridge
        .get_context_for_agent(AgentRole::Developer, task)
        .await;
    
    // Conoce el código existente, estilo, patrones
    let code_context = context.code_knowledge.get_relevant_code(&task.description);
    
    // Genera código consistente con el existente
    self.llm_client.generate_code_with_context(
        &code_context.language,
        &task.description,
        Some(&code_context.existing_code),
        Some(&code_context.style_guide)
    ).await
}
```

**Security Agent:**
```rust
pub async fn process_security_task(&self, task: &AgentTask) -> Result<String> {
    let context = self.knowledge_bridge
        .get_context_for_agent(AgentRole::Security, task)
        .await;
    
    // Conoce historial de vulnerabilidades, patrones seguros
    let security_history = context.history.get_security_patterns();
    
    let analysis = self.llm_client.analyze_code_with_security_context(
        &task.context.get("code").unwrap(),
        &security_history
    ).await;
    
    Ok(format!("Security Analysis with project context:\n{}", analysis))
}
```

### 4. Execution Layer (Capa de Ejecución)

#### 4.1 CodeKnowledgeBase Scanner (NUEVO)
```rust
pub struct CodeScanner {
    pub async fn scan_project(&mut self) -> Result<CodeKnowledgeBase> {
        // 1. Scan all source files
        let source_files = self.find_source_files().await?;
        
        // 2. Parse and analyze each file
        for file in source_files {
            let ast = self.parse_file(&file).await?;
            let module = self.extract_module_info(&ast);
            self.code_base.modules.insert(file.path, module);
        }
        
        // 3. Build relationship graph
        self.build_relationship_graph().await?;
        
        Ok(self.code_base.clone())
    }
}
```

#### 4.2 GitIntegration (NUEVO)
```rust
pub struct GitIntegration {
    pub async fn analyze_history(&self) -> Result<HistoryKnowledgeBase> {
        // 1. Get commit history
        let commits = self.get_commit_history().await?;
        
        // 2. Extract decisions from commit messages
        for commit in commits {
            let decisions = self.extract_decisions(&commit.message);
            self.history_knowledge.decisions.extend(decisions);
        }
        
        // 3. Build author profiles
        self.build_author_profiles().await?;
        
        Ok(self.history_knowledge.clone())
    }
}
```

## Pipeline de Implementación

### Fase 1: Knowledge Integration (Foundation)
1. Expandir `ProjectKnowledgeBase` → `UnifiedKnowledgeBase`
2. Implementar `CodeKnowledgeBase` con scanner de código
3. Implementar `HistoryKnowledgeBase` con integración git
4. Implementar `RuntimeMemory` para aprendizaje continuo

### Fase 2: Bridge Layer (Connection)
5. Implementar `KnowledgeBridge` para conectar KB con agentes
6. Expandir agentes para usar contexto del KnowledgeBridge
7. Implementar `UnifiedOrchestrator` para coordinar sistemas
8. Implementar `CommunicationBus` para comunicación cross-system

### Fase 3: Autonomous Execution (Intelligence)
9. Implementar `CodeScanner` para análisis continuo de código
10. Implementar `GitIntegration` para aprendizaje del historial
11. Implementar sistema de auto-evolución de código
12. Implementar sistema de aprendizaje de patrones

### Fase 4: Monitoring & Control (Safety)
13. Implementar interfaz de monitoreo de agentes
14. Implementar sistema de aprobación de cambios
15. Implementar rollback automático
16. Implementar métricas de efectividad de agentes

## Ejemplo de Flujo Completo

```
1. USUARIO: "Optimizar el rendimiento del módulo de curfew"

2. UnifiedOrchestrator:
   - KnowledgeBridge.get_context_for_task("curfew performance")
   - Contexto: 
     * Código actual de curfew_engine.rs
     * Historial de optimizaciones previas
     * Documentación de arquitectura
     * Patrones de rendimiento exitosos

3. Selección de agentes:
   - Architect Agent (analizar arquitectura)
   - Developer Agent (implementar optimización)
   - Analyst Agent (analizar rendimiento)
   - Security Agent (verificar seguridad)

4. Comunicación entre agentes:
   - Architect → Developer: "Aquí está la arquitectura optimizada"
   - Developer → Analyst: "Implementé cambios, analiza rendimiento"
   - Analyst → Security: "Rendimiento mejorado 40%, verifica seguridad"
   - Security → Orchestrator: "Cambios seguros, aprobar"

5. Ejecución controlada:
   - CodeExecutor aplica cambios en sandbox
   - Tests ejecutan automáticamente
   - Si éxito: commit con mensaje generado por agente
   - Si fallo: rollback automático + aprendizaje

6. Aprendizaje:
   - RuntimeMemory registra experiencia exitosa
   - HistoryKnowledgeBase actualiza patrones
   - Agentes mejoran sus thresholds
```

## Archivos a Crear/Modificar

### Nuevos Archivos
- `src/knowledge/unified_knowledge_base.rs`
- `src/knowledge/code_knowledge_base.rs`
- `src/knowledge/history_knowledge_base.rs`
- `src/knowledge/runtime_memory.rs`
- `src/integration/knowledge_bridge.rs`
- `src/integration/unified_orchestrator.rs`
- `src/integration/communication_bus.rs`
- `src/execution/code_scanner.rs`
- `src/execution/git_integration.rs`

### Archivos a Modificar
- `src/project_knowledge.rs` → Integrar con UnifiedKnowledgeBase
- `src/swarm/multi_agent_system.rs` → Conectar a KnowledgeBridge
- `src/swarm/orchestrator.rs` → Integrar con UnifiedOrchestrator
- `src/main.rs` → Inicializar sistema unificado
- `src/api/` → Nuevos endpoints para control del sistema

## Beneficios Esperados

1. **Agentes con contexto completo:** Conocen todo el proyecto antes de decidir
2. **Aprendizaje continuo:** Mejoran con cada decisión/commit
3. **Colaboración inteligente:** Agentes especializados trabajan juntos
4. **Auto-evolución:** El sistema mejora su propio código
5. **Seguridad:** Decisiones basadas en historial y patrones probados
6. **Eficiencia:** Reutilización de conocimiento acumulado

## Próximos Pasos

1. ✅ Análisis completado
2. 🔄 Diseñar arquitectura detallada (este documento)
3. ⏭️ Implementar Phase 1: Knowledge Integration
4. ⏭️ Implementar Phase 2: Bridge Layer  
5. ⏭️ Implementar Phase 3: Autonomous Execution
6. ⏭️ Implementar Phase 4: Monitoring & Control
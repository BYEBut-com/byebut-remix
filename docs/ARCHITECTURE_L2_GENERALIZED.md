# Architecture L2 Generalized — Domain-Autonomous Delegation System

**Fecha**: 2026-11-08  
**Basado en**: Sistema de Delegación Autónomo UX/UI (execution_id: 20261108_153328)  
**Objetivo**: Generalizar el sistema de delegación autónomo para aplicarlo a cualquier L2 (backend, frontend, blockchain, deploys, etc.)

---

## Executive Summary

El sistema de delegación autónomo demostrado en UX (6 fases, 430 stories, 76 groups de dedup, 6 touch gestures) puede generalizarse a cualquier dominio. La arquitectura de 4 layers (Parser, Executor, Validation, Learning) ya es domain-agnostic excepto por:

1. **Parser layer**: Plan markdown → Task DAG está hardcodeado a UX
2. **Validation layer**: Quality gates están hardcodeados a UX metrics (Lighthouse, WCAG)

Este documento define la arquitectura generalizada que permite:
- **Plug-in parsers** para cualquier tipo de plan (markdown, JSON, YAML, DSL)
- **Domain-specific validators** registrados en runtime
- **Capability registry** para evitar duplicación (cohesion gate)
- **Multi-L2 orchestration** (backend + frontend + blockchain + deploys en paralelo)

---

## Arquitectura de 4 Layers (Generalizada)

### Layer 1: Parser Layer (Plan → DAG)

**Responsabilidad**: Parsear cualquier formato de plan y convertirlo en Task DAG ejecutable.

**Abstracción**:
```rust
pub trait PlanParser {
    fn parse(&self, plan: &str) -> Result<TaskDAG, ParseError>;
    fn validate_dependencies(&self, dag: &TaskDAG) -> Result<(), ValidationError>;
    fn estimate_effort(&self, dag: &TaskDAG) -> EffortEstimate;
}

pub struct TaskDAG {
    pub tasks: HashMap<String, Task>,
    pub dependencies: Vec<(String, String)>, // (task_id, depends_on)
    pub critical_path: Vec<String>,
}
```

**Implementaciones**:
- `MarkdownPlanParser` (actual UX system)
- `JSONPlanParser` (estructurado, machine-readable)
- `YAMLPlanParser` (DevOps-style)
- `DSLPlanParser` (domain-specific language futuro)

**Registration**:
```rust
pub struct ParserRegistry {
    parsers: HashMap<String, Box<dyn PlanParser>>,
}

impl ParserRegistry {
    pub fn register(&mut self, format: &str, parser: Box<dyn PlanParser>) {
        self.parsers.insert(format.to_string(), parser);
    }
    
    pub fn parse(&self, format: &str, plan: &str) -> Result<TaskDAG, ParseError> {
        self.parsers.get(format)
            .ok_or(ParseError::UnknownFormat)?
            .parse(plan)
    }
}
```

---

### Layer 2: Executor Layer (Agents + Orchestrator)

**Responsabilidad**: Ejecutar tareas con agentes especializados, con orquestación DAG.

**Estado actual**: YA GENÉRICO. No requiere cambios.

**Componentes**:
- `MasterOrchestrator` (agora `DomainOrchestrator` - rename)
- `TaskRouter` (NEXUS)
- `AgentRegistry` (subagents)
- `ExecutionEngine` (workflow runner)

**Registro de agentes**:
```rust
pub struct AgentRegistry {
    agents: HashMap<String, Box<dyn Agent>>,
}

impl AgentRegistry {
    pub fn register(&mut self, agent_id: &str, agent: Box<dyn Agent>) {
        self.agents.insert(agent_id.to_string(), agent);
    }
    
    pub fn route(&self, task: &Task) -> Option<&dyn Agent> {
        let agent_id = self.determine_agent(task)?;
        self.agents.get(agent_id).map(|a| a.as_ref())
    }
}
```

---

### Layer 3: Validation Layer (Quality Gates)

**Responsabilidad**: Validar que cada cambio cumpla con métricas de dominio.

**Abstracción**:
```rust
pub trait DomainValidator {
    fn validate_pre_execution(&self, task: &Task, context: &Context) -> ValidationResult;
    fn validate_post_execution(&self, task: &Task, result: &ExecutionResult) -> ValidationResult;
    fn get_metrics(&self) -> DomainMetrics;
}

pub struct ValidationResult {
    pub passed: bool,
    pub violations: Vec<Violation>,
    pub suggestions: Vec<String>,
}

pub struct DomainMetrics {
    pub key: String,
    pub value: f64,
    pub unit: String,
    pub threshold: f64,
}
```

**Implementaciones**:
- `UXValidator` (Lighthouse, WCAG, bundle size)
- `BackendValidator` (test coverage, type-check, latency)
- `BlockchainValidator` (gas cost, security audit, deployment verification)
- `DeployValidator` (uptime checks, rollback verification, smoke tests)

**Registration**:
```rust
pub struct ValidatorRegistry {
    validators: HashMap<String, Box<dyn DomainValidator>>,
}

impl ValidatorRegistry {
    pub fn register(&mut self, domain: &str, validator: Box<dyn DomainValidator>) {
        self.validators.insert(domain.to_string(), validator);
    }
    
    pub fn validate(&self, domain: &str, task: &Task, context: &Context) -> ValidationResult {
        self.validators.get(domain)
            .ok_or(ValidationResult::reject("No validator for domain"))
            .unwrap_or_else(|_| ValidationResult::reject("No validator"))
            .validate_pre_execution(task, context)
    }
}
```

---

### Layer 4: Learning Layer (Canonical Dataset + Confidence)

**Responsabilidad**: Aprender de ejecuciones, actualizar canonical dataset, calibrar confianza de agentes.

**Estado actual**: YA GENÉRICO. No requiere cambios.

**Componentes**:
- `CanonicalDataset` (`.agents/training/canonical/`)
- `LearningEngine` (meta-learning)
- `ConfidenceCalibrator` (agent weights)

---

## Capability Registry (Cohesion Gate)

**Problema**: Archivos huérfanos, módulos duplicados, código no sincronizado (ej: `youtube_connector.rs` y `email_connector.rs` existen pero no están en `mod.rs`).

**Solución**: Registry de módulos/endpoints/tablas que se consulta antes de crear código nuevo.

**Estructura**:
```rust
pub struct Capability {
    pub id: String,
    pub category: CapabilityCategory, // Module, Endpoint, Table, Component
    pub location: String, // file path
    pub domain: String, // rust, typescript, sql, etc.
    pub metadata: HashMap<String, String>,
}

pub enum CapabilityCategory {
    Module,
    Endpoint,
    Table,
    Component,
    Migration,
    Script,
}

pub struct CapabilityRegistry {
    capabilities: HashMap<String, Capability>,
}

impl CapabilityRegistry {
    pub fn register(&mut self, capability: Capability) {
        self.capabilities.insert(capability.id.clone(), capability);
    }
    
    pub fn exists(&self, id: &str) -> bool {
        self.capabilities.contains_key(id)
    }
    
    pub fn find_similar(&self, query: &str, threshold: f64) -> Vec<Capability> {
        // Fuzzy search (levenshtein, embedding similarity)
        self.capabilities.values()
            .filter(|c| similarity(&c.id, query) > threshold)
            .cloned()
            .collect()
    }
    
    pub fn check_conflicts(&self, new_capability: &Capability) -> Vec<Conflict> {
        let mut conflicts = vec![];
        
        // Check for exact ID collision
        if self.exists(&new_capability.id) {
            conflicts.push(Conflict::ExactDuplicate(new_capability.id.clone()));
        }
        
        // Check for similar capability in same category
        for similar in self.find_similar(&new_capability.id, 0.85) {
            if similar.category == new_capability.category {
                conflicts.push(Conflict::Similar {
                    existing: similar.id.clone(),
                    new: new_capability.id.clone(),
                    suggestion: format!("Consider refactoring or reusing {}", similar.id),
                });
            }
        }
        
        conflicts
    }
}
```

**Integración con Parser**:
```rust
impl PlanParser {
    pub fn parse_with_cohesion_check(
        &self, 
        plan: &str, 
        registry: &CapabilityRegistry
    ) -> Result<TaskDAG, ParseError> {
        let dag = self.parse(plan)?;
        
        // Check each task for conflicts
        for task in &dag.tasks {
            for capability in task.required_capabilities() {
                if let Some(conflicts) = registry.check_conflicts(&capability) {
                    return Err(ParseError::CapabilityConflict {
                        task: task.id.clone(),
                        conflicts,
                    });
                }
            }
        }
        
        Ok(dag)
    }
}
```

**Auto-discovery**:
```rust
pub fn auto_discover_capabilities(repo_path: &Path) -> CapabilityRegistry {
    let mut registry = CapabilityRegistry::new();
    
    // Scan Rust modules
    for entry in WalkDir::new(repo_path.join("rust-shared-modules/src")) {
        if entry.path().extension() == Some("rs") {
            let capability = parse_rust_module(&entry.path());
            registry.register(capability);
        }
    }
    
    // Scan TypeScript components
    for entry in WalkDir::new(repo_path.join("landing-next/src/components")) {
        if entry.path().extension() == Some("tsx") {
            let capability = parse_tsx_component(&entry.path());
            registry.register(capability);
        }
    }
    
    // Scan SQL migrations
    for entry in WalkDir::new(repo_path.join("supabase/migrations")) {
        if entry.path().extension() == Some("sql") {
            let capability = parse_sql_migration(&entry.path());
            registry.register(capability);
        }
    }
    
    registry
}
```

---

## Multi-L2 Orchestration

**Objetivo**: Orquestar múltiples L2s en paralelo (ej: backend + frontend + blockchain deployment en un solo plan).

**Ejemplo de Plan Multi-L2**:
```yaml
# plan.yaml
phases:
  - id: landing_refactor
    l2: frontend
    tasks:
      - type: component_update
        target: landing-next/src/components/Hero.tsx
      - type: story_generation
        target: landing-next/src/components/Hero.tsx
  
  - id: backend_refactor
    l2: backend
    tasks:
      - type: api_update
        target: rust-autonomous-sidecar/src/api/ux.rs
      - type: migration
        target: supabase/migrations/
  
  - id: blockchain_deployment
    l2: blockchain
    tasks:
      - type: contract_deploy
        target: contracts/
      - type: verification
        target: contracts/
```

**Orchestration**:
```rust
pub struct MultiL2Orchestrator {
    orchestrators: HashMap<String, DomainOrchestrator>,
    capability_registry: CapabilityRegistry,
}

impl MultiL2Orchestrator {
    pub fn execute_plan(&mut self, plan: MultiL2Plan) -> Result<MultiL2Result, ExecutionError> {
        // Parse each L2 plan
        let mut dags = vec![];
        for l2_plan in &plan.phases {
            let parser = self.get_parser(&l2_plan.format)?;
            let dag = parser.parse_with_cohesion_check(&l2_plan.content, &self.capability_registry)?;
            dags.push((l2_plan.l2.clone(), dag));
        }
        
        // Execute in parallel where possible
        let results = self.execute_parallel(dags)?;
        
        // Aggregate results
        Ok(MultiL2Result::from(results))
    }
}
```

---

## Cohesion Gate — Anti-Duplication Enforcement

**Flujo**:
1. Antes de crear nuevo código/módulo, el agente consulta el `CapabilityRegistry`
2. Si existe un capability similar, se sugiere reutilizar o refactor
3. Si se decide crear nuevo, se registra en el registry
4. Pre-commit hook valida que no hay conflicts no reportados

**Integración en Agentes**:
```rust
impl CodeGenerationAgent {
    pub async fn generate_with_cohesion_check(
        &self,
        spec: &CodeSpec,
        registry: &CapabilityRegistry
    ) -> Result<String, GenerationError> {
        // Check for similar capabilities
        let similar = registry.find_similar(&spec.target_module, 0.85);
        
        if !similar.is_empty() {
            return Err(GenerationError::SimilarCapabilityExists {
                existing: similar[0].id.clone(),
                suggestion: format!("Consider refactoring {}", similar[0].id),
            });
        }
        
        // Generate code
        let code = self.generate(spec).await?;
        
        // Register new capability
        let capability = Capability {
            id: spec.target_module.clone(),
            category: CapabilityCategory::Module,
            location: spec.output_path.clone(),
            domain: "rust".to_string(),
            metadata: HashMap::new(),
        };
        registry.register(capability);
        
        Ok(code)
    }
}
```

---

## Domain-Specific Validators Examples

### Backend Validator
```rust
pub struct BackendValidator;

impl DomainValidator for BackendValidator {
    fn validate_pre_execution(&self, task: &Task, context: &Context) -> ValidationResult {
        // Check that Rust code compiles
        if !context.rust_compiles {
            return ValidationResult::reject("Rust code does not compile");
        }
        
        // Check test coverage > 80%
        if context.test_coverage < 0.8 {
            return ValidationResult::warn("Test coverage below 80%");
        }
        
        ValidationResult::pass()
    }
    
    fn validate_post_execution(&self, task: &Task, result: &ExecutionResult) -> ValidationResult {
        // Run cargo test
        if !result.tests_passed {
            return ValidationResult::reject("Tests failed");
        }
        
        // Check clippy warnings
        if result.clippy_warnings > 10 {
            return ValidationResult::warn("High clippy warning count");
        }
        
        ValidationResult::pass()
    }
}
```

### Blockchain Validator
```rust
pub struct BlockchainValidator;

impl DomainValidator for BlockchainValidator {
    fn validate_pre_execution(&self, task: &Task, context: &Context) -> ValidationResult {
        // Check that contract compiles
        if !context.contract_compiles {
            return ValidationResult::reject("Contract does not compile");
        }
        
        // Check gas estimation
        if context.estimated_gas > task.max_gas {
            return ValidationResult::reject("Gas exceeds limit");
        }
        
        ValidationResult::pass()
    }
    
    fn validate_post_execution(&self, task: &Task, result: &ExecutionResult) -> ValidationResult {
        // Verify deployment on testnet
        if !result.deployment_verified {
            return ValidationResult::reject("Deployment verification failed");
        }
        
        // Check security audit passed
        if !result.security_audit_passed {
            return ValidationResult::reject("Security audit failed");
        }
        
        ValidationResult::pass()
    }
}
```

---

## Roadmap de Implementación

### Phase 1: Core Abstractions (1 semana)
- [ ] Implementar `PlanParser` trait + `ParserRegistry`
- [ ] Implementar `DomainValidator` trait + `ValidatorRegistry`
- [ ] Implementar `CapabilityRegistry` + auto-discovery
- [ ] Migrar `UX_MASTER_ORCHESTRATOR` a `DomainOrchestrator`

### Phase 2: Parsers (1 semana)
- [ ] `MarkdownPlanParser` (UX system actual)
- [ ] `JSONPlanParser` (machine-readable)
- [ ] `YAMLPlanParser` (DevOps-style)

### Phase 3: Validators (1 semana)
- [ ] `UXValidator` (Lighthouse, WCAG)
- [ ] `BackendValidator` (Rust, tests, clippy)
- [ ] `BlockchainValidator` (gas, security, deployment)

### Phase 4: Cohesion Gate (1 semana)
- [ ] Auto-discovery de capabilities (Rust, TS, SQL)
- [ ] Integración con `CodeGenerationAgent`
- [ ] Pre-commit hook para validation
- [ ] Dashboard de conflicts

### Phase 5: Multi-L2 Orchestration (1 semana)
- [ ] `MultiL2Orchestrator`
- [ ] Plan format multi-L2
- [ ] Parallel execution engine
- [ ] Cross-L2 dependency handling

### Phase 6: Learning Loop Generalization (1 semana)
- [ ] Canonical dataset cross-domain
- [ ] Agent confidence calibration por dominio
- [ ] Cross-domain pattern discovery

---

## Conexión con Sistema Existente

### Archivos a Migrar
- `rust-autonomous-sidecar/src/agents/ux_master_orchestrator.rs` → `rust-autonomous-sidecar/src/orchestrator/domain_orchestrator.rs`
- `rust-autonomous-sidecar/src/subagents/mod.rs` → `CapabilityRegistry` integration
- `.agents/AUTONOMOUS_UX_IMPLEMENTATION_SYSTEM.md` → Documentación de arquitectura generalizada

### Nuevo Crate (Opcional)
- `rust-orchestrator-core` (si se comparte entre proyectos)
- Ubicación: `rust-orchestrator-core/` (root del workspace)
- Dependencias: `tokio`, `serde`, `async-trait`

---

## Ejemplo de Uso

### 1. Registrar Parsers y Validators
```rust
let mut parser_registry = ParserRegistry::new();
parser_registry.register("markdown", Box::new(MarkdownPlanParser::new()));
parser_registry.register("json", Box::new(JSONPlanParser::new()));

let mut validator_registry = ValidatorRegistry::new();
validator_registry.register("ux", Box::new(UXValidator::new()));
validator_registry.register("backend", Box::new(BackendValidator::new()));
validator_registry.register("blockchain", Box::new(BlockchainValidator::new()));
```

### 2. Auto-discover Capabilities
```rust
let capability_registry = auto_discover_capabilities(Path::new("."));
```

### 3. Parse Plan con Cohesion Check
```rust
let parser = parser_registry.get("markdown")?;
let dag = parser.parse_with_cohesion_check(plan_content, &capability_registry)?;
```

### 4. Ejecutar con Validación
```rust
let orchestrator = DomainOrchestrator::new(agent_registry, validator_registry);
let result = orchestrator.execute(dag).await?;
```

---

## Success Metrics

| Metric | Target |
|--------|--------|
| Parser coverage | 3+ formats (markdown, JSON, YAML) |
| Validator coverage | 3+ domains (UX, backend, blockchain) |
| Capability registry coverage | 100% de módulos/endpoints registrados |
| Cohesion gate conflicts detected | 0 post-merge conflicts |
| Multi-L2 orchestration | 2+ L2s en paralelo |
| Learning loop cross-domain | 50+ ejemplos cross-domain en dataset |

---

## Conclusion

La arquitectura generalizada permite que el sistema de delegación autónomo se aplique a cualquier dominio (L2) con:

1. **Parsers plug-in** para cualquier formato de plan
2. **Validadores domain-specific** registrados en runtime
3. **Capability registry** para anti-duplicación (cohesion gate)
4. **Multi-L2 orchestration** para ejecución paralela

La implementación requiere ~6 semanas pero reutiliza el 80% del código existente del sistema UX. Una vez implementado, cualquier nuevo L2 solo requiere:
- Un parser (si no usa markdown/JSON)
- Un validator (si tiene métricas específicas)
- Registro de capabilities (auto-discovery lo hace 90%)

---

**Status**: PROPOSED — Ready for Implementation  
**Next Step**: Phase 1 — Core Abstractions  
**Owner**: rust-autonomous-sidecar team  
**Review Date**: 2026-11-15

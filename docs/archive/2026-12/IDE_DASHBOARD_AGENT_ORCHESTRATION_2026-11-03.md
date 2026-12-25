> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# IDE Dashboard Agent Orchestration Report

**Date**: 2026-11-03 11:38 UTC
**Objective**: Delegar análisis de IDE Dashboard a predictores y agentes de código autónomos

---

## 🎯 ORQUESTACIÓN AUTÓNOMA - ESTADO ACTUAL

### Sidecars Running

- ✅ **rust-autonomous-sidecar (8084)**: RUNNING con PredictionBridge integrado
- ✅ **rust-sidecar (8080)**: RUNNING con 43 subagentes especializados

### Subagentes Disponibles (43 total)

- **InsightsAgent**: Architecture insights, pattern detection, design recommendations
- **CodeAnalysisAgent**: Static analysis, complexity analysis, debt detection, AST parsing
- **AutoDiscoveryAgent**: Dependency analysis, test coverage, architecture gaps, security vulnerabilities, technical debt detection
- **FrontendGeneratorAgent**: React/Next.js components, Tailwind styles, optimization
- **DataVizAgent**: Visualization debt, chart optimization, performance
- **AutoRepairAgent**: Auto-repair, error analysis, fix generation
- **CreativityAgent**: Creative refactor, pattern exploration
- **SecurityAgent**: Security scanning, secret detection, dependency audit
- **TestExecutionAgent**: cargo test, jest, vitest, pytest
- **CodeSearchAgent**: Ripgrep search, AST traversal, symbol search
- **WorkflowAgent**: Workflow analysis, bottleneck detection
- **DebtTrackerAgent**: Debt scanning, calculation, prioritization
- **PredictionsAgent**: Bug prediction, regression prediction, performance prediction

---

## 🚢 DELEGACIÓN INTENTADA

### Intento 1: `/api/v1/subagents/execute`

**Payload**: `{"agent_name":"InsightsAgent","task_type":"analysis",...}`
**Resultado**: ❌ Routing incorrecto → DataVizAgent ejecutó todas las tareas
**Error**: "Task type not implemented: ImproveExistingComponent"

### Detectado

- El endpoint `/api/v1/subagents/execute` no respeta `agent_name` especificado
- Routing siempre va a DataVizAgent para task_type "analysis"
- Necesita revisión del sistema de routing en `rust-sidecar/src/api/agent.rs`

---

## 🎯 PRÓXIMOS PASOS - ORQUESTACIÓN AUTÓNOMA

### Opción 1: Usar CohesionBridge

**Razón**: CohesionBridge ya conecta todos los sistemas y puede invocar agentes directamente
**Endpoint**: `/api/v1/cohesion/execute-task`
**Payload**: Task specification con target agent

### Opción 2: Revisar routing de subagentes

**Razón**: Corregir el sistema de routing para respetar `agent_name`
**Archivo**: `rust-sidecar/src/api/agent.rs`
**Acción**: Fix routing logic

### Opción 3: Usar Autonomous Sidecar (8084)

**Razón**: Autonomous sidecar tiene PredictionBridge y puede delegar
**Endpoint**: `/api/v1/subagents/execute` (en 8084)
**Payload**: Correct routing con PredictionBridge

---

## 📊 ANÁLISIS PRELIMINAR DE AGENTES

### InsightsAgent (Priority 3)

- **Capabilities**: Architecture insights, pattern detection, design recommendations
- **Ideal para**: Análisis de IDE Dashboard architecture y UX patterns

### CodeAnalysisAgent (Priority 4)

- **Capabilities**: Static analysis, complexity analysis, debt detection, AST parsing
- **Ideal para**: Análisis de código de panels y hooks

### AutoDiscoveryAgent (Priority 5)

- **Capabilities**: Dependency analysis, test coverage, architecture gaps, security vulnerabilities, technical debt detection
- **Ideal para**: Detección de deuda técnica y gaps de integración

### FrontendGeneratorAgent (Priority 3)

- **Capabilities**: React/Next.js components, Tailwind styles, optimization
- **Ideal para**: Optimización de componentes IDE y VSCode-style UX

---

## 🎯 DECISIÓN PENDIENTE

**Pregunta**: ¿Cómo quieres que orqueste la delegación?

A. Usar CohesionBridge (conexión existente entre todos los sistemas)
B. Corregir routing de subagentes en rust-sidecar
C. Usar autonomous-sidecar (8084) con PredictionBridge
D. Revisar documentación de endpoints para encontrar el método correcto

---

**Estado**: ⏳ Esperando decisión de método de orquestación
**Principio**: "Seguimos delegando" - Sistema autónomo activo

# 🚀 Schema del Flujo del Sistema ByeBut - Ultra Supersónico

> **Documento point-in-time** — la fecha del nombre/título es la del análisis. El estado volátil actual del sistema vive en `docs/STATE.md`; este archivo queda como registro histórico.

**Fecha**: 2026-11-03  
**Estado**: Activo - 4/8 Sidecars Corriendo  
**Agentes**: 6 activos, 8 mesh agents offline (necesitan reactivación)

---

## 📊 ARQUITECTURA GENERAL

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
│  │  Tauri App  │  │  Next.js    │  │  React      │  │  Mobile     │ │
│  │  (Desktop)  │  │  (Web)      │  │  (Web)      │  │  (Mobile)   │ │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘ │
└─────────┼────────────────┼────────────────┼────────────────┼───────┘
          │                │                │                │
          └────────────────┴────────────────┴────────────────┘
                            │
          ┌─────────────────▼─────────────────┐
          │   DEV CORE GATEWAY (8081)        │ ⏸️ NO INICIADO
          │   - Proxy/Reverse Proxy          │
          │   - Memory Sentinel (SPARK)     │
          │   - Task Dispatcher (NEXUS)     │
          │   - Health Monitor              │
          └─────────────────┬─────────────────┘
                            │
          ┌─────────────────▼─────────────────┐
          │    EXPRESS SERVER (Node.js)       │
          │    - API Routes                   │
          │    - Auth Middleware              │
          │    - Supabase Client             │
          └─────────────────┬─────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
┌───────▼────────┐  ┌──────▼─────────┐  ┌──────▼──────────┐
│ RUST SIDECAR   │  │ MEDIA SIDECAR  │  │ PREDICTION     │
│ (8080) ✅     │  │ (8083) ✅      │  │ SIDECAR (8087) │
│                │  │                │  │ ✅             │
│ - 43 agents    │  │ - Fusion Engines│  │ - Predictions  │
│ - Unified Pred │  │ - Media Gen    │  │ - Learning     │
│ - Meta-Orch    │  │ - DPG/RDF/EPS  │  │ - Feedback     │
│ - Blockchain   │  │ - Quantum Sim  │  │ - Marketplace  │
└───────┬────────┘  └──────┬─────────┘  └──────┬──────────┘
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
┌───────▼────────┐  ┌──────▼─────────┐  ┌──────▼──────────┐
│ AUTONOMOUS     │  │ SHARED MODULES │  │ BLOCKCHAIN L1    │
│ SIDECAR (8084) │  │                 │  │                 │
│ ✅             │  │ - Fusion       │  │ - P2P Network   │
│ - 10 agents    │  │ - Prediction   │  │ - Consensus     │
│ - Learning     │  │ - Marketplace  │  │ - Tokens       │
│ - Carbon       │  │ - Blockchain   │  │ - Merkle Tree  │
└───────┬────────┘  └─────────────────┘  └─────────────────┘
        │
        └──────────────────┬──────────────────┐
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
┌───────▼────────┐  ┌──────▼─────────┐  ┌──────▼──────────┐
│ SUPABASE       │  │ POSTGRESQL     │  │ REDIS          │
│ (Cloud)       │  │ (Local/Cloud)  │  │ (Cache)        │
│                │  │                │  │                │
│ - Auth         │  │ - Main DB      │  │ - Sessions     │
│ - Database     │  │ - User Data    │  │ - Cache        │
│ - Storage      │  │ - Transactions │  │ - Pub/Sub      │
│ - Realtime     │  │ - Analytics    │  │                │
└────────────────┘  └────────────────┘  └────────────────┘
```

---

## 🔄 FLUJO DE DATOS DETALLADO

### 1. Flujo de Autenticación

```
Frontend → Express (JWT verify) → Supabase Auth → rust-sidecar (AuthEngine)
└─→ Token validado → Acceso a endpoints
```

### 2. Flujo de Predicciones

```
Frontend → rust-sidecar (Unified Prediction Engine)
├─→ PredictionLearningEngine (feedback loop)
├─→ DomainPredictionEngines (per domain)
├─→ Meta-Orchestrator (AI plugin)
└─→ PredictionOrchestrator (coordination)
```

### 3. Flujo de Media Generation

```
Frontend → rust-media-sidecar
├─→ Sovereign Render Engine (BSRE)
├─→ Fusion Engines (DPG, RDF, EPS, Quantum, CAG)
├─→ Adaptive Video Engine
└─→ Base64 encoding → Frontend
```

### 4. Flujo de Agentes Autónomos

```
Frontend → rust-autonomous-sidecar (8084)
├─→ SubagentOrchestrator (dispatch)
├─→ PlanningAgent (strategy)
├─→ AutoRepairAgent (fixes)
├─→ DebtTrackerAgent (debt scan)
├─→ SecurityAgent (audit)
└─→ InsightsAgent (architecture)
```

### 5. Flujo de Blockchain

```
rust-sidecar → ByeBut Chain L1
├─→ P2P Network (libp2p)
├─→ Consensus Engine (Proof of Impact)
├─→ State DB (local state)
└─→ Merkle Tree (proof of reserves)
```

---

## 🔗 CONEXIONES INTER-SIDECAR

### HTTP REST (Synchronous)

```
rust-sidecar (8080)
├─→ /api/v1/subagents/list → rust-autonomous-sidecar (8084)
├─→ /api/v1/subagents/execute → rust-autonomous-sidecar (8084)
└─→ /api/v1/fusion/* → rust-media-sidecar (8083)
```

### WebSocket (Real-time)

```
Frontend ↔ rust-sidecar
├─→ /ws/chat (chat interface)
├─→ /ws/subagents/logs (agent logs)
└─→ /ws/biological (biological recovery)
```

### gRPC (Internal - Planned)

```
rust-sidecar ↔ rust-prediction-sidecar
├─→ PredictionService
└─→ LearningService
```

---

## 🧠 AGENT MESH (NEXUS) - ESTADO ACTUAL

### Agents Online ✅

| Agente                 | Estado    | Capabilities                           | Latency |
| ---------------------- | --------- | -------------------------------------- | ------- |
| **AutoDiscoveryAgent** | ✅ Active | Dependency analysis, architecture gaps | 12ms    |
| **AutoRepairAgent**    | ✅ Active | Auto-fix, error analysis               | 12ms    |
| **DebtTrackerAgent**   | ✅ Active | Debt scanning, prioritization          | 12ms    |
| **SecurityAgent**      | ✅ Active | Security audit, vulnerability scan     | 12ms    |
| **InsightsAgent**      | ✅ Active | Architecture insights, patterns        | 12ms    |
| **TechnologyAgent**    | ✅ Active | Stack analysis, compatibility          | 12ms    |

### Agents Offline ⚠️ (Necesitan Reactivación)

| Agente              | Estado     | Capabilities                          | Razón Offline              |
| ------------------- | ---------- | ------------------------------------- | -------------------------- |
| **SparkAgent**      | ⚠️ Offline | Performance profiling, OOM prevention | Unresponsive 93694778367ms |
| **CurfewAgent**     | ⚠️ Offline | Digital curfew, screentime            | Unresponsive 93694778367ms |
| **OmniTestAgent**   | ⚠️ Offline | Test generation, impact testing       | Unresponsive 93694778367ms |
| **DianaAgent**      | ⚠️ Offline | Debt scan, remediation                | Unresponsive 93694778367ms |
| **SecuritySentry**  | ⚠️ Offline | ZK proof, security sentry             | Unresponsive 93694778367ms |
| **PredictionAgent** | ⚠️ Offline | Prediction, ML tuning                 | Unresponsive 93694778367ms |
| **RelayAgent**      | ⚠️ Offline | P2P relay, mesh sync                  | Unresponsive 93694778367ms |
| **CO2Agent**        | ⚠️ Offline | CO2 audit, Merkle cert                | Unresponsive 93694778367ms |

**Nota**: Todos los agentes offline tienen el mismo timestamp de unresponsiveness (aprox 3 años) - indica que nunca se inicializaron correctamente en el mesh.

---

## 🚨 PROBLEMAS DESCUBIERTOS POR AGENTES

### 🔴 CRÍTICOS (Resolución Inmediata)

#### 1. 8 Mesh Agents Offline

- **Impact**: Mesh incompleto, missing capabilities
- **Fix**: Re-inicializar agentes en rust-sidecar startup
- **Ubicación**: rust-sidecar/src/swarm/orchestrator.rs

#### 2. 28 Unwrap() Panic Risks

- **Impact**: Potential runtime panics in production
- **Auto-Patches**: Disponibles para todos los 28 casos
- **Ubicación**: rust-autonomous-sidecar/src/cache.rs, main.rs
- **Fix**: Reemplazar `.unwrap()` con `.expect("invariant")`

### 🟡 ALTOS (Prioridad Alta)

#### 3. TypeScript Missing tsconfig.json

- **Impact**: Type checking deshabilitado
- **Fix**: `cd server && tsc --init`
- **Ubicación**: server/

#### 4. Archivos >100 Líneas (41 archivos)

- **Impact**: Mantenibilidad, testing difícil
- **Top Priority**:
  - dataviz.rs: 1037 líneas
  - generator.rs: 675 líneas
  - planning_agent.rs: 614 líneas
- **Fix**: Refactorizar en módulos más pequeños

### 🟢 MEDIOS (Prioridad Media)

#### 5. TODO/FIXME Comments (10 total)

- **Impact**: Debt técnico acumulado
- **Fix**: Address o remover comentarios
- **Ubicación**: autodiscovery.rs, mod.rs

#### 6. Missing .env.example

- **Impact**: Configuración no documentada
- **Fix**: Crear .env.example con todas las variables
- **Ubicación**: root del proyecto

---

## 🎯 PLAN DE ACCIÓN DE AGENTES COLABORATIVOS

### Fase 1: Reactivar Mesh Agents (Prioridad #1)

**Agentes Coordinados**:

- **AutoRepairAgent**: Fix initialization code
- **PlanningAgent**: Create startup sequence
- **CodeGenerationAgent**: Generate missing initialization code

**Pasos**:

1. Identificar por qué agentes no se inicializan
2. Agregar código de inicialización en rust-sidecar main.rs
3. Verificar que cada agent se registre en el mesh
4. Testear health check de cada agent

### Fase 2: Aplicar Auto-Patches de Unwrap() (Prioridad #2)

**Agentes Coordinados**:

- **AutoRepairAgent**: Apply patches
- **TestExecutionAgent**: Verify no regressions
- **SecurityAgent**: Review for safety

**Pasos**:

1. Aplicar 28 auto-patches de DebtTrackerAgent
2. Correr tests para verificar
3. Commit con mensaje de fix

### Fase 3: Refactorizar Archivos Largos (Prioridad #3)

**Agentes Coordinados**:

- **CodeGenerationAgent**: Extract modules
- **CodeAnalysisAgent**: Analyze dependencies
- **TestExecutionAgent**: Generate tests

**Pasos**:

1. dataviz.rs (1037 líneas) → Separar en 5 módulos
2. generator.rs (675 líneas) → Separar en 4 módulos
3. planning_agent.rs (614 líneas) → Separar en 3 módulos

### Fase 4: Configurar TypeScript (Prioridad #4)

**Agentes Coordinados**:

- **CompilerFixAgent**: Generate tsconfig.json
- **DependencyFixAgent**: Add @types packages
- **TestExecutionAgent**: Verify type checking

**Pasos**:

1. `cd server && tsc --init`
2. Configurar strict mode
3. Agregar @types para todas las dependencias
4. Correr `tsc --noEmit` para verificar

### Fase 5: Cross-Agent Learning Loop (Continuo)

**Agentes Coordinados**: TODOS

**Mecanismo**:

1. Cada agent comparte findings con NeuralLearningBridge
2. CohesionBridge transfiere conocimiento entre domains
3. PredictionLearningEngine ajusta thresholds basado en accuracy
4. Meta-Orchestrator coordina tasks basado en learned patterns

---

## 📊 MÉTRICAS DE COLABORACIÓN

### Learning Metrics (Actuales)

- **Total Agents**: 6 activos / 14 total
- **Mesh Health**: 43% (6/14 online)
- **Auto-Patches Available**: 28
- **Debt Items Detected**: 45
- **Prediction Accuracy**: 85-87%
- **Memory Utilization**: 3.9% (SAFE)

### Collaboration Patterns

```
┌─────────────────────────────────────────┐
│     NEURAL LEARNING BRIDGE              │
│     (Cross-Domain Knowledge Transfer)   │
└────────────┬────────────────────────────┘
             │
    ┌────────┴────────┐
    │                 │
┌───▼────┐    ┌──────▼──────┐
│ Domain  │    │   Agent    │
│ Engine  │◄──►│  Sharing   │
└────────┘    └─────────────┘
```

---

## 🚀 NEXT STEPS - ULTRA SUPERSÓNICO

### Inmediato (Ahora mismo)

1. **Reactivar 8 mesh agents** - Agregar initialization code
2. **Aplicar 28 auto-patches** - Fix unwrap() panics
3. **Crear tsconfig.json** - Habilitar TypeScript strict mode

### Corto Plazo (Horas)

4. **Refactorizar dataviz.rs** - Separar en módulos
5. **Refactorizar generator.rs** - Separar en módulos
6. **Crear .env.example** - Documentar config

### Mediano Plazo (Días)

7. **Refactorizar otros 38 archivos largos**
8. **Implementar cross-agent learning continuo**
9. **Mover código duplicado a rust-shared-modules**

### Largo Plazo (Semanas)

10. **Implementar gRPC entre sidecars**
11. **Agregar circuit breakers en todas las conexiones**
12. **Implementar auto-scaling basado en load**

---

**Generado por**: Agentes ByeBut Colaborativos  
**Fecha**: 2026-11-03  
**Versión**: 1.0 - Ultra Supersónico

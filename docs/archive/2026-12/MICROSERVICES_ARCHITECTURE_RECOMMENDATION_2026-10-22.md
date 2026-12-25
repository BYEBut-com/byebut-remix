> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Arquitectura de Microservicios Recomendada

**Fecha**: 2026-10-22
**Motivación**: El Rust Sidecar original (monolito con 42 subagentes) tiene startup lento y timeout HTTP. La solución es separar módulos en servicios independientes con startup rápido (< 1 segundo).

## Problema del Rust Sidecar Original

**Síntomas**:

- Timeout HTTP en todos los endpoints (incluyendo `/health`)
- Startup muy lento (> 30 segundos)
- 42 subagentes registrados
- Self-Play Training ejecutándose durante startup
- TechRadar worker iniciándose automáticamente
- Governor middleware causando delays

**Parches aplicados** (NO resolvieron el problema):

1. ✅ Deshabilitar Self-Play Training (variable `ENABLE_SELF_PLAY_TRAINING=false`)
2. ✅ Deshabilitar TechRadar Worker (variable `ENABLE_TECH_RADAR_WORKER=false`)
3. ✅ Deshabilitar Governor middleware
4. ❌ El problema persiste - timeout HTTP aún ocurre

**Causa raíz probable**: Deadlock o contention en la inicialización de workers de Actix-web con tantas dependencias (42 subagentes, múltiples módulos complejos).

## Arquitectura Recomendada: Separación en Microservicios

### 1. rust-media-sidecar (8081) - ✅ YA IMPLEMENTADO

**Estado**: Funcional

**Propósito**: Neural Media Studio (generación de imágenes y videos)

**Módulos**:

- `/api/v1/media/templates` - Brand templates
- `/api/v1/media/generate-image` - Generación de imágenes
- `/api/v1/media/generate-video` - Generación de videos
- `/api/v1/media/batch-generate` - Batch generation
- `/api/v1/media/quality-check` - Quality check
- `/api/v1/media/cache-status` - Cache status
- `/api/v1/media/clear-cache` - Clear cache
- `/api/v1/media/export-multi-platform` - Export multi-plataforma

**Ventajas**:

- Startup rápido (< 1 segundo)
- Sin subagentes
- Sin Self-Play Training
- Sin Learning Engine
- Aislamiento de problemas

**Variable de entorno**: `RUST_MEDIA_SIDECAR_URL=[http://localhost:8081`](http://localhost:8081`)

---

### 2. rust-biological-sidecar (8082) - RECOMENDADO

**Propósito**: Biological Healing & Biomimetic Simulation

**Módulos a migrar**:

- `src/modules/biological/` - 10 submódulos
  - Mitochondrial Health
  - Octopus Intelligence
  - Shark Immune System
  - Immune System
  - Biomimetic Simulator
  - ARIMA Models
  - Auto-Recovery Policies
  - Mobile App Integration
  - Multi-Tenant Support
  - Historical Metrics

**Endpoints propuestos**:

- `/api/v1/biological/mitochondrial/health`
- `/api/v1/biological/mitochondrial/checkpoint`
- `/api/v1/biological/mitochondrial/apoptosis`
- `/api/v1/biological/octopus/status`
- `/api/v1/biological/octopus/distribute`
- `/api/v1/biological/shark/status`
- `/api/v1/biological/shark/scan`
- `/api/v1/biological/immune/status`
- `/api/v1/biological/immune/heal`

**Variable de entorno**: `RUST_BIOLOGICAL_SIDECAR_URL=[http://localhost:8082`](http://localhost:8082`)

**Beneficios**:

- Startup rápido (< 2 segundos)
- Solo módulos biológicos
- Aislamiento de modelos complejos
- No afecta a otros servicios

---

### 3. rust-energy-sidecar (8083) - RECOMENDADO

**Propósito**: Energy Discovery & Quantum Simulation

**Módulos a migrar**:

- `src/modules/energy_discovery_v2.rs`
- `src/modules/post_quantum_lattice.rs`
- `src/modules/multiverse_router.rs`

**Endpoints propuestos**:

- `/api/v1/energy/analyze-molecular`
- `/api/v1/energy/simulate-physics`
- `/api/v1/energy/code-to-energy`
- `/api/v1/energy/discover`
- `/api/v1/energy/batch-simulate`
- `/api/v1/energy/discoveries`
- `/api/v1/energy/export-esg`

**Variable de entorno**: `RUST_ENERGY_SIDECAR_URL=[http://localhost:8083`](http://localhost:8083`)

**Beneficios**:

- Startup rápido (< 2 segundos)
- Simulaciones de física pesadas aisladas
- Quantum speculation engine separado
- No bloquea otros servicios

---

### 4. rust-autonomous-sidecar (8084) - RECOMENDADO

**Propósito**: Autonomous Development & Subagent Orchestrator

**Módulos a migrar**:

- `src/autonomous/subagents/` - 42 subagentes
- `src/modules/executor.rs` - SevenStepExecutor
- `src/modules/extraordinary_orchestrator.rs`
- `src/modules/code_generator.rs`
- `src/modules/code_generator_offline/`

**Endpoints propuestos**:

- `/api/v1/autonomous/auto-discover`
- `/api/v1/autonomous/technical-debt`
- `/api/v1/autonomous/full-stack-create`
- `/api/v1/subagents/list`
- `/api/v1/subagents/metrics`
- `/api/v1/subagents/health`
- `/api/v1/subagents/route`

**Variable de entorno**: `RUST_AUTONOMOUS_SIDECAR_URL=[http://localhost:8084`](http://localhost:8084`)

**Beneficios**:

- Startup rápido (< 3 segundos)
- 42 subagentes inicializados en background (lazy loading)
- Orquestador separado
- No bloquea el monolito principal

---

### 5. rust-prediction-sidecar (8085) - RECOMENDADO

**Propósito**: Prediction Engine & Learning por Dominio

**Módulos a migrar**:

- `src/modules/prediction_engine.rs`
- `src/modules/domain_prediction_engines.rs`
- `src/modules/learning_engine.rs`
- `src/modules/timing_predictor.rs`

**Endpoints propuestos**:

- `/api/v1/predictions/analyze`
- `/api/v1/predictions/apply`
- `/api/v1/predictions/engines`
- `/api/v1/predictions/metrics/domain/:domain`
- `/api/v1/predictions/metrics/all-domains`
- `/api/v1/predictions/tune`
- `/api/v1/predictions/thresholds`
- `/api/v1/predictions/feedback`

**Variable de entorno**: `RUST_PREDICTION_SIDECAR_URL=[http://localhost:8085`](http://localhost:8085`)

**Beneficios**:

- Startup rápido (< 2 segundos)
- Learning engine separado
- Feedback loop aislado
- No afecta a otros servicios

---

### 6. rust-blockchain-sidecar (8086) - RECOMENDADO

**Propósito**: ByeBut Chain L1 (Proof-of-Impact)

**Módulos a migrar**:

- `src/modules/blockchain/`
- `src/modules/co2_tracker.rs`
- `src/modules/layer2_token_engine.rs` (deprecated but needed for transition)

**Endpoints propuestos**:

- `/api/v1/blockchain/health`
- `/api/v1/blockchain/chain-id`
- `/api/v1/blockchain/network-stats`
- `/api/v1/blockchain/validators`
- `/api/v1/blockchain/block/{number}`
- `/api/v1/blockchain/block/hash/{hash}`
- `/api/v1/co2/track`
- `/api/v1/co2/certificates`

**Variable de entorno**: `RUST_BLOCKCHAIN_SIDECAR_URL=[http://localhost:8086`](http://localhost:8086`)

**Beneficios**:

- Startup rápido (< 2 segundos)
- Blockchain operations separadas
- P2P network inicializado en background
- Consensus engine aislado

---

### 7. rust-knowledge-sidecar (8087) - RECOMENDADO

**Propósito**: Knowledge Synthesizer & Hybrid RAG

**Módulos a migrar**:

- `src/api/knowledge_synthesizer.rs`
- `src/modules/hybrid_rag.rs`
- `src/modules/unified_knowledge_engine.rs`

**Endpoints propuestos**:

- `/api/v1/knowledge/synthesize`
- `/api/v1/knowledge/query`
- `/api/v1/knowledge/ingest`
- `/api/v1/knowledge/status`

**Variable de entorno**: `RUST_KNOWLEDGE_SIDECAR_URL=[http://localhost:8087`](http://localhost:8087`)

**Beneficios**:

- Startup rápido (< 2 segundos)
- LocalKnowledgeBase inicializado correctamente
- Hybrid RAG separado
- No bloquea otros servicios

---

### 8. rust-sidecar-core (8080) - MONOLITO REDUCIDO

**Propósito**: Servicios core restantes (SWARM, Relay, DRP, ESG, Landing)

**Módulos que permanecen**:

- `src/swarm/` - Swarm Orchestrator
- `src/relay/` - Relay Agent
- `src/modules/drp_orchestrator.rs` - DRP & ESG
- `src/modules/esg_reporting_engine.rs`
- `src/api/landing.rs` - Landing Page API
- `src/modules/5_superpowers/` - 5 Superpoderes core
  - `intelligence_engine.rs`
  - `crypto_envelope.rs`
  - `co2_tracker.rs`
  - `security_sentry.rs`
  - `energy_discovery_v2.rs` (solo si no separado)

**Endpoints que permanecen**:

- `/api/v1/swarm/*`
- `/api/v1/relay/*`
- `/api/v1/drp/*`
- `/api/v1/esg/*`
- `/api/v1/landing/*`
- `/api/v1/5apps/*`
- `/health` (core health check)

**Variable de entorno**: `RUST_SIDECAR_URL=[http://localhost:8080`](http://localhost:8080`)

**Beneficios**:

- Startup rápido (< 5 segundos)
- Solo servicios core
- Sin 42 subagentes
- Sin Self-Play Training
- Sin modules pesados

---

## Resumen de Puertos

| Servicio                | Puerto | Estado             | Startup |
| ----------------------- | ------ | ------------------ | ------- |
| rust-media-sidecar      | 8081   | ✅ Funcional       | < 1s    |
| rust-biological-sidecar | 8082   | ❌ No implementado | < 2s    |
| rust-energy-sidecar     | 8083   | ❌ No implementado | < 2s    |
| rust-autonomous-sidecar | 8084   | ❌ No implementado | < 3s    |
| rust-prediction-sidecar | 8085   | ❌ No implementado | < 2s    |
| rust-blockchain-sidecar | 8086   | ❌ No implementado | < 2s    |
| rust-knowledge-sidecar  | 8087   | ❌ No implementado | < 2s    |
| rust-sidecar-core       | 8080   | ❌ Timeout         | < 5s    |

## Configuración de Variables de Entorno

Agregar al `.env`:

````bash
# ========================================
# RUST SIDECAR MICROSERVICES

# Rust Sidecar Core (reduced monolith)

RUST_SIDECAR_URL=[http://localhost:8080](http://localhost:8080)

# Rust Media Sidecar (Neural Media Studio)

RUST_MEDIA_SIDECAR_URL=[http://localhost:8081](http://localhost:8081)

# Rust Biological Sidecar (Biological Healing)

RUST_BIOLOGICAL_SIDECAR_URL=[http://localhost:8082](http://localhost:8082)

# Rust Energy Sidecar (Energy Discovery)

RUST_ENERGY_SIDECAR_URL=[http://localhost:8083](http://localhost:8083)

# Rust Autonomous Sidecar (Autonomous Development)

RUST_AUTONOMOUS_SIDECAR_URL=[http://localhost:8084](http://localhost:8084)

# Rust Prediction Sidecar (Prediction Engine)

RUST_PREDICTION_SIDECAR_URL=[http://localhost:8085](http://localhost:8085)

# Rust Blockchain Sidecar (ByeBut Chain L1)

RUST_BLOCKCHAIN_SIDECAR_URL=[http://localhost:8086](http://localhost:8086)

# Rust Knowledge Sidecar (Knowledge Synthesizer)

RUST_KNOWLEDGE_SIDECAR_URL=[http://localhost:8087](http://localhost:8087)

```text
## Beneficios de Esta Arquitectura

1. **Startup rápido**: Cada servicio arranca en < 3 segundos
2. **Aislamiento de fallos**: Un servicio caído no afecta a otros
3. **Escalabilidad independiente**: Cada servicio puede escalar según demanda
4. **Deployment independiente**: Actualizar un servicio sin re-deployar todo
5. **Testing más fácil**: Testear módulos individualmente
6. **Depuración más fácil**: Logs separados por servicio
7. **Resource management**: Asignar recursos específicos por servicio
8. **Team scalability**: Diferentes equipos pueden trabajar en diferentes servicios

## Próximos Pasos

### Prioridad 1: rust-sidecar-core (8080)

- Separar módulos pesados (Biological, Energy, Autonomous, Prediction, Blockchain, Knowledge)
- Mantener solo servicios core (SWARM, Relay, DRP, ESG, Landing, 5 Superpoderes)
- Implementar lazy loading para subagentes (si alguno queda)
- Verificar que arranque en < 5 segundos

### Prioridad 2: rust-biological-sidecar (8082)

- Migrar 10 submódulos biológicos
- Implementar endpoints correspondientes
- Integrar con Express

### Prioridad 3: rust-autonomous-sidecar (8084)

- Migrar 42 subagentes
- Implementar lazy loading para subagentes
- Migrar SevenStepExecutor

### Prioridad 4: Otros servicios

- Implementar en orden de prioridad según necesidades del negocio

## Conclusión

El Rust Sidecar original es un monolito demasiado complejo con startup lento y timeout HTTP. La solución es separar módulos en microservicios independientes, cada uno con startup rápido y aislamiento de problemas. Esto ya se demostró exitoso con rust-media-sidecar (8081), que funciona perfectamente con startup < 1 segundo.
````

> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Prompt de Auditoría Completa del Proyecto ByeBut

**Fecha**: 2026-10-25
**Objetivo**: Auditoría integral de completitud del código y arquitectura microservicios mediante sub-agentes Rust

---

## 🎯 OBJETIVO GENERAL

Realizar una auditoría sistemática del proyecto ByeBut utilizando el sistema de sub-agentes Rust para verificar:

1. **Completitud de código** en cada servicio Rust
2. **Implementación de endpoints** vs planificación
3. **Integración inter-servicios** y dependencias
4. **Estado de funcionalidades** de los 5 Superpoderes
5. **Roadmaps y configuración autonómica**
6. **Health checks y monitoreo**
7. **Integración con Express/Next.js/Supabase**

---

## 📋 ARQUITECTURA A AUDITAR

### Servicios Rust Microservicios

| Servicio                | Puerto        | Propósito                  | Directorio                 |
| ----------------------- | ------------- | -------------------------- | -------------------------- |
| rust-sidecar-core       | 8080          | 5 Superpoderes + DRP + ESG | `rust-sidecar-core/`       |
| rust-media-sidecar      | 8083          | Neural Media Studio        | `rust-media-sidecar/`      |
| rust-autonomous-sidecar | 8084          | 42 subagentes              | `rust-autonomous-sidecar/` |
| rust-prediction-sidecar | 8087          | Prediction Engine          | `rust-prediction-sidecar/` |
| rust-game-dev-sidecar   | 8090          | Game Dev Tools             | `rust-game-dev-sidecar/`   |
| rust-sidecar original   | 8080 (legado) | Monolito original          | `rust-sidecar/`            |

### Servicios Complementarios

| Servicio         | Puerto | Directorio      |
| ---------------- | ------ | --------------- |
| Express Backend  | 3002   | `server/`       |
| Next.js Frontend | 3000   | `landing-next/` |
| PostgreSQL       | 5432   | Docker Compose  |
| Redis            | 6379   | Docker Compose  |

---

## 🔍 SECCIÓN 1: AUDITORÍA DE CÓDIGO POR SERVICIO

### 1.1 rust-sidecar-core (Puerto 8080)

**Módulos a auditar**:

- `src/modules/intelligence_engine.rs` - NLP child safety
- `src/modules/crypto_envelope.rs` - ZK envelope AES-256-GCM
- `src/modules/co2_tracker.rs` - CO2 batch + Merkle ESG certificates
- `src/modules/security_sentry.rs` - AtomicBool Kill-Switch + audit SHA-256
- `src/modules/energy_discovery_v2.rs` - Análisis molecular + quantum simulation
- `src/modules/drp_orchestrator.rs` - DRP Wave 6
- `src/modules/esg_reporting_engine.rs` - GRI/SASB/TCFD/ESRS
- `src/modules/prediction_engine.rs` - Prediction Engine
- `src/modules/learning_engine.rs` - Learning Engine
- `src/modules/autonomous_mode.rs` - Autonomous execution
- `src/modules/code_generator.rs` - Code generation
- `src/modules/web_search_bridge.rs` - Web search integration

**Endpoints a verificar**:

````GET /health
GET  /api/v1/drp/status
POST /api/v1/drp/smoke-test
POST /api/v1/esg/report
POST /api/v1/esg/report/sasb
GET  /api/v1/esg/demo
GET  /api/v1/analysis/sed
POST /api/v1/autonomous/auto-discover
POST /api/v1/autonomous/technical-debt
POST /api/v1/autonomous/full-stack-create
POST /api/v1/predictions/analyze
POST /api/v1/predictions/apply
GET  /api/v1/predictions/engines
POST /api/v1/predictions/tech-radar/signals

```text
**Verificaciones**:

- [ ] Todos los módulos están implementados
- [ ] Todos los endpoints responden con código 200/201/202
- [ ] Health check verifica dependencias (PostgreSQL, rust-media-sidecar)
- [ ] Error handling implementado en todos los endpoints
- [ ] Logging estructurado en todos los módulos
- [ ] Métricas expuestas (si Prometheus/OTEL implementado)
- [ ] Tests unitarios para cada módulo
- [ ] Tests de integración para endpoints críticos

---

### 1.2 rust-media-sidecar (Puerto 8083)

**Módulos a auditar**:

- `src/modules/media_generation/image_generator.rs`
- `src/modules/media_generation/video_generator.rs`
- `src/modules/media_generation/quality_checker.rs`
- `src/modules/media_generation/cache_manager.rs`
- `src/modules/media_generation/template_manager.rs`

**Endpoints a verificar**:

```GET  /health
GET  /api/v1/media/templates
POST /api/v1/media/generate-image
POST /api/v1/media/generate-video
POST /api/v1/media/batch-generate
POST /api/v1/media/quality-check
GET  /api/v1/media/cache-status
POST /api/v1/media/clear-cache

```text
**Verificaciones**:

- [ ] Health check responde
- [ ] 7 endpoints implementados (501 donde no está implementado)
- [ ] Startup time < 1s (según especificación)
- [ ] Cache manager funcional
- [ ] Template manager funcional
- [ ] Error handling para timeouts de generación
- [ ] Rate limiting implementado
- [ ] Logs de generación y métricas

---

### 1.3 rust-autonomous-sidecar (Puerto 8084)

**Módulos a auditar**:

- `src/autonomous/subagents/subagent_orchestrator.rs`
- `src/autonomous/subagents/agent_registry.rs`
- `src/autonomous/subagents/task_router.rs`
- `src/autonomous/subagents/subagent_executor_engine.rs`
- `src/autonomous/subagents/code_execution_bridge.rs`
- `src/autonomous/subagents/workspace_writer_agent.rs`

**42 subagentes a verificar**:
Revisar registro en `agent_registry.rs` para confirmar que los 42 subagentes están:

- [ ] Registrados con capabilities correctas
- [ ] Con implementación de `execute()`
- [ ] Con validación de parámetros
- [ ] Con error handling
- [ ] Con logging de ejecución

**Endpoints a verificar**:

```GET  /health
POST /api/v1/subagents/execute
POST /api/v1/subagents/task
GET  /api/v1/subagents/list
GET  /api/v1/subagents/metrics
GET  /api/v1/subagents/health
POST /api/v1/subagents/route
POST /api/v1/subagents/executor/run-all-roadmaps
GET  /api/v1/subagents/executor/metrics
POST /api/v1/subagents/{task_id}/cancel
GET  /api/v1/subagents/state
WS   /api/v1/subagents/logs/ws

```text
**Verificaciones**:

- [ ] Health check responde (actualmente timeout - diagnosticar)
- [ ] AgentAuth loopback protection implementado
- [ ] Cola de tareas funcional
- [ ] TaskRouter enruta correctamente
- [ ] Git Sandbox implementado y funcional
- [ ] CodeExecutionBridge aplica mutaciones correctamente
- [ ] WorkspaceWriterAgent escribe archivos
- [ ] Streaming de logs WS implementado
- [ ] Métricas de ejecución disponibles

---

### 1.4 rust-prediction-sidecar (Puerto 8087)

**Módulos a auditar**:

- `src/modules/prediction_engine.rs`
- `src/modules/domain_prediction_engines.rs`
- `src/modules/learning_engine.rs`
- `src/modules/prediction_learning.rs`

**Endpoints a verificar**:

```GET  /health
POST /api/v1/predictions/feedback
GET  /api/v1/predictions/metrics
GET  /api/v1/predictions/metrics/domain/:domain
GET  /api/v1/predictions/metrics/all-domains
POST /api/v1/predictions/tune
POST /api/v1/predictions/thresholds

```text
**Verificaciones**:

- [ ] Health check responde
- [ ] Learning por dominio implementado (HashMap<DomainType, PredictionAccuracyMetrics>)
- [ ] Feedback loop funcional
- [ ] Auto-tuning implementado
- [ ] Métricas por dominio disponibles
- [ ] Thresholds configurables
- [ ] Migración de Prediction Learning aplicada (20261015000003)

---

### 1.5 rust-game-dev-sidecar (Puerto 8090)

**Módulos a auditar**:

- `src/integrations/unity_bridge.rs`
- `src/integrations/unreal_bridge.rs`
- `src/integrations/godot_bridge.rs`
- `src/modules/game_asset_generator.rs`
- `src/modules/scene_composer.rs`

**Endpoints a verificar**:

```GET  /health
POST /api/v1/game-dev/generate-asset
POST /api/v1/game-dev/compose-scene
GET  /api/v1/game-dev/templates
POST /api/v1/game-dev/export-unity
POST /api/v1/game-dev/export-unreal
POST /api/v1/game-dev/export-godot

```text
**Verificaciones**:

- [ ] Health check responde
- [ ] Integración Unity funcional
- [ ] Integración Unreal funcional
- [ ] Integración Godot funcional
- [ ] Asset generator funcional
- [ ] Scene composer funcional
- [ ] Export a motores de juego funcionales

---

### 1.6 rust-sidecar Original (Legado)

**Estado**: Inactivo por timeout en Self-Play Training

**Verificaciones**:

- [ ] Self-Play Training deshabilitado durante startup (parche aplicado)
- [ ] 5 Superpoderes migrados a rust-sidecar-core
- [ ] Neural Media migrado a rust-media-sidecar
- [ ] Subagentes migrados a rust-autonomous-sidecar
- [ ] Prediction Engine migrado a rust-prediction-sidecar
- [ ] Compatibilidad con rutas legacy (si se mantiene)

---

## 🔍 SECCIÓN 2: AUDITORÍA DE INTEGRACIÓN INTER-SERVICIOS

### 2.1 Service Bridge

**Verificaciones**:

- [ ] `ServiceBridge` implementado en rust-sidecar-core
- [ ] Comunicación con rust-media-sidecar (8083) funcional
- [ ] Comunicación con rust-autonomous-sidecar (8084) funcional
- [ ] Comunicación con rust-prediction-sidecar (8087) funcional
- [ ] Comunicación con rust-game-dev-sidecar (8090) funcional
- [ ] Timeout handling implementado
- [ ] Retry logic implementado
- [ ] Circuit breaker implementado

### 2.2 Express Backend Proxy

**Archivo**: `server/routes/subagents.ts`

**Verificaciones**:

- [ ] Proxy a Rust subagents implementado
- [ ] Authentication middleware aplicado
- [ ] Error handling de timeouts
- [ ] Logging de requests proxy
- [ ] Rate limiting en endpoints críticos

### 2.3 Next.js Frontend Integration

**Directorio**: `landing-next/src/components/ide/`

**Verificaciones**:

- [ ] 9 hooks implementados (según IDE Excellence Implementation)
- [ ] Predictive UX components renderizan
- [ ] Learning Loops components renderizan
- [ ] API calls a Express funcional
- [ ] Error boundaries implementados
- [ ] Loading states implementados

---

## 🔍 SECCIÓN 3: AUDITORÍA DE BASE DE DATOS

### 3.1 Supabase PostgreSQL

**Migraciones a verificar**:

- `supabase/migrations/20260827000001_devices_unified_master.sql` - Tabla canónica
- `supabase/migrations/20261007000001_verified_billing_ledger.sql` - Billing ledger
- `supabase/migrations/20261014000001_bye_token_pricing.sql` - $BYE Pricing
- `supabase/migrations/20261014000002_bye_token_revenue.sql` - $BYE Revenue
- `supabase/migrations/20261015000003_prediction_learning.sql` - Prediction Learning

**Verificaciones**:

- [ ] Todas las migraciones aplicadas en Supabase
- [ ] Tablas creadas con structure correcto
- [ ] RLS policies implementadas
- [ ] Índices creados para queries frecuentes
- [ ] Foreign keys funcionales
- [ ] Triggers implementados (si aplica)
- [ ] Functions implementadas (si aplica)

### 3.2 Redis

**Verificaciones**:

- [ ] Redis conectable desde todos los sidecars
- [ ] Cache de Neural Media funcional
- [ ] Session storage implementado
- [ ] Rate limiting con Redis funcional
- [ ] Pub/Sub para eventos inter-servicios (si aplica)

---

## 🔍 SECCIÓN 4: AUDITORÍA DE FUNCIONALIDADES CORE

### 4.1 5 Superpoderes

| Superpoder          | Estado | Verificaciones                                                                            |
| ------------------- | ------ | ----------------------------------------------------------------------------------------- |
| Intelligence Engine | LIVE   | [ ] NLP child safety funcional<br>[ ] Rule engine integrado<br>[ ] Local AI integrado     |
| Crypto Envelope     | LIVE   | [ ] ZK envelope funcional<br>[ ] AES-256-GCM implementado<br>[ ] Anti-replay mechanism    |
| CO2 Tracker         | LIVE   | [ ] CO2 batch funcional<br>[ ] Merkle ESG certificates<br>[ ] Integration con Supabase    |
| Security Sentry     | LIVE   | [ ] AtomicBool Kill-Switch<br>[ ] Audit SHA-256<br>[ ] Logging de eventos                 |
| Energy Discovery    | LIVE   | [ ] Análisis molecular<br>[ ] Quantum simulation<br>[ ] Integration con prediction engine |

### 4.2 DRP + ESG

**Verificaciones**:

- [ ] DRP Wave 6 implementado
- [ ] ESG Reporting Engine (GRI/SASB/TCFD/ESRS) funcional
- [ ] Endpoint `/api/v1/drp/status` responde
- [ ] Endpoint `/api/v1/esg/report` genera reportes
- [ ] Integration con Supabase para almacenar reports
- [ ] Métricas de ESG tracking

### 4.3 Neural Media Studio

**Verificaciones**:

- [ ] 7 endpoints implementados
- [ ] Generación de imágenes funcional
- [ ] Generación de videos funcional
- [ ] Quality check implementado
- [ ] Cache manager funcional
- [ ] Templates manager funcional
- [ ] Integration con rust-sidecar-core

### 4.4 Prediction Engine

**Verificaciones**:

- [ ] Learning por dominio implementado
- [ ] Feedback loop funcional
- [ ] Auto-tuning implementado
- [ ] Métricas por dominio disponibles
- [ ] Integration con autonomous mode
- [ ] Thresholds configurables

### 4.5 Autonomous Mode

**Verificaciones**:

- [ ] Executor (7-step workflow) implementado
- [ ] Observer implementado
- [ ] Learning Engine integrado
- [ ] Roadmap execution configurado
- [ ] Git Sandbox funcional
- [ ] CodeExecutionBridge aplica mutaciones
- [ ] WorkspaceWriterAgent escribe archivos

---

## 🔍 SECCIÓN 5: AUDITORÍA DE ROADMAPS

### 5.1 Roadmap ByeBut Chain L1

**Archivo**: `docs/ROADMAP_BLOCKCHAIN_2026-10-14.md`

**Verificaciones**:

- [ ] Roadmap documentado
- [ ] Tasks por fase definidas
- [ ] Dependencies identificadas
- [ ] Integration con autonomous mode configurada
- [ ] Progress tracking implementado

### 5.2 Roadmap CO2 Credits

**Archivo**: `docs/ROADMAP_CO2_2026-10-14.md`

**Verificaciones**:

- [ ] Roadmap documentado
- [ ] Tasks por fase definidas
- [ ] Dependencies identificadas
- [ ] Integration con autonomous mode configurada
- [ ] Progress tracking implementado

### 5.3 Roadmap Ecosystem

**Archivo**: `docs/ROADMAP_ECOSYSTEM_2026-10-14.md`

**Verificaciones**:

- [ ] Roadmap documentado
- [ ] Tasks por fase definidas
- [ ] Dependencies identificadas
- [ ] Integration con autonomous mode configurada
- [ ] Progress tracking implementado

---

## 🔍 SECCIÓN 6: AUDITORÍA DE CONFIGURACIÓN

### 6.1 Variables de Entorno

**Archivo**: `.env.example`

**Verificaciones**:

- [ ] Todas las variables requeridas documentadas
- [ ] JWT_SECRET configurado
- [ ] DATABASE_URL configurado con sslmode=require para Supabase
- [ ] REDIS_URL configurado
- [ ] URLs de sidecars configuradas
- [ ] API keys de servicios externos documentadas

### 6.2 Docker Compose

**Archivo**: `docker-compose.yml`

**Verificaciones**:

- [ ] Todos los servicios definidos
- [ ] Puertos configurados correctamente
- [ ] Volumes configurados
- [ ] Networks configuradas
- [ ] Environment variables configuradas
- [ ] Health checks configurados
- [ ] Dependencies entre servicios configuradas

### 6.3 Scripts de Setup

**Archivos**:

- `scripts/setup/start-all-sidecars.ps1`
- `scripts/setup/start-local.ps1`
- `scripts/setup/cargo-serial.ps1`

**Verificaciones**:

- [ ] Script `start-all-sidecars.ps1` compila todos los sidecars
- [ ] Script `start-all-sidecars.ps1` inicia todos los sidecars
- [ ] Script `start-all-sidecars.ps1` valida health checks
- [ ] Script `start-all-sidecars.ps1` maneja procesos existentes
- [ ] Script `cargo-serial.ps1` respeta mutex de Cargo en Windows
- [ ] Scripts manejan errores correctamente

---

## 🔍 SECCIÓN 7: AUDITORÍA DE SEGURIDAD

### 7.1 Autenticación y Autorización

**Verificaciones**:

- [ ] JWT implementation en Express
- [ ] JWT verification en Rust sidecars
- [ ] AgentAuth loopback protection en subagentes
- [ ] RLS policies en Supabase
- [ ] API key validation para servicios externos

### 7.2 Secrets Management

**Verificaciones**:

- [ ] Secrets en `.env` (no commiteados)
- [ ] No secrets hardcodeados en código
- [ ] `.gitignore` incluye archivos sensibles
- [ ] Environment variables en Docker Compose

### 7.3 Input Validation

**Verificaciones**:

- [ ] Input validation en todos los endpoints
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS prevention en Next.js
- [ ] CSRF protection en Express
- [ ] Rate limiting en endpoints críticos

---

## 🔍 SECCIÓN 8: AUDITORÍA DE MONITOREO Y LOGGING

### 8.1 Logging

**Verificaciones**:

- [ ] Logging estructurado en todos los servicios
- [ ] Log levels configurables
- [ ] Logs de errores con stack traces
- [ ] Logs de requests en Express
- [ ] Logs de ejecución de subagentes

### 8.2 Métricas

**Verificaciones**:

- [ ] Métricas de requests por endpoint
- [ ] Métricas de latencia
- [ ] Métricas de errores
- [ ] Métricas de ejecución de subagentes
- [ ] Métricas de prediction accuracy
- [ ] Integration con Prometheus/OTEL (si aplica)

### 8.3 Health Checks

**Verificaciones**:

- [ ] Health check en todos los servicios
- [ ] Health check verifica dependencias
- [ ] Health check expone métricas básicas
- [ ] Health check de liveness y readiness (si Kubernetes)

---

## 🔍 SECCIÓN 9: AUDITORÍA DE TESTS

### 9.1 Tests Unitarios

**Verificaciones**:

- [ ] Tests de módulos Rust
- [ ] Tests de componentes Next.js
- [ ] Tests de rutas Express
- [ ] Tests de funciones Supabase
- [ ] Coverage report > 70% (ideal)

### 9.2 Tests de Integración

**Verificaciones**:

- [ ] Tests de integración Express ↔ Rust
- [ ] Tests de integración Rust ↔ Supabase
- [ ] Tests de integración Rust ↔ Redis
- [ ] Tests de integración Next.js ↔ Express
- [ ] Tests de integración inter-sidecars

### 9.3 Tests E2E

**Verificaciones**:

- [ ] Tests E2E de user flows críticos
- [ ] Tests E2E de autonomous execution
- [ ] Tests E2E de prediction learning
- [ ] Tests E2E de media generation

---

## 🔍 SECCIÓN 10: AUDITORÍA DE DOCUMENTACIÓN

### 10.1 Documentación Técnica

**Verificaciones**:

- [ ] `AGENTS.md` actualizado
- [ ] `docs/SIDECARS_ARCHITECTURE_GUIDE_2026-10-23.md` actualizado
- [ ] `docs/ESTADO_ACTUAL_SERVICIOS_2026-10-23.md` actualizado
- [ ] `docs/IDE_EXCELLENCE_IMPLEMENTATION_COMPLETE_2026-10-23.md` actualizado
- [ ] Roadmaps documentados
- [ ] README.md en cada servicio

### 10.2 Documentación de API

**Verificaciones**:

- [ ] OpenAPI/Swagger para Express
- [ ] Documentación de endpoints Rust
- [ ] Ejemplos de uso de subagentes
- [ ] Ejemplos de integración

---

## 📊 FORMATO DE REPORTE DE AUDITORÍA

El reporte final debe incluir:

### Resumen Ejecutivo

- % de completitud por servicio
- % de endpoints implementados
- % de tests con coverage
- Issues críticos identificados
- Recomendaciones prioritarias

### Detalle por Servicio

```## Servicio: [Nombre]

- **Estado**: [LIVE/OFFLINE/PARTIAL]
- **Puerto**: [Número]
- **Completitud**: [X%]
- **Endpoints**: [Y/Z implementados]
- **Tests**: [Coverage%]
- **Issues Críticos**:
  - [ ] Issue 1
  - [ ] Issue 2
- **Recomendaciones**:
  - [ ] Recomendación 1
  - [ ] Recomendación 2

```text
### Matriz de Dependencias

- Diagrama de dependencias entre servicios
- Endpoints que dependen de otros servicios
- Points of failure identificados

### Roadmap de Completitud

- Tareas pendientes por prioridad
- Estimación de esfuerzo
- Dependencies entre tareas

---

## 🚀 EJECUCIÓN DE LA AUDITORÍA

### Paso 1: Levantar Todos los Servicios

```bash
powershell -ExecutionPolicy Bypass -File scripts/setup/start-all-sidecars.ps1

```text
### Paso 2: Ejecutar Auditoría con Subagentes

Usar el endpoint `/api/v1/subagents/execute` con el WorkspaceWriterAgent para crear un reporte estructurado:

```bash
curl -X POST [http://127.0.0.1:8080/api/v1/subagents/execute](http://127.0.0.1:8080/api/v1/subagents/execute) \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Ejecutar auditoría completa del proyecto",
    "parameters": {
      "audit_scope": "all_services",
      "output_format": "markdown",
      "output_path": "docs/AUDITORIA_COMPLETA_2026-10-25.md"
    },
    "required_capability": "code_audit"
  }'

```text
### Paso 3: Generar Reporte de Completitud

El subagent debe:

1. Leer todos los archivos de código de cada servicio
2. Verificar implementación de endpoints
3. Verificar tests
4. Verificar integración
5. Verificar documentación
6. Generar reporte en `docs/AUDITORIA_COMPLETA_2026-10-25.md`

---

## 🎯 CRITERIOS DE ÉXITO

La auditoría se considera exitosa si:

1. **Completitud de código**: > 80% de código planificado implementado
2. **Endpoints**: > 90% de endpoints planificados implementados
3. **Tests**: > 70% coverage en módulos críticos
4. **Integración**: Todos los servicios se comunican correctamente
5. **Health checks**: Todos los servicios responden a `/health`
6. **Documentación**: Toda la documentación actualizada
7. **Seguridad**: No secrets hardcodeados, RLS policies implementadas
8. **Performance**: Startup time < 30s para sidecars, < 5s para rust-media-sidecar

---

## 📝 NOTAS ADICIONALES

- El rust-sidecar original está inactivo por timeout en Self-Play Training. Prioridad: aplicar parche para deshabilitar Self-Play Training durante startup.
- rust-autonomous-sidecar tiene health check timeout. Prioridad: diagnosticar y fix.
- rust-media-sidecar tiene 501 endpoints donde no está implementado. Prioridad: implementar endpoints pendientes.
- rust-prediction-sidecar está offline. Prioridad: verificar startup y health check.
- rust-game-dev-sidecar está offline. Prioridad: verificar startup y health check.

---

**FIN DEL PROMPT DE AUDITORÍA**
````

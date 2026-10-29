# rust-sidecar-core (candidato sombra 8090) - Roadmap de Implementación

**Fecha**: 2026-10-22
**Estado**: Candidato en sombra; paridad de rutas y auth no verificada.
**Propósito**: Documentar implementación actual, simplificaciones temporales y plan de reactivación.

> **Estado de separación**: `8080` actualmente responde como `rust-sidecar-core`; el candidato del código fuente usa `8090` para sombra. El candidato se compiló con un `CARGO_TARGET_DIR` aislado y `GET /health` devolvió `200` en `8090`; el proceso vivo de `8080` quedó intacto. La prueba arrancó con PostgreSQL inaccesible y la dependencia Media no disponible, por lo que verifica startup/liveness solamente, no paridad de rutas ni auth. Go conserva `8081` y WebSocket familiar `8082`. Los puertos reservados son Media `8083`, Autonomous `8084`, Biological `8085`, Energy `8086`, Prediction `8087`, Blockchain `8088` y Knowledge `8089`. `8084` sigue ligado a un proceso local `rust-autonomous-sidecar`; una petición a `GET /health` recibió una respuesta TCP vacía. No iniciar una instancia duplicada ni terminar ese proceso. `/api/v1/media/templates` en Core `8080` respondió `404`, por lo que el proxy usa el puerto dedicado `8083`. Media y Autonomous no tienen implementaciones funcionales completas: el código fuente devuelve `501 Not Implemented` en operaciones pendientes y sus bridges quedan deshabilitados. No enrutarles tráfico ni considerar el candidato Core listo para cutover sin pruebas de paridad y auth.

---

## 📊 Estado Actual (Fase 1 - MVP)

### ✅ Módulos CORE Implementados

**5 Superpoderes + DRP + ESG + Nuclear IAEA + Infraestructura Core**

| Módulo                   | Estado  | Funcionalidad                                                  | Prioridad |
| ------------------------ | ------- | -------------------------------------------------------------- | --------- |
| intelligence_engine      | ✅ FULL | NLP child safety (Superpoder 1)                                | CRÍTICA   |
| crypto_envelope          | ✅ FULL | ZK envelope AES-256-GCM (Superpoder 2)                         | CRÍTICA   |
| co2_tracker              | ⚠️ MVP  | CO2 batch + Merkle ESG certificates (Superpoder 3)             | CRÍTICA   |
| security_sentry          | ✅ FULL | AtomicBool Kill-Switch + audit SHA-256 (Superpoder 4)          | CRÍTICA   |
| energy_discovery_v2      | ✅ FULL | Análisis molecular + quantum simulation (Superpoder 5)         | CRÍTICA   |
| blind_relay              | ⚠️ MVP  | E2E encrypted synchronization                                  | CRÍTICA   |
| wellness_engine          | ⚠️ MVP  | Curfew + Habits + Fatigue                                      | CRÍTICA   |
| xp_calculator            | ✅ FULL | Gamification logic                                             | ALTA      |
| auth                     | ✅ FULL | JWT authentication                                             | CRÍTICA   |
| policy_validator         | ✅ FULL | Compliance enforcement                                         | ALTA      |
| drp_orchestrator         | ⚠️ MVP  | Disaster Recovery & Test Recovery                              | CRÍTICA   |
| esg_reporting_engine     | ⚠️ MVP  | GRI, SASB, TCFD, ESRS reporting                                | CRÍTICA   |
| nuclear_iaea (7 módulos) | ✅ FULL | IAEA data, scraper, climate, material science, security, water | MEDIA     |
| system_bridge            | ✅ FULL | Inter-service communication                                    | CRÍTICA   |
| logging_engine           | ✅ FULL | Rotating file logs                                             | ALTA      |
| service_bridge           | ✅ FULL | HTTP client para inter-servicios                               | CRÍTICA   |

**Total**: 20 módulos CORE migrados

### Endpoints del candidato en sombra

- `GET /health` - Liveness del proceso; las dependencias se informan por separado.
- CO2 conserva las rutas live del monolito: `POST /api/v1/co2/calculate-savings`, `/validate-credit`, `/batch-process`; `GET /api/v1/co2/{organization_id}/esg-metrics` y `/report`. Las pruebas validan cálculo, batch/Merkle, métricas y reporte.
- DRP `GET /api/v1/drp/status` es de solo lectura y devuelve el estado real del orquestador.
- ESG `POST /api/v1/esg/report`, `POST /api/v1/esg/report/sasb` y `GET /api/v1/esg/demo` usan handlers reales; todos identifican explícitamente los datos sintéticos como `is_simulated: true`, `data_mode: "simulated"` y `is_auditable: false`.
- `/api/v1/drp/smoke-test` continúa en `501`: el executor existente envía un POST de heartbeat al listener `8080`, por lo que no es seguro ejecutarlo desde el candidato en sombra. `/api/v1/co2/track` no existe en las rutas live del monolito y queda en `501` hasta confirmar un contrato vigente.
- `/api/v1/blind-relay/status` y `/api/v1/wellness/curfew/status` permanecen en `501` hasta integrar sus handlers y contratos reales. No enrutar tráfico a rutas `501`.

---

## ⚠️ Simplificaciones Temporales (Punto 6 - CRÍTICO)

Estas simplificaciones se deshabilitaron para lograr el MVP rápido en Fase 1. **Deben reactivarse en Fase 2**.

### 1. TickTask Implementations ❌

**Ubicación**: `co2_tracker.rs`, `drp_orchestrator.rs`
**Estado**: Comentadas con `// NOTE: TickTask implementation disabled for rust-sidecar-core MVP`

#### 1.1 co2_tracker::TickTask

````rust
// Archivo: src/modules/co2_tracker.rs (líneas 2378-2449)
// Bloque completo comentado: impl TickTask for Co2Tracker

```text
**Funcionalidad perdida**:

- Real-time event processing con budget constraint (50ms)
- Batch processing con heurística (1ms per 100 events)
- Integration con Unreal Engine Tick Groups Pattern
- ESG batch processing deferrable

**Impacto**:

- CO2 tracking no respeta tick budget
- Sin límite de procesamiento real-time
- Potencial overflow de eventos

**Plan de reactivación**:

1. Implementar `tick_scheduler` module en rust-sidecar-core
2. Definir `TickGroup::EsgMerkle { budget_ms: 50 }`
3. Configurar `TickScheduler` en main.rs
4. Integrar co2_tracker al scheduler
5. Tests de carga para verificar budget compliance

**Dependencias**:

- ⚠️ Necesita `tick_scheduler` module (no existe aún en rust-sidecar-core)
- ⚠️ Necesita integración con `TickScheduler` en main.rs

**Prioridad**: **ALTA** - Necesario para CO2 tracking real-time

#### 1.2 drp_orchestrator::TickTask

```rust
// Archivo: src/modules/drp_orchestrator.rs (líneas 666-705)
// Bloque completo comentado: impl TickTask for DrpOrchestrator

```text
**Funcionalidad perdida**:

- DRP health check con budget constraint (1ms)
- Integration con Nervio group (must complete)
- Cached health status monitoring

**Impacto**:

- DRP monitoring no respeta tick budget
- Potencial interferencia con heartbeat
- Sin garantía de respuesta en <1ms

**Plan de reactivación**:

1. Implementar `tick_scheduler` module en rust-sidecar-core
2. Definir `TickGroup::Nervio { budget_ms: 1 }`
3. Configurar `TickScheduler` en main.rs
4. Integrar drp_orchestrator al scheduler
5. Tests de latencia para verificar <1ms response

**Dependencias**:

- ⚠️ Necesita `tick_scheduler` module (no existe aún en rust-sidecar-core)
- ⚠️ Necesita integración con `TickScheduler` en main.rs

**Prioridad**: **CRÍTICA** - Necesario para DRP monitoring en tiempo real

---

### 2. fatigue_predictor ❌

**Ubicación**: `wellness_engine.rs`
**Estado**: Comentadas import y referencias

#### 2.1 Import comentado

```rust
// Archivo: src/modules/wellness_engine.rs (línea 15)
// use crate::modules::fatigue_predictor::{FatiguePrediction, FatiguePredictor, UsageSample};

```text
#### 2.2 Campo comentado en struct

```rust
// Archivo: src/modules/wellness_engine.rs (línea 220)
// fatigue_predictor: Arc<RwLock<FatiguePredictor>>,

```text
#### 2.3 Método comentado

```rust
// Archivo: src/modules/wellness_engine.rs (líneas 425-440)
// pub fn predict_fatigue(&self, _samples: Vec<UsageSample>, daily_limit_minutes: u32) -> Result<FatiguePrediction>

```text
**Funcionalidad perdida**:

- Fatigue prediction basado en usage samples
- ARIMA-based time series forecasting
- Auto-recovery mechanisms
- Adaptive threshold calculation

**Impacto**:

- Wellness engine sin fatigue prediction
- Sin análisis de patrones de uso
- Sin detección temprana de fatiga digital

**Plan de reactivación**:

1. Copiar `fatigue_predictor.rs` desde rust-sidecar original
2. Re-habilitar import en wellness_engine.rs
3. Re-habilitar campo `fatigue_predictor` en `WellnessEngine` struct
4. Re-habilitar método `predict_fatigue`
5. Tests de integración con wellness engine

**Dependencias**:

- ⚠️ Necesita archivo `fatigue_predictor.rs` (no migrado a rust-sidecar-core)
- ⚠️ Necesita dependencias de ARIMA (stats, time series)

**Prioridad**: **MEDIA** - Importante para wellness completo pero no crítico para MVP

---

### 3. Swarm Integration ❌

**Ubicación**: `blind_relay.rs`
**Estado**: Comentadas referencias a SwarmOrchestrator

#### 3.1 Campo comentado en struct

```rust
// Archivo: src/modules/blind_relay.rs (línea 89)
// swarm_orchestrator: Option<Arc<crate::swarm::SwarmOrchestrator>>,

```text
#### 3.2 Método comentado

```rust
// Archivo: src/modules/blind_relay.rs (líneas 109-112)
// pub fn set_swarm_orchestrator(&mut self, orchestrator: Arc<crate::swarm::SwarmOrchestrator>)

```text
#### 3.3 Lógica de telemetry comentada

```rust
// Archivo: src/modules/blind_relay.rs (líneas 163-178)
// Notify SwarmOrchestrator asynchronously (Zero-Knowledge Envelope metadata)

```text
**Funcionalidad perdida**:

- Zero-Knowledge envelope telemetry
- Swarm notification on relay events
- Cross-agent event propagation
- Swarm mesh integration

**Impacto**:

- Blind relay sin telemetry a Swarm Orchestrator
- Sin propagación de eventos a Swarm Mesh
- Sin integración con agentes Swarm (CurfewAgent, Co2Agent, SecurityAgent, RelayAgent)

**Plan de reactivación**:

1. Migrar `swarm` module completo desde rust-sidecar original
2. Implementar `SwarmOrchestrator` en rust-sidecar-core
3. Re-habilitar campo `swarm_orchestrator` en `BlindRelayState`
4. Re-habilitar método `set_swarm_orchestrator`
5. Re-habilitar lógica de telemetry en `relay_message`
6. Tests de integración con Swarm Orchestrator

**Dependencias**:

- ⚠️ Necesita módulo `swarm` completo (migración grande)
- ⚠️ Necesita `SwarmOrchestrator` implementation
- ⚠️ Necesita integración con agent system

**Prioridad**: **BAJA** - Swarm puede estar en rust-sidecar original o rust-autonomous-sidecar

---

### 4. Full API Handlers ❌

**Ubicación**: `main.rs`
**Estado**: Endpoints simplificados que retornan status MVP

#### 4.1 blind_relay endpoints

```rust
// Simplificado (MVP):
.route("/api/v1/blind-relay/status", web::get().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "active",
        "message": "Blind relay operational (MVP)"
    }))
}))

// Original (completo):
.route("/api/v1/blind-relay/sync", web::post().to(blind_relay::sync_handler))
.route("/api/v1/blind-relay/status", web::get().to(blind_relay::status_handler))

```text
#### 4.2 wellness_engine endpoints

```rust
// Simplificado (MVP):
.route("/api/v1/wellness/curfew/status", web::get().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "active",
        "message": "Wellness engine operational (MVP)"
    }))
}))

// Original (completo):
.route("/api/v1/wellness/curfew/status", web::get().to(wellness_engine::curfew_status))
.route("/api/v1/wellness/curfew/activate", web::post().to(wellness_engine::activate_curfew))

```text
#### 4.3 co2_tracker endpoints

```rust
// Simplificado (MVP):
.route("/api/v1/co2/track", web::post().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "CO2 tracking operational (MVP)"
    }))
}))

// Original (completo):
.route("/api/v1/co2/track", web::post().to(co2_tracker::track_emission))
.route("/api/v1/co2/certificate", web::get().to(co2_tracker::get_certificate))

```text
#### 4.4 drp_orchestrator endpoints

```rust
// Simplificado (MVP):
.route("/api/v1/drp/status", web::get().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "message": "DRP orchestrator operational (MVP)"
    }))
}))
.route("/api/v1/drp/smoke-test", web::post().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "passed",
        "message": "Smoke test passed (MVP)"
    }))
}))

// Original (completo):
.route("/api/v1/drp/status", web::get().to(drp_orchestrator::status))
.route("/api/v1/drp/smoke-test", web::post().to(drp_orchestrator::smoke_test))

```text
#### 4.5 esg_reporting_engine endpoints

```rust
// Simplificado (MVP):
.route("/api/v1/esg/report", web::post().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "ESG report generation operational (MVP)"
    }))
}))
.route("/api/v1/esg/report/sasb", web::post().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "SASB report generation operational (MVP)"
    }))
}))
.route("/api/v1/esg/demo", web::get().to( || async {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "success",
        "message": "ESG demo operational (MVP)"
    }))
}))

// Original (completo):
.route("/api/v1/esg/report", web::post().to(esg_engine::generate_report))
.route("/api/v1/esg/report/sasb", web::post().to(esg_engine::generate_sasb_report))
.route("/api/v1/esg/demo", web::get().to(esg_engine::demo_report))

```text
**Funcionalidad perdida**:

- Blind relay sync con WebSocket
- Curfew activation/desactivation real
- CO2 tracking con cálculos reales
- Certificados ESG Merkle
- DRP smoke tests reales
- ESG reports con datos reales

**Impacto**:

- Endpoints retornan mocks de status
- Sin funcionalidad real de negocio
- Solo health checks funcionales

**Plan de reactivación**:

1. Implementar handlers completos en cada módulo
2. Reemplazar endpoints MVP con handlers reales
3. Tests de integración endpoint por endpoint
4. Validar payloads y responses
5. Documentar API con OpenAPI/Swagger

**Dependencias**:

- ⚠️ Handlers en modules (algunos no migrados)
- ⚠️ WebSocket integration (blind_relay)
- ⚠️ Database pool initialization (co2_tracker, drp, esg)

**Prioridad**: **ALTA** - Necesario para funcionalidad real

---

## 🗺️ Roadmap de Reactivación (Fase 2)

### Etapa 1: Infraestructura de TickScheduler (Semana 1)

**Objetivo**: Implementar base para TickTask en rust-sidecar-core

####
1. ✅ Crear `src/tick_scheduler.rs` basado en rust-sidecar original
2. ✅ Definir `TickGroup`, `TickResult`, `TickTask` traits
3. ✅ Implementar `TickScheduler` con budget management
4. ✅ Integrar `TickScheduler` en `main.rs`
5. ✅ Tests unitarios de tick scheduler

**Archivos a crear/modificar**:

- `src/tick_scheduler.rs` (nuevo)
- `src/lib.rs` (agregar pub mod tick_scheduler)
- `src/main.rs` (integrar TickScheduler initialization)

**Estimación**: 2-3 días

---

### Etapa 2: Reactivar TickTask Implementations (Semana 2)

**Objetivo**: Reactivar real-time processing con budget constraints

####
1. ✅ Reactivar `co2_tracker::TickTask` (descomentar bloques)
2. ✅ Reactivar `drp_orchestrator::TickTask` (descomentar bloques)
3. ✅ Configurar TickGroups en TickScheduler
4. ✅ Tests de carga para budget compliance
5. ✅ Metrics de tick execution time

**Archivos a modificar**:

- `src/modules/co2_tracker.rs` (descomentar líneas 2378-2449)
- `src/modules/drp_orchestrator.rs` (descomentar líneas 666-705)
- `src/main.rs` (configurar TickScheduler con estos tasks)

**Estimación**: 2-3 días

**Verificación**:

- CO2 tracking respeta 50ms budget
- DRP health check respeta 1ms budget
- No overflow de eventos

---

### Etapa 3: Reactivar fatigue_predictor (Semana 3)

**Objetivo**: Restaurar fatiga prediction en wellness engine

####
1. ✅ Copiar `fatigue_predictor.rs` desde rust-sidecar original
2. ✅ Agregar a `src/modules/mod.rs`
3. ✅ Reactivar import en `wellness_engine.rs`
4. ✅ Reactivar campo `fatigue_predictor` en struct
5. ✅ Reactivar método `predict_fatigue`
6. ✅ Tests de integración wellness + fatigue

**Archivos a crear/modificar**:

- `src/modules/fatigue_predictor.rs` (nuevo, copiado desde rust-sidecar)
- `src/modules/mod.rs` (agregar pub mod fatigue_predictor)
- `src/modules/wellness_engine.rs` (descomentar referencias)

**Estimación**: 2 días

**Verificación**:

- Fatigue prediction genera thresholds válidos
- Integration con wellness engine funciona
- ARIMA models convergen

---

### Etapa 4: Reactivar Full API Handlers (Semana 4)

**Objetivo**: Reemplazar endpoints MVP con handlers reales

####
1. ✅ Implementar `blind_relay::sync_handler` y `status_handler`
2. ✅ Implementar `wellness_engine::curfew_status` y `activate_curfew`
3. ✅ Implementar `co2_tracker::track_emission` y `get_certificate`
4. ✅ Implementar `drp_orchestrator::status` y `smoke_test`
5. ✅ Implementar `esg_engine::generate_report`, `generate_sasb_report`, `demo_report`
6. ✅ Reemplazar endpoints MVP en `main.rs`
7. ✅ Tests de integración endpoint por endpoint

**Archivos a modificar**:

- `src/modules/blind_relay.rs` (implementar handlers)
- `src/modules/wellness_engine.rs` (implementar handlers)
- `src/modules/co2_tracker.rs` (implementar handlers)
- `src/modules/drp_orchestrator.rs` (implementar handlers)
- `src/modules/esg_reporting_engine.rs` (implementar handlers)
- `src/main.rs` (reemplazar endpoints)

**Estimación**: 4-5 días

**Verificación**:

- Todos los endpoints retornan datos reales
- Validación de payloads funciona
- Database operations correctas
- WebSocket relay funciona (blind_relay)

---

### Etapa 5: Swarm Integration (Semana 5 - Opcional)

**Objetivo**: Integrar Swarm Orchestrator con blind relay

**Nota**: Esta etapa es opcional y puede hacerse después si Swarm se mantiene en rust-sidecar original o se migra a rust-autonomous-sidecar.

####
1. ✅ Evaluar: ¿Swarm va a rust-sidecar-core o rust-autonomous-sidecar?
2. ✅ Si rust-sidecar-core: migrar módulo `swarm` completo
3. ✅ Reactivar `swarm_orchestrator` en `blind_relay.rs`
4. ✅ Reactivar lógica de telemetry
5. ✅ Tests de integración Swarm + Blind Relay

**Archivos a crear/modificar**:

- `src/swarm/` (módulo completo si se migra)
- `src/modules/blind_relay.rs` (descomentar Swarm references)

**Estimación**: 5-7 días (migración grande)

**Decisión**:

- **Opción A**: Swarm en rust-sidecar-core → Requiere migración completa
- **Opción B**: Swarm en rust-autonomous-sidecar → Blind relay llama vía Service Bridge
- **Opción C**: Swarm permanece en rust-sidecar original → No migrar ahora

**Recomendación**: **Opción B** - Swarm en rust-autonomous-sidecar, blind relay llama vía Service Bridge

---

## 📈 Resumen de Prioridades

### CRÍTICO (Debes hacer sí o sí)

1. ✅ **TickScheduler** - Infraestructura base
2. ✅ **TickTask co2_tracker** - CO2 tracking real-time
3. ✅ **TickTask drp_orchestrator** - DRP monitoring <1ms
4. ✅ **Full API Handlers** - Funcionalidad real de negocio

### ALTA (Importante pero no bloqueante)

1. ✅ **fatigue_predictor** - Wellness completo

### BAJA/Opcional (Puede postponerse)

1. ⏸️ **Swarm Integration** - Evaluar si va a rust-autonomous-sidecar

---

## 🔗 Dependencias entre Servicios

```rust-sidecar-core candidato (8090; instancia Core existente en 8080)
├── Requiere: tick_scheduler module
├── Requiere: fatigue_predictor module
├── No activa: rust-media-sidecar (8083), aún simulado
├── No activa: rust-autonomous-sidecar (8084), aún simulado
└── No depende de: otros sidecars (autónomo para startup rápido)

```text
---

## ✅ Checklist de Reactivación

### Fase 2.1: TickScheduler

- [ ] Crear `src/tick_scheduler.rs`
- [ ] Definir traits `TickGroup`, `TickResult`, `TickTask`
- [ ] Implementar `TickScheduler`
- [ ] Integrar en `main.rs`
- [ ] Tests unitarios

### Fase 2.2: TickTask

- [ ] Reactivar `co2_tracker::TickTask`
- [ ] Reactivar `drp_orchestrator::TickTask`
- [ ] Configurar en TickScheduler
- [ ] Tests de carga budget
- [ ] Metrics de execution time

### Fase 2.3: fatigue_predictor

- [ ] Copiar `fatigue_predictor.rs`
- [ ] Agregar a `mod.rs`
- [ ] Reactivar en `wellness_engine.rs`
- [ ] Tests de integración

### Fase 2.4: Full API Handlers

- [ ] Implementar blind_relay handlers
- [ ] Implementar wellness_engine handlers
- [ ] Implementar co2_tracker handlers
- [ ] Implementar drp_orchestrator handlers
- [ ] Implementar esg_engine handlers
- [ ] Reemplazar endpoints MVP
- [ ] Tests de integración

### Fase 2.5: Swarm Integration (Opcional)

- [ ] Decidir ubicación de Swarm
- [ ] Migrar si es necesario
- [ ] Reactivar en blind_relay
- [ ] Tests de integración

---

## 📝 Notas Técnicas

### Variables de Entorno Requeridas

```bash
# rust-sidecar-core candidato (sombra; el monolito conserva 8080)

RUST_SIDECAR_CORE_PORT=8090
DATABASE_URL=postgres://...
JWT_SECRET=...
HOST=127.0.0.1  # o 0.0.0.0 para producción
NODE_ENV=development  # o production
CORS_ALLOWED_ORIGINS=[http://localhost:3000,http://127.0.0.1:3000](http://localhost:3000,http://127.0.0.1:3000)

# Puerto dedicado de Media; operaciones no implementadas responden 501.

RUST_MEDIA_SIDECAR_URL=[http://localhost:8083](http://localhost:8083)
# Sidecars reservados; no habilitar mientras sus contratos no sean funcionales.
# RUST_AUTONOMOUS_SIDECAR_URL=[http://localhost:8084](http://localhost:8084)

```text
### Comandos de Build

```bash
# Development

cd rust-sidecar-core
cargo check
cargo build
cargo run

# Production

cargo build --release
./target/release/rust-sidecar-core

```text
### Docker Compose en sombra

```bash
# Media se ejecuta en el stack normal en 8083; generación/procesamiento no implementado responde 501.

docker compose up -d rust-media-sidecar

# Inicia solo el candidato; publica 8090 en loopback y no reemplaza el listener 8080.

docker compose --profile rust-split-shadow up -d rust-sidecar-core-shadow
docker compose --profile rust-split-shadow ps rust-sidecar-core-shadow
docker compose --profile rust-split-shadow logs rust-sidecar-core-shadow
docker compose --profile rust-split-shadow stop rust-sidecar-core-shadow

```text
Requiere `DATABASE_URL` y `JWT_SECRET` en el `.env` local. El perfil deja apagado el Core candidato durante los arranques habituales de Compose.
`docker compose config --quiet` valida la configuración, pero el build de imágenes queda pendiente cuando no hay daemon Docker disponible.

### Health Check Verification

```bash
curl [http://localhost:8090/health](http://localhost:8090/health)
#
{
  "status": "healthy",
  "service": "rust-sidecar-core",
  "version": "0.1.0",
  "timestamp": "2026-10-22T...",
  "dependencies": [
    {
      "name": "rust-media-sidecar",
      "status": "unavailable",  # o "healthy" si está corriendo
      "version": "unknown",
      "timestamp": "..."
    }
  ]
}

```text
---

## 🎯 Próximos Pasos Recomendados

1. **IMMEDIATO**: Documentar este roadmap (hecho ✅)
2. **Fase 2.1**: Implementar TickScheduler (Semana 1)
3. **Fase 2.2**: Reactivar TickTask implementations (Semana 2)
4. **Fase 2.3**: Reactivar fatigue_predictor (Semana 3)
5. **Fase 2.4**: Reactivar Full API Handlers (Semana 4)
6. **EVALUAR**: Swarm integration (Semana 5 - opcional)
7. **PARALELO**: Completar y validar rust-autonomous-sidecar (8084); no afirmar ejecución funcional hasta conectar agentes reales
8. **PARALELO**: Validar contratos de rust-prediction-sidecar (8087) antes de habilitarlo desde Core

---

## 📞 Contacto

Para dudas sobre este roadmap, consultar:

- Documentación principal: `AGENTS.md`
- Service Mesh Pattern: `docs/SERVICE_MESH_COMMUNICATION_PATTERN_2026-10-22.md`
- Roadmap Blockchain: `docs/ROADMAP_BLOCKCHAIN_2026-10-14.md`
- Roadmap CO2: `docs/ROADMAP_CO2_2026-10-14.md`
- Roadmap Ecosystem: `docs/ROADMAP_ECOSYSTEM_2026-10-14.md`

---

**Última actualización**: 2026-10-22
**Estado**: Fase 1 MVP completada, Fase 2 roadmap definido
**Próxima acción**: Implementar TickScheduler (Fase 2.1)
````

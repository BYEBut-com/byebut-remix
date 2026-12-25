> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ByeButPack Fase 1: Tareas Específicas para Agentes Rust

**Fecha**: 2026-10-28
**Fase**: Fase 1 - Packs Técnicos (Weeks 2-8)
**Objetivo**: Integrar SWARM_HARNESS, Video Generator Enhancement, BICC
**Delegación**: 3 agentes Rust especializados

---

## 📋 ESTADO ACTUAL DE SIDECARS

| Sidecar                 | Puerto | Estado  | Health Check             |
| ----------------------- | ------ | ------- | ------------------------ |
| rust-sidecar-core       | 8080   | OFFLINE | ❌                       |
| rust-media-sidecar      | 8083   | OFFLINE | ❌                       |
| rust-autonomous-sidecar | 8084   | ONLINE  | ✅ healthy, 41 subagents |
| rust-prediction-sidecar | 8087   | OFFLINE | ❌                       |
| rust-game-dev-sidecar   | 8090   | OFFLINE | N/A                      |
| rust-dev-core-gateway   | 4040   | OFFLINE | ❌                       |

**Script para iniciar todos**: `scripts/setup/start-all-sidecars.ps1`

---

## 👥 AGENTES RUST PARA FASE 1

| Agente         | Especialidad                | Directorio principal  | Task          |
| -------------- | --------------------------- | --------------------- | ------------- |
| **Rust-Core**  | SWARM_HARNESS + BICC        | `rust-sidecar-core/`  | TASK-CORE-01  |
| **Rust-Media** | Video Generator Enhancement | `rust-media-sidecar/` | TASK-MEDIA-01 |
| **Rust-Media** | Video Generator Enhancement | `rust-media-sidecar/` | TASK-MEDIA-02 |
| **Rust-Media** | Video Generator Enhancement | `rust-media-sidecar/` | TASK-MEDIA-03 |

---

## 🎯 TASK-CORE-01: SWARM_HARNESS + BICC Integration

**Agente**: Rust-Core
**Duración**: 2 semanas (Weeks 2-3)
**Dependencias**: Ninguna
**Archivos clave**:

- `SWARM_HARNESS/` (source pack)
- `rust-sidecar-core/Cargo.toml`
- `rust-sidecar-core/src/`
- `rust-shared-modules/src/bicc/`

### Subtask 1.1: SWARM_HARNESS Integration

**Objetivo**: Integrar SWARM_HARNESS en rust-sidecar-core

**Pasos**:

1. Copiar `SWARM_HARNESS/crates/swarm-harness/` → `rust-sidecar-core/crates/swarm-harness/`
2. Modificar `rust-sidecar-core/Cargo.toml`:
   ```toml
   [workspace]
   members = ["crates/swarm-harness", "crates/*"]
   ```
3. En `rust-sidecar-core/src/lib.rs` o módulo relevante:
   - Importar `swarm_harness::*`
   - Implementar `TraceSink` para Supabase (multi-tenant)
   - Hookear `before_dispatch()` en el dispatcher principal
4. Implementar adaptadores:
   - Python adapter: `device-agent/adapters/python/` (cuando exista)
   - Node adapter: `landing-next/` (TypeScript bridge)

**Entregables**:

- SWARM_HARNESS crate integrado
- TraceSink conectado a Supabase
- 8 invariantes pasando en `cargo test -p swarm-harness`
- Documentación de integración en `rust-sidecar-core/SWARM_HARNESS_INTEGRATION.md`

**Verificación**:

```bash
cd rust-sidecar-core
cargo test -p swarm-harness  # Debe pasar 8/8 tests
cargo clippy -- -D warnings  # Debe estar limpio
```

**Métricas**:

- Tests: 8/8 invariantes pasando
- Clippy: 0 warnings
- Integration time: <5 días

### Subtask 1.2: BICC Server Operational

**Objetivo**: Verificar y asegurar que BICC server está escuchando

**Estado actual**: BICC está completo en `rust-shared-modules/src/bicc/` pero server aún no escuchando

**Pasos**:

1. Revisar documentación BICC: `docs/BICC_ARCHITECTURE_2026-10-26.md`
2. Iniciar BICC server HTTP (configuración existente en `rust-shared-modules/src/bicc/`)
3. Verificar health check: `curl http://localhost:PUERTO_BICC/health`
4. Configurar prefetch opt-in con métricas
5. Verificar almacenamiento/restauración de assets Webpack
6. Correr benchmark de producción: `cargo run --bin bicc-production-bench`

**Entregables**:

- BICC server operativo en puerto dedicado
- Health check endpoint respondiendo
- Prefetch opt-in activado con métricas
- Benchmark de producción pasado
- Logs de performance guardados

**Verificación**:

```bash
curl http://localhost:PUERTO_BICC/health  # Debe responder 200
cargo run --bin bicc-production-bench  # Debe completar sin errores
```

**Métricas**:

- Server uptime: 99.9%
- Prefetch hit rate: >80%
- Cache size reduction: >60%
- Build time improvement: >40%

### Subtask 1.3: Documentación Legal de IP

**Objetivo**: Verificar que documentación legal de IP está actualizada

**Estado actual**: Ya existe `docs/BICC_PATENT_DISCLOSURE_2026-10-28.md`

**Pasos**:

1. Revisar `docs/BICC_PATENT_DISCLOSURE_2026-10-28.md`
2. Verificar que todos los claims de patente están documentados
3. Verificar fecha de registro en IP Registry Index #15
4. Agregar cualquier claim nuevo si surge de la integración

**Entregables**:

- Documentación legal de IP actualizada
- Claims de patente verificados
- Fecha de registro confirmada

---

## 🎯 TASK-MEDIA-01: CreativityEngine Integration

**Agente**: Rust-Media
**Duración**: 1 semana (Week 4)
**Dependencias**: Ninguna
**Archivos clave**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- `rust-sidecar/src/extraordinary/creativity_engine.rs`
- `rust-media-sidecar/src/` (si existe)

**Objetivo**: Expandir de 7 a 21 estilos visuales usando CreativityEngine

**Pasos**:

1. Revisar plan existente: `.devin/plans/plan-video-generator-enhancement.md`
2. Integrar CreativityEngine en video_generator.rs:
   ```rust
   use crate::extraordinary::creativity_engine::CreativityEngine;
   ```
3. Implementar `brainstorm()` para generar variaciones de estilos
4. Implementar `combine_ideas()` para crear estilos híbridos (e.g., "cyberpunk-nature", "cosmic-fire")
5. Implementar `generate_creative_style()` que usa cross-pollination
6. Modificar `VideoRequest` struct para aceptar `creative_mode: bool`
7. Agregar tests unitarios para 21 estilos generados dinámicamente

**Entregables**:

- 21 estilos visuales generados dinámicamente
- Estilos híbridos únicos (combinaciones creativas)
- Creativity score tracking
- Tests unitarios pasando
- API endpoint actualizado: `POST /api/v1/media/generate-video` con `creative_mode`

**Verificación**:

```bash
cargo test --lib video_generator::tests::test_creative_styles  # Debe pasar
curl -X POST http://localhost:8083/api/v1/media/generate-video \
  -d '{"prompt": "test", "creative_mode": true}'  # Debe generar estilo híbrido
```

**Métricas**:

- Estilos: 7 → 21 (3x)
- Híbridos generados: 14+
- Creativity score variance: <10%
- API latency: <500ms

---

## 🎯 TASK-MEDIA-02: ContentGenerationEngine Integration

**Agente**: Rust-Media
**Duración**: 1 semana (Week 5)
**Dependencias**: TASK-MEDIA-01 completado
**Archivos clave**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- `rust-sidecar/src/modules/content_generation_engine.rs`

**Objetivo**: Prompts más ricos y optimizados por plataforma

**Pasos**:

1. Integrar ContentGenerationEngine en video_generator.rs:
   ```rust
   use crate::modules::content_generation_engine::ContentGenerationEngine;
   ```
2. Usar `generate_content_idea()` para enriquecer prompts
3. Usar `detect_trend()` para ajustar estilo según tendencias
4. Implementar platform-aware:
   - TikTok: rápido, vibrante, vertical
   - YouTube: educativo, profesional, horizontal
   - Instagram: estético, inspiracional, square
5. Modificar `VideoRequest` struct para aceptar `platform: Platform` (enum)
6. Agregar tests unitarios para cada plataforma

**Entregables**:

- Prompts más efectivos (enriquecidos por ContentGenerationEngine)
- Platform-aware video generation (3 plataformas)
- Trend-aware styles
- Tests unitarios pasando
- API endpoint actualizado con parámetro `platform`

**Verificación**:

```bash
cargo test --lib video_generator::tests::test_platform_aware  # Debe pasar
curl -X POST http://localhost:8083/api/v1/media/generate-video \
  -d '{"prompt": "test", "platform": "tiktok"}'  # Debe generar video TikTok
```

**Métricas**:

- Plataformas soportadas: 3 (TikTok, YouTube, Instagram)
- Prompt enrichment score: >80%
- Trend detection accuracy: >70%
- API latency: <500ms

---

## 🎯 TASK-MEDIA-03: DomainPredictionEngines Integration

**Agente**: Rust-Media
**Duración**: 1 semana (Week 6)
**Dependencias**: TASK-MEDIA-02 completado
**Archivos clave**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- `rust-sidecar/src/modules/domain_prediction_engines.rs`

**Objetivo**: Videos personalizados por segmento (12 segmentos)

**Pasos**:

1. Integrar DomainPredictionEngines en video_generator.rs:
   ```rust
   use crate::modules::domain_prediction_engines::DomainPredictionEngines;
   ```
2. Agregar parámetro `segment: Segment` a VideoRequest struct
3. Usar `generate_segment_predictions()` para ajustar estilo
4. Implementar segment-aware color palettes:
   - families: colores cálidos, friendly
   - enterprise: profesional, confiable
   - healthcare: trust, serenity
   - schools: educativo, vibrante
   - government: formal, authority
   - ... (7 segmentos más)
5. Agregar compliance visual automático (disclaimers, warnings)
6. Agregar tests unitarios para cada segmento

**Entregables**:

- 12 segmentos soportados con estilos personalizados
- Compliance visual automático
- Segment-aware color palettes
- Tests unitarios pasando
- API endpoint actualizado con parámetro `segment`

**Verificación**:

```bash
cargo test --lib video_generator::tests::test_segment_aware  # Debe pasar
curl -X POST http://localhost:8083/api/v1/media/generate-video \
  -d '{"prompt": "test", "segment": "families"}'  # Debe generar video families
```

**Métricas**:

- Segmentos soportados: 12
- Color palettes por segmento: 12
- Compliance visual: 100%
- API latency: <500ms

---

## 📊 CHECKLIST DE FASE 1

### Antes de delegar

- [ ] Documento maestro creado ✅
- [ ] Estado de sidecars verificado ✅
- [ ] Tareas específicas creadas ✅
- [ ] Sidecars compilados (run `scripts/setup/start-all-sidecars.ps1`)

### Delegación inicial

- [ ] Invocar Rust-Core para TASK-CORE-01
- [ ] Invocar Rust-Media para TASK-MEDIA-01
- [ ] Invocar Rust-Media para TASK-MEDIA-02 (después de TASK-MEDIA-01)
- [ ] Invocar Rust-Media para TASK-MEDIA-03 (después de TASK-MEDIA-02)

### Verificación final (Week 8)

- [ ] SWARM_HARNESS integrado y testeado (8/8 invariantes)
- [ ] BICC server operativo con métricas
- [ ] Video Generator: 21 estilos + platform-aware + segment-aware
- [ ] Todos los tests pasando
- [ ] Clippy limpio
- [ ] Documentación actualizada

---

## 🚀 MODO DE INVOACIÓN DE AGENTES

### Para TASK-CORE-01 (Rust-Core)

```markdown
TAREA: TASK-CORE-01 - SWARM_HARNESS + BICC Integration
TRACK: Packs Técnicos
DURACIÓN: 2 semanas
DEPENDENCIAS: Ninguna

ENTREGABLES:

1. SWARM_HARNESS crate integrado en rust-sidecar-core
2. TraceSink conectado a Supabase
3. 8 invariantes pasando en cargo test
4. BICC server operativo con health check
5. BICC benchmark de producción pasado
6. Documentación de integración

VERIFICACIÓN:

- cargo test -p swarm-harness (8/8 tests)
- cargo clippy -- -D warnings (0 warnings)
- curl http://localhost:PUERTO_BICC/health (200 OK)
- cargo run --bin bicc-production-bench (sin errores)

ARCHIVOS CLAVE:

- SWARM_HARNESS/crates/swarm-harness/
- rust-sidecar-core/Cargo.toml
- rust-sidecar-core/src/
- rust-shared-modules/src/bicc/
- docs/BICC_ARCHITECTURE_2026-10-26.md
- docs/BICC_PATENT_DISCLOSURE_2026-10-28.md

INSTRUCCIONES:

1. Lee el plan completo en .devin/plans/BYEBUTPACK_ORCHESTRATION_MASTER_2026-10-28.md
2. Lee las subtareas en este documento (TASK-CORE-01)
3. Implementa siguiendo los pasos de cada subtask
4. Verifica con los comandos de verificación
5. Documenta cualquier desafío o bloqueo
6. Reporta progreso semanalmente
```

### Para TASK-MEDIA-01 (Rust-Media)

```markdown
TAREA: TASK-MEDIA-01 - CreativityEngine Integration
TRACK: Video Generator Enhancement
DURACIÓN: 1 semana
DEPENDENCIAS: Ninguna

ENTREGABLES:

1. 21 estilos visuales generados dinámicamente
2. Estilos híbridos únicos
3. Creativity score tracking
4. Tests unitarios pasando
5. API endpoint actualizado

VERIFICACIÓN:

- cargo test --lib video_generator::tests::test_creative_styles
- curl -X POST http://localhost:8083/api/v1/media/generate-video -d '{"prompt": "test", "creative_mode": true}'

ARCHIVOS CLAVE:

- rust-sidecar/src/modules/media_generation/video_generator.rs
- rust-sidecar/src/extraordinary/creativity_engine.rs
- .devin/plans/plan-video-generator-enhancement.md

INSTRUCCIONES:

1. Lee el plan de video generator en .devin/plans/plan-video-generator-enhancement.md
2. Implementa CreativityEngine integration siguiendo FASE 1
3. Verifica con tests
4. Reporta progreso
```

### Para TASK-MEDIA-02 (Rust-Media)

```markdown
TAREA: TASK-MEDIA-02 - ContentGenerationEngine Integration
TRACK: Video Generator Enhancement
DURACIÓN: 1 semana
DEPENDENCIAS: TASK-MEDIA-01 completado

ENTREGABLES:

1. Prompts más efectivos (enriquecidos)
2. Platform-aware video generation (3 plataformas)
3. Trend-aware styles
4. Tests unitarios pasando
5. API endpoint actualizado

VERIFICACIÓN:

- cargo test --lib video_generator::tests::test_platform_aware
- curl -X POST http://localhost:8083/api/v1/media/generate-video -d '{"prompt": "test", "platform": "tiktok"}'

ARCHIVOS CLAVE:

- rust-sidecar/src/modules/media_generation/video_generator.rs
- rust-sidecar/src/modules/content_generation_engine.rs
- .devin/plans/plan-video-generator-enhancement.md

INSTRUCCIONES:

1. Lee FASE 2 del plan de video generator
2. Implementa ContentGenerationEngine integration
3. Verifica con tests
4. Reporta progreso
```

### Para TASK-MEDIA-03 (Rust-Media)

```markdown
TAREA: TASK-MEDIA-03 - DomainPredictionEngines Integration
TRACK: Video Generator Enhancement
DURACIÓN: 1 semana
DEPENDENCIAS: TASK-MEDIA-02 completado

ENTREGABLES:

1. 12 segmentos soportados
2. Compliance visual automático
3. Segment-aware color palettes
4. Tests unitarios pasando
5. API endpoint actualizado

VERIFICACIÓN:

- cargo test --lib video_generator::tests::test_segment_aware
- curl -X POST http://localhost:8083/api/v1/media/generate-video -d '{"prompt": "test", "segment": "families"}'

ARCHIVOS CLAVE:

- rust-sidecar/src/modules/media_generation/video_generator.rs
- rust-sidecar/src/modules/domain_prediction_engines.rs
- .devin/plans/plan-video-generator-enhancement.md

INSTRUCCIONES:

1. Lee FASE 3 del plan de video generator
2. Implementa DomainPredictionEngines integration
3. Verifica con tests
4. Reporta progreso
```

---

## 📝 PRÓXIMOS PASOS

1. **Compilar sidecars**: Ejecutar `scripts/setup/start-all-sidecars.ps1`
2. **Invocar Rust-Core**: TASK-CORE-01 (Weeks 2-3)
3. **Invocar Rust-Media**: TASK-MEDIA-01 (Week 4)
4. **Invocar Rust-Media**: TASK-MEDIA-02 (Week 5)
5. **Invocar Rust-Media**: TASK-MEDIA-03 (Week 6)
6. **Checkpoint Week 8**: Verificar todos los entregables

---

**TAREAS FASE 1 CREADAS**: 2026-10-28
**TIEMPO ESTIMADO**: 6 semanas (Weeks 2-8)
**OBJETIVO**: Packs técnicos listos para roadmaps
**DELEGACIÓN**: 2 agentes Rust (Core + Media)

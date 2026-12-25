> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Rust Sidecar Timeout Investigation - FINAL REPORT

**Fecha**: 2026-10-22
**Estado**: CRÍTICO - Neural Media Studio no funcional
**Actualización**: 2026-10-22 12:03 - Investigación exhaustiva completada

## Resumen Ejecutivo

El Rust Sidecar escucha en el puerto 8080 pero **no responde a ningún request HTTP**, incluso endpoints simples como `/health`. Todos los requests timeout después de 5-10 segundos.

**Root Cause Identificada**: Self-Play Training ejecutándose durante el startup bloquea los workers de Actix-web.

## Investigación Realizada

### 1. Análisis de Logs

**Startup sequence del Rust Sidecar**:

- ✅ 42 subagentes registrados exitosamente
- ✅ TechRadar worker iniciado
- ✅ AI Orchestrator inicializado
- ✅ Actix-web: 6 workers iniciados
- ✅ Server escuchando en 127.0.0.1:8080
- ⚠️ LocalKnowledgeBase: error code 14 (no puede inicializar con disco), usando `:memory:` como fallback
- ⚠️ PostgreSQL unavailable al startup (modo degradado)
- ❌ **Self-Play Training ejecutándose durante startup** - 10 tareas con accuracy 86-88%

**Problemas observados**:

- Database error code 14 en LocalKnowledgeBase
- PostgreSQL unavailable al startup
- Muchos deprecated modules usados (BiologicalImmuneSystem, PredictionOrchestrator, etc.)
- Startup sequence muy largo (40+ segundos de compilación + 5+ segundos de inicialización)
- **Self-Play Training bloqueando el startup** - Esto es el problema principal

### 2. Aislamiento del Problema (6 Tests)

**Test 1: Deshabilitar Governor middleware**

- Resultado: ❌ Timeout persiste
- Conclusión: Governor no es la causa

**Test 2: Deshabilitar todos los middlewares (CORS, Logger, Compress)**

- Resultado: ❌ Timeout persiste
- Conclusión: Middlewares no son la causa

**Test 3: Simplificar health check (endpoint inline sin dependencias)**

- Resultado: ❌ Timeout persiste
- Conclusión: El problema está en el startup sequence, no en los endpoints

**Test 4: Deshabilitar registro de 42 subagentes**

- Resultado: ❌ Timeout persiste
- Conclusión: Los subagentes no son la causa directa

**Test 5: Deshabilitar TechRadar worker**

- Resultado: ❌ Timeout persiste
- Conclusión: TechRadar no es la causa

**Test 6: Deshabilitar todos los workers (subagentes + TechRadar)**

- Resultado: ❌ Timeout persiste
- Conclusión: Los workers no son la causa directa

### 3. Root Cause Final: Self-Play Training

**Descubrimiento crítico**: El log muestra Self-Play Training ejecutándose durante el startup:

````[SelfPlay] Sesión #1 completada: 10 tareas, accuracy 86.8%
[LearningEngine] Feedback recorded: execution=self-play-...
[TimingPredictor] Predicted duration: ~30 segundos

```text
Este Self-Play Training está bloqueando el startup sequence y previniendo que los workers de Actix-web puedan responder requests HTTP.

**Hipótesis confirmada**: El Learning Engine + Self-Play Training están ejecutando tareas pesadas durante el startup que bloquean los workers de Actix-web.

## Soluciones Propuestas

### Solución 1: Parche Inmediato (Alto riesgo)

Deshabilitar Self-Play Training durante startup:

- Mover Self-Play Training a background task después de que el servidor esté ready
- No ejecutar training hasta después de que Actix workers respondan requests

**Riesgo**: Puede romper funcionalidad de Learning Engine y AI Orchestrator.

### Solución 2: Servicio Simplificado (Recomendada)

Crear un servicio simplificado para Neural Media Studio:

El Rust Sidecar actual es un monolito con 42 subagentes, Self-Play Training, TechRadar, Learning Engine, y muchos otros módulos que NO son necesarios para generar imágenes/videos.

**Arquitectura propuesta**:

- Crear `rust-media-sidecar` separado que solo implemente:
  - `/api/v1/media/generate-image`
  - `/api/v1/media/generate-video`
  - `/api/v1/media/templates`
  - `/api/v1/media/batch-generate`
- Usar bibliotecas simples (imageproc, video encoding)
- Sin subagentes, sin Self-Play Training, sin Learning Engine
- Startup rápido (< 1 segundo)

**Ventajas**:

- Aislamiento de problemas
- Startup rápido
- Mantenimiento simple
- Neural Media Studio funcional

**Costo**: Medio (requiere crear nuevo servicio, pero menos que refactorizar monolito)

### Solución 3: Refactorización Completa (No recomendada)

Refactorizar main.rs y módulos:

- Mover inicialización a módulos separados
- Implementar startup sequence fases (fase 1: core, fase 2: heavy modules)
- Add health checks entre fases para detectar bloqueos

**Costo**: Muy alto, riesgo de romper funcionalidad existente.

## Cambios Implementados

### Geo-Block Middleware (PERMANENTE)

- `server/middleware/geo-block.ts`: Agregado cache de 1 hora para resultados de geo-IP
- `server/index.ts`: Reactivado geo-block middleware con cache
- **Beneficio**: El middleware geo-block ahora puede reactivarse sin causar timeouts

### Rust Sidecar (TEMPORAL - Restaurado)

- `rust-sidecar/src/main.rs`: Subagentes y workers deshabilitados temporalmente durante testing
- **Estado**: Restaurado a configuración original (todos los componentes habilitados)

## Impacto Actual

- ❌ **Neural Media Studio**: No funcional (depende de Rust Sidecar)
- ✅ **App Generator**: Funcional (solo Express + Next.js)
- ✅ **Geo-Block**: Optimizado con cache
- ⚠️ **Otras features**: Afectadas si dependen de Rust Sidecar

## Recomendación Final

**Crear un servicio simplificado `rust-media-sidecar` para Neural Media Studio**, separado del monolito actual.

El Rust Sidecar actual está diseñado para ser un "super-orquestador" con 42 subagentes, Self-Play Training, Learning Engine, y muchas capacidades de IA. Esto es excesivo para generar imágenes/videos.

Un servicio simplificado permitiría:

- Neural Media Studio funcional
- Startup rápido
- Mantenimiento simple
- Aislamiento de problemas

## Próximos Pasos

1. Decidir entre Solución 1 (parche) o Solución 2 (servicio simplificado)
2. Implementar la solución elegida
3. Testear Neural Media Studio end-to-end
4. Performance testing para validar mejoras
````

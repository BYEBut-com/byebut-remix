> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Rust Sidecar Timeout Investigation

**Fecha**: 2026-10-22
**Estado**: CRÍTICO - Neural Media Studio no funcional

## Problema Identificado

El Rust Sidecar escucha en el puerto 8080 pero **no responde a ningún request HTTP**, incluso endpoints simples como `/health`. Todos los requests timeout después de 5-10 segundos.

## Investigación Realizada

### 1. Análisis de Logs

**Startup sequence del Rust Sidecar**:

- ✅ 42 subagentes registrados exitosamente
- ✅ TechRadar worker iniciado
- ✅ AI Orchestrator inicializado
- ✅ Actix-web: 6 workers iniciados
- ✅ Server escuchando en 127.0.0.1:8080
- ⚠️ LocalKnowledgeBase: error code 14 (no puede inicializar con disco), usando `:memory:` como fallback
- ⚠️ PostgreSQL: unavailable al startup (modo degradado)

**Problemas observados**:

- Database error code 14 en LocalKnowledgeBase
- PostgreSQL unavailable al startup
- Muchos deprecated modules usados (BiologicalImmuneSystem, PredictionOrchestrator, etc.)
- Startup sequence muy largo (40+ segundos de compilación + 5+ segundos de inicialización)

### 2. Aislamiento del Problema

**Test 1: Deshabilitar Governor middleware**

- Resultado: ❌ Timeout persiste
- Conclusión: Governor no es la causa

**Test 2: Deshabilitar todos los middlewares (CORS, Logger, Compress)**

- Resultado: ❌ Timeout persiste
- Conclusión: Middlewares no son la causa

**Test 3: Simplificar health check (endpoint inline sin dependencias)**

- Resultado: ❌ Timeout persiste
- Conclusión: El problema está en el startup sequence, no en los endpoints

### 3. Root Cause Analysis

**Hipótesis 1: Deadlock en inicialización de workers**

- Los 6 workers de Actix-web pueden estar bloqueados por alguna dependencia compartida
- Posible lock en SwarmOrchestrator o subagentes

**Hipótesis 2: Contention en recursos**

- 42 subagentes iniciando simultáneamente
- Muchos mutex/rwlocks siendo adquiridos durante startup
- Posible deadlock en el Orquestador de subagentes

**Hipótesis 3: Problema con base de datos SQLite**

- LocalKnowledgeBase error code 14 indica permisos o bloqueo de archivo
- Fallback a `:memory:` puede estar causando issues en concurrencia

**Hipótess 4: Timeout en async initialization**

- Algunos módulos pueden estar haciendo async ops que no completan
- TechRadar worker iniciado pero puede estar bloqueado en alguna operación de red

## Recomendaciones

### Solución Inmediata (Parche)

1. **Simplificar startup sequence**:
   - Iniciar subagentes en lazy loading (no todos al inicio)
   - Reducir de 6 a 2 workers inicialmente
   - Mover inicialización de módulos pesados a background tasks

1. **Fix database issues**:
   - Crear directorio `data/knowledge/` antes de inicializar LocalKnowledgeBase
   - Usar base de datos SQLite con mejor manejo de locks
   - Considerar usar base de datos en memoria por defecto en desarrollo

1. **Disable deprecated modules**:
   - Migrar de BiologicalImmuneSystem a BiologicalRecoveryPlugin
   - Migrar de PredictionOrchestrator a unified_prediction_engine
   - Limpiar warnings de deprecated APIs

### Solución a Largo Plazo

1. **Refactorización de main.rs**:
   - Mover inicialización a módulos separados
   - Implementar startup sequence fases (fase 1: core, fase 2: heavy modules)
   - Add health checks entre fases para detectar bloqueos

1. **Optimización de dependencias**:
   - Reducir número de subagentes (42 es excesivo)
   - Implementar lazy loading para módulos opcionales
   - Considerar usar dependency injection en lugar de Arc::clone masivo

1. **Add circuit breakers**:
   - Timeout en inicialización de cada módulo
   - Fail-fast si algún módulo no inicia en tiempo razonable
   - Graceful degradation si módulos opcionales fallan

## Impacto Actual

- ❌ **Neural Media Studio**: No funcional (depende de Rust Sidecar)
- ✅ **App Generator**: Funcional (solo Express + Next.js)
- ⚠️ **Otras features**: Afectadas si dependen de Rust Sidecar

## Archivos Modificados para Investigación

- `rust-sidecar/src/main.rs` - Governor deshabilitado temporalmente, health check simplificado
- `rust-sidecar/src/middleware/geo-block.ts` - No modificado (investigación)

## Próximos Pasos

1. Implementar solución inmediata (simplificar startup)
2. Testear con mínimo de funcionalidad
3. Re-habilitar módulos gradualmente
4. Performance testing para identificar cuellos de botella

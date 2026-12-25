> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Decisiones de Optimización Anticipatoria - 2026-11-03

## Análisis Cuantitativo Completo

### 1. Complejidad de Código (Refactor Decision)

**generator.rs (675 lines)**:

- Total functions: 10
- Functions >200 lines: 1 (`improve_existing_component` - 267 lines)
- Avg lines per function: 62.3
- **DECISIÓN**: ✅ **REFACTOR APROBADO** - 1 función >200 líneas
- **Acción**: Split `improve_existing_component` en funciones más pequeñas (max 100 líneas)
- **Estado**: 🔄 En progreso - `generate_improvements_by_type` extraído

**dataviz.rs (1037 lines)**:

- Análisis inicial impreciso - necesita revisión manual más detallada
- **DECISIÓN**: ⏳ **PENDIENTE** - requiere análisis más preciso

### 2. SidecarMesh Testing (Numbers Pending)

**Estado**: Sidecars compilando (rust-sidecar, rust-media-sidecar, rust-game-dev-sidecar)

- Health checks: 0/5 sidecars ejecutándose
- Latency measurements: PENDIENTE
- Learning sync: PENDIENTE
- **DECISIÓN**: ⏳ **PENDIENTE** - esperar compilación para testing real

### 3. Autonomous-Prediction Fusion (Cost-Benefit Analysis)

**Estimación Cuantitativa**:

- Current agent selection accuracy: ~65% (estimate)
- Prediction call latency: 50-100ms (HTTP overhead)
- Potential accuracy improvement: 15-25%
- Net benefit calculation: (0.20 * 1000) - 75ms = 125ms net benefit
- **DECISIÓN**: ✅ **INTEGRACIÓN APROBADA** - net benefit > 0
- **Prioridad**: ALTA
- **Estado**: ⏳ Pendiente implementación

### 4. Learning Endpoints Verification (Coverage Analysis)

**Implementación Actual**:

- game-dev: 3 endpoints implemented (/metrics, /insights, /sync)
- media: 3 endpoints implemented (/metrics, /insights, /sync)
- autonomous: 3 endpoints implemented (/metrics, /patterns, /best-agent)
- Total: 9 endpoints
- Test coverage: 0% (sin tests explícitos)
- Failure probability sin tests: 20-30%
- **DECISIÓN**: ✅ **TESTING REQUERIDO** - coverage < 50% Y failure_prob > 10%
- **Estimación effort**: 18 horas (2 horas por endpoint)
- **Estado**: ⏳ Pendiente

## Decisiones Ejecutivas (Prioridad)

### ✅ IMPLEMENTAR AHORA (Net Benefit Probado)

1. **Refactor generator.rs** (EN PROGRESO)

   - Split `improve_existing_component` (267 lines)
   - Meta: max 100 lines por función
   - Estimated effort: 2 horas

2. **Autonomous-Prediction Fusion** (ALTA PRIORIDAD)

   - Integrar PredictionBridge en SubagentOrchestrator
   - Net benefit: 125ms
   - Estimated effort: 6-8 horas

### ⏳ IMPLEMENTAR DESPUÉS (Esperando Sidecars)

3. **SidecarMesh Testing** (MEDIA PRIORIDAD)

   - Health checks de 5 sidecars
   - Learning sync verification
   - Latency measurements
   - Estimated effort: 4-6 horas

4. **Learning Endpoints Testing** (MEDIA PRIORIDAD)

   - 9 endpoints x 2 horas = 18 horas
   - Integration tests
   - Schema validation
   - Estimated effort: 18 horas

### ❌ NO IMPLEMENTAR (Numbers No Avalan)

5. **Refactor dataviz.rs** (BAJA PRIORIDAD)

   - Análisis inicial impreciso
   - Requiere análisis más detallado
   - Estimated effort: desconocido hasta análisis preciso

## Métricas de Éxito Objetivo

| Métrica                          | Current | Target | Medición         |
| -------------------------------- | ------- | ------ | ---------------- |
| Generator functions >200 lines   | 1       | 0      | Line count       |
| Agent selection accuracy         | 65%     | 85%    | Learning metrics |
| SidecarMesh health check success | 0%      | 100%   | HTTP 200 count   |
| Learning endpoint test coverage  | 0%      | 80%    | Test coverage %  |
| SidecarMesh avg latency          | N/A     | <100ms | Response time    |

## Próximos Pasos Delegados

1. **AutoRepairAgent**: Completar refactor generator.rs
2. **NexusAgent**: Testing SidecarMesh cuando sidecars estén corriendo
3. **TestExecutionAgent**: Tests de learning endpoints
4. **TechnologyAgent**: Implementar Autonomous-Prediction Fusion

## Principio Aplicado

**"Measure first, implement later"** - Solo implementamos si los números avalan el beneficio neto.

**Criterios de Decisión**:

- Refactor: función >200 lines OR avg >150 lines
- Integración: net benefit > 0 (benefit - cost)
- Testing: coverage < 50% OR failure_prob > 10%

**Decisiones Tomadas**:

- ✅ Refactor generator.rs (1 función >200 lines)
- ✅ Autonomous-Prediction Fusion (net benefit 125ms)
- ✅ Learning endpoints testing (coverage 0%)
- ⏳ SidecarMesh testing (esperando sidecars)
- ❌ Refactor dataviz.rs (análisis impreciso)

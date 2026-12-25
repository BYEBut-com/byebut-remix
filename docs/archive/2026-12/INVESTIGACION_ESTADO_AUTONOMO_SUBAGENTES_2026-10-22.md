> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔍 Investigación: Estado Autónomo de Subagentes Rust

**Fecha**: 2026-10-22
**Objetivo**: Identificar componentes faltantes para que el sistema de subagentes Rust detecte y resuelva errores/warnings automáticamente sin intervención manual.

**Visión deseada**: Velocidad + Cero deuda técnica + Reparación autónoma

---

## 📊 Estado Actual de Subagentes (Investigación Completada)

### ✅ Componentes Existentes (Parcialmente Funcionales)

#### 1. CodeQualityAgent

**Archivo**: `rust-sidecar/src/autonomous/subagents/code_quality_agent.rs`
**Capacidades**:

- ✅ Ejecuta CodeQuality validation en archivos modificados
- ✅ Detecta dead code (funciones, structs, imports no usados)
- ✅ Detecta código duplicado
- ✅ Calcula quality score (0-100)
- ✅ Puede bloquear commits si score < threshold

**Limitaciones**:

- ❌ NO repara dead code automáticamente
- ❌ NO elimina imports no usados
- ❌ NO reestructura código duplicado
- ❌ Solo detecta, no corrige

---

#### 2. SecurityAgent

**Archivo**: `rust-sidecar/src/autonomous/subagents/security_agent.rs`
**Capacidades**:

- ✅ Ejecuta SecurityScanner en archivos modificados
- ✅ Detecta secrets (API keys, tokens, passwords)
- ✅ Escanea dependencias para vulnerabilidades
- ✅ Verifica licencias
- ✅ Puede bloquear commits/deployments si hay issues críticos

**Limitaciones**:

- ❌ NO repara vulnerabilidades automáticamente
- ❌ NO rota secrets automáticamente
- ❌ NO actualiza dependencias vulnerables
- ❌ Solo detecta, no corrige

---

#### 3. CICDPredictionAgent

**Archivo**: `rust-sidecar/src/autonomous/subagents/cicd_prediction_agent.rs`
**Capacidades**:

- ✅ Analiza commit diffs para riesgo de falla
- ✅ Predice fallas de build (si hay datos históricos)
- ✅ Puede bloquear pushes si probabilidad de falla > threshold
- ✅ Tracking de accuracy de predicciones

**Limitaciones**:

- ❌ NO repara código para reducir riesgo
- ❌ NO sugiere cambios concretos automáticamente
- ❌ Solo predice, no previene activamente

---

#### 4. Testing Agents (Stub Implementation)

**Archivo**: `rust-sidecar/src/autonomous/subagents/testing.rs`
**Capacidades**:

- ✅ UnitTestAgent (Jest, Vitest, pytest) - STUB: devuelve JSON mock
- ✅ IntegrationTestAgent (API tests, DB tests) - STUB: devuelve JSON mock
- ✅ E2ETestAgent (Playwright, Cypress) - STUB: devuelve JSON mock
- ✅ PerformanceTestAgent (k6, artillery) - STUB: devuelve JSON mock
- ✅ SecurityTestAgent (OWASP ZAP) - STUB: devuelve JSON mock
- ✅ AccessibilityTestAgent (axe-core) - STUB: devuelve JSON mock

**Limitaciones**:

- ❌ NO ejecutan tests reales
- ❌ Devuelven JSON mock estático
- ❌ NO analisan resultados de tests
- ❌ NO reparan tests fallidos

---

#### 5. Debugger Module (Partial Implementation)

**Archivo**: `rust-sidecar/src/modules/debugger.rs`
**Capacidades**:

- ✅ FixRequest/FixResult structs definidos
- ✅ "Automated fix generation" mencionado en comentarios
- ✅ StackTraceRequest/StackTraceResult definidos
- ✅ QuantumBreakpoint, IntelligentWatch definidos

**Limitaciones**:

- ❌ NO implementación de `fix()` encontrada
- ❌ NO integración con cargo/rustc para parsear errores
- ❌ NO aplicación automática de fixes

---

#### 6. IterativeRefinement Module (Functional Base)

**Archivo**: `rust-sidecar/src/modules/iterative_refinement.rs`
**Capacidades**:

- ✅ RefineRequest con code, test_command, language, max_iterations
- ✅ TestResult con iteration, passed, exit_code, output, error
- ✅ ConvergenceRequest/ConvergenceResult definidos
- ✅ RollbackRequest/RollbackResult definidos
- ✅ Lógica de validación de request

**Limitaciones**:

- ❌ NO implementación de loop de refinamiento encontrada
- ❌ NO integración con CommandExecutor para ejecutar tests
- ❌ NO rollback automático cuando tests fallan

---

#### 7. Investigation Module (Functional Base)

**Archivo**: `rust-sidecar/src/modules/investigation.rs`
**Capacidades**:

- ✅ Inspect code para issues (TODO/FIXME, imports, unwrap/expect, SQL injection)
- ✅ CodeIssue con suggested_fix
- ✅ WebReference con relevance_score
- ✅ Investigation con code_findings, web_findings, recommendation

**Limitaciones**:

- ❌ NO aplica suggested_fix automáticamente
- ❌ NO integra con web search real (solo stub)
- ❌ NO repara código

---

#### 8. Code Quality Module (Functional Base)

**Archivo**: `rust-sidecar/src/modules/code_quality.rs`
**Capacidades**:

- ✅ CodeQualityConfig con enable_eslint, enable_tsc, enable_prettier, strict_mode
- ✅ LintError, TypeError, Warning structs
- ✅ CodeQualityResult con score (0-100)
- ✅ validate_typescript() ejecuta tsc si enabled

**Limitaciones**:

- ❌ NO repara lint errors automáticamente
- ❌ NO repara type errors automáticamente
- ❌ NO correge warnings automáticamente

---

## ❌ Componentes Faltantes (Para Estado Autónomo)

### 1. AutoRepairAgent (CRITICAL)

**Propósito**: Detectar errores de compilación y reparar automáticamente
**Funcionalidad requerida**:

- Parsear errores de cargo/rustc
- Clasificar tipo de error (syntax, type, import, dependency)
- Aplicar parche automático si es patrón conocido
- Reintentar compilación después de fix
- Si no puede resolver, escalar con contexto claro

**Estado**: NO EXISTE

---

### 2. CompilerFixAgent (CRITICAL)

**Propósito**: Integración específica con Rust compiler
**Funcionalidad requerida**:

- Ejecutar `cargo check --message-format=json`
- Parsear JSON output de errores
- Mapear errores a patrones de reparación conocidos
- Aplicar fixes con AST manipulation (syn, quote)
- Validar que fix no introduce nuevos errores

**Estado**: NO EXISTE

---

### 3. TestExecutionAgent (CRITICAL)

**Propósito**: Ejecutar tests reales y analizar resultados
**Funcionalidad requerida**:

- Ejecutar `cargo test` con parser de resultados
- Ejecutar `npm test` con parser de resultados
- Aislar tests fallidos
- Reproducir error en sandbox
- Determinar causa raíz del fallo

**Estado**: STUBS EXISTEN (testing.rs), pero NO ejecutan tests reales

---

### 4. WarningCleanerAgent (HIGH)

**Propósito**: Eliminar warnings automáticamente
**Funcionalidad requerida**:

- Ejecutar `cargo check --deny warnings`
- Parsear warnings por tipo (unused_import, unused_variable, deprecated)
- Eliminar imports no usados automáticamente
- Prefixar variables no usadas con `_`
- Reemplazar deprecated APIs con nuevas

**Estado**: NO EXISTE

---

### 5. AutoFormatAgent (MEDIUM)

**Propósito**: Formatear código automáticamente
**Funcionalidad requerida**:

- Ejecutar `rustfmt` en archivos modificados
- Ejecutar `prettier` en archivos TypeScript/JavaScript
- Integrar con IDE para formateo on-save
- Validar que formateo no rompe lógica

**Estado**: NO EXISTE

---

### 6. DependencyFixAgent (HIGH)

**Propósito**: Reparar errores de dependencias
**Funcionalidad requerida**:

- Detectar errores de Cargo.toml (feature faltante, versión incompatibilidad)
- Actualizar dependencias automáticamente
- Resolver conflictos de versiones
- Ejecutar `cargo update` selectivamente

**Estado**: NO EXISTE

---

### 7. MigrationValidatorAgent (MEDIUM)

**Propósito**: Validar migraciones antes de aplicar
**Funcionalidad requerida**:

- Parsear SQL de migración
- Validar sintaxis con parser SQL
- Verificar que no rompa tablas existentes
- Simular migración en sandbox
- Bloquear migraciones destructivas sin confirmación

**Estado**: PARCIAL (protección en WorkspaceWriterAgent, pero NO validación de contenido)

---

### 8. ErrorPatternDatabase (HIGH)

**Propósito**: Base de datos de errores conocidos y sus fixes
**Funcionalidad requerida**:

- SQLite con tabla de error_patterns (error_hash, pattern, fix, confidence)
- Learning: cuando se corrige un error, aprender patrón
- Matching: cuando se detecta error, buscar patrón similar
- Ranking: ordenar fixes por confidence y

**Estado**: NO EXISTE

---

### 9. ASTManipulationEngine (HIGH)

**Propósito**: Manipular AST de código Rust para aplicar fixes
**Funcionalidad requerida**:

- Usar crate `syn` para parsear Rust a AST
- Usar crate `quote` para generar código desde AST
- Aplicar transforms deterministas
- Preservar comentarios y formatting

**Estado**: NO EXISTE

---

### 10. RollbackManager (MEDIUM)

**Propósito**: Rollback automático cuando fixes fallan
**Funcionalidad requerida**:

- Git stash antes de aplicar fixes
- Si compilación falla después de fix, revertir
- Si tests fallan después de fix, revertir
- Track de historial de cambios para rollback manual

**Estado**: PARCIAL (RollbackRequest definido en iterative_refinement.rs, pero NO implementado)

---

## 🎯 Roadmap para Estado Autónomo

### Fase 1: Detección y Clasificación (2-3 semanas)

1. Implementar CompilerFixAgent con parseo de errores cargo/rustc
2. Implementar TestExecutionAgent con ejecución real de tests
3. Implementar ErrorPatternDatabase base

### Fase 2: Reparación Automática (3-4 semanas)

1. Implementar AutoRepairAgent con integración CompilerFixAgent
2. Implementar ASTManipulationEngine para fixes deterministas
3. Implementar WarningCleanerAgent

### Fase 3: Validación y Rollback (2-3 semanas)

1. Implementar TestExecutionAgent completo con análisis de resultados
2. Implementar RollbackManager con Git stash automático
3. Implementar DependencyFixAgent

### Fase 4: Optimización y Learning (2-3 semanas)

1. Implementar AutoFormatAgent
2. Implementar MigrationValidatorAgent
3. Agregar learning a ErrorPatternDatabase

**Total estimado**: 9-13 semanas

---

## 📊 Comparación con Roadmap Original (Usuario)

**Roadmap que visualizaste**:

1. Agente de limpieza técnica (Technical Debt Agent mejorado)
2. Agente de reparación (Code Repair Agent)
3. Agente de pruebas (Test Validation Agent)
4. Agent Registry mejorado

**Mi investigación**:

1. ✅ Technical Debt Agent existe (CodeQualityAgent) pero NO repara
2. ❌ Code Repair Agent NO existe (parcial: Debugger module, IterativeRefinement)
3. ❌ Test Validation Agent NO existe (stubs en testing.rs)
4. ✅ Agent Registry existe pero NO conoce qué agentes pueden arreglar qué errores

**Conclusión**: Tu roadmap conceptual es correcto, pero la implementación actual está en ~30% del estado deseado.

---

## 🚀 Próximo Paso

Consultar al predictor (Prediction Engine) para:

1. Validar prioridad de componentes faltantes
2. Estimar effort real basado en código existente
3. Identificar dependencias entre componentes
4. Sugerir orden óptimo de implementación

**Archivo a consultar**: `docs/PREDICTOR_ESTADO_AUTONOMO_SUBAGENTES_2026-10-22.md` (a generar)

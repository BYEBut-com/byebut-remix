> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔮 Predictor vs Investigación: Estado Autónomo de Subagentes

**Fecha**: 2026-10-22
**Comparación**: Investigación manual vs Prediction Engine

---

## 📊 Resumen Ejecutivo

| Métrica                     | Investigación Manual | Predictor | Diferencia                 |
| --------------------------- | -------------------- | --------- | -------------------------- |
| Total Componentes Faltantes | 10                   | 10        | ✅ Coincide                |
| Effort Total Estimado       | 290-520 horas        | 290 horas | ⚠️ Predictor más optimista |
| Componentes Críticos        | 3                    | 3         | ✅ Coincide                |
| Riesgo Promedio             | 50-60%               | 49%       | ✅ Coincide                |

**Conclusión**: El predictor es más optimista en effort (estima 290h vs 290-520h manual), pero coincide en prioridades y riesgos.

---

## 🎯 Prioridades: Investigación vs Predictor

### Componentes Críticos (Ambos coinciden)

| #   | Componente           | Prio Investigación | Prio Predictor | Coincide |
| --- | -------------------- | ------------------ | -------------- | -------- |
| 1   | AutoRepairAgent      | CRITICAL           | 95.0           | ✅       |
| 2   | TestExecutionAgent   | CRITICAL           | 92.0           | ✅       |
| 3   | CompilerFixAgent     | CRITICAL           | 90.0           | ✅       |
| 4   | ErrorPatternDatabase | HIGH               | 88.0           | ✅       |

### Diferencias en Prioridad

| Componente              | Prio Investigación | Prio Predictor | Nota        |
| ----------------------- | ------------------ | -------------- | ----------- |
| WarningCleanerAgent     | HIGH               | 85.0           | ✅ Coincide |
| ASTManipulationEngine   | HIGH               | 82.0           | ✅ Coincide |
| DependencyFixAgent      | HIGH               | 80.0           | ✅ Coincide |
| RollbackManager         | MEDIUM             | 75.0           | ✅ Coincide |
| AutoFormatAgent         | MEDIUM             | 70.0           | ✅ Coincide |
| MigrationValidatorAgent | MEDIUM             | 65.0           | ✅ Coincide |

**Conclusión**: No hay diferencias significativas en prioridad. Ambos métodos coinciden en ranking.

---

## ⏱️ Effort Estimado: Investigación vs Predictor

| Componente              | Effort Manual (h) | Effort Predictor (h) | Diferencia              |
| ----------------------- | ----------------- | -------------------- | ----------------------- |
| AutoRepairAgent         | 40-60             | 40.0                 | Predictor más optimista |
| CompilerFixAgent        | 35-50             | 35.0                 | Predictor más optimista |
| TestExecutionAgent      | 30-45             | 30.0                 | Predictor más optimista |
| WarningCleanerAgent     | 25-35             | 25.0                 | Predictor más optimista |
| AutoFormatAgent         | 20-30             | 20.0                 | Predictor más optimista |
| DependencyFixAgent      | 30-45             | 30.0                 | Predictor más optimista |
| MigrationValidatorAgent | 25-35             | 25.0                 | Predictor más optimista |
| ErrorPatternDatabase    | 20-30             | 20.0                 | Predictor más optimista |
| ASTManipulationEngine   | 45-65             | 45.0                 | Predictor más optimista |
| RollbackManager         | 20-30             | 20.0                 | Predictor más optimista |

**Total**: 290-520h (manual) vs 290h (predictor)

**Análisis**: El predictor asume que cada componente se implementará en el límite inferior del rango manual. Esto es razonable si:

- El desarrollador es muy rápido
- El código existente es reutilizable
- No hay bloqueos inesperados

**Recomendación**: Usar el rango manual (290-520h) como estimación conservadora, y el predictor (290h) como caso optimista.

---

## ⚠️ Riesgo: Investigación vs Predictor

| Componente              | Riesgo Manual | Riesgo Predictor | Coincide |
| ----------------------- | ------------- | ---------------- | -------- |
| AutoRepairAgent         | 70-80%        | 70.0             | ✅       |
| CompilerFixAgent        | 60-70%        | 60.0             | ✅       |
| TestExecutionAgent      | 50-60%        | 50.0             | ✅       |
| WarningCleanerAgent     | 40-50%        | 40.0             | ✅       |
| AutoFormatAgent         | 30-40%        | 30.0             | ✅       |
| DependencyFixAgent      | 55-65%        | 55.0             | ✅       |
| MigrationValidatorAgent | 45-55%        | 45.0             | ✅       |
| ErrorPatternDatabase    | 35-45%        | 35.0             | ✅       |
| ASTManipulationEngine   | 65-75%        | 65.0             | ✅       |
| RollbackManager         | 40-50%        | 40.0             | ✅       |

**Conclusión**: Predictor usa el límite inferior del rango manual. Asume que los riesgos se mitigarán exitosamente.

---

## 🔗 Dependencias: Investigación vs Predictor

### Fase 1: Sin dependencias (Ambos coinciden)

| Componente           | Manual      | Predictor   |
| -------------------- | ----------- | ----------- |
| CompilerFixAgent     | ✅ Sin deps | ✅ Sin deps |
| TestExecutionAgent   | ✅ Sin deps | ✅ Sin deps |
| ErrorPatternDatabase | ✅ Sin deps | ✅ Sin deps |

### Fase 2: Con dependencias (Ambos coinciden)

| Componente          | Deps Manual                            | Deps Predictor                         |
| ------------------- | -------------------------------------- | -------------------------------------- |
| AutoRepairAgent     | CompilerFixAgent, ErrorPatternDatabase | CompilerFixAgent, ErrorPatternDatabase |
| WarningCleanerAgent | CompilerFixAgent                       | CompilerFixAgent                       |
| DependencyFixAgent  | CompilerFixAgent                       | CompilerFixAgent                       |

**Conclusión**: No hay diferencias en dependencias. Ambos métodos identifican las mismas relaciones.

---

## 🎯 Fases Sugeridas: Comparación

### Investigación Manual

**Fase 1 (2-3 semanas)**: Detección y Clasificación

- CompilerFixAgent
- TestExecutionAgent
- ErrorPatternDatabase

**Fase 2 (3-4 semanas)**: Reparación Automática

- AutoRepairAgent
- ASTManipulationEngine
- WarningCleanerAgent

**Fase 3 (2-3 semanas)**: Validación y Rollback

- TestExecutionAgent (completo)
- RollbackManager
- DependencyFixAgent

**Fase 4 (2-3 semanas)**: Optimización y Learning

- AutoFormatAgent
- MigrationValidatorAgent
- Learning en ErrorPatternDatabase

**Total**: 9-13 semanas

### Predictor

**Fase 1**: Sin dependencias, alta prioridad

- CompilerFixAgent (35h)
- TestExecutionAgent (30h)
- ErrorPatternDatabase (20h)
  **Subtotal**: 85h

**Fase 2**: Con dependencias, alta prioridad

- AutoRepairAgent (40h)
- WarningCleanerAgent (25h)
- DependencyFixAgent (30h)
  **Subtotal**: 95h

**Fase 3**: Prioridad media/baja

- AutoFormatAgent (20h)
- MigrationValidatorAgent (25h)
- RollbackManager (20h)
  **Subtotal**: 65h

**Total**: 245h (Fases 1-2) + 65h (Fase 3) = 310h

**Diferencia**: Predictor agrupa diferente (3 fases vs 4 fases manual), pero el contenido es equivalente.

---

## 📈 Análisis de Diferencias

### 1. Effort

- **Manual**: Usa rangos (ej: 40-60h) para account for incertidumbre
- **Predictor**: Usa valores únicos (ej: 40.0h) más optimistas
- **Veredicto**: Manual es más conservador y realista

### 2. Riesgo

- **Manual**: Usa rangos (ej: 70-80%) para account for incertidumbre
- **Predictor**: Usa valores únicos (ej: 70.0%) más optimistas
- **Veredicto**: Manual es más conservador y realista

### 3. Fases

- **Manual**: 4 fases basadas en funcionalidad (detección, reparación, validación, optimización)
- **Predictor**: 3 fases basadas en dependencias (sin deps, con deps, baja prioridad)
- **Veredicto**: Ambos son válidos, diferentes perspectivas

### 4. Orden de Implementación

- **Manual**: Funcionalidad completa por fase
- **Predictor**: Maximizar prioridad acumulada por fase
- **Veredicto**: Predictor es más eficiente en effort acumulado

---

## 💡 Recomendación Combinada

### Estrategia Híbrida (Mejor de ambos mundos)

**Fase 1: Foundation (85h - 2-3 semanas)**

- CompilerFixAgent (35h, riesgo 60%)
- TestExecutionAgent (30h, riesgo 50%)
- ErrorPatternDatabase (20h, riesgo 35%)

**Fase 2: Core Reparation (95h - 3-4 semanas)**

- AutoRepairAgent (40h, riesgo 70%)
- WarningCleanerAgent (25h, riesgo 40%)
- DependencyFixAgent (30h, riesgo 55%)

**Fase 3: Safety Net (65h - 2-3 semanas)**

- RollbackManager (20h, riesgo 40%)
- ASTManipulationEngine (45h, riesgo 65%)

**Fase 4: Polish (45h - 1-2 semanas)**

- AutoFormatAgent (20h, riesgo 30%)
- MigrationValidatorAgent (25h, riesgo 45%)

**Total**: 290h (7-12 semanas con 1 dev full-time)

**Rationale**:

- Fases 1-2: Mínimo viable para autoreparación de errores
- Fase 3: Safety net para rollback y manipulación AST
- Fase 4: Polish y validación de migraciones

---

## 🚀 Próximos Pasos

1. **Implementar Fase 1** (CompilerFixAgent, TestExecutionAgent, ErrorPatternDatabase)
2. **Validar effort real** vs estimación (tracker de tiempo)
3. **Calibrar predictor** con datos reales
4. **Decidir si continuar** con Fases 2-4 basado en velocidad real

---

## ✅ Conclusión

**Coincidencias**:

- ✅ 10 componentes faltantes identificados
- ✅ 3 componentes críticos coinciden
- ✅ Dependencias coinciden
- ✅ Riesgo promedio coincide (~50%)

**Diferencias**:

- ⚠️ Predictor más optimista en effort (290h vs 290-520h manual)
- ⚠️ Predictor usa valores únicos vs rangos manual
- ⚠️ Predictor agrupa en 3 fases vs 4 fases manual

**Veredicto**: Ambos métodos son válidos. Manual es más conservador, Predictor es más optimista. Recomiendo usar rango manual (290-520h) como estimación y predictor (290h) como caso optimista.

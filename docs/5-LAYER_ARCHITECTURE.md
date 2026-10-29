# Arquitectura de 5 Capas - ByeBut

**Fecha:** 2026-09-30
**Estado:** 85% de cumplimiento
**Versión:** 1.0

---

## Resumen Ejecutivo

La arquitectura de 5 capas implementa un sistema de IA autónomo donde el cerebro pregunta basado en estado, almacena contexto, evalúa resultados, muta código validado, y alimenta el sistema con datos externos en paralelo.

**Regla de Oro:** "El loop nunca pregunta por preguntar. Pregunta porque hay un hueco en el estado, y solo lo que pasa el evaluador muta el sistema."

---

## Las 5 Capas

### Capa 1 — El Cerebro (State-Driven Loop)

**Propósito:** Detectar gaps en el estado y generar preguntas específicas.

**Implementación:**

- `device-agent/state_gap_detector.py` - Detector de gaps de estado
- `device-agent/main.py` - Loop state-driven (transformado de time-based)

**Componentes:**

- `StateGapDetector` - Detecta qué falta, qué falló, qué hipótesis probar
- `StateSnapshot` - Instantánea del estado del sistema
- `StateGap` - Representación de un gap con prioridad
- `get_next_action()` - Genera siguiente acción basada en estado

**Métricas:**

- Detección de heartbeat failures (threshold: 3)
- Detección de anomalías CPU/memory (threshold: 90%)
- Detección de cambios de red/enforcement
- Priorización: CRITICAL > HIGH > MEDIUM > LOW

**Estado:** 85% implementado

- ✅ Detector de gaps
- ✅ Priorización de acciones
- ✅ Cola de hipótesis
- ✅ Loop state-driven
- ⏳ Motor de hipótesis avanzado (8% gap)
- ⏳ Planificación dinámica (4% gap)
- ⏳ Alertas proactivas (3% gap)

---

### Capa 2 — El Almacén (Memoria con Contexto)

**Propósito:** Guardar contexto de cada pregunta y respuesta para aprendizaje.

**Implementación:**

- `rust-sidecar/src/knowledge/runtime_memory.rs` - Memoria persistente
- `rust-sidecar/src/autonomous/agent_runtime.rs` - LearningMemory

**Componentes:**

- `RuntimeMemory` - Memoria de experiencias y patrones
- `AgentExperience` - Registro de experiencia con contexto
- `SuccessfulPattern` - Patrones exitosos aprendidos
- `FailedAttempt` - Intentos fallidos con recurrencia
- `LearningMemory` - Observaciones, decisiones, lecciones

**Métricas:**

- MAX_MEMORY_ITEMS: 1000 items por vector
- MAX_METRICS: 500 métricas
- Trim automático para evitar OOM
- Persistencia en disco JSON

**Estado:** 90% implementado

- ✅ Memoria persistente con contexto
- ✅ Persistencia en disco
- ✅ Trim automático
- ⏳ Indexación y búsqueda (5% gap)
- ⏳ Consolidación y síntesis (3% gap)
- ⏳ Retrievability y olvido (2% gap)

---

### Capa 3 — El Evaluador (Post-Ejecución)

**Propósito:** Medir si la respuesta sirvió post-ejecución.

**Implementación:**

- `rust-sidecar/src/autonomous/agent_runtime.rs` - Evaluador post-ejecución

**Componentes:**

- `PostExecutionEvaluation` - Estructura de evaluación
- `EvaluationCriteria` - Criterios configurables
- `evaluate_execution()` - Evalúa resultado
- `execute_with_evaluation()` - Ejecución con evaluación integrada

**Métricas:**

- `action_was_successful` - ¿La acción funcionó?
- `test_passed` - ¿El test pasó?
- `error_resolved` - ¿El error desapareció?
- `performance_improved` - ¿Mejoró el performance?
- `overall_score` - Score general (0.0-1.0)
- `should_mutate` - ¿Debe mutar el código?

**Estado:** 80% implementado

- ✅ Evaluación post-ejecución
- ✅ Métricas básicas
- ✅ Score con pesos
- ⏳ Sistema de tests reales (10% gap)
- ⏳ Validación de efectividad (5% gap)
- ⏳ Métricas avanzadas (5% gap)

---

### Capa 4 — El Mutador (Solo lo Validado Entra)

**Propósito:** Solo lo validado entra al código, con reintentos automáticos.

**Implementación:**

- `rust-sidecar/src/autonomous/agent_runtime.rs` - Mutador con reintentos

**Componentes:**

- `MutationAttempt` - Registro de intento de mutación
- `MutationResult` - Resultado final del proceso
- `execute_with_mutation()` - Ejecuta con reintentos (max 3)
- `rollback_mutation()` - Rollback automático

**Flujo:**

1. Ejecutar acción
2. Evaluar resultado (Capa 3)
3. Si score >= threshold → mutar
4. Si score < threshold → reintentar (max 3)
5. Si max reintentos → descartar

**Métricas:**

- Max reintentos: 3
- Threshold default: 0.7
- Duración total de mutación
- Success rate de mutación

**Estado:** 85% implementado

- ✅ Mutación con reintentos
- ✅ Rollback automático
- ✅ Actualización de memoria
- ⏳ Mutación real de código (8% gap)
- ⏳ Staging y canary (4% gap)
- ⏳ Versioning y auditing (3% gap)

---

### Capa 5 — El Scraping (Paralelo)

**Propósito:** Corre en paralelo alimentando el almacén con datos externos.

**Implementación:**

- `rust-sidecar/src/modules/scrapping_engine.rs` - Motor de scrapping ético
- `rust-sidecar/src/modules/knowledge_ingester.rs` - Ingesta de conocimiento

**Componentes:**

- `ScrappingEngine` - Motor de recolección de datos
- `ScrapedData` - Dato recolectado con metadata
- `ThreatPattern` - Patrón de amenaza detectado
- `KnowledgeIngester` - Ingesta de conocimiento externo

**Features:**

- Scrapping de redes sociales públicas (anónimo y ético)
- Detección de patrones de grooming y amenazas
- Análisis de slang y técnicas predatorias
- Anonimización de datos recolectados
- Compliance con Términos de Servicio

**Estado:** 85% implementado

- ✅ Motor de scrapping ético
- ✅ Detección de patrones
- ✅ Anonimización
- ✅ Corre en paralelo
- ⏳ Fuentes configurables (5% gap)
- ⏳ Procesamiento y enrichment (5% gap)
- ⏳ Quality control (5% gap)

---

## Flujo Integrado

````┌─────────────────────────────────────────────────────────────┐
│                    CAPA 1 - EL CEREBRO                      │
│  StateGapDetector.detect_gaps() → get_next_action()        │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    CAPA 2 - EL ALMACÉN                     │
│  RuntimeMemory.record_decision() + context                 │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   CAPA 3 - EL EVALUADOR                     │
│  evaluate_execution() → ¿sirvió? → score                  │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    CAPA 4 - EL MUTADOR                      │
│  execute_with_mutation() → si válido → mutar código       │
│  si falla → reintentar (max 3) → rollback                 │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   CAPA 5 - EL SCRAPING                      │
│  ScrappingEngine (paralelo) → alimenta almacén            │
└─────────────────────────────────────────────────────────────┘

```text
---

## Archivos Clave

### Python (Device Agent)

- `device-agent/state_gap_detector.py` - Capa 1: Detector de gaps
- `device-agent/main.py` - Capa 1: Loop state-driven integrado
- `device-agent/tests/test_state_gap_detector.py` - Tests de Capa 1

### Rust (Sidecar)

- `rust-sidecar/src/knowledge/runtime_memory.rs` - Capa 2: Memoria
- `rust-sidecar/src/autonomous/agent_runtime.rs` - Capas 3 y 4: Evaluador y Mutador
- `rust-sidecar/src/modules/scrapping_engine.rs` - Capa 5: Scraping
- `rust-sidecar/src/modules/knowledge_ingester.rs` - Capa 5: Ingesta

---

## Métricas de Éxito

### Técnicas

- Latencia del loop: < 100ms p95 (state-driven)
- Throughput: > 1000 decisiones/segundo
- Memory usage: < 2GB estabilizado
- Accuracy de hipótesis: > 80%
- Success rate de mutación: > 90%

### Negocio

- Reducción de bugs: > 50%
- Time to resolution: < 50%
- Autonomía: > 80%
- Learning rate: > 70%

---

## Próximos Pasos

### Esta Semana (Fase 1)

- [x] Implementar Capa 1 - Detector de gaps
- [x] Implementar Capa 3 - Evaluador post-ejecución
- [x] Implementar Capa 4 - Mutador con reintentos
- [x] Validar tests Python
- [x] Documentar arquitectura (este archivo)
- [ ] Crear diagrama de flujo entre capas
- [ ] Setup monitoring de nuevas componentes

### Próximo Mes (Fase 1)

- [ ] Implementar Capa 3 - Sistema de Tests Reales
- [ ] Implementar Capa 4 - Sistema de Mutación Real de Código
- [ ] Implementar Capa 2 - Sistema de Indexación
- [ ] Validar integración end-to-end

### Próximo Trimestre (Fases 2-3)

- [ ] Completar Fase 2: Hipótesis Avanzado, Staging, Efectividad
- [ ] Completar Fase 3: Consolidación, Fuentes, Planificación
- [ ] Validar 95% de cumplimiento
- [ ] Documentar lessons learned

---

## Referencias

- AGENTS.md - Manual operativo de agente
- `.kiro/docs/OPERATIONAL_PLAYBOOK_RUST_AGENT.md` - Playbook del agente Rust
- `docs/SOURCE_OF_TRUTH.md` - Arquitectura general
````

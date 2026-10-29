# Arquitectura de Loops de Aprendizaje Continuo y Autonomía (Rust Sidecar)

Este documento detalla la arquitectura de los **5 Loops Estratégicos de Aprendizaje y Autonomía** implementados en el **Rust Sidecar** de ByeBut para garantizar cero deuda técnica, auto-optimización continua y decisiones proactivas verificables.

---

## 1. Visión General de los 5 Loops

El sistema opera bajo un paradigma de aprendizaje continuo y retroalimentación cerrada (_Closed-Loop Self-Healing & Optimization_):

````mermaid
graph TD
    subgraph L1 [Loop 1: Prediction Feedback Loop]
        PLE[PredictionLearningEngine] --> | Historial ejecuciones | PFL[PredictionFeedbackLoop]
        PFL --> | Accuracy real vs predicho | PT[PredictionTuner]
        PT --> | Auto-tuning de thresholds | PE[PredictionEngine]
    end

    subgraph L2 [Loop 2: Debt-Aware Generation]
        DAG[DebtAwareGeneratorAgent] --> | Generación inicial | DTA[DebtTrackerAgent]
        DTA --> | Escaneo de deuda | DS{Debt Score > Umbral?}
        DS --> | Sí | SHO[SelfHealingOrchestrator]
        SHO --> | Auto-fix | DAG
        DS --> | No | OUT[Código Limpio Verificado]
    end

    subgraph L3 [Loop 3: CO2 Policy & Swarm Integration]
        CO2[Co2Tracker] --> | Telemetría CO2 | CPE[Co2PolicyEngine]
        CPE --> | Exceso de presupuesto | SO[SwarmOrchestrator]
        SO --> | CurfewCheck: enforce_screen_curfew_co2 | CA[CurfewAgent]
        CA --> | Lock empático ecológico | DEV[Dispositivo]
    end

    subgraph L4 [Loop 4: Prediction Context Propagation]
        PO[PredictionOrchestrator] --> | PredictionContext | FSO[FullStackOrchestrator]
        FSO --> | Contexto de Perf/Sec/Scale | GEN[Subagents: Frontend / Backend]
        GEN --> | Código Proactivamente Optimizado | ARTIFACT[App Generada]
    end

    subgraph L5 [Loop 5: Success Pattern Mining]
        FSO --> | Ejecución exitosa | SPM[SuccessPatternMining]
        SPM --> | Extracción de patrones | PR[PatternRepository]
        PR --> | Patrones curados y versionados | FSO
    end

```text
---

## 2. Detalle de Implementación por Loop

### Loop 1: Aprendizaje Verificable de Predicciones (`PredictionFeedbackLoop`)

- **Archivos**: `src/modules/prediction_learning.rs`, `src/modules/prediction_engine.rs`, `src/api/v1/prediction.rs`
- **Componentes**:
  - `PredictionFeedbackLoop`: Recolecta métricas de precisión en tiempo real de costos, tiempos de ejecución e impacto predicho vs. real.
  - `PredictionTuner`: Ajusta dinámicamente los umbrales de confianza (*confidence thresholds*) y ponderaciones cuando el error cuadrático o la precisión cae por debajo de los márgenes configurados.
  - Alerta de degradación de accuracy emitida automáticamente ante desvíos estadísticos.

---

### Loop 2: Generador con Detección y Remediación de Deuda (`DebtAwareGeneratorAgent`)

- **Archivos**: `src/autonomous/subagents/generator.rs`, `src/autonomous/subagents/debt_tracker.rs`, `src/autonomous/self_healing_orchestrator.rs`
- **Flujo**:
  1. El agente generador ejecuta el scaffolding de la tarea.
  2. Un escaneo inmediato con `DebtTrackerAgent` calcula el `debt_score` por categorías (complejidad ciclomática, duplicación, falta de tipos, contratos).
  3. Si la deuda excede el límite permitido (`debt_score > 0.0`), se derivan sugerencias inmediatas de corrección al ciclo de auto-reparación antes de dar la tarea por concluida.
  4. Tests unitarios dedicados garantizan que el código generado no contenga deuda silenciosa.

---

### Loop 3: Política de CO2 y Coordinación en Swarm (`Co2PolicyEngine` -> `CurfewAgent`)

- **Archivos**: `src/modules/co2_tracker.rs`, `src/swarm/orchestrator.rs`, `src/swarm/types.rs`, `src/swarm/agents/curfew_agent.rs`, `src/swarm/agents/co2_agent.rs`
- **Flujo**:

```mermaid
sequenceDiagram
    participant CO2 as Co2Tracker
    participant POL as Co2PolicyEngine
    participant SWARM as SwarmOrchestrator
    participant CURFEW as CurfewAgent
    participant DEV as Dispositivo

    CO2->>SWARM: SwarmMessage(CarbonAlert { co2_kg, recommendation })
    SWARM->>POL: evaluate(&device_id, co2_kg, daily_budget)
    alt Presupuesto Excedido (Co2PolicyDecision::EnforceCurfew)
        SWARM->>CURFEW: SwarmMessage(CurfewCheck { requested_action: "enforce_screen_curfew_co2" })
        CURFEW->>CURFEW: Generar DecisionExplanation ecológica
        CURFEW-->>SWARM: AgentDecision(LOCK_DEVICE, confidence: 0.99)
        SWARM->>DEV: Notificación empática y bloqueo preventivo
    else En Presupuesto (Co2PolicyDecision::LogMetric / OptimizeStreaming)
        SWARM->>SWARM: Continuar flujo normal sin bloqueo
    end

```text
- **Integración Segura**: Se integró `decision_context: Option<Co2PolicyDecision>` en `SwarmMessagePayload::CarbonAlert` y el matcher de `CurfewAgent` procesa de forma nativa la acción `"enforce_screen_curfew_co2"`, aplicando bloqueo ecológico con explicabilidad empática en español.

---

### Loop 4: Generación Impulsada por Contexto Predictivo (`PredictionContext`)

- **Archivos**: `src/autonomous/full_stack_orchestrator.rs`, `src/autonomous/mod.rs`
- **Mecanismo**:
  - `PredictionContext` expone `predicted_risks`, `suggested_patterns`, `target_sla_ms` y `expected_traffic_qps`.
  - Cuando se invoca `full_stack_orchestrator::execute()`, el contexto de predicción se inyecta en los parámetros de los subagentes (`frontend_generator`, `backend_generator`, `db_scaffolder`).
  - Esto evita la necesidad de refactorizar el código generado a posteriori: la app nace adaptada a las cargas, riesgos y contratos previstos.

---

### Loop 5: Minería y Reutilización de Patrones de Éxito (`SuccessPatternMining`)

- **Archivos**: `src/autonomous/continuous_learning.rs`, `src/autonomous/pattern_repository.rs`
- **Mecanismo**:
  - A diferencia del aprendizaje basado exclusivamente en fallas, `SuccessPatternMining` captura las arquitecturas, componentes y soluciones que superaron todos los tests unitarios y validaciones de tipos sin requerir healing.
  - Almacena estos patrones en `PatternRepository` organizados por dominio y contexto.
  - Al iniciar una nueva tarea, el orquestador consulta los patrones activos con mayor tasa de éxito comprobada (`success_rate`), acelerando la generación y aumentando la fiabilidad.

---

## 3. Garantías de Calidad y Cero Regresiones

1. **Serialización de Compilación**: Todos los comandos de compilación y verificación de Cargo respetan el semáforo y mutex global `Global\ByeBut.CargoBuild` (vía `cargo-serial.ps1`).
2. **Explicabilidad 100% en Español**: Todas las explicaciones de decisiones (`DecisionExplanation`) generadas por el Swarm son legibles, pedagógicas y empáticas para familias y administradores.
3. **Contratos Inmutables**: Cero cambios destructivos sobre `devices_unified` ni dependencias deprecadas.
````

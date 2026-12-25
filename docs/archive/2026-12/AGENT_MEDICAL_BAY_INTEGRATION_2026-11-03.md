> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Agent Medical Bay Integration - Sanidad Médica para Agentes

**Date**: 2026-11-03
**Objective**: Unificar todos los sistemas de auto-curación en CohesionBridge

---

## 📊 ANÁLISIS PREVIO (Chequeo de Código Existente)

### Sistemas de Auto-Curación Identificados

#### 1. **SelfHealingOrchestrator** (rust-sidecar/src/autonomous/self_healing_orchestrator.rs)

- **Función**: Auto-reparación de deployments
- **Failure Types**: Build, Deploy, Runtime, HealthCheck, Performance, Security
- **Loop**: Detectar → Diagnosticar → Generar Fix → Aplicar → Retry → Rollback
- **Historial**: healing_history con lessons learned
- **Integración**: ConsoleAlertSystem

#### 2. **AutoRepairAgent** (rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs)

- **Función**: Auto-reparación con SPARK Engine
- **Capacidades**: Optimización, leak detection, OOM prevention, circuit breaking
- **Integración**: SPARKIntegration

#### 3. **AutoRepairLoopPipeline** (rust-autonomous-sidecar/src/pipelines/auto_repair_loop.rs)

- **Función**: Pipeline combinado (SPARK + CHRONOS + OMNI-TEST)
- **Flujo**: Repair → Dependency Fix → Test Execution

#### 4. **BiologicalRecoveryOrchestrator** (rust-sidecar/src/modules/biological/recovery_orchestrator.rs)

- **Función**: Recovery policies biológicas
- **Actions**: Checkpoint, apoptosis, throttle, restart, scale, rollback
- **Feature Flag**: ENABLE_AUTO_RECOVERY

#### 5. **CohesionBridge** (rust-sidecar/src/modules/cohesion_bridge.rs)

- **Función**: Capa de cohesión que conecta todos los subsistemas
- **Conexiones**: Swarm↔Autonomous, Biological↔Autonomous, Blockchain↔Swarm, CodeGen↔KG, RAG↔KG
- **Estado**: Ya existe y operativo

---

## 🔗 DECISIÓN DE FUSIÓN

### **GAP IDENTIFICADO**

Los sistemas están **fragmentados**:

- SelfHealingOrchestrator (rust-sidecar) → Solo deployments
- AutoRepairAgent (autonomous-sidecar) → Solo código con SPARK
- BiologicalRecoveryOrchestrator (rust-sidecar) → Solo biológico
- **NO HAY PUENTE** para que agentes "lesionados" vayan a la "sanidad médica"

### **SOLUCIÓN ELEGIDA**

Fusionar en **CohesionBridge** (Opción 1) porque:

- ✅ CohesionBridge ya existe
- ✅ Ya conecta todos los sistemas
- ✅ No requiere nuevo archivo
- ✅ Reuso máximo de código existente
- ✅ Menor deuda técnica

---

## 🏥 AGENT MEDICAL BAY IMPLEMENTADO

### Ubicación

`rust-sidecar/src/modules/cohesion_bridge.rs` - método `agent_medical_bay()`

### Funcionalidad

```rust
pub async fn agent_medical_bay(
    &self,
    agent_name: &str,
    injury_type: &str,
    error_logs: Vec<String>,
    context: serde_json::Value,
) -> MedicalBayResult
```

### Fases de Cura

1. **Diagnóstico**: `diagnose_agent_injury()` - usa lógica de SelfHealingOrchestrator
2. **Tratamiento**: `determine_treatment()` - decide según diagnóstico
3. **Aplicación**: `apply_treatment()` - en implementación real usa SPARK + BiologicalRecovery
4. **Registro**: Knowledge Graph + CrossAgentLearning
5. **Captura**: CapturedEvent para tracking

### Resultado

```rust
pub struct MedicalBayResult {
    pub agent_name: String,
    pub injury_type: String,
    pub diagnosis: String,
    pub treatment: String,
    pub treatment_applied: bool,
    pub recovery_time_ms: u64,
    pub timestamp: DateTime<Utc>,
}
```

---

## 🎯 SELF-PLAY TRAINING (El que itera, practica, jugó al ajedrez y ganó)

### Estado Actual

- **Archivo**: `rust-sidecar/src/modules/self_play_training.rs`
- **Estado**: ⚠️ DESHABILITADO
- **Causa**: `enabled = false` por defecto
- **Requisito**: `ENABLE_SELF_PLAY_TRAINING=true`

### Cambio Aplicado

```rust
// ANTES: enabled = false (por defecto)
// AHORA: enabled = true (activado para máxima excelencia)
let enabled = std::env::var("ENABLE_SELF_PLAY_TRAINING")
    .map(|v| v.to_lowercase() == "true")
    .unwrap_or(true); // Default: true
```

### Capacidades

- ✅ Genera tareas sintéticas aleatorias en background
- ✅ Ejecuta predicciones con TimingPredictor
- ✅ Compara predicción vs resultado real
- ✅ Ajusta modelos estadísticos continuamente
- ✅ Sin intervención humana (AlphaGo Zero style)

### Tipos de Tareas

1. code_generation (5s)
2. image_generation (3s)
3. video_generation (10s)
4. analysis (2s)
5. optimization (4s)
6. **financial_sovereignty_simulation** (2.5s - Monte Carlo Cap Table)
7. **adversarial_shield_counterplay** (3.5s - MCTS Clause Counterplay)

### Configuración

- Intervalo: 60s (1 minuto entre sesiones)
- Tareas por sesión: 10
- Variación: ±20% en tiempos

---

## 🚀 PRÓXIMOS PASOS

1. ✅ Verificar compilación de rust-sidecar
2. ✅ Habilitar Self-Play Training (default: true)
3. ⏸️ Agregar endpoint para AgentMedicalBay en API
4. ⏸️ Integrar AutoRepairAgent real en apply_treatment()
5. ⏸️ Integrar BiologicalRecovery en apply_treatment()
6. ⏸️ Testear Self-Play con tareas reales
7. ⏸️ Monitorizar accuracy y mejoras

---

## 📊 MÉTRICAS ESPERADAS

### Self-Play Training

- **Objetivo**: 70% accuracy en predicciones (actual: 0%)
- **Tiempo**: 24-48 horas de entrenamiento continuo
- **Mejora**: Reducción de error de predicción

### Agent Medical Bay

- **Objetivo**: 80% tasa de recuperación de agentes
- **Tiempo**: <5 minutos por curación
- **Mejora**: Menos intervención humana

---

**Reporte Generado**: 2026-11-03 11:00 UTC
**Estado**: AgentMedicalBay integrado en CohesionBridge, Self-Play habilitado

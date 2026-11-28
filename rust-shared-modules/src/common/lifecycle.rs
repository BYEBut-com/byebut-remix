//! Lifecycle specs data-driven — alloy 5c (cluster 18 "todo es dato
//! interpretable"), FASE 5c del ALLOY_MASTER_PLAN.
//!
//! [`crate::common::fsm::Fsm`] es el motor; [`crate::common::plugin_lifecycle`]
//! es la máquina tipada de plugins. Este módulo aporta la capa que
//! faltaba para UNIFICAR los tres dominios (agent task, plugin,
//! mission) bajo el mismo formato serializable:
//!
//! - [`TransitionSpec`] (de `code_as_data`): `from`/`on`/`to` como
//!   `String` + `guard` como `rules::Condition` interpretable — la
//!   spec ES JSON, persistible y emitible como evolution artifact.
//! - [`SpecMachine`]: runtime que construye un `Fsm<String,String>`
//!   desde specs y dispara eventos evaluando guards contra un contexto
//!   JSON. Graba un `trace` de transiciones disparadas — lo que una
//!   mission/agent puede emitir como evidencia de su ciclo de vida.
//! - Specs canónicas: [`agent_task_specs`], [`plugin_specs`],
//!   [`mission_specs`] — las tres máquinas del cluster 18 en un solo
//!   formato. `plugin_specs()` es la forma data de `PluginLifecycle`
//!   (que sigue siendo el runtime tipado; la spec es para serializar,
//!   evolucionar vía `CodeArtifact::FsmTransition` y testear).
//!
//! Qué NO hace: no reemplaza `PluginLifecycle` (tipado, con helpers
//! semánticos) ni impone la spec a callers existentes — es opt-in:
//! un dominio adopta `SpecMachine` cuando quiere trace/evolución
//! data-driven de su ciclo de vida.

use serde_json::Value;
use std::collections::HashMap;
use std::fmt;

use crate::common::code_as_data::TransitionSpec;
use crate::common::fsm::{Fsm, Transition};

/// Error al disparar un evento en una `SpecMachine`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SpecFireError {
    /// No hay transición `(state, on)` en la spec.
    NoTransition { state: String, on: String },
    /// Hay transición pero su `guard` (Condition) rechazó el contexto.
    GuardRejected { state: String, on: String },
    /// La spec es inválida (ej. `(from,on)` duplicado).
    Build(String),
}

impl fmt::Display for SpecFireError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoTransition { state, on } => {
                write!(f, "no transition from {state} on {on}")
            }
            Self::GuardRejected { state, on } => {
                write!(f, "guard rejected transition from {state} on {on}")
            }
            Self::Build(msg) => write!(f, "invalid spec: {msg}"),
        }
    }
}

impl std::error::Error for SpecFireError {}

/// Una transición efectivamente disparada (para el trace).
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct TraceEntry {
    pub from: String,
    pub on: String,
    pub to: String,
}

/// FSM runtime sobre specs serializables (`String` states/events +
/// guard `Condition`). Construcción valida duplicados `(from,on)`.
pub struct SpecMachine {
    fsm: Fsm<String, String>,
    /// `(from,on) -> spec` para evaluar guards en fire.
    specs: HashMap<(String, String), TransitionSpec>,
    trace: Vec<TraceEntry>,
}

impl SpecMachine {
    /// Construye desde `machine` + `initial` + specs. Valida que cada
    /// spec pertenezca a `machine` y que no haya `(from,on)` duplicado.
    pub fn from_specs(
        machine: &str,
        initial: &str,
        specs: Vec<TransitionSpec>,
    ) -> Result<Self, SpecFireError> {
        let mut transitions = Vec::with_capacity(specs.len());
        let mut spec_map: HashMap<(String, String), TransitionSpec> =
            HashMap::with_capacity(specs.len());
        for spec in specs {
            if spec.machine != machine {
                return Err(SpecFireError::Build(format!(
                    "spec machine '{}' no es '{}'",
                    spec.machine, machine
                )));
            }
            let key = (spec.from.clone(), spec.on.clone());
            if spec_map.insert(key, spec.clone()).is_some() {
                return Err(SpecFireError::Build(format!(
                    "duplicate transition ({}, {})",
                    spec.from, spec.on
                )));
            }
            transitions.push(Transition::new(
                spec.from.clone(),
                spec.on.clone(),
                spec.to.clone(),
            ));
        }
        let fsm = Fsm::from_transitions(initial.to_string(), transitions)
            .map_err(|e| SpecFireError::Build(e.to_string()))?;
        Ok(Self {
            fsm,
            specs: spec_map,
            trace: Vec::new(),
        })
    }

    /// Máquina canónica por nombre: "agent" | "plugin" | "mission".
    pub fn canonical(machine: &str) -> Result<Self, SpecFireError> {
        let (initial, specs) = canonical_spec(machine)
            .ok_or_else(|| SpecFireError::Build(format!("unknown machine '{machine}'")))?;
        Self::from_specs(machine, initial, specs)
    }

    pub fn state(&self) -> &str {
        self.fsm.state()
    }

    /// ¿`on` es disparable desde el estado actual bajo `ctx`?
    pub fn can_fire(&self, on: &str, ctx: &Value) -> bool {
        let Some(spec) = self.specs.get(&(self.state().to_string(), on.to_string()))
        else {
            return false;
        };
        spec.guard_allows(ctx)
    }

    /// Dispara el evento `on` evaluando su guard contra `ctx`.
    /// Atómico: en error el estado y el trace no cambian.
    pub fn fire(&mut self, on: &str, ctx: &Value) -> Result<String, SpecFireError> {
        let key = (self.state().to_string(), on.to_string());
        let Some(spec) = self.specs.get(&key) else {
            return Err(SpecFireError::NoTransition {
                state: self.state().to_string(),
                on: on.to_string(),
            });
        };
        if !spec.guard_allows(ctx) {
            return Err(SpecFireError::GuardRejected {
                state: self.state().to_string(),
                on: on.to_string(),
            });
        }
        let to = spec.to.clone();
        // La transición existe en fsm por construcción (mismo (from,on)).
        self.fsm
            .fire(on.to_string())
            .map_err(|e| SpecFireError::Build(e.to_string()))?;
        self.trace.push(TraceEntry {
            from: key.0,
            on: on.to_string(),
            to,
        });
        Ok(self.state().to_string())
    }

    /// Trace de transiciones disparadas en orden.
    pub fn trace(&self) -> &[TraceEntry] {
        &self.trace
    }

    /// Snapshot JSON para embeber en resultados: máquina, estado
    /// final y trace completo.
    pub fn snapshot_json(&self, machine: &str) -> Value {
        serde_json::json!({
            "machine": machine,
            "state": self.state(),
            "trace": self.trace,
        })
    }

    /// Vuelve al estado inicial limpiando el trace (nuevo ciclo).
    pub fn reset(&mut self) {
        self.fsm.reset();
        self.trace.clear();
    }
}

// ─── Specs canónicas ──────────────────────────────────────────────────

fn spec(
    machine: &str,
    from: &str,
    on: &str,
    to: &str,
    guard: Option<crate::rules::Condition>,
) -> TransitionSpec {
    TransitionSpec {
        machine: machine.to_string(),
        from: from.to_string(),
        on: on.to_string(),
        to: to.to_string(),
        guard,
    }
}

/// Ciclo de vida de una tarea de subagente (machine="agent"):
/// `queued → running → {succeeded, failed, cancelled}` con retry
/// `failed → queued`. Eventos = strings (el "enum" lo define el dominio
/// que adopta la máquina).
pub fn agent_task_specs() -> Vec<TransitionSpec> {
    vec![
        spec("agent", "queued", "dispatch", "running", None),
        spec("agent", "running", "succeed", "succeeded", None),
        spec("agent", "running", "fail", "failed", None),
        spec("agent", "running", "cancel", "cancelled", None),
        spec("agent", "queued", "cancel", "cancelled", None),
        spec("agent", "failed", "retry", "queued", None),
        spec("agent", "queued", "expire", "failed", None),
    ]
}

/// Ciclo de vida de plugin — forma data de `PluginLifecycle`
/// (machine="plugin"). Mismos estados/eventos, serializables:
/// `registered → ready → running → stopping → stopped`, `failed`
/// desde no-terminales, `reinstall` desde terminales.
pub fn plugin_specs() -> Vec<TransitionSpec> {
    vec![
        spec("plugin", "registered", "initialize", "ready", None),
        spec("plugin", "ready", "start", "running", None),
        spec("plugin", "running", "stop", "stopping", None),
        spec("plugin", "stopping", "halted", "stopped", None),
        spec("plugin", "registered", "fail", "failed", None),
        spec("plugin", "ready", "fail", "failed", None),
        spec("plugin", "running", "fail", "failed", None),
        spec("plugin", "stopping", "fail", "failed", None),
        spec("plugin", "failed", "reinstall", "registered", None),
        spec("plugin", "stopped", "reinstall", "registered", None),
    ]
}

/// Ciclo de vida de una misión (machine="mission"):
/// `created → planned → running → {repairing} → succeeded|failed|cancelled`.
/// `plan_only` deja la misión en `planned` (descanso válido, no error).
pub fn mission_specs() -> Vec<TransitionSpec> {
    vec![
        spec("mission", "created", "plan", "planned", None),
        spec("mission", "planned", "execute", "running", None),
        spec("mission", "running", "repair", "repairing", None),
        spec("mission", "repairing", "resume", "running", None),
        spec("mission", "running", "succeed", "succeeded", None),
        spec("mission", "repairing", "succeed", "succeeded", None),
        // fail/cancel desde cualquier estado no terminal.
        spec("mission", "created", "fail", "failed", None),
        spec("mission", "planned", "fail", "failed", None),
        spec("mission", "running", "fail", "failed", None),
        spec("mission", "repairing", "fail", "failed", None),
        spec("mission", "created", "cancel", "cancelled", None),
        spec("mission", "planned", "cancel", "cancelled", None),
        spec("mission", "running", "cancel", "cancelled", None),
        spec("mission", "repairing", "cancel", "cancelled", None),
    ]
}

/// `(initial_state, specs)` de una máquina canónica.
pub fn canonical_spec(machine: &str) -> Option<(&'static str, Vec<TransitionSpec>)> {
    match machine {
        "agent" => Some(("queued", agent_task_specs())),
        "plugin" => Some(("registered", plugin_specs())),
        "mission" => Some(("created", mission_specs())),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::Condition;
    use serde_json::json;

    #[test]
    fn agent_lifecycle_happy_path() {
        let mut m = SpecMachine::canonical("agent").unwrap();
        assert_eq!(m.state(), "queued");
        m.fire("dispatch", &Value::Null).unwrap();
        assert_eq!(m.state(), "running");
        m.fire("succeed", &Value::Null).unwrap();
        assert_eq!(m.state(), "succeeded");
        assert_eq!(m.trace().len(), 2);
        assert_eq!(m.trace()[0].on, "dispatch");
        assert_eq!(m.trace()[1].to, "succeeded");
    }

    #[test]
    fn agent_retry_cycle() {
        let mut m = SpecMachine::canonical("agent").unwrap();
        m.fire("dispatch", &Value::Null).unwrap();
        m.fire("fail", &Value::Null).unwrap();
        assert_eq!(m.state(), "failed");
        m.fire("retry", &Value::Null).unwrap();
        assert_eq!(m.state(), "queued");
        // succeed no es legal desde queued
        assert!(matches!(
            m.fire("succeed", &Value::Null),
            Err(SpecFireError::NoTransition { .. })
        ));
    }

    #[test]
    fn plugin_spec_mirrors_typed_lifecycle() {
        let mut m = SpecMachine::canonical("plugin").unwrap();
        for ev in ["initialize", "start", "stop", "halted"] {
            m.fire(ev, &Value::Null).unwrap();
        }
        assert_eq!(m.state(), "stopped");
        m.fire("reinstall", &Value::Null).unwrap();
        assert_eq!(m.state(), "registered");
    }

    #[test]
    fn mission_plan_only_stays_planned() {
        let mut m = SpecMachine::canonical("mission").unwrap();
        m.fire("plan", &Value::Null).unwrap();
        assert_eq!(m.state(), "planned");
        // plan_only = fin del ciclo en planned (no failed).
        let snap = m.snapshot_json("mission");
        assert_eq!(snap["state"], "planned");
        assert_eq!(snap["trace"].as_array().unwrap().len(), 1);
    }

    #[test]
    fn mission_full_cycle_with_repair() {
        let mut m = SpecMachine::canonical("mission").unwrap();
        m.fire("plan", &Value::Null).unwrap();
        m.fire("execute", &Value::Null).unwrap();
        m.fire("repair", &Value::Null).unwrap();
        m.fire("resume", &Value::Null).unwrap();
        m.fire("succeed", &Value::Null).unwrap();
        assert_eq!(m.state(), "succeeded");
        assert_eq!(m.trace().len(), 5);
    }

    #[test]
    fn guard_condition_gates_transition() {
        // Spec custom con guard: solo permite fail si ctx.force == true.
        let specs = vec![
            spec("agent", "queued", "dispatch", "running", None),
            spec(
                "agent",
                "running",
                "fail",
                "failed",
                Some(Condition::Eq {
                    field: "force".into(),
                    value: json!(true),
                }),
            ),
        ];
        let mut m = SpecMachine::from_specs("agent", "queued", specs).unwrap();
        m.fire("dispatch", &Value::Null).unwrap();
        // Sin force → GuardRejected, estado intacto.
        assert!(matches!(
            m.fire("fail", &json!({"force": false})),
            Err(SpecFireError::GuardRejected { .. })
        ));
        assert_eq!(m.state(), "running");
        assert_eq!(m.trace().len(), 1);
        // Con force → pasa.
        m.fire("fail", &json!({"force": true})).unwrap();
        assert_eq!(m.state(), "failed");
    }

    #[test]
    fn duplicate_transition_rejected() {
        let specs = vec![
            spec("agent", "queued", "dispatch", "running", None),
            spec("agent", "queued", "dispatch", "failed", None),
        ];
        assert!(matches!(
            SpecMachine::from_specs("agent", "queued", specs),
            Err(SpecFireError::Build(_))
        ));
    }

    #[test]
    fn wrong_machine_rejected() {
        let specs = vec![spec("plugin", "a", "b", "c", None)];
        assert!(matches!(
            SpecMachine::from_specs("agent", "queued", specs),
            Err(SpecFireError::Build(_))
        ));
    }

    #[test]
    fn specs_are_serializable_artifacts() {
        // Las specs canónicas serializan — son emitibles como
        // CodeArtifact::FsmTransition / guardables en evolution ledger.
        let specs = mission_specs();
        let j = serde_json::to_string(&specs[0]).unwrap();
        let back: TransitionSpec = serde_json::from_str(&j).unwrap();
        assert_eq!(specs[0], back);
        assert_eq!(specs.len(), 14);
    }

    #[test]
    fn reset_clears_trace() {
        let mut m = SpecMachine::canonical("agent").unwrap();
        m.fire("dispatch", &Value::Null).unwrap();
        m.reset();
        assert_eq!(m.state(), "queued");
        assert!(m.trace().is_empty());
    }
}

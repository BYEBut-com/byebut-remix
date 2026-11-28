//! Plugin lifecycle FSM + dependency-ordered boot — alloy I2.2/I2.3
//! (plugin lifecycle + dependencias declaradas), FASE 3e del
//! ALLOY_MASTER_PLAN.
//!
//! Dos piezas que juntas cubren "init sequence de agentes/servicios":
//!
//! 1. [`PluginLifecycle`]: máquina de estados del ciclo de vida de un
//!    plugin/servicio/agente — `Registered → Ready → Running → Stopping →
//!    Stopped`, con `Failed` alcanzable desde cualquier estado no
//!    terminal y `Reinstall` para volver a `Registered`. Implementada
//!    sobre [`crate::common::fsm::Fsm`] — las transiciones son datos.
//!
//! 2. [`PluginDescriptor`] + [`boot_order`]: un plugin declara sus
//!    dependencias por nombre; `boot_order()` las ordena topológicamente
//!    con [`crate::common::dep_graph::DependencyGraph`] y reporta deps
//!    faltantes o ciclos como errores de wiring (no panic, no orden
//!    arbitrario).
//!
//! Uso típico: un registry de plugins construye `Vec<PluginDescriptor>`,
//! llama `boot_order()` al arranque, y ejecuta `init/start/stop` de cada
//! plugin en ese orden conduciendo su `PluginLifecycle`.

use crate::common::dep_graph::{DependencyGraph, TopoError};
use crate::common::fsm::{Fsm, Transition};
use serde::{Deserialize, Serialize};
use std::fmt;

/// Estados del ciclo de vida de un plugin/servicio/agente.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PluginState {
    /// Registrado pero no inicializado (deps quizás sin resolver).
    Registered,
    /// Inicializado, listo para start. Equivale a "installed+validated".
    Ready,
    /// En ejecución.
    Running,
    /// Stop pedido, shutdown en curso (async).
    Stopping,
    /// Apagado limpio.
    Stopped,
    /// Falló en cualquier punto. Terminal salvo `Reinstall`.
    Failed,
}

/// Eventos que disparan transiciones del lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PluginEvent {
    /// Registered → Ready. Debe llamarse después de resolver deps.
    Initialize,
    /// Ready → Running.
    Start,
    /// Running → Stopping (shutdown async iniciado).
    Stop,
    /// Stopping → Stopped (shutdown completado).
    Halted,
    /// Cualquier estado no terminal → Failed.
    Fail,
    /// Failed/Stopped → Registered (re-install / retry de ciclo).
    Reinstall,
}

/// Error al disparar un evento de lifecycle.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LifecycleError {
    pub state: PluginState,
    pub event: PluginEvent,
}

impl fmt::Display for LifecycleError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "invalid plugin transition: {:?} --{:?}-->",
            self.state, self.event
        )
    }
}

impl std::error::Error for LifecycleError {}

/// Lifecycle de un plugin. Wrapper tipado sobre `Fsm` genérico.
#[derive(Debug)]
pub struct PluginLifecycle {
    fsm: Fsm<PluginState, PluginEvent>,
}

impl Default for PluginLifecycle {
    fn default() -> Self {
        Self::new()
    }
}

impl PluginLifecycle {
    /// Crea un lifecycle en estado `Registered` con la tabla canónica.
    pub fn new() -> Self {
        use PluginEvent as E;
        use PluginState as S;
        let transitions = vec![
            Transition::new(S::Registered, E::Initialize, S::Ready),
            Transition::new(S::Ready, E::Start, S::Running),
            Transition::new(S::Running, E::Stop, S::Stopping),
            Transition::new(S::Stopping, E::Halted, S::Stopped),
            // Fail alcanzable desde todo estado no terminal.
            Transition::new(S::Registered, E::Fail, S::Failed),
            Transition::new(S::Ready, E::Fail, S::Failed),
            Transition::new(S::Running, E::Fail, S::Failed),
            Transition::new(S::Stopping, E::Fail, S::Failed),
            // Reinstall desde estados terminales.
            Transition::new(S::Failed, E::Reinstall, S::Registered),
            Transition::new(S::Stopped, E::Reinstall, S::Registered),
        ];
        // La tabla es fija y sin duplicados — unwrap seguro por construcción.
        let fsm = Fsm::from_transitions(S::Registered, transitions)
            .expect("plugin lifecycle spec is static and duplicate-free");
        Self { fsm }
    }

    pub fn state(&self) -> PluginState {
        *self.fsm.state()
    }

    /// ¿El evento es legal desde el estado actual (incluye guards)?
    pub fn can(&self, event: PluginEvent) -> bool {
        self.fsm.can_fire(&event)
    }

    /// Dispara el evento. Error tipado si la transición no existe —
    /// el estado queda intacto (fire es atómico).
    pub fn fire(&mut self, event: PluginEvent) -> Result<PluginState, LifecycleError> {
        self.fsm
            .fire(event)
            .map_err(|_| LifecycleError {
                state: self.state(),
                event,
            })
    }

    /// Atajos semánticos para callers que no quieren nombrar eventos.
    pub fn initialize(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Initialize)
    }
    pub fn start(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Start)
    }
    pub fn request_stop(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Stop)
    }
    pub fn complete_stop(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Halted)
    }
    pub fn fail(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Fail)
    }
    pub fn reinstall(&mut self) -> Result<PluginState, LifecycleError> {
        self.fire(PluginEvent::Reinstall)
    }

    /// State terminal: no hay transiciones de salida excepto Reinstall.
    pub fn is_terminal(&self) -> bool {
        matches!(self.state(), PluginState::Failed | PluginState::Stopped)
    }
}

/// Descriptor declarativo de un plugin/servicio para boot ordering.
/// `deps` referencia `name` de otros descriptores del mismo set.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct PluginDescriptor {
    pub name: String,
    #[serde(default)]
    pub version: String,
    /// Nombres de plugins que deben bootear antes que este.
    #[serde(default)]
    pub deps: Vec<String>,
}

/// Error de `boot_order()` — re-export del TopoError con strings.
pub type BootError = TopoError<String>;

/// Ordena `plugins` topológicamente: cada plugin después de sus deps.
///
/// - Determinista ( desempate por orden de declaración).
/// - `Err(MissingDependencies)` si una dep no está en el set — typo o
///   plugin deshabilitado del que otro depende.
/// - `Err(Cycle)` si hay dependencias mutuas.
///
/// El resultado es el orden de [`PluginEvent::Initialize`]]; el orden de
/// `Start` puede diferir si se quiere lazy-start (fuera de scope acá).
pub fn boot_order(
    plugins: &[PluginDescriptor],
) -> Result<Vec<PluginDescriptor>, BootError> {
    let mut graph = DependencyGraph::<String>::new();
    for p in plugins {
        graph.add_node(p.name.clone());
    }
    for p in plugins {
        graph.depends_on_refs(&p.name, p.deps.iter());
    }
    let order = graph.topo_order()?;
    // Map nombre → descriptor. Nombres duplicados: gana el último
    // declarado (HashMap::collect overwrite) — el dup es un warning
    // del caller, no del sort.
    let by_name: std::collections::HashMap<&str, &PluginDescriptor> = plugins
        .iter()
        .map(|p| (p.name.as_str(), p))
        .collect();
    Ok(order
        .iter()
        .filter_map(|name| by_name.get(name.as_str()).map(|p| (*p).clone()))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn desc(name: &str, deps: &[&str]) -> PluginDescriptor {
        PluginDescriptor {
            name: name.to_string(),
            version: "0.0.0".to_string(),
            deps: deps.iter().map(|d| d.to_string()).collect(),
        }
    }

    #[test]
    fn lifecycle_happy_path() {
        let mut lc = PluginLifecycle::new();
        assert_eq!(lc.state(), PluginState::Registered);
        assert!(lc.can(PluginEvent::Initialize));
        assert!(!lc.can(PluginEvent::Start));
        lc.initialize().unwrap();
        assert_eq!(lc.state(), PluginState::Ready);
        lc.start().unwrap();
        assert_eq!(lc.state(), PluginState::Running);
        lc.request_stop().unwrap();
        assert_eq!(lc.state(), PluginState::Stopping);
        lc.complete_stop().unwrap();
        assert_eq!(lc.state(), PluginState::Stopped);
        assert!(lc.is_terminal());
        lc.reinstall().unwrap();
        assert_eq!(lc.state(), PluginState::Registered);
    }

    #[test]
    fn lifecycle_fail_from_any_active_state() {
        for (event_chain, expected) in [
            (vec![PluginEvent::Initialize], PluginState::Ready),
            (
                vec![PluginEvent::Initialize, PluginEvent::Start],
                PluginState::Running,
            ),
        ] {
            let mut lc = PluginLifecycle::new();
            for e in event_chain {
                lc.fire(e).unwrap();
            }
            assert_eq!(lc.state(), expected);
            lc.fail().unwrap();
            assert_eq!(lc.state(), PluginState::Failed);
            assert!(lc.is_terminal());
            // Reinstall revive.
            lc.reinstall().unwrap();
            assert_eq!(lc.state(), PluginState::Registered);
        }
    }

    #[test]
    fn lifecycle_rejects_illegal_transition_atomically() {
        let mut lc = PluginLifecycle::new();
        let err = lc.start().unwrap_err();
        assert_eq!(err.state, PluginState::Registered);
        assert_eq!(err.event, PluginEvent::Start);
        assert_eq!(lc.state(), PluginState::Registered); // intacto
    }

    #[test]
    fn boot_order_respects_deps() {
        let plugins = vec![
            desc("api", &["core", "db"]),
            desc("core", &[]),
            desc("db", &["core"]),
            desc("worker", &["api"]),
        ];
        let order = boot_order(&plugins).unwrap();
        let names: Vec<&str> = order.iter().map(|p| p.name.as_str()).collect();
        let pos = |n: &str| names.iter().position(|&x| x == n).unwrap();
        assert!(pos("core") < pos("db"));
        assert!(pos("core") < pos("api"));
        assert!(pos("db") < pos("api"));
        assert!(pos("api") < pos("worker"));
    }

    #[test]
    fn boot_order_deterministic() {
        let plugins = vec![
            desc("b", &[]),
            desc("a", &[]),
            desc("c", &["a", "b"]),
        ];
        let o1 = boot_order(&plugins).unwrap();
        let o2 = boot_order(&plugins).unwrap();
        assert_eq!(
            o1.iter().map(|p| &p.name).collect::<Vec<_>>(),
            o2.iter().map(|p| &p.name).collect::<Vec<_>>()
        );
        // Independientes: orden de declaración (b antes que a).
        assert_eq!(o1[0].name, "b");
        assert_eq!(o1[1].name, "a");
    }

    #[test]
    fn boot_order_missing_dep_is_error() {
        let plugins = vec![desc("api", &["ghost"]), desc("core", &[])];
        let err = boot_order(&plugins).unwrap_err();
        match err {
            TopoError::MissingDependencies(m) => {
                assert_eq!(m, vec![("api".to_string(), "ghost".to_string())]);
            }
            other => panic!("expected MissingDependencies, got {other:?}"),
        }
    }

    #[test]
    fn boot_order_cycle_is_error() {
        let plugins = vec![desc("a", &["b"]), desc("b", &["a"]), desc("c", &["a"])];
        let err = boot_order(&plugins).unwrap_err();
        match err {
            TopoError::Cycle(nodes) => {
                assert!(nodes.contains(&"a".to_string()));
                assert!(nodes.contains(&"b".to_string()));
                assert!(nodes.contains(&"c".to_string())); // downstream también bloqueado
            }
            other => panic!("expected Cycle, got {other:?}"),
        }
    }

    #[test]
    fn boot_order_forward_declaration_works() {
        // Dep declarada antes que el plugin que la necesita.
        let plugins = vec![desc("a", &["b"]), desc("b", &[])];
        let order = boot_order(&plugins).unwrap();
        assert_eq!(order[0].name, "b");
        assert_eq!(order[1].name, "a");
    }

    #[test]
    fn boot_order_empty() {
        assert!(boot_order(&[]).unwrap().is_empty());
    }
}

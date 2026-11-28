//! Fsm — alloy I3.x + Cluster 18 ("todo es dato interpretable"),
//! FASE 3e del ALLOY_MASTER_PLAN.
//!
//! Máquina de estados finitos **data-driven**: las transiciones son datos
//! (`(from, on) -> to` en una tabla), no `if/else` ni `match` esparcido.
//! Es la base para 5c (FSMs unificadas: agent lifecycle + plugin lifecycle
//! + mission states) — el estado y la tabla son serializables en diseño,
//! los guards/acciones quedan como hooks opcionales.
//!
//! Variantes minadas (I1.x/I2.x): tabla HashMap vs match exhaustivo vs
//! interpreter sobre Vec — se eligió **Vec<Transition> + índice HashMap**:
//! declara en orden (legible, diff-friendly) y resuelve en O(1).
//!
//! Guardas: opcionales por transición (`Arc<dyn Fn(&S,&E)->bool>`). La
//! tabla sigue siendo datos; el guard es la única parte no-dato, y es
//! opt-in. Sin guard = transición incondicional.
//!
//! std-only, sin locks. `S`/`E` requieren `Eq + Hash + Clone` (las claves
//! del índice). Para estados con payload usar `S = enum` Copy o indexar
//! el payload afuera del FSM.

use std::collections::HashMap;
use std::fmt;
use std::hash::Hash;
use std::sync::Arc;

/// Guard de transición: `Fn(&state, &event) -> bool`. `true` = permite.
pub type Guard<S, E> = Arc<dyn Fn(&S, &E) -> bool + Send + Sync>;

/// Una arista declarativa de la máquina.
#[derive(Clone)]
pub struct Transition<S, E> {
    pub from: S,
    pub on: E,
    pub to: S,
    /// Guard opcional — `None` = incondicional.
    pub guard: Option<Guard<S, E>>,
}

// Debug manual: el guard es un `Arc<dyn Fn>` (no implementa Debug).
impl<S: fmt::Debug, E: fmt::Debug> fmt::Debug for Transition<S, E> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Transition")
            .field("from", &self.from)
            .field("on", &self.on)
            .field("to", &self.to)
            .field("guard", &self.guard.as_ref().map(|_| "<guard>"))
            .finish()
    }
}

impl<S, E> Transition<S, E> {
    pub fn new(from: S, on: E, to: S) -> Self {
        Self {
            from,
            on,
            to,
            guard: None,
        }
    }

    pub fn guarded(from: S, on: E, to: S, guard: Guard<S, E>) -> Self {
        Self {
            from,
            on,
            to,
            guard: Some(guard),
        }
    }
}

/// Especificación data-driven: estado inicial + tabla de transiciones.
#[derive(Debug, Clone)]
pub struct FsmSpec<S, E> {
    pub initial: S,
    pub transitions: Vec<Transition<S, E>>,
}

/// Error al construir el FSM.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FsmBuildError {
    /// Dos transiciones con la misma clave `(from, on)` — ambiguo.
    DuplicateTransition,
}

impl fmt::Display for FsmBuildError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::DuplicateTransition => {
                f.write_str("duplicate (from, on) transition in spec")
            }
        }
    }
}

impl std::error::Error for FsmBuildError {}

/// Error al disparar un evento.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FireError<S, E> {
    /// No existe transición para `(state, event)`.
    NoTransition { state: S, event: E },
    /// Existe transición pero su guard la rechazó.
    GuardRejected { state: S, event: E },
}

impl<S: fmt::Debug, E: fmt::Debug> fmt::Display for FireError<S, E> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoTransition { state, event } => {
                write!(f, "no transition from {state:?} on {event:?}")
            }
            Self::GuardRejected { state, event } => {
                write!(f, "guard rejected transition from {state:?} on {event:?}")
            }
        }
    }
}

impl<S: fmt::Debug + Clone, E: fmt::Debug + Clone> std::error::Error for FireError<S, E> {}

/// FSM data-driven. Construir con [`Fsm::new`] (valida duplicados) o
/// [`Fsm::from_spec`].
#[derive(Debug)]
pub struct Fsm<S, E> {
    state: S,
    initial: S,
    /// `(from, on) -> índice en `transitions`.
    index: HashMap<(S, E), usize>,
    transitions: Vec<Transition<S, E>>,
}

impl<S, E> Fsm<S, E>
where
    S: Eq + Hash + Clone,
    E: Eq + Hash + Clone,
{
    /// Construye desde spec. Falla si hay `(from, on)` duplicado.
    pub fn new(spec: FsmSpec<S, E>) -> Result<Self, FsmBuildError> {
        let mut index = HashMap::with_capacity(spec.transitions.len());
        for (i, t) in spec.transitions.iter().enumerate() {
            let key = (t.from.clone(), t.on.clone());
            if index.insert(key, i).is_some() {
                return Err(FsmBuildError::DuplicateTransition);
            }
        }
        Ok(Self {
            state: spec.initial.clone(),
            initial: spec.initial,
            index,
            transitions: spec.transitions,
        })
    }

    /// Atajo: `Fsm::new(FsmSpec { initial, transitions })`.
    pub fn from_transitions(
        initial: S,
        transitions: Vec<Transition<S, E>>,
    ) -> Result<Self, FsmBuildError> {
        Self::new(FsmSpec {
            initial,
            transitions,
        })
    }

    /// Estado actual.
    pub fn state(&self) -> &S {
        &self.state
    }

    /// ¿Hay transición `(state, event)` y su guard (si hay) la permite?
    pub fn can_fire(&self, event: &E) -> bool {
        self.index
            .get(&(self.state.clone(), event.clone()))
            .is_some_and(|&i| match &self.transitions[i].guard {
                Some(g) => g(&self.state, event),
                None => true,
            })
    }

    /// Dispara `event`. En éxito devuelve el nuevo estado; en error el
    /// estado NO cambia (atómico: guard evaluado antes de mutar).
    pub fn fire(&mut self, event: E) -> Result<S, FireError<S, E>> {
        let Some(&i) = self.index.get(&(self.state.clone(), event.clone())) else {
            return Err(FireError::NoTransition {
                state: self.state.clone(),
                event,
            });
        };
        let t = &self.transitions[i];
        if let Some(g) = &t.guard {
            if !g(&self.state, &event) {
                return Err(FireError::GuardRejected {
                    state: self.state.clone(),
                    event,
                });
            }
        }
        self.state = t.to.clone();
        Ok(self.state.clone())
    }

    /// Vuelve al estado inicial (re-registro / retry de ciclo de vida).
    pub fn reset(&mut self) {
        self.state = self.initial.clone();
    }

    /// Transiciones declaradas (inspección/debug).
    pub fn transitions(&self) -> &[Transition<S, E>] {
        &self.transitions
    }
}

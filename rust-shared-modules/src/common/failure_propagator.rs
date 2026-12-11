//! FailurePropagator — scheduler de tasks con DAG de dependencias donde
//! el fallo de una task marca como `Skipped` a TODOS sus descendientes
//! (no se ejecutan dependientes de algo que falló).
//!
//! Contraste con `execute_pipeline` del orchestrator (continúa tras
//! error) y con `ReadyScheduler`/`PriorityScheduler` del batch K2
//! (sin propagación de fallos): acá el estado por nodo es explícito
//! (`Pending/Running/Done/Failed/Skipped`) y `all_done()` permite
//! esperar el quiesce del grafo completo.
//!
//! Origen: familia K2.4 del batch de snippets verificados (2026-11-28).
//! std-only, ids `u32`, determinista (VecDeque FIFO).

use std::collections::{HashMap, VecDeque};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TaskState {
    Pending,
    Running,
    Done,
    Failed,
    Skipped,
}

pub struct FailurePropagator {
    deps: HashMap<u32, Vec<u32>>,
    children: HashMap<u32, Vec<u32>>,
    remaining: HashMap<u32, u32>,
    ready: VecDeque<u32>,
    state: HashMap<u32, TaskState>,
}

impl FailurePropagator {
    pub fn new() -> Self {
        Self {
            deps: HashMap::new(),
            children: HashMap::new(),
            remaining: HashMap::new(),
            ready: VecDeque::new(),
            state: HashMap::new(),
        }
    }

    /// Registra una task; si no tiene deps queda ready de inmediato.
    pub fn add(&mut self, id: u32, depends_on: Vec<u32>) {
        self.remaining.insert(id, depends_on.len() as u32);
        self.state.insert(id, TaskState::Pending);
        for &d in &depends_on {
            self.children.entry(d).or_default().push(id);
        }
        self.deps.insert(id, depends_on);
        if self.remaining[&id] == 0 {
            self.ready.push_back(id);
        }
    }

    /// Siguiente task lista para correr (Pending → Running). Salta tasks
    /// que fueron marcadas Skipped/Failed mientras esperaban en cola.
    pub fn pop(&mut self) -> Option<u32> {
        while let Some(id) = self.ready.pop_front() {
            if self.state[&id] == TaskState::Pending {
                self.state.insert(id, TaskState::Running);
                return Some(id);
            }
        }
        None
    }

    /// Task completada: libera a sus hijas (decrementa deps pendientes).
    pub fn complete(&mut self, id: u32) {
        self.state.insert(id, TaskState::Done);
        if let Some(cs) = self.children.get(&id).cloned() {
            for c in cs {
                *self.remaining.get_mut(&c).expect("*self.remaining.get_mut(&c) must succeed") -= 1;
                if self.remaining[&c] == 0 {
                    self.ready.push_back(c);
                }
            }
        }
    }

    /// Task fallida: marca Failed y cascada Skipped a todos los
    /// descendientes pendientes/en curso (DFS por children).
    pub fn fail(&mut self, id: u32) {
        self.state.insert(id, TaskState::Failed);
        let mut stack = vec![id];
        while let Some(n) = stack.pop() {
            if let Some(cs) = self.children.get(&n).cloned() {
                for c in cs {
                    if matches!(self.state[&c], TaskState::Pending | TaskState::Running) {
                        self.state.insert(c, TaskState::Skipped);
                        stack.push(c);
                    }
                }
            }
        }
    }

    pub fn state_of(&self, id: u32) -> Option<TaskState> {
        self.state.get(&id).copied()
    }

    /// true cuando ninguna task queda Pending/Running (todas resolvieron:
    /// Done, Failed o Skipped).
    pub fn all_done(&self) -> bool {
        self.state
            .values()
            .all(|s| matches!(s, TaskState::Done | TaskState::Failed | TaskState::Skipped))
    }
}

impl Default for FailurePropagator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skip_cascades_to_all_descendants() {
        let mut g = FailurePropagator::new();
        g.add(1, vec![]);
        g.add(2, vec![1]);
        g.add(3, vec![2]);
        assert_eq!(g.pop(), Some(1));
        g.fail(1);
        assert_eq!(g.state_of(2), Some(TaskState::Skipped));
        assert_eq!(g.state_of(3), Some(TaskState::Skipped));
        assert!(g.all_done());
    }

    #[test]
    fn siblings_unaffected() {
        let mut g = FailurePropagator::new();
        g.add(1, vec![]);
        g.add(2, vec![]);
        g.add(3, vec![1]);
        g.add(4, vec![2]);
        g.pop().unwrap();
        g.fail(1);
        // el 4 no depende de 1 → sigue Pending
        assert_eq!(g.state_of(4), Some(TaskState::Pending));
        assert_eq!(g.state_of(3), Some(TaskState::Skipped));
    }

    #[test]
    fn diamond_dep_only_skips_dependent_branch() {
        let mut g = FailurePropagator::new();
        g.add(1, vec![]);
        g.add(2, vec![]);
        g.add(3, vec![1, 2]); // depende de ambos
        g.pop().unwrap();
        g.fail(1);
        // 3 depende de 1 (falló) → Skipped aunque 2 siga Pending
        assert_eq!(g.state_of(3), Some(TaskState::Skipped));
        assert_eq!(g.state_of(2), Some(TaskState::Pending));
    }

    #[test]
    fn ready_order_is_fifo() {
        let mut g = FailurePropagator::new();
        g.add(1, vec![]);
        g.add(2, vec![]);
        g.add(3, vec![]);
        assert_eq!(g.pop(), Some(1));
        assert_eq!(g.pop(), Some(2));
        assert_eq!(g.pop(), Some(3));
        assert!(g.pop().is_none());
    }
}

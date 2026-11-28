//! VectorClock + CausalLog — orden causal de eventos distribuidos sin
//! reloj físico ni sincronización.
//!
//! [`VectorClock`] captura "quién sabe qué": cada nodo incrementa su
//! propio tick; `merge` toma el máximo componente a componente (join del
//! semilattice); `compare` distingue Before/After/Concurrent/Equal.
//! [`CausalLog`] registra eventos con el VC del emisor y permite decidir
//! `happened_before` — la base de replicación, event-sourcing y
//! detección de conflictos (last-writer-wins vs CRDTs).
//!
//! Origen: familia M4 generada localmente (2026-11-28), mismo estándar
//! que el batch: std-only, determinista, tests incluidos.
//! Candidato a wiring: service_bridge state sync (Fase 5d del master
//! plan), agent_audit ordering, swarm event merge.

use std::collections::BTreeMap;

/// Reloj vectorial: mapa nodo → tick lógico.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct VectorClock {
    pub ticks: BTreeMap<usize, u64>,
}

/// Resultado de comparar dos clocks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VectorOrder {
    /// self estrictamente antes que other (todos ≤ y alguno <)
    Before,
    /// self estrictamente después
    After,
    /// incomparables: cada uno sabe algo que el otro no
    Concurrent,
    Equal,
}

impl VectorClock {
    pub fn new() -> Self {
        Self::default()
    }
    /// Evento local del nodo: incrementa SU tick.
    pub fn increment(&mut self, node: usize) {
        *self.ticks.entry(node).or_insert(0) += 1;
    }
    /// merge/join: máximo componente a componente.
    pub fn merge(&mut self, other: &VectorClock) {
        for (n, &t) in &other.ticks {
            let e = self.ticks.entry(*n).or_insert(0);
            if t > *e {
                *e = t;
            }
        }
    }
    /// Tick de un nodo (0 si nunca lo vio).
    pub fn tick(&self, node: usize) -> u64 {
        self.ticks.get(&node).copied().unwrap_or(0)
    }
    pub fn compare(&self, other: &VectorClock) -> VectorOrder {
        let mut less = false;
        let mut greater = false;
        let nodes: std::collections::BTreeSet<usize> =
            self.ticks.keys().chain(other.ticks.keys()).copied().collect();
        for n in nodes {
            let a = self.tick(n);
            let b = other.tick(n);
            if a < b {
                less = true;
            }
            if a > b {
                greater = true;
            }
        }
        match (less, greater) {
            (false, false) => VectorOrder::Equal,
            (true, false) => VectorOrder::Before,
            (false, true) => VectorOrder::After,
            (true, true) => VectorOrder::Concurrent,
        }
    }
}

/// Evento con su reloj vectorial al momento de ocurrir.
#[derive(Clone, Debug)]
pub struct CausalEvent {
    pub id: u64,
    pub node: usize,
    pub vc: VectorClock,
    pub payload: String,
}

/// Log causal: `record` para eventos propios, `insert_remote` para
/// eventos recibidos de otras réplicas (orden topológico por VC).
#[derive(Default)]
pub struct CausalLog {
    events: Vec<CausalEvent>,
    next_id: u64,
}

impl CausalLog {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registra un evento LOCAL del nodo `node` conociendo `known`
    /// (el VC que el nodo tenía al decidir actuar). Devuelve el id.
    pub fn record(&mut self, node: usize, payload: &str, known: &VectorClock) -> u64 {
        let mut vc = known.clone();
        vc.increment(node);
        let id = self.next_id;
        self.next_id += 1;
        self.events.push(CausalEvent {
            id,
            node,
            vc,
            payload: payload.to_string(),
        });
        id
    }

    /// Inserta un evento remoto respetando causalidad: queda antes del
    /// primer evento que él precede (o al final si es concurrente/posterior
    /// a todos — desempate estable por orden de llegada).
    pub fn insert_remote(&mut self, mut ev: CausalEvent) {
        let pos = self
            .events
            .iter()
            .position(|e| ev.vc.compare(&e.vc) == VectorOrder::Before)
            .unwrap_or(self.events.len());
        ev.id = self.next_id;
        self.next_id += 1;
        self.events.insert(pos, ev);
    }

    fn vc_of(&self, id: u64) -> Option<&VectorClock> {
        self.events.iter().find(|e| e.id == id).map(|e| &e.vc)
    }

    /// true si el evento `a` ocurrió estrictamente antes que `b`.
    pub fn happened_before(&self, a: u64, b: u64) -> bool {
        match (self.vc_of(a), self.vc_of(b)) {
            (Some(va), Some(vb)) => va.compare(vb) == VectorOrder::Before,
            _ => false,
        }
    }

    /// true si `a` y `b` son concurrentes (incomparables).
    pub fn concurrent(&self, a: u64, b: u64) -> bool {
        match (self.vc_of(a), self.vc_of(b)) {
            (Some(va), Some(vb)) => va.compare(vb) == VectorOrder::Concurrent,
            _ => false,
        }
    }

    /// Drenaje de eventos: todos los que el clock `known` aún no vio
    /// (para replicación incremental).
    pub fn since(&self, known: &VectorClock) -> Vec<&CausalEvent> {
        self.events
            .iter()
            .filter(|e| e.vc.compare(known) != VectorOrder::Before && e.vc.compare(known) != VectorOrder::Equal)
            .collect()
    }

    pub fn len(&self) -> usize {
        self.events.len()
    }
    pub fn is_empty(&self) -> bool {
        self.events.is_empty()
    }
    pub fn events(&self) -> &[CausalEvent] {
        &self.events
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn increment_and_equal() {
        let mut a = VectorClock::new();
        a.increment(0);
        a.increment(0);
        let b = a.clone();
        assert_eq!(a.compare(&b), VectorOrder::Equal);
        let mut c = a.clone();
        c.increment(1);
        assert_eq!(a.compare(&c), VectorOrder::Before);
    }

    #[test]
    fn merge_takes_componentwise_max() {
        let mut a = VectorClock::new();
        a.increment(0);
        a.increment(0); // {0:2}
        let mut b = VectorClock::new();
        b.increment(0);
        b.increment(1); // {0:1,1:1}
        a.merge(&b);
        assert_eq!(a.tick(0), 2);
        assert_eq!(a.tick(1), 1);
        assert_eq!(a.compare(&b), VectorOrder::After);
    }

    #[test]
    fn concurrent_detected() {
        let mut a = VectorClock::new();
        a.increment(0);
        let mut b = VectorClock::new();
        b.increment(1);
        assert_eq!(a.compare(&b), VectorOrder::Concurrent);
    }

    #[test]
    fn causality_chain() {
        // p0 envía a p1 (p1 merge+increment), p1 responde a p0
        let mut p0 = VectorClock::new();
        p0.increment(0); // {0:1}
        let mut p1 = VectorClock::new();
        p1.merge(&p0);
        p1.increment(1); // {0:1,1:1}
        assert_eq!(p0.compare(&p1), VectorOrder::Before);
        p0.merge(&p1);
        p0.increment(0); // {0:2,1:1}
        assert_eq!(p1.compare(&p0), VectorOrder::Before);
    }

    #[test]
    fn causal_log_chain_orders() {
        let mut log = CausalLog::new();
        let empty = VectorClock::new();
        let e0 = log.record(0, "req", &empty); // vc {0:1}
        let vc0 = log.events()[0].vc.clone();
        let e1 = log.record(1, "work", &vc0); // vc {0:1,1:1}
        let vc1 = log.events()[1].vc.clone();
        let e2 = log.record(0, "resp", &vc1); // vc {0:2,1:1}
        assert!(log.happened_before(e0, e1));
        assert!(log.happened_before(e0, e2));
        assert!(log.happened_before(e1, e2));
        assert!(!log.concurrent(e0, e1));
    }

    #[test]
    fn concurrent_events_detected() {
        let mut log = CausalLog::new();
        let empty = VectorClock::new();
        let a = log.record(0, "a", &empty);
        let b = log.record(1, "b", &empty); // sin conocer a → concurrente
        assert!(log.concurrent(a, b));
        assert!(!log.happened_before(a, b));
    }

    #[test]
    fn remote_insert_respects_causality() {
        let mut log = CausalLog::new();
        let empty = VectorClock::new();
        let local_id = log.record(0, "local", &empty);
        let local_vc = log.events()[0].vc.clone();
        // remoto que CONOCE el local (posterior causal)
        let mut remote_vc = local_vc.clone();
        remote_vc.increment(1);
        log.insert_remote(CausalEvent {
            id: 99,
            node: 1,
            vc: remote_vc,
            payload: "remote".into(),
        });
        assert_eq!(log.events().last().unwrap().payload, "remote");
        assert_eq!(log.len(), 2);
        assert!(log.happened_before(local_id, log.events()[1].id));
    }

    #[test]
    fn since_returns_unseen_events() {
        let mut log = CausalLog::new();
        let empty = VectorClock::new();
        log.record(0, "e1", &empty);
        let vc1 = log.events()[0].vc.clone();
        log.record(0, "e2", &vc1);
        // known = vc tras e1 → solo e2 es nuevo
        let unseen = log.since(&vc1);
        assert_eq!(unseen.len(), 1);
        assert_eq!(unseen[0].payload, "e2");
    }
}

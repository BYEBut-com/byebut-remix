//! DeadLetterQueue + PoisonTracker — alloys D5.1 (DLQ con reason
//! codes) y D5.3 (poison quarantine), FASE 3c.
//!
//! Problema real que resuelve (D5 intro del análisis): "las tasks de
//! agentes que fallan mueren ahí — no hay reason codes, no hay poison
//! quarantine. D5 formaliza lo que hoy es `tracing::warn!` + olvido".
//!
//! - [`DeadLetterEntry`]: un fallo terminal con razón clasificada
//!   ([`DlqReason`]), key dedup (`agente:task_id`), intentos y flag
//!   `poisoned`. `Serialize` → el caller lo appenda como línea JSONL
//!   (middleware → `.agents/data/agent_dlq.jsonl`).
//! - [`DeadLetterQueue`]: cola acotada (evict-oldest al llenar) con
//!   `drain_by_reason` para reprocesamiento selectivo.
//! - [`PoisonTracker`]: cuenta fallos por key en ventana deslizante;
//!   al llegar a `threshold` la entrada se marca `poisoned` — el
//!   equivalente a "no vuelve a la cola" cuando no hay requeue real:
//!   aquí el retry ya está acotado por `RetryPolicy`, así que poison
//!   es **señal de clasificación + observabilidad**, no supresión de
//!   ejecución (documentado; no hay cola persistente que bypass-ear).
//!
//! `now` es `Duration` lógico inyectado (convención del programa);
//! `ts` (RFC3339 wall-clock) lo pone el caller en la entry — la cola
//! no depende de chrono.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::time::Duration;

/// Razón clasificada del fallo — base para `drain_by_reason` y para
/// que el evolution ledger tenga evidencia de fallos reales (D5.1).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DlqReason {
    /// Timeout / timed out.
    Timeout,
    /// Falla de transporte/red: connection refused/reset, econn*,
    /// broken pipe, unavailable, 502/503, rate-limit upstream.
    Transport,
    /// Input inválido: missing field, malformed, validation.
    Validation,
    /// Presupuesto agotado: wall_budget, restart_budget, retry budget.
    BudgetExhausted,
    /// Fallo de negocio permanente (no transitorio, sin marcador).
    Permanent,
    /// Sin error registrado o no clasificable.
    Unknown,
}

/// Entrada de la DLQ. `key` = identidad de dedup poison
/// (`agente:task_id`); `seq` lo asigna la cola (monótono por proceso).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DeadLetterEntry {
    #[serde(default)]
    pub seq: u64,
    /// RFC3339 wall-clock — lo setea el caller al construir.
    pub ts: String,
    /// Clave de dedup para poison tracking.
    pub key: String,
    pub agent: String,
    pub task_id: String,
    pub reason: DlqReason,
    /// Error truncado por el caller (la cola no corta strings).
    pub error: String,
    /// Intentos consumidos (incluye el final).
    #[serde(default)]
    pub attempts: u32,
    /// true si la key superó el umbral de poison en la ventana.
    #[serde(default)]
    pub poisoned: bool,
}

/// Cuenta fallos por key en ventana deslizante. `record` devuelve el
/// conteo actual en ventana; `is_poisoned` consulta sin mutar.
pub struct PoisonTracker {
    window: Duration,
    threshold: u32,
    failures: HashMap<String, VecDeque<Duration>>,
}

impl PoisonTracker {
    pub fn new(window: Duration, threshold: u32) -> Self {
        assert!(threshold >= 1, "poison threshold debe ser ≥ 1");
        Self { window, threshold, failures: HashMap::new() }
    }

    fn evict(q: &mut VecDeque<Duration>, now: Duration, window: Duration) {
        while let Some(&t) = q.front() {
            if now.saturating_sub(t) >= window {
                q.pop_front();
            } else {
                break;
            }
        }
    }

    /// Registra un fallo de `key` en `now`; devuelve el conteo en
    /// ventana tras el registro. Poda la entrada si queda vacía.
    pub fn record(&mut self, key: &str, now: Duration) -> usize {
        let q = self.failures.entry(key.to_string()).or_default();
        q.push_back(now);
        Self::evict(q, now, self.window);
        let n = q.len();
        if n == 0 {
            self.failures.remove(key);
        }
        n
    }

    /// Fallos de `key` dentro de la ventana en `now` (no muta).
    pub fn count(&self, key: &str, now: Duration) -> usize {
        self.failures
            .get(key)
            .map(|q| {
                q.iter()
                    .filter(|&&t| now.saturating_sub(t) < self.window)
                    .count()
            })
            .unwrap_or(0)
    }

    /// ¿`key` alcanzó el umbral de poison en `now`?
    pub fn is_poisoned(&self, key: &str, now: Duration) -> bool {
        (self.count(key, now) as u32) >= self.threshold
    }
}

/// Resultado de `DeadLetterQueue::push`: la entrada almacenada (con
/// `seq` y `poisoned` ya resueltos) para persistir/auditar.
pub struct Pushed {
    pub entry: DeadLetterEntry,
    /// Entrada evicted por capacidad (si la cola estaba llena).
    pub evicted: Option<DeadLetterEntry>,
}

/// Cola DLQ acotada con clasificación por razón y poison tracking
/// integrado. In-memory — la persistencia JSONL es responsabilidad
/// del caller (append por entrada, mismo patrón que agent_audit).
pub struct DeadLetterQueue {
    capacity: usize,
    entries: VecDeque<DeadLetterEntry>,
    next_seq: u64,
    poison: PoisonTracker,
}

impl DeadLetterQueue {
    /// `capacity` = máximo de entradas retenidas (evict-oldest al
    /// llenar — la DLQ es ventana reciente, no archivo histórico;
    /// el JSONL del caller es el histórico completo).
    pub fn new(capacity: usize, poison_window: Duration, poison_threshold: u32) -> Self {
        assert!(capacity >= 1, "DLQ capacity debe ser ≥ 1");
        Self {
            capacity,
            entries: VecDeque::new(),
            next_seq: 0,
            poison: PoisonTracker::new(poison_window, poison_threshold),
        }
    }

    /// Registra un fallo terminal. Asigna `seq`, consulta el
    /// PoisonTracker con `entry.key` y marca `poisoned` si la key
    /// superó el umbral en la ventana. `now` = tiempo lógico.
    pub fn push(&mut self, mut entry: DeadLetterEntry, now: Duration) -> Pushed {
        self.next_seq += 1;
        entry.seq = self.next_seq;
        let failures = self.poison.record(&entry.key.clone(), now);
        entry.poisoned = (failures as u32) >= self.poison.threshold;

        let evicted = if self.entries.len() >= self.capacity {
            self.entries.pop_front()
        } else {
            None
        };
        self.entries.push_back(entry.clone());
        Pushed { entry, evicted }
    }

    /// Drena y devuelve las entradas con `reason` (reproceso selectivo).
    pub fn drain_by_reason(&mut self, reason: DlqReason) -> Vec<DeadLetterEntry> {
        let (keep, take): (Vec<_>, Vec<_>) =
            self.entries.drain(..).partition(|e| e.reason != reason);
        self.entries = keep.into();
        take
    }

    /// Todas las entradas en orden de llegada (más vieja primero).
    pub fn entries(&self) -> impl Iterator<Item = &DeadLetterEntry> {
        self.entries.iter()
    }

    /// Entradas envenenadas (poisoned) — para health/alertas.
    pub fn poisoned(&self) -> usize {
        self.entries.iter().filter(|e| e.poisoned).count()
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// ¿La key está envenenada ahora? (consulta sin mutar)
    pub fn is_key_poisoned(&self, key: &str, now: Duration) -> bool {
        self.poison.is_poisoned(key, now)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(key: &str, reason: DlqReason) -> DeadLetterEntry {
        DeadLetterEntry {
            seq: 0,
            ts: "2026-01-01T00:00:00Z".into(),
            key: key.into(),
            agent: "agent".into(),
            task_id: "t".into(),
            reason,
            error: "boom".into(),
            attempts: 2,
            poisoned: false,
        }
    }

    #[test]
    fn push_assigns_seq_and_stores() {
        let mut q = DeadLetterQueue::new(10, Duration::from_secs(3600), 3);
        let p1 = q.push(entry("a:1", DlqReason::Timeout), Duration::ZERO);
        let p2 = q.push(entry("a:2", DlqReason::Transport), Duration::ZERO);
        assert_eq!(p1.entry.seq, 1);
        assert_eq!(p2.entry.seq, 2);
        assert_eq!(q.len(), 2);
        assert!(!p1.entry.poisoned);
    }

    #[test]
    fn capacity_evicts_oldest() {
        let mut q = DeadLetterQueue::new(2, Duration::from_secs(3600), 100);
        q.push(entry("a", DlqReason::Timeout), Duration::ZERO);
        q.push(entry("b", DlqReason::Timeout), Duration::ZERO);
        let p = q.push(entry("c", DlqReason::Timeout), Duration::ZERO);
        assert!(p.evicted.is_some());
        assert_eq!(q.len(), 2);
        // La más vieja ("a") fue evicted; quedan b y c.
        let keys: Vec<_> = q.entries().map(|e| e.key.clone()).collect();
        assert_eq!(keys, vec!["b".to_string(), "c".to_string()]);
    }

    #[test]
    fn poison_marks_after_threshold() {
        let mut q = DeadLetterQueue::new(10, Duration::from_secs(100), 3);
        // Misma key, 3 fallos dentro de la ventana → poisoned en el 3ro.
        let p1 = q.push(entry("agent:t1", DlqReason::Permanent), Duration::ZERO);
        let p2 = q.push(entry("agent:t1", DlqReason::Permanent), Duration::from_secs(10));
        let p3 = q.push(entry("agent:t1", DlqReason::Permanent), Duration::from_secs(20));
        assert!(!p1.entry.poisoned);
        assert!(!p2.entry.poisoned);
        assert!(p3.entry.poisoned);
        assert_eq!(q.poisoned(), 1);
        assert!(q.is_key_poisoned("agent:t1", Duration::from_secs(30)));
    }

    #[test]
    fn poison_window_expires() {
        let mut q = DeadLetterQueue::new(10, Duration::from_secs(100), 2);
        q.push(entry("k", DlqReason::Timeout), Duration::ZERO);
        q.push(entry("k", DlqReason::Timeout), Duration::from_secs(50));
        assert!(q.is_key_poisoned("k", Duration::from_secs(60)));
        // A los 101s el primero venció → solo queda 1 fallo → no poison.
        assert!(!q.is_key_poisoned("k", Duration::from_secs(101)));
    }

    #[test]
    fn poison_is_per_key() {
        let mut q = DeadLetterQueue::new(10, Duration::from_secs(100), 2);
        q.push(entry("k1", DlqReason::Timeout), Duration::ZERO);
        q.push(entry("k2", DlqReason::Timeout), Duration::ZERO);
        assert!(!q.is_key_poisoned("k1", Duration::ZERO));
        assert!(!q.is_key_poisoned("k2", Duration::ZERO));
    }

    #[test]
    fn drain_by_reason_partitions() {
        let mut q = DeadLetterQueue::new(10, Duration::from_secs(100), 100);
        q.push(entry("a", DlqReason::Timeout), Duration::ZERO);
        q.push(entry("b", DlqReason::Transport), Duration::ZERO);
        q.push(entry("c", DlqReason::Timeout), Duration::ZERO);
        let drained = q.drain_by_reason(DlqReason::Timeout);
        assert_eq!(drained.len(), 2);
        assert_eq!(q.len(), 1);
        assert_eq!(q.entries().next().unwrap().reason, DlqReason::Transport);
    }
}

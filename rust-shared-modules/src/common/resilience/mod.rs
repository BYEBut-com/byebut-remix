//! Primitivas de degradación en cascada — alloys cluster #12
//! (D2.4 HierLimiter + B4.4 watermark + D5.1/D5.3 DLQ/poison),
//! FASE 3c del ALLOY_MASTER_PLAN.
//!
//! Piezas:
//!
//! - [`HierarchicalLimiter`]: límite global + por-cliente de
//!   concurrencia con **watermark de histéresis** (B4.4): banda
//!   `[low, high)` degrada la cuota por-cliente a la mitad; `≥ high`
//!   corta todo hasta drenar por debajo de `low`. Multi-productor
//!   seguro (Mutex interno) — la limitación single-producer del
//!   snippet original no aplica.
//! - [`CircuitBreaker`]: cortador por recurso/clave con estados
//!   Closed/Open/HalfOpen, cooldown y probes acotados. Versión
//!   genérica y con tiempo lógico inyectado — NO copia
//!   `rust-sidecar::swarm::circuit_breaker` (otro crate, semántica
//!   distinta: acá se compone en el middleware de agentes).
//! - [`DeadLetterQueue`] + [`PoisonTracker`]: destino formal de
//!   fallos permanentes con reason codes (D5.1) y cuarentena por
//!   clave tras N fallos en ventana (D5.3). Persistencia JSONL la
//!   resuelve el caller (middleware appenda `.agents/data/
//!   agent_dlq.jsonl`, mismo patrón que `agent_audit.jsonl`).
//!
//! Convención de tiempo: donde aplica, `now` es `Duration` lógico
//! inyectado (misma convención que `common::restart_budget` y
//! `autonomous-sidecar::retry`) — tests deterministas sin sleeps.
//! `HierarchicalLimiter` no necesita reloj: es conteo de
//! concurrencia in-flight, no de tasa.
//!
//! Qué NO está acá (y por qué):
//! - `RetryBudget`/`full_jitter`/`RetryPolicy` ya existen en
//!   `rust-autonomous-sidecar::retry` (FASE 1d) — no se duplican.
//! - Watermark productor/consumidor standalone (B4.4 puro sobre
//!   colas): no hay cola intra-proceso entre sidecars donde aplicar;
//!   la semántica de degradación necesaria en el call-path la cubre
//!   el watermark del limiter. Ver `docs/ALLOY_ANALYSIS_FAMILIA_D.md`.

pub mod circuit_breaker;
pub mod dead_letter;
pub mod hierarchical_limiter;

pub use circuit_breaker::{BreakerConfig, CircuitBreaker, CircuitState};
pub use dead_letter::{DeadLetterEntry, DeadLetterQueue, DlqReason, PoisonTracker, Pushed};
pub use hierarchical_limiter::{Admission, DenyReason, HierarchicalLimiter, LimiterConfig, Permit};

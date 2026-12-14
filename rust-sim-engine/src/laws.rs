//! Leyes del universo: las reglas del entorno que deciden qué le pasa a
//! cada evento (spec §2.3).
//!
//! `UniverseLaws` es DATA (Serializable) — la evaluación es una función
//! determinística sobre ella + el RNG del universo. Trait `LawsEngine`
//! queda como punto de extensión para leyes custom en fases futuras.

use serde::{Deserialize, Serialize};

use crate::rng::DeterministicRng;
use crate::types::{EntityId, Seed, SimEvent, SimTime};

/// Ventana temporal de partición entre un par de entidades: los eventos
/// entre `a` y `b` se descartan solo mientras `now ∈ [from, to)`. Las leyes
/// son inmutables durante la corrida — las ventanas son la forma declarativa
/// de modelar "se parte y sana" sin mutar la ley (spec §4 rama partition).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PartitionWindow {
    pub from: SimTime,
    pub to: SimTime,
    pub a: u64,
    pub b: u64,
}

/// Leyes de red: latencia, jitter, pérdida y particiones entre entidades.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NetworkLaw {
    /// Latencia base en ticks aplicada a todo evento entregado.
    pub base_latency: SimTime,
    /// Jitter máximo en ticks: offset = roll * jitter (uniforme [0, jitter)).
    pub jitter: SimTime,
    /// Probabilidad de drop por evento [0,1]. 0.0 = red perfecta.
    pub drop_probability: f64,
    /// Pares de EntityId con partición permanente: eventos entre ellos se
    /// descartan siempre mientras la ley esté vigente.
    pub partitioned_pairs: Vec<(u64, u64)>,
    /// Particiones con ventana temporal [from, to) — sanan solas al
    /// expirar `to` (fase 2: escenario infra).
    #[serde(default)]
    pub partition_windows: Vec<PartitionWindow>,
}

impl Default for NetworkLaw {
    fn default() -> Self {
        Self {
            base_latency: 0,
            jitter: 0,
            drop_probability: 0.0,
            partitioned_pairs: Vec::new(),
            partition_windows: Vec::new(),
        }
    }
}

/// Leyes de recursos virtuales del mundo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ResourceLaw {
    /// Unidades virtuales de CPU (informativo en v1 — enforcement futuro).
    pub max_virtual_cpu_units: u32,
    /// Bytes de RAM virtual (informativo en v1).
    pub max_virtual_memory_bytes: u64,
    /// Ancho de banda virtual en bytes/tick: mensajes cuyo `data` lo
    /// excede se descartan con razón explícita.
    pub max_bandwidth_bps: u64,
}

impl Default for ResourceLaw {
    fn default() -> Self {
        Self {
            max_virtual_cpu_units: u32::MAX,
            max_virtual_memory_bytes: u64::MAX,
            max_bandwidth_bps: u64::MAX,
        }
    }
}

/// Paquete completo de leyes de un universo.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct UniverseLaws {
    pub network: NetworkLaw,
    pub resources: ResourceLaw,
    /// Seed del stream aleatorio del universo (mezclada con UniverseId).
    pub seed: Seed,
}

impl UniverseLaws {
    /// Leyes "red perfecta, recursos infinitos" — la rama healthy.
    pub fn healthy(seed: Seed) -> Self {
        Self {
            network: NetworkLaw::default(),
            resources: ResourceLaw::default(),
            seed,
        }
    }
}

/// Decisión de la ley sobre un evento.
#[derive(Debug, Clone, PartialEq)]
pub enum LawDecision {
    /// Se entrega en `deliver_at` (incluye latencia/jitter de la ley).
    DeliverAt { deliver_at: SimTime, event: SimEvent },
    /// Descartado: partición, pérdida probabilística o bandwidth.
    Drop { reason: String },
    /// Demorado por falta de cuota: se reencola en `retry_at`.
    Throttle { retry_at: SimTime, reason: String },
}

/// Punto de extensión: en v1 `UniverseLaws` es la única implementación.
/// Una ley custom futura (ej. modelo de fallos de pm2) implementa este trait.
/// `Send`: el SimulationLoop cruza threads en consumidores async (:8087).
pub trait LawsEngine: Send {
    fn evaluate_event(
        &self,
        now: SimTime,
        event: SimEvent,
        rng: &mut DeterministicRng,
    ) -> LawDecision;
    fn laws(&self) -> &UniverseLaws;
}

impl LawsEngine for UniverseLaws {
    fn evaluate_event(
        &self,
        now: SimTime,
        event: SimEvent,
        rng: &mut DeterministicRng,
    ) -> LawDecision {
        // 1. Partición: pares permanentes o ventanas temporales activas.
        if let (Some(src), Some(dst)) = (event.source, event.target) {
            let lo = src.0.min(dst.0);
            let hi = src.0.max(dst.0);
            let pair_hit = |a: u64, b: u64| a == lo && b == hi;
            let permanent = self
                .network
                .partitioned_pairs
                .iter()
                .any(|(a, b)| pair_hit(*a, *b));
            let windowed = self.network.partition_windows.iter().any(|w| {
                now >= w.from && now < w.to && pair_hit(w.a, w.b)
            });
            if permanent || windowed {
                let reason = if permanent {
                    format!("partición permanente entre entidad {} y {}", src.0, dst.0)
                } else {
                    format!(
                        "partición ventana activa entre entidad {} y {}",
                        src.0, dst.0
                    )
                };
                return LawDecision::Drop { reason };
            }
        }

        // 2. Eventos sin source/target (señales de entorno, comandos root)
        //    solo pasan por drop probabilístico + latencia — la partición
        //    es una propiedad de enlaces entre entidades.

        // 3. Ancho de banda virtual: el payload no entra en un tick.
        let payload_len = match &event.payload {
            crate::types::Payload::Message { data, .. }
            | crate::types::Payload::Command { data, .. } => data.len() as u64,
            crate::types::Payload::EnvironmentSignal { .. } => 0,
        };
        if payload_len > self.resources.max_bandwidth_bps {
            return LawDecision::Drop {
                reason: format!(
                    "payload {}B excede bandwidth virtual {}B",
                    payload_len, self.resources.max_bandwidth_bps
                ),
            };
        }

        // 4. Pérdida probabilística.
        if self.network.drop_probability > 0.0 {
            let roll = rng.next_f64();
            if roll < self.network.drop_probability {
                return LawDecision::Drop {
                    reason: format!(
                        "pérdida probabilística (p={} > roll={:.4})",
                        self.network.drop_probability, roll
                    ),
                };
            }
        }

        // 5. Latencia + jitter → entrega diferida.
        let jitter_offset = if self.network.jitter > 0 {
            (rng.next_f64() * self.network.jitter as f64) as SimTime
        } else {
            0
        };
        let deliver_at = now
            .max(event.at)
            .saturating_add(self.network.base_latency)
            .saturating_add(jitter_offset);

        LawDecision::DeliverAt { deliver_at, event }
    }

    fn laws(&self) -> &UniverseLaws {
        self
    }
}

/// Atajo para particiones simétricas en specs de escenario.
pub fn partition_pair(a: EntityId, b: EntityId) -> (u64, u64) {
    (a.0.min(b.0), a.0.max(b.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{EventId, Payload, UniverseId};

    fn event(src: u64, dst: u64) -> SimEvent {
        SimEvent {
            id: EventId(1),
            at: 0,
            universe: UniverseId(1),
            source: Some(EntityId(src)),
            target: Some(EntityId(dst)),
            payload: Payload::Message {
                topic: "t".into(),
                data: vec![0u8; 4],
            },
        }
    }

    #[test]
    fn partition_always_drops() {
        let mut laws = UniverseLaws::healthy(1);
        laws.network.partitioned_pairs = vec![partition_pair(EntityId(1), EntityId(2))];
        let mut rng = DeterministicRng::new(1);
        match laws.evaluate_event(0, event(1, 2), &mut rng) {
            LawDecision::Drop { .. } => {}
            other => panic!("esperaba Drop, got {:?}", other),
        }
        // El par simétrico también cae.
        match laws.evaluate_event(0, event(2, 1), &mut rng) {
            LawDecision::Drop { .. } => {}
            other => panic!("esperaba Drop simétrico, got {:?}", other),
        }
        // Otro par pasa.
        match laws.evaluate_event(0, event(1, 3), &mut rng) {
            LawDecision::DeliverAt { .. } => {}
            other => panic!("esperaba DeliverAt, got {:?}", other),
        }
    }

    #[test]
    fn drop_probability_deterministic() {
        let mut laws = UniverseLaws::healthy(99);
        laws.network.drop_probability = 1.0; // drop total
        let mut rng = DeterministicRng::new(5);
        match laws.evaluate_event(0, event(1, 2), &mut rng) {
            LawDecision::Drop { .. } => {}
            other => panic!("esperaba Drop, got {:?}", other),
        }
    }

    #[test]
    fn latency_delays_delivery() {
        let mut laws = UniverseLaws::healthy(1);
        laws.network.base_latency = 10;
        laws.network.jitter = 5;
        let mut rng = DeterministicRng::new(3);
        let ev = event(1, 2);
        match laws.evaluate_event(7, ev, &mut rng) {
            LawDecision::DeliverAt { deliver_at, .. } => {
                assert!(deliver_at >= 17 && deliver_at < 17 + 5);
            }
            other => panic!("esperaba DeliverAt, got {:?}", other),
        }
    }

    #[test]
    fn bandwidth_exceeded_drops() {
        let mut laws = UniverseLaws::healthy(1);
        laws.resources.max_bandwidth_bps = 2;
        let mut rng = DeterministicRng::new(1);
        match laws.evaluate_event(0, event(1, 2), &mut rng) {
            LawDecision::Drop { reason } => assert!(reason.contains("bandwidth")),
            other => panic!("esperaba Drop por bandwidth, got {:?}", other),
        }
    }

    #[test]
    fn partition_window_drops_only_inside_window() {
        let mut laws = UniverseLaws::healthy(1);
        laws.network.partition_windows = vec![PartitionWindow {
            from: 10,
            to: 20,
            a: 1,
            b: 2,
        }];
        let mut rng = DeterministicRng::new(1);
        // Dentro de la ventana → drop.
        assert!(matches!(
            laws.evaluate_event(15, event(1, 2), &mut rng),
            LawDecision::Drop { .. }
        ));
        // Fuera (antes y después) → entrega. La ventana sana sola.
        assert!(matches!(
            laws.evaluate_event(9, event(1, 2), &mut rng),
            LawDecision::DeliverAt { .. }
        ));
        assert!(matches!(
            laws.evaluate_event(20, event(1, 2), &mut rng),
            LawDecision::DeliverAt { .. }
        ));
        // Par no declarado en ventana → entrega aunque now esté adentro.
        assert!(matches!(
            laws.evaluate_event(15, event(1, 3), &mut rng),
            LawDecision::DeliverAt { .. }
        ));
    }

    #[test]
    fn healthy_laws_deliver_now() {
        let laws = UniverseLaws::healthy(1);
        let mut rng = DeterministicRng::new(1);
        match laws.evaluate_event(42, event(1, 2), &mut rng) {
            LawDecision::DeliverAt { deliver_at, .. } => assert_eq!(deliver_at, 42),
            other => panic!("esperaba DeliverAt inmediato, got {:?}", other),
        }
    }
}

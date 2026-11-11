//! Shim de compatibilidad: la implementación real de CO2 Tracker migró a
//! `rust-sidecar-core`. Re-exporta todo su API pública para que el código
//! legacy del monolito (`crate::modules::co2_tracker::*`) siga resolviendo.

pub use rust_sidecar_core::modules::co2_tracker::*;

use crate::tick_scheduler::{TickGroup, TickResult, TickTask};
use std::time::Instant;

// El tracker de sidecar-core procesa eventos de forma síncrona en
// `process_real_time_event`; la cola interna es solo historial. Este tick
// existe para satisfacer el scheduler del monolito (grupo EsgMerkle).
impl TickTask for Co2Tracker {
    fn tick(&self, _budget_ms: u16) -> TickResult {
        let start = Instant::now();
        let duration = start.elapsed().as_millis() as u64;
        TickResult::Completed {
            duration_ms: duration,
        }
    }

    fn can_defer(&self) -> bool {
        true
    }

    fn group(&self) -> TickGroup {
        TickGroup::EsgMerkle { budget_ms: 50 }
    }

    fn task_id(&self) -> String {
        "co2_tracker".to_string()
    }
}

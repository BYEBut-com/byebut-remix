//! Learning battery — knowledge flywheel compartido entre sidecars.
//!
//! Ver `battery` para el recorder (append JSONL + dedup + validación
//! anti-simulación) y el medidor (`BatteryStats`).

pub mod battery;

pub use battery::{
    canonical_root, BatteryEntry, BatteryRecorder, BatteryStats, FileBatteryStats,
    RecordOutcome,
};

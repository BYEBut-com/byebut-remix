//! Learning battery — knowledge flywheel compartido entre sidecars.
//!
//! Ver `battery` para el recorder (append JSONL + dedup + validación
//! anti-simulación) y el medidor (`BatteryStats`).

pub mod battery;

pub use battery::{
    canonical_root, export_finetune_set, finetune_progress, finetune_progress_default,
    quality_report, quality_report_default, BatteryEntry, BatteryRecorder, BatteryStats,
    DomainQuality, FileBatteryStats, QualityReport, RecordOutcome,
    FINE_TUNE_CONFIDENCE_THRESHOLD,
};

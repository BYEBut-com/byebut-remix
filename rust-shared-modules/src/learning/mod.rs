//! Learning battery — knowledge flywheel compartido entre sidecars.
//!
//! Ver `battery` para el recorder (append JSONL + dedup + validación
//! anti-simulación) y el medidor (`BatteryStats`).

pub mod battery;
pub mod jsonl_compactor;

pub use battery::{
    canonical_root, export_finetune_set, export_finetune_set_repo, export_sft_set,
    export_sft_set_repo, export_sft_set_repo_opts, finetune_progress, finetune_progress_default,
    finetune_progress_repo, finetune_progress_split_repo, for_each_finetune_record, for_each_sft_record, format_sft_alpaca,
    format_sft_chatml, legitimacy_check, legitimacy_class, legitimacy_report,
    legitimacy_report_default, legitimacy_report_repo, legitimacy_report_repo_default,
    quality_report, quality_report_default, quality_report_repo, quality_report_repo_default,
    record_repo, repo_tag, sanitize_repo, BatteryEntry, BatteryRecorder, BatteryStats,
    DomainQuality, FileBatteryStats, QualityReport, RecordOutcome, DEFAULT_REPO,
    FINE_TUNE_CONFIDENCE_THRESHOLD,
};

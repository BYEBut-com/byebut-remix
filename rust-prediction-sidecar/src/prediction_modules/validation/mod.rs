//! Prediction Validation Module - Validación, tracking, ensemble y backtesting
//! de predicciones para rust-prediction-sidecar.
//!
//! Implementa las 8 mejoras del reporte
//! `reports/PREDICTION_SYSTEM_ANALYSIS_IMPROVEMENTS_2026-11-06.md`:
//! 1. Wilson score interval real
//! 2. Configuración por dominio
//! 3. Detección real de evidencia contradictoria (coeficiente de variación)
//! 4. Persistencia PostgreSQL del tracking
//! 5. Auto-calibración dinámica por calibration_error
//! 6. Drift detection
//! 7. Ensemble validation cross-predictor
//! 8. Backtesting walk-forward

pub mod backtest;
pub mod core;
pub mod ensemble;
pub mod tracking;

pub use backtest::{BacktestResult, Backtester, HistoricalSample};
pub use core::{
    ConfidenceInterval, DataSource, ErrorMargin, Methodology, PredictionDomain,
    PredictionValidator, ValidationConfig, ValidationResult, ValidationStatus,
};
pub use ensemble::{EnsemblePrediction, EnsembleValidationResult, EnsembleValidator};
pub use tracking::{
    dimension_registry, load_dimension_registry, persist_dimension_registry,
    register_prediction_dimensions, CalibrationAdjustment, DriftStatus, PredictionRecord,
    PredictionTrackingSystem, PredictorMetrics,
};

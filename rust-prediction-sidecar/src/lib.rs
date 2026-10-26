//! rust-prediction-sidecar - Servicio de predicciones independiente
//!
//! Puerto: 8087
//! Propósito: Motor de predicciones separado del monolito

pub mod api;
pub mod error;
pub mod prediction_modules;
pub mod services;

pub use error::PredictionError;

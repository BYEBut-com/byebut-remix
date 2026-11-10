//! Services Module - Inter-Service Communication
//!
//! Este módulo provee la infraestructura para que rust-autonomous-sidecar
//! se comunique con otros servicios (rust-sidecar-core, rust-media-sidecar, etc.)

pub mod predictor_service;
pub mod service_bridge;
pub mod prediction_bridge;

pub use predictor_service::{PredictorConfig, PredictorService, PredictionRequest, PredictionResponse};
pub use service_bridge::{ServiceBridge, ServiceBridgeError, ServiceHealth, ServiceRegistry};
pub use prediction_bridge::{
    PredictionClient, PredictionResult, PredictionBridgeMetrics, CircuitBreaker, CircuitState,
    ForecastRequest, init_prediction_client, init_prediction_client_with_url, fetch_predictions_for_domain, fetch_with_retry,
    default_predictions,
};

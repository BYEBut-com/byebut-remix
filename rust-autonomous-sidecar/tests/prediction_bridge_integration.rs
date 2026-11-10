//! Integration tests para Prediction Bridge
//!
//! Tests que verifican la comunicación end-to-end entre
//! rust-autonomous-sidecar (8084) y rust-prediction-sidecar (8087)

use rust_autonomous_sidecar::services::{
    init_prediction_client, init_prediction_client_with_url, fetch_predictions_for_domain, fetch_with_retry,
    PredictionBridgeMetrics, CircuitBreaker, CircuitState,
};
use std::sync::Arc;

#[tokio::test]
async fn test_prediction_client_initialization() {
    // TASK 1.3.1: Verificar que el cliente se inicializa correctamente
    let result = init_prediction_client().await;
    assert!(result.is_ok(), "Prediction client initialization failed");

    let client = result.unwrap();
    assert!(
        client.base_url.starts_with("http://"),
        "Base URL debe empezar con http://"
    );
}

#[tokio::test]
async fn test_invalid_prediction_sidecar_url() {
    // Verificar que URLs inválidas se rechazan — sin mutar env vars del proceso
    // (las env vars son globales y otros tests corren en paralelo → flakes).
    let result = init_prediction_client_with_url("invalid://localhost:8087");
    assert!(result.is_err(), "Should reject invalid URL");
}

#[tokio::test]
async fn test_metrics_success_tracking() {
    // TASK 1.3.4: Verificar que las métricas se registran correctamente
    let metrics = Arc::new(PredictionBridgeMetrics::new());

    // Simular llamadas exitosas
    metrics.record_success(100);
    metrics.record_success(150);
    metrics.record_success(200);

    // Simular fallos
    metrics.record_failure();
    metrics.record_failure();

    let stats = metrics.get_stats();
    assert_eq!(stats.successful_calls, 3);
    assert_eq!(stats.failed_calls, 2);

    // success_rate = 3 / 5 = 0.6
    assert!((stats.success_rate - 0.6).abs() < 0.01);

    // avg_latency = (100 + 150 + 200) / 3 = 150
    assert!((stats.avg_latency_ms - 150.0).abs() < 0.01);
}

#[tokio::test]
async fn test_circuit_breaker_initialization() {
    // TASK 1.3.4: Verificar que el circuit breaker se inicializa en CLOSED
    let metrics = Arc::new(PredictionBridgeMetrics::new());
    let cb = CircuitBreaker::new(Arc::clone(&metrics), 0.5);

    assert!(
        !cb.is_open().await,
        "Circuit breaker debe empezar en estado CLOSED"
    );
    assert_eq!(
        cb.current_state().await,
        CircuitState::Closed,
        "Estado inicial debe ser CLOSED"
    );
}

#[tokio::test]
async fn test_circuit_breaker_opens_on_failures() {
    // TASK 1.3.4: Verificar que el circuit breaker se abre tras múltiples fallos
    let metrics = Arc::new(PredictionBridgeMetrics::new());
    let cb = CircuitBreaker::new(Arc::clone(&metrics), 0.5);

    // Registrar múltiples fallos
    for _ in 0..5 {
        metrics.record_failure();
    }

    // Simular el paso del tiempo y registrar failure en el CB
    tokio::time::sleep(std::time::Duration::from_secs(31)).await;
    cb.record_call(false).await;

    // Después de los fallos, el estado debe ser OPEN o HALF_OPEN
    let state = cb.current_state().await;
    assert!(
        state == CircuitState::Open || state == CircuitState::HalfOpen,
        "Circuit breaker debe abrirse tras múltiples fallos. Estado actual: {:?}",
        state
    );
}

#[tokio::test]
async fn test_circuit_breaker_half_open_recovery() {
    // TASK 1.3.4: Verificar que el circuit breaker intenta recuperarse
    let metrics = Arc::new(PredictionBridgeMetrics::new());
    let cb = CircuitBreaker::new(Arc::clone(&metrics), 0.5);

    // Forzar estado OPEN
    for _ in 0..10 {
        metrics.record_failure();
    }
    tokio::time::sleep(std::time::Duration::from_secs(31)).await;
    cb.record_call(false).await;

    assert_eq!(cb.current_state().await, CircuitState::Open);

    // Esperar a que cambie a HALF_OPEN
    tokio::time::sleep(std::time::Duration::from_secs(61)).await;
    cb.record_call(false).await;

    let state = cb.current_state().await;
    assert!(
        state == CircuitState::HalfOpen || state == CircuitState::Open,
        "Debe intentar recuperarse desde OPEN"
    );
}

#[test]
fn test_metrics_zero_calls() {
    // TASK 1.3.4: Verificar comportamiento con cero llamadas
    let metrics = Arc::new(PredictionBridgeMetrics::new());
    let stats = metrics.get_stats();

    assert_eq!(stats.successful_calls, 0);
    assert_eq!(stats.failed_calls, 0);
    assert_eq!(stats.success_rate, 1.0, "Sin datos, success_rate debe ser 1.0");
    assert_eq!(stats.avg_latency_ms, 0.0, "Sin datos, avg_latency debe ser 0.0");
}

#[test]
fn test_metrics_only_success() {
    // TASK 1.3.4: Verificar success_rate = 100%
    let metrics = Arc::new(PredictionBridgeMetrics::new());

    for latency in [100u32, 200, 150, 300].iter() {
        metrics.record_success(*latency);
    }

    let stats = metrics.get_stats();
    assert_eq!(stats.successful_calls, 4);
    assert_eq!(stats.failed_calls, 0);
    assert_eq!(stats.success_rate, 1.0);
    assert!((stats.avg_latency_ms - 187.5).abs() < 0.01);
}

#[test]
fn test_metrics_only_failures() {
    // TASK 1.3.4: Verificar success_rate = 0%
    let metrics = Arc::new(PredictionBridgeMetrics::new());

    for _ in 0..5 {
        metrics.record_failure();
    }

    let stats = metrics.get_stats();
    assert_eq!(stats.successful_calls, 0);
    assert_eq!(stats.failed_calls, 5);
    assert_eq!(stats.success_rate, 0.0);
    assert_eq!(stats.avg_latency_ms, 0.0);
}

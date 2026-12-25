//! Prediction Bridge — Conexión entre rust-autonomous-sidecar:8084 y rust-prediction-sidecar:8087
//!
//! Propósito:
//! - Enviar requests reales de predicción al sidecar de predicciones
//! - Implementar retry con exponential backoff
//! - Monitorear éxito/fracaso vía circuit breaker
//! - Persistir métricas para observabilidad
//!
//! Config:
//! - RUST_PREDICTION_SIDECAR_URL (default: http://localhost:8087)
//! - PREDICTION_TIMEOUT_SECS (default: 30)
//! - PREDICTION_RETRY_MAX (default: 3)

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ForecastRequest {
    pub domain: String,
    pub lookback_days: u32,
    pub confidence_level: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionResult {
    pub bug_probability: f64,
    pub performance_risk: f64,
    pub confidence: f64,
    pub model_version: String,
    pub timestamp: String,
}

#[derive(Debug, Clone)]
pub struct PredictionClient {
    pub client: reqwest::Client,
    pub base_url: String,
}

// ============================================================================
// CIRCUIT BREAKER & METRICS
// ============================================================================

#[derive(Debug)]
pub struct PredictionBridgeMetrics {
    pub successful_calls: AtomicU32,
    pub failed_calls: AtomicU32,
    pub total_latency_ms: AtomicU32,
}

impl Default for PredictionBridgeMetrics {
    fn default() -> Self {
        Self::new()
    }
}

impl PredictionBridgeMetrics {
    pub fn new() -> Self {
        Self {
            successful_calls: AtomicU32::new(0),
            failed_calls: AtomicU32::new(0),
            total_latency_ms: AtomicU32::new(0),
        }
    }

    pub fn record_success(&self, latency_ms: u32) {
        self.successful_calls.fetch_add(1, Ordering::Relaxed);
        self.total_latency_ms.fetch_add(latency_ms, Ordering::Relaxed);
    }

    pub fn record_failure(&self) {
        self.failed_calls.fetch_add(1, Ordering::Relaxed);
    }

    pub fn success_rate(&self) -> f64 {
        let success = self.successful_calls.load(Ordering::Relaxed) as f64;
        let failed = self.failed_calls.load(Ordering::Relaxed) as f64;
        let total = success + failed;
        if total == 0.0 {
            1.0 // sin datos = asumimos éxito
        } else {
            success / total
        }
    }

    pub fn avg_latency_ms(&self) -> f64 {
        let success = self.successful_calls.load(Ordering::Relaxed) as f64;
        let total_latency = self.total_latency_ms.load(Ordering::Relaxed) as f64;
        if success == 0.0 {
            0.0
        } else {
            total_latency / success
        }
    }

    pub fn get_stats(&self) -> PredictionBridgeStats {
        PredictionBridgeStats {
            successful_calls: self.successful_calls.load(Ordering::Relaxed),
            failed_calls: self.failed_calls.load(Ordering::Relaxed),
            success_rate: self.success_rate(),
            avg_latency_ms: self.avg_latency_ms(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionBridgeStats {
    pub successful_calls: u32,
    pub failed_calls: u32,
    pub success_rate: f64,
    pub avg_latency_ms: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CircuitState {
    Closed,    // predicciones normales
    Open,      // rechazar requests, usar fallback
    HalfOpen,  // intentar reconectar
}

#[derive(Debug)]
pub struct CircuitBreaker {
    metrics: Arc<PredictionBridgeMetrics>,
    failure_threshold: f64,
    state: Arc<Mutex<CircuitState>>,
    last_state_change: Arc<Mutex<Instant>>,
}

impl CircuitBreaker {
    pub fn new(metrics: Arc<PredictionBridgeMetrics>, failure_threshold: f64) -> Self {
        Self {
            metrics,
            failure_threshold,
            state: Arc::new(Mutex::new(CircuitState::Closed)),
            last_state_change: Arc::new(Mutex::new(Instant::now())),
        }
    }

    pub async fn record_call(&self, success: bool) {
        let mut state = self.state.lock().await;
        let mut last_change = self.last_state_change.lock().await;

        let success_rate = self.metrics.success_rate();
        let elapsed = last_change.elapsed();

        match *state {
            CircuitState::Closed => {
                if success_rate < self.failure_threshold && elapsed > Duration::from_secs(30) {
                    *state = CircuitState::Open;
                    *last_change = Instant::now();
                    tracing::warn!(
                        "[CircuitBreaker] Changed to OPEN: success_rate={:.2}%",
                        success_rate * 100.0
                    );
                }
            }
            CircuitState::Open => {
                if elapsed > Duration::from_secs(60) {
                    *state = CircuitState::HalfOpen;
                    *last_change = Instant::now();
                    tracing::info!("[CircuitBreaker] Changed to HALF_OPEN: attempting recovery");
                }
            }
            CircuitState::HalfOpen => {
                if success {
                    *state = CircuitState::Closed;
                    *last_change = Instant::now();
                    tracing::info!("[CircuitBreaker] Changed to CLOSED: recovered");
                } else if elapsed > Duration::from_secs(30) {
                    *state = CircuitState::Open;
                    *last_change = Instant::now();
                    tracing::warn!("[CircuitBreaker] Changed back to OPEN: recovery failed");
                }
            }
        }
    }

    pub async fn is_open(&self) -> bool {
        matches!(*self.state.lock().await, CircuitState::Open)
    }

    pub async fn current_state(&self) -> CircuitState {
        *self.state.lock().await
    }

    pub fn metrics(&self) -> Arc<PredictionBridgeMetrics> {
        Arc::clone(&self.metrics)
    }
}

// ============================================================================
// PREDICTION CLIENT IMPLEMENTATION
// ============================================================================

pub async fn init_prediction_client() -> Result<PredictionClient, String> {
    let base_url = std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| "http://localhost:8087".to_string());
    init_prediction_client_with_url(&base_url)
}

pub fn init_prediction_client_with_url(base_url: &str) -> Result<PredictionClient, String> {
    // Verificar que sea una URL válida
    if !base_url.starts_with("http://") && !base_url.starts_with("https://") {
        return Err(format!(
            "Invalid prediction sidecar URL: {} (must start with http:// or https://)",
            base_url
        ));
    }

    Ok(PredictionClient {
        client: reqwest::Client::new(),
        base_url: base_url.to_string(),
    })
}

pub async fn fetch_predictions_for_domain(
    client: &PredictionClient,
    domain: &str,
) -> Result<PredictionResult, String> {
    // API endpoint for prediction-sidecar is /api/v1/predictions/generate
    // IP #3: Multi-Agent Coordination - Routing prediction-based
    // Format esperado por predictor: {category, description, source}
    let request = serde_json::json!({
        "category": "performance",
        "description": format!("Multi-agent coordination for domain: {}", domain),
        "source": "code_analysis"
    });

    let timeout_secs: u64 = std::env::var("PREDICTION_TIMEOUT_SECS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(30);

    crate::power::ensure_url(&client.base_url).await;
    let start = Instant::now();
    let mut req = client
        .client
        .post(format!("{}/api/v1/predictions/generate", client.base_url))
        .json(&request)
        .timeout(Duration::from_secs(timeout_secs));
    // :8087 exige X-Sidecar-Key en /api/v1/predictions/* cuando
    // SIDECAR_API_KEY está seteada — sin header devuelve 401.
    if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
        req = req.header("X-Sidecar-Key", key);
    }
    // Firma HMAC por request (anti-TOFU): el guard de :8087 la verifica.
    req = rust_shared_modules::sidecar_auth::sign_reqwest(
        req,
        "POST",
        "/api/v1/predictions/generate",
    );
    let response = req
        .send()
        .await
        .map_err(|e| format!("HTTP request failed: {}", e))?;

    let elapsed_ms = start.elapsed().as_millis() as u32;

    if !response.status().is_success() {
        return Err(format!(
            "Prediction service error: {} ({}ms)",
            response.status(),
            elapsed_ms
        ));
    }

    // Parse response as generic JSON first, then map to PredictionResult
    let response_json: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse prediction response: {}", e))?;

    // Map OptimizationPrediction → PredictionResult
    // Predictor devuelve: {id, timestamp, title, description, category, impact_score, risk_score, ...}
    // PredictionResult espera: {bug_probability, performance_risk, confidence, model_version, timestamp}
    //
    // FIX 2026-11-13: impact_score es IMPACTO DE NEGOCIO (0-100), no riesgo
    // de performance — mapearlo acá forzaba PerformanceTestAgent en TODA
    // ejecución (80/100=0.8 > umbral 0.6). El único campo de riesgo real es
    // risk_score; performance_risk lo usa también (semántica conservadora).
    let bug_probability = response_json.get("risk_score")
        .and_then(|v| v.as_f64())
        .map(|score| score / 100.0) // Convertir 0-100 → 0-1
        .unwrap_or(0.5);

    let performance_risk = response_json.get("risk_score")
        .and_then(|v| v.as_f64())
        .map(|score| score / 100.0) // Convertir 0-100 → 0-1
        .unwrap_or(0.5);

    let confidence = response_json.get("confidence_pct")
        .and_then(|v| v.as_f64())
        .map(|score| score / 100.0) // Convertir 0-100 → 0-1
        .unwrap_or(0.5);

    let model_version = response_json.get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();

    let timestamp = response_json.get("timestamp")
        .and_then(|v| v.as_str())
        .unwrap_or(&chrono::Utc::now().to_rfc3339())
        .to_string();

    let result = PredictionResult {
        bug_probability,
        performance_risk,
        confidence,
        model_version,
        timestamp,
    };

    tracing::debug!(
        "[PredictionBridge] Fetched predictions for domain '{}' in {}ms",
        domain,
        elapsed_ms
    );

    Ok(result)
}

pub async fn fetch_with_retry(
    client: &PredictionClient,
    domain: &str,
    max_retries: u32,
    metrics: Option<&Arc<PredictionBridgeMetrics>>,
) -> Result<PredictionResult, String> {
    let mut retries = 0;

    loop {
        let attempt_start = std::time::Instant::now();
        match fetch_predictions_for_domain(client, domain).await {
            Ok(result) => {
                if let Some(m) = metrics {
                    m.record_success(attempt_start.elapsed().as_millis() as u32);
                }
                return Ok(result);
            }
            Err(e) => {
                if retries < max_retries {
                    retries += 1;
                    let backoff_ms = 100 * 2_u64.pow(retries - 1);
                    tracing::debug!(
                        "[PredictionBridge] Retry {}/{} in {}ms for domain '{}': {}",
                        retries,
                        max_retries,
                        backoff_ms,
                        domain,
                        e
                    );
                    tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                } else {
                    if let Some(m) = metrics {
                        m.record_failure();
                    }
                    return Err(e);
                }
            }
        }
    }
}

// ============================================================================
// DEFAULT PREDICTIONS (Fallback)
// ============================================================================

pub fn default_predictions(_domain: &str) -> PredictionResult {
    // Fallback a predicciones conservadoras si el sidecar falla
    PredictionResult {
        bug_probability: 0.15,
        performance_risk: 0.10,
        confidence: 0.60,
        model_version: "fallback_v1".to_string(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_metrics_success_rate() {
        let metrics = Arc::new(PredictionBridgeMetrics::new());
        metrics.record_success(100);
        metrics.record_success(150);
        metrics.record_failure();

        let stats = metrics.get_stats();
        assert_eq!(stats.successful_calls, 2);
        assert_eq!(stats.failed_calls, 1);
        assert!((stats.success_rate - 2.0 / 3.0).abs() < 0.01);
    }

    #[test]
    fn test_metrics_avg_latency() {
        let metrics = Arc::new(PredictionBridgeMetrics::new());
        metrics.record_success(100);
        metrics.record_success(200);

        let stats = metrics.get_stats();
        assert!((stats.avg_latency_ms - 150.0).abs() < 0.01);
    }

    #[tokio::test]
    async fn test_circuit_breaker_state_transitions() {
        let metrics = Arc::new(PredictionBridgeMetrics::new());
        let cb = CircuitBreaker::new(Arc::clone(&metrics), 0.5);

        // Inicialmente cerrado
        assert!(!cb.is_open().await);

        // Simular fallos
        for _ in 0..5 {
            metrics.record_failure();
            cb.record_call(false).await;
        }

        // Después de múltiples fallos, debería abrirse
        // (depende del tiempo transcurrido)
        tokio::time::sleep(Duration::from_secs(31)).await;
        cb.record_call(false).await;

        // El state debería ser abierto o half-open
        let state = cb.current_state().await;
        assert!(state == CircuitState::Open || state == CircuitState::HalfOpen);
    }
}

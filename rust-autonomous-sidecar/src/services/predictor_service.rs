//! Predictor Service - Cliente HTTP para Prediction Sidecar
//!
//! Conecta con rust-prediction-sidecar (puerto 8087) para obtener predicciones
//! en tiempo real durante la ejecución de agentes.

use anyhow::{Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Configuración del predictor
#[derive(Debug, Clone)]
pub struct PredictorConfig {
    pub base_url: String,
    pub timeout_ms: u64,
}

impl Default for PredictorConfig {
    fn default() -> Self {
        Self {
            base_url: std::env::var("RUST_PREDICTION_SIDECAR_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string()),
            // Default 3000ms: el predictor consultivo puede superar 500ms bajo
            // carga (ver "Failed to send prediction request" en logs). Fail-open
            // igual — si no responde a tiempo, la ejecución sigue sin predicción.
            // Override con PREDICTOR_TIMEOUT_MS.
            timeout_ms: std::env::var("PREDICTOR_TIMEOUT_MS")
                .ok()
                .and_then(|v| v.parse::<u64>().ok())
                .unwrap_or(3000),
        }
    }
}

/// Solicitud de predicción
#[derive(Debug, Serialize)]
pub struct PredictionRequest {
    pub code_context: String,
    pub task_type: String,
    pub agent_context: String,
    pub domain: String,
}

/// Respuesta de predicción
#[derive(Debug, Deserialize)]
pub struct PredictionResponse {
    pub prediction_id: String,
    pub confidence: f64,
    pub risk_level: String,
    pub suggested_action: String,
    pub tech_radar_signals: Vec<TechRadarSignal>,
    pub technical_debt_score: Option<f64>,
    pub performance_risk: Option<String>,
    pub security_risk: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TechRadarSignal {
    pub signal: String,
    pub adoption: String,
    pub risk: String,
}

/// Cliente del Predictor Sidecar
pub struct PredictorService {
    client: Client,
    config: PredictorConfig,
}

impl PredictorService {
    pub fn new(config: PredictorConfig) -> Self {
        let client = Client::builder()
            .timeout(Duration::from_millis(config.timeout_ms))
            .build()
            .unwrap_or_else(|e| {
                tracing::warn!("Failed to build custom reqwest Client: {}; using default client", e);
                Client::new()
            });

        Self { client, config }
    }

    pub fn default() -> Self {
        Self::new(PredictorConfig::default())
    }

    /// Verifica si el riesgo es crítico (debe bloquear ejecución)
    pub fn is_critical_risk(&self, prediction: &PredictionResponse) -> bool {
        prediction.risk_level == "critical"
            || prediction.security_risk.as_deref() == Some("critical")
            || prediction.performance_risk.as_deref() == Some("critical")
    }

    /// Genera un mensaje de recomendación basado en la predicción
    pub fn format_recommendation(&self, prediction: &PredictionResponse) -> String {
        let mut parts = vec![];

        parts.push(format!("Confidence: {:.1}%", prediction.confidence * 100.0));
        parts.push(format!("Risk Level: {}", prediction.risk_level));
        parts.push(format!("Suggested Action: {}", prediction.suggested_action));

        if let Some(debt_score) = prediction.technical_debt_score {
            parts.push(format!("Technical Debt Score: {:.2}", debt_score));
        }

        if let Some(perf_risk) = &prediction.performance_risk {
            parts.push(format!("Performance Risk: {}", perf_risk));
        }

        if let Some(sec_risk) = &prediction.security_risk {
            parts.push(format!("Security Risk: {}", sec_risk));
        }

        parts.join(" | ")
    }

    /// Consulta al predictor antes de ejecutar una acción
    ///
    /// # Excellence Level
    /// - Latencia: <500ms
    /// - Si predictor no responde: log warning pero NO bloquea ejecución
    /// - Si predictor indica RISK CRITICAL: bloquea y reporta
    pub async fn predict_before_execution(
        &self,
        request: PredictionRequest,
    ) -> Result<PredictionResponse> {
        // /agent-performance: predicción en memoria (<10ms) con schema
        // {agent_name, task_type}. El viejo /analyze esperaba {code} y
        // devolvía 400 en TODA ejecución — el risk-check nunca funcionó.
        let url = format!(
            "{}/api/v1/predictions/agent-performance",
            self.config.base_url
        );

        let start = std::time::Instant::now();

        let mut req = self
            .client
            .post(&url)
            .json(&serde_json::json!({
                "agent_name": request.agent_context.clone(),
                "task_type": request.task_type.clone(),
            }));
        // :8087 exige X-Sidecar-Key en /api/v1/predictions/* — sin header da 401.
        if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
            req = req.header("X-Sidecar-Key", key);
        }
        let response = req
            .send()
            .await
            .context("Failed to send prediction request")?;

        let elapsed = start.elapsed();

        // Log latencia (excellence metric)
        tracing::debug!(
            "Predictor response time: {}ms (target: <500ms)",
            elapsed.as_millis()
        );

        if elapsed.as_millis() > self.config.timeout_ms as u128 {
            tracing::warn!(
                "Predictor latency exceeded target: {}ms",
                elapsed.as_millis()
            );
        }

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();
            anyhow::bail!("Predictor returned {}: {}", status, error_text);
        }

        let value: serde_json::Value = response
            .json()
            .await
            .context("Failed to parse prediction response")?;

        // Mapear {predicted_performance, confidence, source} → PredictionResponse.
        // risk_level derivado honestamente del score; sin samples el
        // predictor devuelve prior 0.5 / confidence 0.1 (source=prior_uninformed).
        let perf = value["predicted_performance"].as_f64().unwrap_or(0.5);
        let confidence = value["confidence"].as_f64().unwrap_or(0.1);
        let source = value["source"].as_str().unwrap_or("unknown").to_string();
        let (risk_level, suggested_action) = if perf < 0.4 {
            ("high", "Review agent fitness before executing")
        } else if perf < 0.7 {
            ("medium", "Proceed with monitoring")
        } else {
            ("low", "Proceed")
        };
        Ok(PredictionResponse {
            prediction_id: format!(
                "agentperf-{}-{}",
                request.agent_context, request.task_type
            ),
            confidence,
            risk_level: risk_level.to_string(),
            suggested_action: suggested_action.to_string(),
            tech_radar_signals: vec![],
            technical_debt_score: None,
            performance_risk: Some(format!(
                "predicted_performance={:.2} source={}",
                perf, source
            )),
            security_risk: None,
        })
    }

}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_predictor_config_default() {
        let config = PredictorConfig::default();
        assert_eq!(config.base_url, "http://127.0.0.1:8087");
        assert_eq!(config.timeout_ms, 3000);
    }

    #[test]
    fn test_critical_risk_detection() {
        let service = PredictorService::default();

        let critical_pred = PredictionResponse {
            prediction_id: "test-1".to_string(),
            confidence: 0.95,
            risk_level: "critical".to_string(),
            suggested_action: "Do not execute".to_string(),
            tech_radar_signals: vec![],
            technical_debt_score: None,
            performance_risk: None,
            security_risk: None,
        };

        assert!(service.is_critical_risk(&critical_pred));

        let safe_pred = PredictionResponse {
            prediction_id: "test-2".to_string(),
            confidence: 0.85,
            risk_level: "low".to_string(),
            suggested_action: "Proceed".to_string(),
            tech_radar_signals: vec![],
            technical_debt_score: None,
            performance_risk: None,
            security_risk: None,
        };

        assert!(!service.is_critical_risk(&safe_pred));
    }
}

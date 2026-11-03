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
            timeout_ms: 500, // 500ms máximo para predicción (máxima excelencia)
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
        let url = format!("{}/api/v1/predictions/analyze", self.config.base_url);

        let start = std::time::Instant::now();

        let response = self
            .client
            .post(&url)
            .json(&request)
            .send()
            .await
            .context("Failed to send prediction request")?;

        let elapsed = start.elapsed();

        // Log latencia (excellence metric)
        tracing::debug!(
            "Predictor response time: {}ms (target: <500ms)",
            elapsed.as_millis()
        );

        if elapsed.as_millis() > 500 {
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

        let prediction: PredictionResponse = response
            .json()
            .await
            .context("Failed to parse prediction response")?;

        Ok(prediction)
    }

}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_predictor_config_default() {
        let config = PredictorConfig::default();
        assert_eq!(config.base_url, "http://127.0.0.1:8087");
        assert_eq!(config.timeout_ms, 500);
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

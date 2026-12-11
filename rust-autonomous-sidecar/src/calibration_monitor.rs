//! Calibration Monitor — loop de evolución del sistema de predicciones.
//!
//! Tarea periódica que cierra el ciclo:
//!   predicción emitida → tracking → feedback real → métricas
//!   → ESTE MONITOR detecta descalibración/drift → alimenta el dataset
//!     canónico (self_training) → los agentes RAG aprenden del estado real.
//!
//! Umbrales (mismos que PredictionTrackingSystem):
//! - |calibration_error| > 0.15 → descalibrado (positivo = overconfident, negativo = underconfident)
//! - mape > 10.0               → error porcentual sobre el umbral de recalibración
//! - drift != "none"           → degradación reciente vs baseline
//!
//! Config:
//! - `RUST_PREDICTION_SIDECAR_URL` (default http://127.0.0.1:8087)
//! - `CALIBRATION_MONITOR_SECS` (default 300, mínimo 30)
//! - `CALIBRATION_MONITOR=0` desactiva el monitor.

use serde::Deserialize;
use std::time::Duration;

const DEFAULT_SIDECAR_URL: &str = "http://127.0.0.1:8087";

#[derive(Debug, Deserialize)]
struct MetricsResponse {
    metrics: std::collections::HashMap<String, PredictorMetric>,
}

#[derive(Debug, Deserialize)]
struct PredictorMetric {
    #[allow(dead_code)]
    predictor_name: String,
    #[allow(dead_code)]
    total_predictions: u64,
    #[allow(dead_code)]
    total_actualized: u64,
    #[allow(dead_code)]
    mae: f64,
    #[allow(dead_code)]
    rmse: f64,
    mape: f64,
    calibration_error: f64,
}

#[derive(Debug, Deserialize)]
struct DriftResponse {
    drift: String,
}

/// Resultado de una pasada del monitor (para logging/tests).
#[derive(Debug)]
pub struct MonitorReport {
    pub checked: usize,
    pub flagged: Vec<String>,
    pub ingested: usize,
}

/// Una pasada: fetch metrics + drift, detectar predictors descalibrados,
/// ingestar ejemplos SFT deduplicados al dataset canónico.
pub async fn run_once(client: &reqwest::Client, base_url: &str) -> MonitorReport {
    // Loop de fondo, no demanda de usuario: si :8087 está dormido por el
    // Power Governor la pasada se saltea entera — un probe no despierta
    // (misma regla que smoke skipped_asleep). Cuando haya uso real de
    // :8087 el monitor vuelve a correr solo.
    if crate::power::is_asleep("rust-prediction-sidecar") {
        return MonitorReport {
            checked: 0,
            flagged: Vec::new(),
            ingested: 0,
        };
    }
    crate::power::ensure_url(base_url).await;
    let mut report = MonitorReport {
        checked: 0,
        flagged: Vec::new(),
        ingested: 0,
    };

    // :8087 exige X-Sidecar-Key en rutas /api/v1/* protegidas — sin header da 401.
    let api_key = std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty());
    let authed = |req: reqwest::RequestBuilder| -> reqwest::RequestBuilder {
        match &api_key {
            Some(k) => req.header("X-Sidecar-Key", k),
            None => req,
        }
    };
    let metrics: MetricsResponse = match authed(
        client
            .get(format!("{}/api/v1/validation/metrics", base_url))
            .timeout(Duration::from_secs(5)),
    )
    .send()
    .await
    {
        Ok(r) if r.status().is_success() => match r.json().await {
            Ok(m) => m,
            Err(e) => {
                tracing::warn!("[CalibrationMonitor] metrics parse failed: {}", e);
                return report;
            }
        },
        Ok(r) => {
            tracing::warn!("[CalibrationMonitor] metrics HTTP {}", r.status());
            return report;
        }
        Err(e) => {
            tracing::warn!("[CalibrationMonitor] prediction sidecar unreachable: {}", e);
            return report;
        }
    };

    report.checked = metrics.metrics.len();
    if report.checked == 0 {
        return report;
    }

    let mut seen = crate::subagents::self_training::existing_queries();

    for (name, m) in &metrics.metrics {
        // Drift por predictor (endpoint dedicado; best-effort).
        let drift_status = fetch_drift(client, base_url, name).await;

        let overconfident = m.calibration_error > 0.15;
        let underconfident = m.calibration_error < -0.15;
        let miscalibrated = overconfident || underconfident;
        let high_error = m.mape > 10.0;
        let drifting = drift_status.as_deref() != Some("none") && drift_status.is_some();

        if !(miscalibrated || high_error || drifting) {
            continue;
        }

        report.flagged.push(name.clone());

        // Query determinística por estado → dedup natural vía existing_queries.
        // Solo se ingesta UN ejemplo por predictor por combinación de flags;
        // si el estado cambia (ej. de overconfident a drift severe) la query
        // cambia y se ingesta una nueva — eso es evolución, no ruido.
        let flags = format!(
            "cal_err={:.3}|mape={:.1}|drift={}",
            m.calibration_error,
            m.mape,
            drift_status.as_deref().unwrap_or("unknown")
        );
        let query = format!(
            "Estado de calibración del predictor {} ({}): métricas reales del validation layer — qué acción correctiva corresponde?",
            name, flags
        );
        if seen.contains(&query) {
            continue;
        }

        // Output = estado verificado (nunca simulado). La acción correctiva
        // la deriva el agente RAG del contexto; acá persistimos hechos.
        let output = serde_json::json!({
            "predictor": name,
            "total_predictions": m.total_predictions,
            "total_actualized": m.total_actualized,
            "mae": m.mae,
            "rmse": m.rmse,
            "mape": m.mape,
            "calibration_error": m.calibration_error,
            "drift": drift_status,
            "flags": {
                "overconfident": overconfident,
                "underconfident": underconfident,
                "high_error": high_error,
                "drifting": drifting,
            },
            "recommended_action": if overconfident {
                "reduce_confidence"
            } else if underconfident {
                "increase_confidence"
            } else if drifting {
                "retrain_or_recalibrate"
            } else {
                "monitor"
            },
            "verified": true,
        });

        let req = crate::subagents::self_training::NewExampleRequest {
            query: query.clone(),
            output,
            domain: Some("repo:predictor_calibration".to_string()),
            source_agent: Some("CalibrationMonitor".to_string()),
            repo: None,
        };
        match crate::subagents::self_training::append_example(&req) {
            Ok((task_id, total)) => {
                report.ingested += 1;
                seen.insert(query);
                tracing::info!(
                    "[CalibrationMonitor] Ingested calibration example {} for {} (dataset now {} examples)",
                    task_id, name, total
                );
            }
            Err(e) => {
                tracing::warn!("[CalibrationMonitor] append_example failed for {}: {}", name, e);
            }
        }
    }

    report
}

async fn fetch_drift(client: &reqwest::Client, base_url: &str, name: &str) -> Option<String> {
    let mut req = client.get(format!(
        "{}/api/v1/validation/drift/{}",
        base_url,
        urlencoding(name)
    ));
    if let Some(key) = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.trim().is_empty()) {
        req = req.header("X-Sidecar-Key", key);
    }
    let resp = req
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let body: DriftResponse = resp.json().await.ok()?;
    Some(body.drift)
}

/// Percent-encode mínimo para path segments (nombres de predictor son
/// usualmente `[a-z0-9_:.-]` pero no garantizado).
fn urlencoding(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':' | '~') {
                c.to_string()
            } else {
                format!("%{:02X}", c as u32)
            }
        })
        .collect()
}

/// Spawnea el loop periódico. Llamar una vez desde main.
pub fn spawn() {
    if std::env::var("CALIBRATION_MONITOR")
        .map(|v| v == "0")
        .unwrap_or(false)
    {
        tracing::info!("[CalibrationMonitor] Disabled via CALIBRATION_MONITOR=0");
        return;
    }

    let secs = std::env::var("CALIBRATION_MONITOR_SECS")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(300)
        .max(30);
    let base_url = std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .unwrap_or_else(|_| DEFAULT_SIDECAR_URL.to_string());
    let log_url = base_url.clone();

    tokio::spawn(async move {
        let client = reqwest::Client::new();
        let mut interval = tokio::time::interval(Duration::from_secs(secs));
        // Primer tick inmediato de interval salta a los `secs` —.tick().await` una vez
        // al inicio para correr el primer check sin esperar el intervalo completo? No:
        // interval.tick() primero devuelve inmediatamente. Lo queremos así: check al
        // arranque para estado inicial.
        loop {
            interval.tick().await;
            let report = run_once(&client, &base_url).await;
            if report.checked > 0 {
                tracing::info!(
                    "[CalibrationMonitor] checked={} flagged={} ingested={}",
                    report.checked,
                    report.flagged.len(),
                    report.ingested
                );
            }
        }
    });

    tracing::info!(
        "[CalibrationMonitor] Started: every {}s against {}",
        secs, log_url
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urlencoding_preserves_safe_chars() {
        assert_eq!(urlencoding("prediction_engine:impact"), "prediction_engine:impact");
        assert_eq!(urlencoding("a b/c"), "a%20b%2Fc");
    }
}

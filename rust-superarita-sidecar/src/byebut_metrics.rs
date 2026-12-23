//! Métricas reales del stack ByeBut para SuperARITA.
//!
//! - Sweep de `/health` sobre los sidecars Rust → latencias p50/sweep/skew.
//! - Oráculo de calibración (:8087 `/api/v1/predictions/calibration`) →
//!   Brier, ECE computado desde `calibration_curve`, muestras y drift, si están completos.
//! Fail-open: si un sidecar no responde, se cuenta como fallido en el sweep;
//! si :8087 no responde o devuelve datos incompletos, las métricas del Oráculo quedan ausentes.

use crate::physics::OracleMetrics;
use awc::Client;
use serde::Deserialize;
use std::time::{Duration, Instant};

/// Sidecars del stack (misma lista que dev.mjs, sin self :8096).
/// `/live` = liveness rápido; `/health` es readiness profundo (~1.5s, deps).
const SIDECARS: &[(u16, &str)] = &[
    (8080, "rust-sidecar"),
    (8083, "rust-media-sidecar"),
    (8084, "rust-autonomous-sidecar"),
    (8085, "rust-ws-server"),
    (8087, "rust-prediction-sidecar"),
    (8090, "rust-game-dev-sidecar"),
    (8091, "rust-sidecar-core"),
    (8092, "rust-llm-sidecar"),
    (8094, "rust-tech-lead-sidecar"),
    (4040, "rust-dev-core-gateway"),
];

const SWEEP_TIMEOUT_MS: u64 = 700;

#[derive(Debug, Clone, Default)]
pub struct StackSnapshot {
    pub p50_ms: Option<f32>,
    pub sweep_ms: f32,
    pub passed: usize,
    pub total: usize,
    pub skew_ms: Option<f32>,
    pub down_sidecars: Vec<String>,
    pub oracle: Option<OracleMetrics>,
}

#[derive(Deserialize)]
struct CalibrationCurvePoint {
    mean_predicted: f64,
    mean_observed: f64,
    count: u64,
}

#[derive(Deserialize)]
struct CalibrationResponse {
    brier_score: Option<f64>,
    samples: Option<u64>,
    calibration_curve: Option<Vec<CalibrationCurvePoint>>,
    drift: Option<CalibrationDrift>,
}

#[derive(Deserialize)]
struct CalibrationDrift {
    is_drifting: Option<bool>,
}

/// ECE (Expected Calibration Error) ponderado por count sobre la curva.
fn ece_from_curve(curve: &[CalibrationCurvePoint]) -> Option<f32> {
    if curve.iter().any(|p| {
        !p.mean_predicted.is_finite()
            || !p.mean_observed.is_finite()
            || !(0.0..=1.0).contains(&p.mean_predicted)
            || !(0.0..=1.0).contains(&p.mean_observed)
    }) {
        return None;
    }

    let total = curve
        .iter()
        .try_fold(0_u64, |sum, point| sum.checked_add(point.count))?;
    if total == 0 {
        return None;
    }
    let ece: f64 = curve
        .iter()
        .map(|p| ((p.mean_predicted - p.mean_observed).abs()) * (p.count as f64 / total as f64))
        .sum();
    Some(((ece * 10000.0).round() / 10000.0) as f32)
}

fn oracle_metrics_from_response(body: CalibrationResponse) -> Option<OracleMetrics> {
    let brier_score = body.brier_score?;
    if !brier_score.is_finite() || !(0.0..=1.0).contains(&brier_score) {
        return None;
    }

    let curve = body.calibration_curve?;
    let ece = ece_from_curve(&curve)?;
    if !ece.is_finite() || !(0.0..=1.0).contains(&ece) {
        return None;
    }

    let samples = body.samples.filter(|samples| *samples > 0)?;
    let is_drifting = body.drift?.is_drifting?;

    Some(OracleMetrics {
        brier_score: Some(brier_score as f32),
        ece: Some(ece),
        samples: Some(samples),
        drift_status: Some(if is_drifting { "DRIFT" } else { "STABLE" }.to_string()),
    })
}

fn latency_summary(latencies: &[f32]) -> (Option<f32>, Option<f32>) {
    let p50_index = latencies.len().saturating_sub(1) / 2;
    let p50_ms = latencies.get(p50_index).copied();
    let skew_ms = p50_ms.map(|median| {
        latencies.last().copied().unwrap_or(median).max(median)
            - latencies.first().copied().unwrap_or(median).min(median)
    });
    (p50_ms, skew_ms)
}

async fn fetch_oracle(client: &Client) -> Option<OracleMetrics> {
    let api_key = std::env::var("SIDECAR_API_KEY").ok().filter(|k| !k.is_empty())?;
    let url = "http://127.0.0.1:8087/api/v1/predictions/calibration";
    let mut req = client.get(url);
    req = req.insert_header(("x-sidecar-key", api_key));
    let mut resp = req.send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let body: CalibrationResponse = resp.json().await.ok()?;
    oracle_metrics_from_response(body)
}

/// Barre `/health` de todos los sidecars y consulta el Oráculo en paralelo
/// lógico (secuencial pero con timeouts cortos — ~20ms típico).
pub async fn collect() -> StackSnapshot {
    let client = Client::builder()
        .timeout(Duration::from_millis(SWEEP_TIMEOUT_MS))
        .finish();

    let started = Instant::now();
    let mut latencies: Vec<f32> = Vec::with_capacity(SIDECARS.len());
    let mut down_sidecars = Vec::new();
    let mut passed = 0usize;

    for &(port, name) in SIDECARS {
        let url = format!("http://127.0.0.1:{port}/live");
        let t = Instant::now();
        match client.get(&url).send().await {
            Ok(mut resp) if resp.status().is_success() => {
                // Drenar el body para liberar la conexión.
                let _ = resp.body().await;
                latencies.push(t.elapsed().as_secs_f32() * 1000.0);
                passed += 1;
            }
            // Fallback a /health por si algún sidecar no expone /live.
            _ => match client
                .get(format!("http://127.0.0.1:{port}/health"))
                .send()
                .await
            {
                Ok(mut resp) if resp.status().is_success() => {
                    let _ = resp.body().await;
                    latencies.push(t.elapsed().as_secs_f32() * 1000.0);
                    passed += 1;
                }
                _ => down_sidecars.push(format!("{name}:{port}")),
            },
        }
    }
    let sweep_ms = started.elapsed().as_secs_f32() * 1000.0;

    latencies.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let (p50_ms, skew_ms) = latency_summary(&latencies);

    let oracle = fetch_oracle(&client).await;

    StackSnapshot {
        p50_ms: p50_ms.map(|ms| (ms * 100.0).round() / 100.0),
        sweep_ms: (sweep_ms * 100.0).round() / 100.0,
        passed,
        total: SIDECARS.len(),
        skew_ms: skew_ms.map(|ms| (ms * 100.0).round() / 100.0),
        down_sidecars,
        oracle,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn complete_response() -> CalibrationResponse {
        CalibrationResponse {
            brier_score: Some(0.12),
            samples: Some(20),
            calibration_curve: Some(vec![CalibrationCurvePoint {
                mean_predicted: 0.6,
                mean_observed: 0.5,
                count: 20,
            }]),
            drift: Some(CalibrationDrift {
                is_drifting: Some(false),
            }),
        }
    }

    #[test]
    fn complete_calibration_response_preserves_measured_values() {
        let metrics = oracle_metrics_from_response(complete_response()).unwrap();

        assert_eq!(metrics.brier_score, Some(0.12));
        assert_eq!(metrics.ece, Some(0.1));
        assert_eq!(metrics.samples, Some(20));
        assert_eq!(metrics.drift_status.as_deref(), Some("STABLE"));
    }

    #[test]
    fn incomplete_calibration_response_is_unavailable_not_zero_filled() {
        let mut response = complete_response();
        response.brier_score = None;

        assert!(oracle_metrics_from_response(response).is_none());
    }

    #[test]
    fn no_successful_sidecar_samples_have_no_latency_percentile() {
        assert_eq!(latency_summary(&[]), (None, None));
    }

    #[test]
    fn latency_summary_reports_p50_and_spread() {
        assert_eq!(latency_summary(&[1.0, 3.0, 7.0]), (Some(3.0), Some(6.0)));
    }

    #[test]
    fn latency_summary_uses_nearest_rank_p50_for_even_sample_counts() {
        assert_eq!(
            latency_summary(&[1.0, 3.0, 7.0, 10.0]),
            (Some(3.0), Some(9.0))
        );
    }
}

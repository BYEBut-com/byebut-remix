//! Métricas reales del stack ByeBut para SuperARITA.
//!
//! - Sweep de `/health` sobre los sidecars Rust → latencias p50/sweep/skew.
//! - Oráculo de calibración (:8087 `/api/v1/predictions/calibration`) →
//!   Brier real, ECE computado desde `calibration_curve`, samples y drift.
//! Fail-open: si un sidecar no responde, se cuenta como fallido en el sweep;
//! si :8087 no responde, el Oráculo queda `None` y se usa el estimado.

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
    pub p50_ms: f32,
    pub sweep_ms: f32,
    pub passed: usize,
    pub total: usize,
    pub skew_ms: f32,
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
    let total: u64 = curve.iter().map(|p| p.count).sum();
    if total == 0 {
        return None;
    }
    let ece: f64 = curve
        .iter()
        .map(|p| ((p.mean_predicted - p.mean_observed).abs()) * (p.count as f64 / total as f64))
        .sum();
    Some(((ece * 10000.0).round() / 10000.0) as f32)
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
    let curve = body.calibration_curve.unwrap_or_default();
    Some(OracleMetrics {
        brier_score: body.brier_score.unwrap_or(0.0) as f32,
        ece: ece_from_curve(&curve).unwrap_or(0.0),
        samples: body.samples.unwrap_or(0),
        drift_status: if body
            .drift
            .and_then(|d| d.is_drifting)
            .unwrap_or(false)
        {
            "DRIFT".to_string()
        } else {
            "STABLE".to_string()
        },
    })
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
    let p50_ms = if latencies.is_empty() {
        sweep_ms
    } else {
        latencies[latencies.len() / 2]
    };
    let skew_ms = latencies
        .last()
        .copied()
        .unwrap_or(p50_ms)
        .max(p50_ms)
        - latencies.first().copied().unwrap_or(p50_ms).min(p50_ms);

    let oracle = fetch_oracle(&client).await;

    StackSnapshot {
        p50_ms: (p50_ms * 100.0).round() / 100.0,
        sweep_ms: (sweep_ms * 100.0).round() / 100.0,
        passed,
        total: SIDECARS.len(),
        skew_ms: (skew_ms * 100.0).round() / 100.0,
        down_sidecars,
        oracle,
    }
}

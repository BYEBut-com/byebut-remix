//! FactCheck Gate — verificación pre-publicación para conectores de marketing.
//!
//! Antes de publicar, el texto pasa por `POST /api/v1/factcheck` del
//! rust-prediction-sidecar (:8087). Si algún claim sale `contradicted`,
//! la publicación se bloquea. Best-effort: si el sidecar no responde,
//! se publica igual (fail-open) y queda logueado — el gate nunca debe
//! tirar abajo el pipeline de marketing por una caída del verificador.
//!
//! Config por env:
//! - `BYEBUT_FACTCHECK_URL` — default `http://127.0.0.1:8087/api/v1/factcheck`
//! - `BYEBUT_FACTCHECK_GATE` — `off` desactiva el gate
//! - `SIDECAR_API_KEY` — si está seteada, se manda como `x-sidecar-key`

use serde::Deserialize;
use tracing::{info, warn};

#[derive(Debug, Deserialize)]
struct FactCheckResponse {
    #[serde(default)]
    claims: Vec<ClaimVerdictJson>,
}

#[derive(Debug, Deserialize)]
struct ClaimVerdictJson {
    #[serde(default)]
    verdict: String,
    #[serde(default)]
    claim: String,
}

/// Resultado del gate: `Blocked` si hay claims contradichos.
pub enum GateResult {
    Passed,
    Blocked(String),
    Skipped(String),
}

fn factcheck_url() -> String {
    std::env::var("BYEBUT_FACTCHECK_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8087/api/v1/factcheck".to_string())
}

fn gate_enabled() -> bool {
    std::env::var("BYEBUT_FACTCHECK_GATE")
        .map(|v| !v.eq_ignore_ascii_case("off"))
        .unwrap_or(true)
}

/// Corre el fact-check sobre el texto a publicar. Devuelve:
/// - `Blocked(reason)` si algún claim fue contradicho por evidencia oficial.
/// - `Passed` si no hay contradicciones (incluye insufficient_evidence —
///   la ausencia de evidencia no es motivo de bloqueo, solo de revisión).
/// - `Skipped(reason)` si el gate está off o el sidecar no responde.
pub async fn pre_publish_check(text: &str) -> GateResult {
    if !gate_enabled() {
        return GateResult::Skipped("gate disabled".to_string());
    }
    if text.trim().is_empty() {
        return GateResult::Skipped("empty text".to_string());
    }

    let mut req = reqwest::Client::new()
        .post(factcheck_url())
        .timeout(std::time::Duration::from_secs(90))
        .json(&serde_json::json!({ "text": text, "max_claims": 5 }));

    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }

    // La URL es configurable por env (BYEBUT_FACTCHECK_URL): extraer el
    // path en runtime para firmar lo que ve el guard del sidecar.
    let sign_path = reqwest::Url::parse(&factcheck_url())
        .map(|u| u.path().to_string())
        .unwrap_or_else(|_| "/api/v1/factcheck".to_string());
    let req = crate::sidecar_auth::sign_reqwest(req, "POST", &sign_path);

    let resp = match req.send().await {
        Ok(r) if r.status().is_success() => r,
        Ok(r) => {
            return GateResult::Skipped(format!("factcheck HTTP {}", r.status()));
        }
        Err(e) => {
            warn!(target: "factcheck_gate", error = %e, "factcheck sidecar unreachable — publish proceeds (fail-open)");
            return GateResult::Skipped(format!("factcheck unreachable: {}", e));
        }
    };

    let report: FactCheckResponse = match resp.json().await {
        Ok(r) => r,
        Err(e) => {
            return GateResult::Skipped(format!("factcheck parse error: {}", e));
        }
    };

    let contradicted: Vec<String> = report
        .claims
        .iter()
        .filter(|c| c.verdict == "contradicted")
        .map(|c| c.claim.clone())
        .collect();

    if contradicted.is_empty() {
        info!(
            target: "factcheck_gate",
            claims = report.claims.len(),
            "factcheck passed — no contradicted claims"
        );
        GateResult::Passed
    } else {
        GateResult::Blocked(format!(
            "{} claim(s) contradicted by evidence: {}",
            contradicted.len(),
            contradicted.join(" | ")
        ))
    }
}

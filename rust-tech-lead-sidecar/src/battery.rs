//! Battery — registra mejoras de TECH_LEAD en la battery canónica vía
//! POST :8087/api/v1/battery/record (mismo endpoint que usan los demás
//! productores del knowledge flywheel).

use serde_json::json;
use std::path::Path;

/// Un resultado de ciclo de mejora para la battery.
pub struct BatteryRecord {
    pub agent: String,
    pub diagnosis: String,
    pub risk: String,
    pub outcome: String, // "applied" | "dry_run" | "verify_failed" | "rolled_back" | "skipped"
    pub files_touched: Vec<String>,
    pub diff_summary: String,
    pub confidence: f64,
    pub metadata: serde_json::Value,
}

/// POST al endpoint de ingesta. No bloquea el ciclo si falla.
pub async fn record(http: &reqwest::Client, battery_url: &str, _root: &Path, rec: &BatteryRecord) {
    let body = json!({
        "file": "techlead_learnings.jsonl",
        "domain": "techlead:improvement",
        "query": format!("mejora agente {}: {}", rec.agent, rec.diagnosis),
        "output": format!(
            "TECH_LEAD[{}] agente={} risk={} outcome={} archivos={} diff={}",
            rec.outcome, rec.agent, rec.risk, rec.outcome,
            rec.files_touched.join(","), rec.diff_summary
        ),
        "confidence": rec.confidence,
        "source": "tech-lead-sidecar",
        "dedup_key": format!("techlead:{}:{}", rec.agent, chrono::Utc::now().timestamp()),
        "repo": "byebut-remix",
        "metadata": {
            "provenance": {
                "origin": "rust-tech-lead-sidecar",
                "hops": [{"step": "techlead_cycle", "at": chrono::Utc::now().to_rfc3339()}],
            },
            "agent": rec.agent,
            "diagnosis": rec.diagnosis,
            "risk": rec.risk,
            "outcome": rec.outcome,
            "files": rec.files_touched,
            "diff_summary": rec.diff_summary,
            "extra": rec.metadata,
        },
    });

    let url = format!("{}/api/v1/battery/record", battery_url.trim_end_matches('/'));
    match http.post(&url).json(&body).send().await {
        Ok(r) if r.status().is_success() => {
            tracing::info!("[TECHLEAD] battery record OK para {}", rec.agent);
        }
        Ok(r) => {
            tracing::warn!("[TECHLEAD] battery record status {} para {}", r.status(), rec.agent);
        }
        Err(e) => {
            tracing::warn!("[TECHLEAD] battery record falló: {e}");
        }
    }
}

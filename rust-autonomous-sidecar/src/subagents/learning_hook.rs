//! Learning hook — reporta cada ejecución del SubagentOrchestrator al
//! loop de aprendizaje del rust-sidecar (:8080).
//!
//! `POST {RUST_SIDECAR_URL}/api/v1/learning/metrics` → el endpoint
//! `receive_learning_metrics` convierte el reporte en `AgentLearningEvent`
//! y lo envía al CohesionBridge global (MultiAgentCapture +
//! CrossAgentLearning + KnowledgeGraph). Esto cierra el loop:
//! swarm ejecuta → :8080 captura → aprende → (futuro) retroalimenta.
//!
//! A diferencia del battery hook (solo éxitos → dataset SFT), acá se
//! reportan TAMBIÉN las fallas — el learning loop necesita el outcome
//! real completo, no solo lo que funcionó.
//!
//! Fire-and-forget: nunca bloquea ni rompe la ejecución del agente.
//!
//! Config:
//! - `BYEBUT_LEARNING_AGENT_HOOK` — "off"/"0"/"false" desactiva (default: on).
//! - `RUST_SIDECAR_URL` o `BYEBUT_SIDECAR_URL` — base de rust-sidecar
//!   (default http://127.0.0.1:8080).

use super::{SubagentResult, Task};
use serde_json::json;

const DEFAULT_SIDECAR_URL: &str = "http://127.0.0.1:8080";

fn hook_enabled() -> bool {
    std::env::var("BYEBUT_LEARNING_AGENT_HOOK")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn sidecar_url() -> String {
    std::env::var("RUST_SIDECAR_URL")
        .or_else(|_| std::env::var("BYEBUT_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_SIDECAR_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Confidence honesta del outcome: éxito ≠ certeza. Un agente que
/// "tuvo éxito" reporta 0.7; fallo 0.4; si el resultado trae evidencia
/// simulada baja a 0.2 (Mock Transparency — lo simulado no enseña).
fn outcome_confidence(result: &SubagentResult) -> f64 {
    if result
        .result
        .get("simulated")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        return 0.2;
    }
    if result.success {
        0.7
    } else {
        0.4
    }
}

/// Insight corto si el resultado trae uno explícito.
fn extract_insight(result: &SubagentResult) -> Option<String> {
    for key in ["insight", "summary", "conclusion", "recommendation"] {
        if let Some(s) = result.result.get(key).and_then(|v| v.as_str()) {
            let s = s.trim();
            if !s.is_empty() {
                return Some(s.chars().take(400).collect());
            }
        }
    }
    None
}

/// Reporta la ejecución al learning loop de :8080. Llamar desde el punto
/// de convergencia del orchestrator (junto a battery_hook::maybe_record).
pub(crate) fn maybe_report(task: &Task, agent_name: &str, result: &SubagentResult) {
    if !hook_enabled() {
        return;
    }
    // Resultados null no aportan señal — skip.
    if result.result.is_null() {
        return;
    }

    let payload = json!({
        "latency": result.execution_time_ms as f64,
        "confidence": outcome_confidence(result),
        "domain": "performance",
        "modality": "subagent_execution",
        "success": result.success,
        "agent_name": agent_name,
        "agent_domain": "swarm",
        "task_type": task.task_type,
        "repo": crate::repo_scope::resolved_repo(task),
        "insight": extract_insight(result),
        "tags": ["subagent", "orchestrator", agent_name],
    });

    let url = format!("{}/api/v1/learning/metrics", sidecar_url());
    let agent = agent_name.to_string();
    // :8080 exige X-Sidecar-Key en rutas protegidas — sin header da 401
    // silencioso (mismo patrón que PredictionBridge::api_key).
    let api_key = std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.trim().is_empty());

    tokio::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(3))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                tracing::debug!("learning hook: client build failed: {}", e);
                return;
            }
        };
        let mut req = client.post(&url).json(&payload);
        if let Some(key) = api_key {
            req = req.header("X-Sidecar-Key", key);
        }
        match req.send().await {
            Ok(resp) if resp.status().is_success() => {
                tracing::debug!("learning hook: reported {} execution to :8080", agent);
            }
            Ok(resp) => {
                tracing::debug!("learning hook: HTTP {} from :8080", resp.status());
            }
            Err(e) => {
                tracing::debug!("learning hook: report failed (non-blocking): {}", e);
            }
        }
    });
}

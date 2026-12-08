//! Battery hook — enchufe de los subagentes al knowledge flywheel.
//!
//! Cada ejecución exitosa del `SubagentOrchestrator` se destila como ejemplo
//! SFT al dataset canónico vía `POST :8087/api/v1/battery/record`
//! (prediction-sidecar). Fire-and-forget: nunca bloquea ni rompe la
//! ejecución del agente — solo loguea a debug si falla.
//!
//! Reglas heredadas del battery recorder:
//! - Solo `success == true` (el dataset aprende de trabajo que funcionó).
//! - Salta outputs con `"simulated":true` / `[SIMULATED]` (Mock Transparency).
//! - `dedup_key = task_id`: reintentos del mismo task no duplican.
//! - `domain = "agent:<AgentName>"`: stats por agente en BatteryStats.
//!
//! Config:
//! - `BYEBUT_BATTERY_AGENT_HOOK` — "off"/"0"/"false" desactiva (default: on).
//! - `BYEBUT_BATTERY_URL` o `RUST_PREDICTION_SIDECAR_URL` — base del
//!   prediction-sidecar (default http://127.0.0.1:8087).

use super::{SubagentResult, Task};
use serde_json::json;

const DEFAULT_BATTERY_URL: &str = "http://127.0.0.1:8087";
/// Cap del output serializado — outputs gigantes (p.ej. research/query con
/// todas las fuentes) se truncan a preview para no inflar el JSONL.
const MAX_OUTPUT_CHARS: usize = 8_000;

fn hook_enabled() -> bool {
    std::env::var("BYEBUT_BATTERY_AGENT_HOOK")
        .map(|v| !matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(true)
}

fn battery_url() -> String {
    std::env::var("BYEBUT_BATTERY_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| DEFAULT_BATTERY_URL.to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Extrae una query significativa para retrieval: prefiere la instrucción
/// real del task (prompt/query/description/message) sobre el task_type
/// genérico. Sin instrucción, cae a `task_type + task_id` (único por diseño
/// — el dedup por query no debe colapsar tasks distintas del mismo tipo).
fn build_query(task: &Task) -> String {
    const QUERY_KEYS: &[&str] = &["prompt", "query", "description", "message", "instruction", "task"];
    for map in [Some(&task.parameters), task.context.as_ref()].into_iter().flatten() {
        for key in QUERY_KEYS {
            if let Some(v) = map.get(*key).and_then(|v| v.as_str()) {
                let q = v.trim();
                if q.len() >= 10 {
                    return q.chars().take(500).collect();
                }
            }
        }
    }
    format!("{}: {}", task.task_type, task.task_id)
}

/// Serializa el output con cap — si excede MAX_OUTPUT_CHARS devuelve un
/// preview marcado (sigue siendo JSON válido y honesto).
fn capped_output(result: &serde_json::Value) -> serde_json::Value {
    let serialized = serde_json::to_string(result).unwrap_or_default();
    if serialized.chars().count() <= MAX_OUTPUT_CHARS {
        return result.clone();
    }
    let preview: String = serialized.chars().take(MAX_OUTPUT_CHARS).collect();
    json!({
        "_truncated": true,
        "_original_chars": serialized.chars().count(),
        "preview": preview,
    })
}

/// Queries de harness de testing — no son trabajo real del usuario y
/// ensucian el dataset SFT. Solo patrones inequívocos: un usuario real
/// puede pedir "test the login flow" o "run smoke test" y eso SÍ es
/// trabajo legítimo del agente.
fn is_test_harness_query(query: &str) -> bool {
    let q = query.trim_start().to_lowercase();
    q.starts_with("test:")
        || q.contains("test-routing-")
        || q.contains("fallback contract")
        // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
        || q.contains("lorem ipsum")
        || q.contains("dummy task")
}

/// ¿El resultado está marcado como simulado? (regla Mock Transparency)
fn is_simulated(result: &serde_json::Value) -> bool {
    let s = serde_json::to_string(result).unwrap_or_default();
    s.contains("\"simulated\":true") || s.contains("\"simulated\": true") || s.contains("[SIMULATED]")
}

/// Evidencia objetiva de verificación → confidence "verified".
///
/// Solo los agentes cuyo output es una medición real del mundo (exit codes,
/// auditorías, estados de filesystem) califican. La regla es conservadora:
/// exige el marcador objetivo específico de cada agente, no solo success.
/// Devuelve None para agentes de criterio (planning, codegen, research) —
/// su output es útil como SFT pero no es ground truth verificable.
fn verified_confidence(agent_name: &str, result: &serde_json::Value) -> Option<f64> {
    if result
        .get("simulated")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        return None;
    }
    let has_exit_code = result
        .get("exit_code")
        .map(|v| v.is_i64() || v.is_u64())
        .unwrap_or(false);
    match agent_name {
        // Tests reales: success implica corrida con exit_code numérico.
        // "No tests found" no tiene exit_code → correctamente excluido.
        "UnitTestAgent" | "IntegrationTestAgent" | "E2ETestAgent"
        | "PerformanceTestAgent" | "AccessibilityTestAgent" => {
            if result.get("passed").and_then(|v| v.as_bool()) == Some(true)
                && has_exit_code
            {
                Some(0.9)
            } else {
                None
            }
        }
        // SecurityTestAgent: auditorías cargo/npm, sin exit_code pero con
        // all_passed + lista de auditorías no vacía.
        "SecurityTestAgent" => {
            let audits = result
                .get("security_audits")
                .and_then(|v| v.as_array())
                .map(|a| !a.is_empty())
                .unwrap_or(false);
            if result.get("all_passed").and_then(|v| v.as_bool()) == Some(true) && audits {
                Some(0.85)
            } else {
                None
            }
        }
        // TestExecutionAgent: la corrida real vive en real_test_run.
        "TestExecutionAgent" => {
            let run = result.get("real_test_run")?;
            if run
                .get("simulated")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                return None;
            }
            if run.get("passed").and_then(|v| v.as_bool()) == Some(true)
                && run.get("exit_code").map(|v| !v.is_null()).unwrap_or(false)
            {
                Some(0.85)
            } else {
                None
            }
        }
        // PredictionValidationAgent: valida estados reales del filesystem.
        "PredictionValidationAgent" => {
            match result
                .get("validation_results")
                .and_then(|v| v.as_array())
            {
                Some(arr) if !arr.is_empty() => Some(0.8),
                _ => None,
            }
        }
        // WiringAuditAgent: upstream HTTP 200 = auditoría real completada.
        "WiringAuditAgent" => {
            if result.get("upstream_status").and_then(|v| v.as_u64()) == Some(200) {
                Some(0.75)
            } else {
                None
            }
        }
        // MigrationValidatorAgent: validación sintáctica determinista.
        "MigrationValidatorAgent" => {
            if result.get("valid").and_then(|v| v.as_bool()) == Some(true) {
                Some(0.85)
            } else {
                None
            }
        }
        // CompilerFixAgent: fix aceptado tras verificación de compilación.
        "CompilerFixAgent" => {
            if result.get("success").and_then(|v| v.as_bool()) == Some(true) {
                Some(0.8)
            } else {
                None
            }
        }
        _ => None,
    }
}

/// Dispara la ingesta al battery recorder (:8087). Llamar con el resultado
/// crudo del agente (antes del enrichment de next_steps — aunque incluirlos
/// también sería válido, el resultado puro es más limpio como SFT).
/// No hace nada si: hook off, task fallida, output simulado/nulo.
pub(crate) fn maybe_record(task: &Task, agent_name: &str, result: &SubagentResult) {
    if !hook_enabled() || !result.success {
        return;
    }
    if result.result.is_null() || is_simulated(&result.result) {
        return;
    }

    let query = build_query(task);
    if is_test_harness_query(&query) {
        tracing::debug!(
            "battery hook: skipping test-harness query for {}",
            agent_name
        );
        return;
    }
    let domain = format!("agent:{}", agent_name);
    let output = capped_output(&result.result);
    let dedup_key = task.task_id.clone();
    let agent = agent_name.to_string();
    let task_type = task.task_type.clone();
    // Repo del task (declarado o default del deployment) — namespacing
    // multi-repo: learnings de ssgrok no se mezclan con los de ByeBut.
    let repo = crate::repo_scope::resolved_repo(task);
    let url = format!("{}/api/v1/battery/record", battery_url());
    let base = battery_url();

    // Agentes verificadores: si el output trae evidencia objetiva, el record
    // sube a confidence>=0.7 y source "verified:*" → cuenta como
    // verified_record en el quality gate y es fine-tune eligible.
    let verified = verified_confidence(agent_name, &result.result);
    let (confidence, source, verification) = match verified {
        Some(conf) => (conf, format!("verified:agent:{}", agent), "objective"),
        None => (0.6, format!("agent:{}", agent), "self_reported"),
    };

    // Provenance (alloy 4e): linaje declarativo — origen = source
    // (agent:x / verified:agent:x), hops = transforms reales
    // (subagent_execute → verified|self_reported). canonical_rag lo
    // levanta a CanonicalExample.provenance.
    let now = chrono::Utc::now().to_rfc3339();
    let payload = json!({
        "query": query,
        "output": output,
        "domain": domain,
        "confidence": confidence,
        "source": source,
        "dedup_key": dedup_key,
        "repo": repo,
        "metadata": {
            "type": "subagent_execution",
            "agent": agent,
            "task_type": task_type,
            "execution_time_ms": result.execution_time_ms,
            "verification": verification,
            "provenance": {
                "origin": source,
                "hops": [
                    {"step": "subagent_execute", "detail": format!("{}:{}", agent, task_type), "at": now},
                    {"step": verification, "at": now},
                ],
            },
        },
    });

    tokio::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(5))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                tracing::debug!("battery hook: client build failed: {}", e);
                return;
            }
        };
        // Un record de batería ES uso real de :8087 → wake-on-demand:
        // si está asleep, ensure lo despierta y reintenta una vez.
        // En caliente ensure cuesta ~1ms.
        crate::power::ensure_url(&base).await;
        let mut resp_result = client.post(&url).json(&payload).send().await;
        if matches!(&resp_result, Err(e) if e.is_connect()) {
            crate::power::ensure_url(&base).await;
            resp_result = client.post(&url).json(&payload).send().await;
        }
        match resp_result {
            Ok(resp) if resp.status().is_success() => {
                tracing::debug!("battery hook: recorded {} execution", agent);
            }
            Ok(resp) => {
                tracing::debug!("battery hook: record HTTP {}", resp.status());
            }
            Err(e) => {
                tracing::debug!("battery hook: record failed (non-blocking): {}", e);
            }
        }
    });
}

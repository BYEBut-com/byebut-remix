//! Duo Engine — proposer ↔ verifier debate loop.
//!
//! Dos agentes registrados se proponen y verifican mutuamente en rondas
//! acotadas: el PROPOSER ejecuta la tarea (cualquier write_scope) y los
//! VERIFIERS la auditan con herramientas reales — tests que corren,
//! cargo check, grep del workspace, servicios :8087 — nunca otro LLM
//! opinando en el aire. El veredicto es determinista (`verdict.rs`).
//!
//! No es un agente monolítico: `SubagentOrchestrator::execute()` desvía
//! acá cuando `parameters.duo` está presente, el `task_type` es `duo`/
//! `debate` o matchea una `DUO_PAIRS.task_types` namespaced — mismo
//! patrón que `parameters.chain`. Cada ronda pasa por `execute_for_agent`
//! completo: predictor, capability gate, nervio, carbon, battery_hook,
//! learning_hook y feedback a :8087 se disparan por CADA ejecución — el
//! loop predict→execute→learn aprende del debate sin código extra.
//!
//! Config:
//! - `BYEBUT_DUO=off` — kill-switch (el request falla honesto).
//! - `BYEBUT_DUO_MAX_ROUNDS` — default de rondas (3, clamp 1..=5).
//! - `BYEBUT_DUO_TIMEOUT_MS` — presupuesto wall-clock total (default 10min).
//!
//! Trazas: `.agents/data/duo/{task_id}.json` (completa) + resumen en
//! `.agents/data/duo_traces.jsonl`. Eventos `duo.round`/`duo.completed`
//! al event bus. Feedback `duo:{pair}` a :8087 agent-performance.

pub mod orchestrator;
pub mod verdict;

use serde::Deserialize;
use std::path::PathBuf;
use std::time::Duration;

use super::Task;
use crate::agent_contracts;

/// Spec del dúo — `task.parameters["duo"]` como objeto JSON.
/// También acepta string (nombre de par) o `true` (defaults).
#[derive(Debug, Clone, Default, Deserialize)]
pub struct DuoSpec {
    /// Nombre de un par de `agent_contracts::DUO_PAIRS`.
    #[serde(default)]
    pub pair: Option<String>,
    /// Override del proposer del par (o proposer en dúo custom).
    #[serde(default)]
    pub proposer: Option<String>,
    /// Override de verifiers (o verifiers en dúo custom).
    #[serde(default)]
    pub verifiers: Vec<String>,
    /// Rondas máx. (default del par o BYEBUT_DUO_MAX_ROUNDS; clamp 1..=5).
    #[serde(default)]
    pub max_rounds: Option<u8>,
    /// `false` → error si el proposer tiene write_scope mutante
    /// (workspace_write/service_control). Default true: la mutación es
    /// el punto del dúo; el trace deja explícito qué se escribió.
    #[serde(default)]
    pub allow_mutation: Option<bool>,
    /// Modo del verificador. Solo `"tools"` (default) está soportado —
    /// los verifiers son agentes reales del registry. `"llm"`/`"factcheck"`
    /// quedan para fase 2.
    #[serde(default)]
    pub verifier_mode: Option<String>,
}

/// Spec resuelta y validada — lo que el orchestrator ejecuta.
#[derive(Debug, Clone)]
pub struct ResolvedDuo {
    /// Nombre del par (`DUO_PAIRS[].name`) o `"custom"`.
    pub name: String,
    pub proposer: String,
    pub verifiers: Vec<String>,
    pub max_rounds: u8,
    pub allow_mutation: bool,
    /// true si vino de DUO_PAIRS (vs proposer/verifiers explícitos).
    pub from_pair: bool,
}

/// ¿Este task debe correr como dúo? Se evalúa en `execute()` ANTES del
/// routing normal — mismo slot que `parameters.chain`.
pub fn is_duo_request(task: &Task) -> bool {
    if task
        .parameters
        .get("duo")
        .map(|v| !v.is_null())
        .unwrap_or(false)
    {
        return true;
    }
    let tt = task.task_type.as_str();
    tt == "duo" || tt == "debate" || agent_contracts::duo_pair_for_task_type(tt).is_some()
}

/// Kill-switch global.
pub fn duo_disabled() -> bool {
    matches!(
        std::env::var("BYEBUT_DUO")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

/// Default de rondas: env o 3, clamp 1..=5.
pub fn default_max_rounds() -> u8 {
    let v = std::env::var("BYEBUT_DUO_MAX_ROUNDS")
        .ok()
        .and_then(|v| v.parse::<u8>().ok())
        .unwrap_or(3);
    v.clamp(1, 5)
}

/// Presupuesto wall-clock total del dúo (default 10min).
pub fn duo_timeout() -> Duration {
    let ms = std::env::var("BYEBUT_DUO_TIMEOUT_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(600_000);
    Duration::from_millis(ms.max(5_000))
}

/// Resuelve el spec del request a un `ResolvedDuo` validado en forma
/// (la existencia/scope de los agentes la chequea el orchestrator,
/// que tiene el registry). Errores con prefijo `DUO_SPEC:`/`DUO_` para
/// que el endpoint los mapee a 400.
pub fn resolve(task: &Task) -> Result<ResolvedDuo, String> {
    let duo_val = task.parameters.get("duo");
    let spec = match duo_val {
        Some(v) if v.is_object() => serde_json::from_value::<DuoSpec>(v.clone())
            .map_err(|e| format!("DUO_SPEC: parameters.duo inválido: {e}"))?,
        Some(v) if v.is_string() => DuoSpec {
            pair: v.as_str().map(|s| s.to_string()),
            ..DuoSpec::default()
        },
        _ => DuoSpec::default(),
    };

    if let Some(mode) = spec.verifier_mode.as_deref() {
        if mode != "tools" {
            return Err(format!(
                "DUO_SPEC: verifier_mode '{mode}' no soportado — solo 'tools' (agentes reales) por ahora"
            ));
        }
    }

    // Par explícito debe existir; sin él se busca por task_type y por
    // proposer (agent_name explícito del request).
    let pair = match spec.pair.as_deref() {
        Some(name) => Some(
            agent_contracts::duo_pair_for_name(name)
                .ok_or_else(|| format!("DUO_SPEC: par '{name}' desconocido — GET /api/v1/subagents/duo/pairs"))?,
        ),
        None => agent_contracts::duo_pair_for_task_type(&task.task_type)
            .or_else(|| {
                task.agent_name
                    .as_deref()
                    .and_then(agent_contracts::duo_pair_for_proposer)
            }),
    };

    // Dúo custom: proposer/verifiers explícitos sin par declarado.
    // Sin par y sin spec explícita solo queda agent_name como proposer —
    // y sin verifiers explícitos no hay contraparte → error honesto.
    if pair.is_none() && spec.proposer.is_none() && spec.verifiers.is_empty() {
        return Err(
            "DUO_SPEC: falta verifiers — pasar parameters.duo.verifiers, un pair conocido (GET /api/v1/subagents/duo/pairs) o task_type duo_*"
                .to_string(),
        );
    }

    let proposer = spec
        .proposer
        .clone()
        .or_else(|| task.agent_name.clone())
        .or_else(|| pair.map(|p| p.proposer.to_string()))
        .ok_or_else(|| {
            "DUO_SPEC: falta proposer — parameters.duo.proposer, agent_name o pair conocido"
                .to_string()
        })?;

    let verifiers: Vec<String> = if !spec.verifiers.is_empty() {
        spec.verifiers.clone()
    } else if let Some(p) = pair {
        p.verifiers.iter().map(|s| s.to_string()).collect()
    } else {
        return Err("DUO_SPEC: faltan verifiers".to_string());
    };

    if proposer == verifiers[0] && verifiers.len() == 1 {
        return Err(format!(
            "DUO_SPEC: verifier '{proposer}' igual al proposer — el dúo necesita contraparte distinta"
        ));
    }
    if verifiers.iter().any(|v| *v == proposer) {
        return Err(format!(
            "DUO_SPEC: '{proposer}' no puede ser proposer y verifier de sí mismo"
        ));
    }

    let max_rounds = spec
        .max_rounds
        .or_else(|| pair.map(|p| p.max_rounds))
        .unwrap_or_else(default_max_rounds)
        .clamp(1, 5);

    Ok(ResolvedDuo {
        name: pair.map(|p| p.name.to_string()).unwrap_or_else(|| "custom".to_string()),
        proposer,
        verifiers,
        max_rounds,
        allow_mutation: spec.allow_mutation.unwrap_or(true),
        from_pair: pair.is_some(),
    })
}

// ─── Trazas ────────────────────────────────────────────────────────────

fn repo_root() -> PathBuf {
    std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// `.agents/data/duo/` — un JSON por debate.
pub fn data_dir() -> PathBuf {
    repo_root().join(".agents").join("data").join("duo")
}

/// `.agents/data/duo_traces.jsonl` — resumen append-only por debate.
pub fn traces_jsonl_path() -> PathBuf {
    repo_root().join(".agents").join("data").join("duo_traces.jsonl")
}

/// Path del trace completo de un task (nombre sanitizado — sin traversal).
pub fn trace_path_for(task_id: &str) -> PathBuf {
    let safe: String = task_id
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .take(128)
        .collect();
    data_dir().join(format!("{safe}.json"))
}

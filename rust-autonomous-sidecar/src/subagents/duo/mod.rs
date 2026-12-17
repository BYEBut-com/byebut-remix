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
    /// `true` cuando el wrap lo inyectó `BYEBUT_DUO_AUTO` (auditable en
    /// `result.auto_duo` y en la traza). No cambia la ejecución.
    #[serde(default)]
    pub auto: Option<bool>,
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
    /// true si el wrap fue inyectado por `BYEBUT_DUO_AUTO`.
    pub auto: bool,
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

/// Speculative transactional writes (`BYEBUT_TX_WRITES`, default ON):
/// un write `workspace_write` que caería en la cola de aprobación
/// humana corre en cambio como transacción de dúo — el proposer muta
/// especulativamente, el verifier decide commit (converged → cambios
/// quedan) o abort (rollback por backups). Solo aplica a scopes cuyo
/// efecto es reversible por archivo; `service_control` sigue gated.
pub fn tx_writes_enabled() -> bool {
    !matches!(
        std::env::var("BYEBUT_TX_WRITES")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

// ─── Auto-dúo (BYEBUT_DUO_AUTO) ────────────────────────────────────────
//
// Política que envuelve tasks normales en dúo SIN opt-in explícito:
// si el agente efectivo del task (agent_name explícito o el que resuelve
// el routing por task_type) es proposer de un DUO_PAIR permitido, el
// request corre como debate. El explícito siempre gana — `is_duo_request`
// y `parameters.chain` se evalúan antes y este check no aplica si el task
// ya declara duo/chain.
//
// Valores de `BYEBUT_DUO_AUTO`:
// - unset / `off` / `0` / `false` / `no` → deshabilitado (default: el
//   dúo sigue siendo opt-in, como siempre).
// - `all` / `on` / `true` / `1` / `*` → cualquier par.
// - lista separada por comas de nombres de par (`patch-verify,
//   security-duo`) → solo esos pares. Nombres desconocidos se ignoran.
//
// `BYEBUT_DUO=off` sigue siendo el kill-switch mayor: con él, el auto
// NO envuelve (la ejecución normal sigue funcionando) — solo los requests
// explícitos de dúo fallan con DUO_DISABLED.

#[derive(Debug, PartialEq)]
enum DuoAutoPolicy {
    Disabled,
    All,
    Only(Vec<String>),
}

fn duo_auto_policy_from(v: Option<String>) -> DuoAutoPolicy {
    let v = v.unwrap_or_default().trim().to_lowercase();
    if v.is_empty() || matches!(v.as_str(), "off" | "0" | "false" | "no") {
        return DuoAutoPolicy::Disabled;
    }
    if matches!(v.as_str(), "all" | "on" | "true" | "1" | "*") {
        return DuoAutoPolicy::All;
    }
    DuoAutoPolicy::Only(
        v.split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
    )
}

fn duo_auto_policy() -> DuoAutoPolicy {
    duo_auto_policy_from(std::env::var("BYEBUT_DUO_AUTO").ok())
}

/// Par de auto-dúo para este task, si la política lo permite.
/// `resolved_agent` es el agente que el routing rule-based eligió para
/// el task_type (lo calcula `execute()`); `task.agent_name` explícito
/// gana sobre él — mismo criterio que `execute_for_agent`.
pub fn auto_duo_pair_for(
    task: &Task,
    resolved_agent: Option<&str>,
) -> Option<&'static agent_contracts::DuoPair> {
    if duo_disabled() {
        return None;
    }
    auto_duo_pair_for_policy(task, resolved_agent, duo_auto_policy())
}

fn auto_duo_pair_for_policy(
    task: &Task,
    resolved_agent: Option<&str>,
    policy: DuoAutoPolicy,
) -> Option<&'static agent_contracts::DuoPair> {
    if policy == DuoAutoPolicy::Disabled {
        return None;
    }
    // chain explícito es un pipeline, no un debate — no se re-envuelve.
    if task
        .parameters
        .get("chain")
        .and_then(|v| v.as_array())
        .map(|c| !c.is_empty())
        .unwrap_or(false)
    {
        return None;
    }
    let agent = task
        .agent_name
        .as_deref()
        .filter(|s| !s.is_empty())
        .or(resolved_agent)?;
    let pair = agent_contracts::duo_pair_for_proposer(agent)?;
    match policy {
        DuoAutoPolicy::All => Some(pair),
        DuoAutoPolicy::Only(names) => {
            if names.iter().any(|n| n == pair.name) {
                Some(pair)
            } else {
                None
            }
        }
        DuoAutoPolicy::Disabled => None,
    }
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
    if verifiers.contains(&proposer) {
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
        auto: spec.auto.unwrap_or(false),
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

/// `GET /duo/stats` — agregados de `.agents/data/duo_traces.jsonl`.
/// Consolida convergencia por par, veredicto y origen (auto vs opt-in)
/// para evaluar el costo/beneficio de `BYEBUT_DUO_AUTO`. Las líneas
/// viejas sin campo `auto` cuentan como opt-in (todo dúo previo al
/// auto-wrap era explícito).
pub fn duo_stats() -> serde_json::Value {
    use std::collections::BTreeMap;

    #[derive(Default)]
    struct PairAgg {
        runs: u64,
        converged: u64,
    }

    let content = std::fs::read_to_string(traces_jsonl_path()).unwrap_or_default();
    let mut total = 0u64;
    let mut converged = 0u64;
    let mut auto = 0u64;
    let mut rounds_sum = 0u64;
    let mut by_verdict: BTreeMap<String, u64> = BTreeMap::new();
    let mut by_pair: BTreeMap<String, PairAgg> = BTreeMap::new();
    let mut last_ts = String::new();

    for line in content.lines() {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        total += 1;
        let conv = v
            .get("converged")
            .and_then(|x| x.as_bool())
            .unwrap_or(false);
        if conv {
            converged += 1;
        }
        if v.get("auto").and_then(|x| x.as_bool()).unwrap_or(false) {
            auto += 1;
        }
        rounds_sum += v.get("rounds").and_then(|x| x.as_u64()).unwrap_or(0);
        let verdict = v
            .get("final_verdict")
            .and_then(|x| x.as_str())
            .unwrap_or("unknown");
        *by_verdict.entry(verdict.to_string()).or_insert(0) += 1;
        let pair = v
            .get("pair")
            .and_then(|x| x.as_str())
            .unwrap_or("unknown")
            .to_string();
        let agg = by_pair.entry(pair).or_default();
        agg.runs += 1;
        if conv {
            agg.converged += 1;
        }
        if let Some(ts) = v.get("ts").and_then(|x| x.as_str()) {
            if ts > last_ts.as_str() {
                last_ts = ts.to_string();
            }
        }
    }

    let by_pair_json: serde_json::Map<String, serde_json::Value> = by_pair
        .into_iter()
        .map(|(name, a)| {
            (
                name,
                serde_json::json!({
                    "runs": a.runs,
                    "converged": a.converged,
                    "not_converged": a.runs - a.converged,
                }),
            )
        })
        .collect();

    let avg_rounds = if total > 0 {
        Some(((rounds_sum as f64) / (total as f64) * 100.0).round() / 100.0)
    } else {
        None
    };

    serde_json::json!({
        "total": total,
        "converged": converged,
        "not_converged": total - converged,
        "convergence_rate": if total > 0 {
            serde_json::json!(((converged as f64) / (total as f64) * 1000.0).round() / 1000.0)
        } else {
            serde_json::Value::Null
        },
        "avg_rounds": avg_rounds,
        "by_origin": {
            "auto": auto,
            "explicit": total - auto,
        },
        "by_verdict": by_verdict,
        "by_pair": by_pair_json,
        "last_recorded_at": if last_ts.is_empty() { serde_json::Value::Null } else { serde_json::json!(last_ts) },
        "source": ".agents/data/duo_traces.jsonl",
    })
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn task(task_type: &str, agent_name: Option<&str>) -> Task {
        Task {
            task_id: "t-auto".to_string(),
            task_type: task_type.to_string(),
            parameters: HashMap::new(),
            context: None,
            required_capability: None,
            agent_name: agent_name.map(|s| s.to_string()),
        }
    }

    #[test]
    fn auto_policy_parsing() {
        assert_eq!(duo_auto_policy_from(None), DuoAutoPolicy::Disabled);
        assert_eq!(
            duo_auto_policy_from(Some("off".into())),
            DuoAutoPolicy::Disabled
        );
        assert_eq!(
            duo_auto_policy_from(Some(" false ".into())),
            DuoAutoPolicy::Disabled
        );
        assert_eq!(
            duo_auto_policy_from(Some("all".into())),
            DuoAutoPolicy::All
        );
        assert_eq!(
            duo_auto_policy_from(Some(" patch-verify , security-duo ".into())),
            DuoAutoPolicy::Only(vec![
                "patch-verify".to_string(),
                "security-duo".to_string()
            ])
        );
    }

    #[test]
    fn auto_wraps_proposer_task() {
        let t = task("code_patch", None);
        let pair = auto_duo_pair_for_policy(
            &t,
            Some("PatchAgent"),
            DuoAutoPolicy::All,
        )
        .expect("PatchAgent es proposer de patch-verify");
        assert_eq!(pair.name, "patch-verify");
    }

    #[test]
    fn auto_respects_allowlist() {
        let t = task("code_patch", None);
        // patch-verify permitido, security-duo no.
        let policy = DuoAutoPolicy::Only(vec!["security-duo".to_string()]);
        assert!(auto_duo_pair_for_policy(&t, Some("PatchAgent"), policy).is_none());
        let policy = DuoAutoPolicy::Only(vec!["patch-verify".to_string()]);
        assert!(auto_duo_pair_for_policy(&t, Some("PatchAgent"), policy).is_some());
    }

    #[test]
    fn auto_skips_non_proposer_and_chain() {
        // RepoInspectorAgent es verifier, no proposer → no hay par.
        let t = task("inspect", None);
        assert!(
            auto_duo_pair_for_policy(&t, Some("RepoInspectorAgent"), DuoAutoPolicy::All)
                .is_none()
        );
        // chain explícito no se re-envuelve.
        let mut t = task("code_patch", None);
        t.parameters.insert(
            "chain".to_string(),
            serde_json::json!([{"agent_name": "UnitTestAgent"}]),
        );
        assert!(auto_duo_pair_for_policy(&t, Some("PatchAgent"), DuoAutoPolicy::All).is_none());
        // agent_name explícito gana sobre el resuelto por task_type.
        let t = task("code_patch", Some("SecurityAgent"));
        let pair = auto_duo_pair_for_policy(&t, Some("PatchAgent"), DuoAutoPolicy::All)
            .expect("agent_name explícito es el que manda");
        assert_eq!(pair.name, "security-duo");
    }
}

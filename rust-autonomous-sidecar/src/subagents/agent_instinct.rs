//! Agent Instinct — performance-aware routing between substitutable agents.
//!
//! El rule-based router (`resolve_agent_rule_based`) es determinista:
//! la primera regla que matchea gana. Cuando el ganador es el agente
//! "genérico" de una familia (p.ej. `TestExecutionAgent` vía el branch
//! `test|verify|validation`), el resto de la familia también podría servir
//! la tarea — y el historial real de `/agent-performance` en :8087 sabe
//! cuál lo hace mejor.
//!
//! Política (conservadora):
//! - Solo aplica a routing automático (`requested_agent == None`).
//! - Solo cuando el ganador es el default genérico de una familia —
//!   los keywords específicos ya rutean antes y nunca se sobreescriben.
//! - Score = `predicted_performance * (0.4 + 0.6*confidence)` + bono de
//!   exploración `EXPLORATION_BONUS / (1 + samples)` (UCB-lite).
//! - Epsilon-greedy: con probabilidad `AGENT_INSTINCT_EPSILON` (default 0.10)
//!   elige un candidato al azar para seguir explorando.
//! - Override solo si el mejor candidato supera al ganador por
//!   `AGENT_INSTINCT_MARGIN` (default 0.05) o si saltó el epsilon.
//!
//! Env: `AGENT_INSTINCT=off` desactiva; `AGENT_INSTINCT_EPSILON`,
//! `AGENT_INSTINCT_MARGIN`, `AGENT_INSTINCT_BONUS` ajustan.
//!
//! Prior histórico (cold start): cuando :8087 no tiene samples para un
//! candidato, se consulta `battery_inbox.jsonl` — el battery_hook solo
//! graba ejecuciones exitosas, así que cada record `agent:<Name>` es
//! evidencia de capacidad. Sesgo declarado: el battery no ve fallos, por
//! eso el prior usa baseline modesto y confidence baja; en cuanto haya
//! samples live (que sí incluyen fallos) las métricas reales ganan.
//! `AGENT_INSTINCT_PRIOR=off` desactiva; `AGENT_INSTINCT_PRIOR_BASE`
//! (default 0.65) y `AGENT_INSTINCT_PRIOR_MAX_SAMPLES` (default 20)
//! ajustan.

use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use super::{Subagent, Task};
use crate::learning::{AgentPerfPrediction, PredictionBridge};

/// Familias de agentes sustitutos: (agente_default_genérico, candidatos).
/// El default es el que gana el branch genérico del rule router; los
/// candidatos son agentes registrados que pueden servir la misma tarea.
const FAMILIES: &[(&str, &[&str])] = &[
    (
        "TestExecutionAgent",
        &[
            "TestExecutionAgent",
            "UnitTestAgent",
            "IntegrationTestAgent",
            "E2ETestAgent",
            "PerformanceTestAgent",
            "SecurityTestAgent",
            "AccessibilityTestAgent",
        ],
    ),
    (
        "SecurityAgent",
        &["SecurityAgent", "SecurityTestAgent"],
    ),
    // Contexto: canónico determinista (~ms) vs broker multi-fuente
    // (canónico + web :8087). Sustituibles para tasks de contexto —
    // el broker es superset pero más caro; el bandit decide con datos.
    (
        "ContextAgent",
        &["ContextAgent", "ContextBrokerAgent"],
    ),
    // Higiene de build: errores de compilación vs warnings — solapamiento
    // real (un fix de warnings puede romper compilación y viceversa).
    (
        "CompilerFixAgent",
        &["CompilerFixAgent", "WarningCleanerAgent"],
    ),
    // Inspección/análisis de código: grep determinista vs panel-RAG vs
    // review semántica de código muerto. Para tasks "verify/inspect"
    // el ganador default es RepoInspectorAgent.
    (
        "RepoInspectorAgent",
        &["RepoInspectorAgent", "CodeAnalysisAgent", "SemanticReviewAgent"],
    ),
    (
        "CodeAnalysisAgent",
        &["CodeAnalysisAgent", "RepoInspectorAgent", "SemanticReviewAgent"],
    ),
    // Búsqueda/docs: web research (:8087, 19 proveedores) vs docs de APIs/crates.
    // Para tasks "market/trend/benchmark" y "doc_search" hay solapamiento.
    (
        "MarketAgent",
        &["MarketAgent", "WebSearchAgent"],
    ),
    (
        "DocumentationAgent",
        &["DocumentationAgent", "WebSearchAgent"],
    ),
    (
        "WebSearchAgent",
        &["WebSearchAgent", "MarketAgent", "DocumentationAgent"],
    ),
];

fn family_for(agent: &str) -> Option<&'static [&'static str]> {
    FAMILIES
        .iter()
        .find(|(default, _)| *default == agent)
        .map(|(_, members)| *members)
}

fn env_f64(name: &str, default: f64) -> f64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(default)
}

fn instinct_enabled() -> bool {
    !matches!(
        std::env::var("AGENT_INSTINCT")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

// ─── Battery prior (historial agent:* del knowledge battery) ──────────

fn prior_enabled() -> bool {
    !matches!(
        std::env::var("AGENT_INSTINCT_PRIOR")
            .map(|v| v.trim().to_lowercase())
            .unwrap_or_default()
            .as_str(),
        "off" | "0" | "false" | "no"
    )
}

fn battery_inbox_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents/training/canonical/self_generated/battery_inbox.jsonl")
}

struct PriorIndex {
    mtime: SystemTime,
    /// Tamaño en bytes al momento del build — detecta appends cuyo mtime
    /// no cambió (filesystems con granularidad gruesa).
    size: u64,
    /// Cuándo se construyó el índice — throttle de rebuild: el battery
    /// crece en cada write de cualquier sidecar y re-parsear ~100MB por
    /// mtime nuevo era I/O brutal en el hot-path de routing.
    built_at: std::time::Instant,
    /// "AgentName" → records exitosos totales.
    by_agent: HashMap<String, u64>,
    /// "AgentName|task_type" → records exitosos por tipo de tarea.
    by_agent_task: HashMap<String, u64>,
}

static PRIOR_INDEX: std::sync::OnceLock<std::sync::Mutex<Option<PriorIndex>>> =
    std::sync::OnceLock::new();

fn build_prior_index(path: &std::path::Path) -> Option<PriorIndex> {
    let meta = std::fs::metadata(path).ok()?;
    let mtime = meta.modified().ok()?;
    let content = std::fs::read_to_string(path).ok()?;
    let mut by_agent: HashMap<String, u64> = HashMap::new();
    let mut by_agent_task: HashMap<String, u64> = HashMap::new();
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() || !line.contains("\"agent:") {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let Some(domain) = v.get("domain").and_then(|d| d.as_str()) else {
            continue;
        };
        let Some(agent) = domain.strip_prefix("agent:") else {
            continue;
        };
        if agent.is_empty() {
            continue;
        }
        *by_agent.entry(agent.to_string()).or_default() += 1;
        let task_type = v
            .pointer("/metadata/task_type")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string();
        *by_agent_task
            .entry(format!("{}|{}", agent, task_type))
            .or_default() += 1;
    }
    Some(PriorIndex {
        mtime,
        size: meta.len(),
        built_at: std::time::Instant::now(),
        by_agent,
        by_agent_task,
    })
}

/// Intervalo mínimo entre rebuilds del prior index aunque el battery
/// haya cambiado — `AGENT_INSTINCT_PRIOR_REBUILD_SECS` (default 30s,
/// 0 = rebuild en cada cambio de mtime como antes).
fn prior_rebuild_secs() -> u64 {
    std::env::var("AGENT_INSTINCT_PRIOR_REBUILD_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(30)
}

/// Records exitosos históricos del agente en el battery.
/// Match exacto por task_type primero; si no hay, agregado del agente.
fn prior_count(agent: &str, task_type: &str) -> u64 {
    if !prior_enabled() {
        return 0;
    }
    let cell = PRIOR_INDEX.get_or_init(|| std::sync::Mutex::new(None));
    let mut guard = cell.lock().unwrap_or_else(|e| e.into_inner());
    // Rebuild solo si el archivo cambió (size+mtime) Y ya pasó el
    // intervalo de throttle. Mientras tanto se usa el índice stale —
    // el prior es cold-start (confidence 0.3) y las métricas live de
    // :8087 ganan en cuanto hay samples, así que la frescura exacta
    // no es crítica; el costo de re-parsear ~100MB por write sí.
    let rebuild_secs = prior_rebuild_secs();
    let needs_rebuild = match guard.as_ref() {
        Some(idx) => {
            let changed = std::fs::metadata(battery_inbox_path())
                .map(|m| {
                    m.modified().ok() != Some(idx.mtime) || m.len() != idx.size
                })
                .unwrap_or(true);
            changed && idx.built_at.elapsed().as_secs() >= rebuild_secs
        }
        None => true,
    };
    if needs_rebuild {
        *guard = build_prior_index(&battery_inbox_path());
    }
    let Some(idx) = guard.as_ref() else {
        return 0;
    };
    if !task_type.is_empty() {
        let exact = idx
            .by_agent_task
            .get(&format!("{}|{}", agent, task_type))
            .copied()
            .unwrap_or(0);
        if exact > 0 {
            return exact;
        }
    }
    idx.by_agent.get(agent).copied().unwrap_or(0)
}

/// xorshift64 — aleatoriedad barata sin dependencia `rand`.
fn next_random(state: &mut u64) -> u64 {
    let mut x = *state;
    x ^= x << 13;
    x ^= x >> 7;
    x ^= x << 17;
    *state = x;
    x
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct CandidateScore {
    pub agent: String,
    pub predicted_score: f64,
    pub confidence: f64,
    pub samples: u64,
    pub source: String,
    pub value: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct InstinctDecision {
    pub winner: String,
    pub chosen: String,
    pub overridden: bool,
    pub reason: String,
    pub candidates: Vec<CandidateScore>,
}

fn adjusted_value(pred: &AgentPerfPrediction, bonus: f64) -> f64 {
    // score ∈ [0,1]; confidence ∈ [0,1]; samples = evidencia acumulada.
    // Priors débiles (confidence bajo / pocos samples) se castigan suave.
    let confidence_factor = 0.4 + 0.6 * pred.confidence.clamp(0.0, 1.0);
    pred.score * confidence_factor + bonus / (1.0 + pred.samples as f64)
}

/// Decide el agente para una task cuando el rule router eligió el default
/// genérico de una familia. Devuelve `None` si el instinct no aplica o
/// si decide mantener el ganador sin datos suficientes.
pub async fn decide(
    task: &Task,
    winner: &str,
    registered: &HashMap<String, Box<dyn Subagent>>,
    bridge: &PredictionBridge,
) -> Option<InstinctDecision> {
    if !instinct_enabled() {
        return None;
    }
    let members = family_for(winner)?;

    // Candidatos = miembros de la familia realmente registrados.
    let candidates: Vec<&str> = members
        .iter()
        .copied()
        .filter(|m| registered.contains_key(*m))
        .collect();
    if candidates.len() < 2 {
        return None;
    }

    let bonus = env_f64("AGENT_INSTINCT_BONUS", 0.20);
    let margin = env_f64("AGENT_INSTINCT_MARGIN", 0.05);
    let epsilon = env_f64("AGENT_INSTINCT_EPSILON", 0.10).clamp(0.0, 1.0);

    // scored = (agent, prediction) — si :8087 no responde para alguno,
    // ese candidato queda con prior neutro bajo (score 0.5, conf 0.1).
    // Cold start: sin samples live se mezcla el prior del battery
    // (historial de ejecuciones exitosas) antes de rendirse al neutro.
    let prior_base = env_f64("AGENT_INSTINCT_PRIOR_BASE", 0.65);
    let prior_max_samples = env_f64("AGENT_INSTINCT_PRIOR_MAX_SAMPLES", 20.0) as u64;
    let mut scored: Vec<(String, AgentPerfPrediction)> = Vec::with_capacity(candidates.len());
    for agent in &candidates {
        let mut pred = bridge
            .predict_agent_performance_detail(agent, &task.task_type)
            .await
            .unwrap_or(AgentPerfPrediction {
                score: 0.5,
                confidence: 0.1,
                samples: 0,
                source: "unreachable".to_string(),
            });
        if pred.samples == 0 {
            let hist = prior_count(agent, &task.task_type);
            if hist > 0 {
                pred = AgentPerfPrediction {
                    score: prior_base,
                    confidence: 0.3,
                    samples: hist.min(prior_max_samples),
                    source: "battery_prior".to_string(),
                };
            }
        }
        scored.push((agent.to_string(), pred));
    }

    let candidate_scores: Vec<CandidateScore> = scored
        .iter()
        .map(|(agent, pred)| CandidateScore {
            agent: agent.clone(),
            predicted_score: pred.score,
            confidence: pred.confidence,
            samples: pred.samples,
            source: pred.source.clone(),
            value: adjusted_value(pred, bonus),
        })
        .collect();

    // Epsilon-greedy: exploración uniforme entre candidatos registrados.
    let seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x9E3779B97F4A7C15)
        ^ (std::process::id() as u64) << 32;
    let mut rng = seed | 1;
    let roll = (next_random(&mut rng) % 1_000_000) as f64 / 1_000_000.0;

    let winner_score = candidate_scores
        .iter()
        .find(|c| c.agent == winner)
        .map(|c| c.value)
        .unwrap_or(0.0);

    let (chosen, overridden, reason) = if roll < epsilon {
        let pick = &candidates[(next_random(&mut rng) as usize) % candidates.len()];
        let is_override = *pick != winner;
        (
            pick.to_string(),
            is_override,
            format!("epsilon-greedy exploration (roll={:.3} < eps={:.2})", roll, epsilon),
        )
    } else {
        let best = candidate_scores
            .iter()
            .max_by(|a, b| a.value.partial_cmp(&b.value).unwrap_or(std::cmp::Ordering::Equal))
            .expect("candidates non-empty");
        if best.agent != winner && best.value - winner_score > margin {
            (
                best.agent.clone(),
                true,
                format!(
                    "bandit override: {} value={:.3} > {} value={:.3} (margin={:.2})",
                    best.agent, best.value, winner, winner_score, margin
                ),
            )
        } else {
            (
                winner.to_string(),
                false,
                format!(
                    "kept winner: {} value={:.3} vs best {} value={:.3}",
                    winner, winner_score,
                    best.agent, best.value
                ),
            )
        }
    };

    Some(InstinctDecision {
        winner: winner.to_string(),
        chosen,
        overridden,
        reason,
        candidates: candidate_scores,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prior_index_counts_agent_records() {
        let dir = std::env::temp_dir().join(format!("instinct-prior-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("battery_inbox.jsonl");
        std::fs::write(
            &file,
            concat!(
                r#"{"domain":"agent:UnitTestAgent","metadata":{"task_type":"testing"},"input":{"query":"q"},"expected_output":"o"}"#,
                "\n",
                r#"{"domain":"agent:UnitTestAgent","metadata":{"task_type":"testing"},"input":{"query":"q2"},"expected_output":"o"}"#,
                "\n",
                r#"{"domain":"agent:E2ETestAgent","metadata":{"task_type":"e2e"},"input":{"query":"q3"},"expected_output":"o"}"#,
                "\n",
                // No agent domain — ignorado
                r#"{"domain":"research:x","input":{"query":"q4"},"expected_output":"o"}"#,
                "\n",
                // JSON inválido — tolerado
                "not json\n"
            ),
        )
        .unwrap();

        let idx = build_prior_index(&file).expect("index builds");
        assert_eq!(idx.by_agent.get("UnitTestAgent"), Some(&2));
        assert_eq!(idx.by_agent.get("E2ETestAgent"), Some(&1));
        assert_eq!(
            idx.by_agent_task.get("UnitTestAgent|testing"),
            Some(&2)
        );
        assert_eq!(idx.by_agent_task.get("E2ETestAgent|e2e"), Some(&1));
        assert!(!idx.by_agent.contains_key("research:x"));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn adjusted_value_rewards_confidence_and_samples() {
        let mut p = AgentPerfPrediction {
            score: 0.8,
            confidence: 0.9,
            samples: 50,
            source: "live".to_string(),
        };
        let strong = adjusted_value(&p, 0.2);
        p.samples = 0;
        p.confidence = 0.1;
        p.source = "unreachable".to_string();
        let weak = adjusted_value(&p, 0.2);
        assert!(strong > weak);
        // El bono de exploración achica con samples.
        p.samples = 0;
        let explored = adjusted_value(&p, 0.2);
        p.samples = 100;
        let exploited = adjusted_value(&p, 0.2);
        assert!(explored > exploited);
    }
}

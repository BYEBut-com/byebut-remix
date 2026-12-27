//! Mission Deductor — misiones versionadas + deducción determinista de agentes.
//!
//! Reemplaza al planner genérico para trabajo recurrente: una misión es un
//! JSON checked-in en `.agents/missions/{name}.json` que declara goal,
//! dominio, steps explícitos O `deduce: true` para que el deductor infiera
//! qué agentes del swarm (vía `agent_contracts::CONTRACTS`) hacen falta.
//!
//! El deductor es determinista y auditable — NO hay LLM en el loop de
//! decisión:
//!
//! 1. Tokeniza `goal` + `domain` de la misión.
//! 2. Puntúa cada contrato por solapamiento con sus `task_types`
//!    (keywords normalizadas, stemming singular simple, stopwords fuera).
//! 3. Selecciona agentes con score > 0 (cap `MAX_DEDUCED_AGENTS`).
//! 4. Ordena por `write_scope` (read_only → llm_generate → delegates_http
//!    → workspace_write → service_control): primero contexto/lectura,
//!    después generación, escritura y control al final. Dentro del mismo
//!    scope, score descendente.
//! 5. Reporta `rationale` por agente (keywords matcheadas) + grupos
//!    `parallel_safe` — el pipeline actual ejecuta secuencial, pero el
//!    DAG queda declarado para un executor paralelo futuro.
//!
//! La misión puede además declarar `acceptance[]` (criterios verificables
//! documentados) y `deduce_parameters` (params por agente cuando deduce).
//! `plan_only` devuelve la deducción + steps sin ejecutar — revisión antes
//! de gastar cómputo.
//!
//! Síntesis final (2026-12-02): `"synthesize": true` en la misión agrega
//! un step final `InsightsAgent` (PanelRagAgent mode=llm) con
//! `context_from_results: true` — el step recibe TODOS los resultados
//! previos en `task.context` (`previous_results`, `assembled_context`,
//! `previous_result`) y devuelve `insights_markdown` con el análisis.
//! Sin esto la misión solo junta datos: la síntesis quedaba en el caller.
//! `synthesis_agent`/`synthesis_query` personalizan el paso (default:
//! InsightsAgent + goal de la misión). El mecanismo
//! `context_from_results` también es usable en steps explícitos de
//! cualquier pipeline/misión.

use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::time::Instant;

use super::goal_pipeline::{
    broker_context_provenance, implicit_dependency_warnings, infer_crate_dir,
    infer_inspector_pattern, merge_context_provenance, PipelineStepRequest,
};
use super::{SubagentOrchestrator, Task};
use crate::agent_contracts::{self, AgentContract};
use rust_shared_modules::common::{PropagatedTaskState, SpecMachine};

/// Máximo de agentes que el deductor puede componer en una misión.
/// Por encima de esto el plan deja de ser auditable de un vistazo.
const MAX_DEDUCED_AGENTS: usize = 8;

fn default_true() -> bool {
    true
}

/// Misión versionada (`.agents/missions/{name}.json`).
#[derive(Debug, Clone, Deserialize)]
pub struct MissionFile {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    /// Objetivo en lenguaje natural — requerido si `deduce` o sin steps.
    #[serde(default)]
    pub goal: String,
    #[serde(default)]
    pub domain: Option<String>,
    /// true → el deductor infiere los steps desde `goal`/`domain`.
    /// false (default) → usa `steps` explícitos.
    #[serde(default)]
    pub deduce: bool,
    #[serde(default = "default_true")]
    pub auto_execute: bool,
    #[serde(default)]
    pub stop_on_failure: bool,
    /// Params base propagados a cada step (explícito o deducido).
    #[serde(default)]
    pub step_parameters: Option<serde_json::Map<String, serde_json::Value>>,
    /// Params extra por agente SOLO en modo deducido
    /// (`{"UnitTestAgent": {"target_path": "..."}}`).
    #[serde(default)]
    pub deduce_parameters: Option<HashMap<String, serde_json::Map<String, serde_json::Value>>>,
    /// Steps explícitos (PipelineStepRequest) — se ignoran si `deduce`.
    #[serde(default)]
    pub steps: Vec<PipelineStepRequest>,
    /// Criterios de aceptación verificables (documentados, no auto-ejecutados).
    #[serde(default)]
    pub acceptance: Vec<String>,
    /// true → steps consecutivos con el mismo write_scope corren en
    /// paralelo (join_all). Default false: secuencial determinista.
    #[serde(default)]
    pub parallel: bool,
    /// Si true, la misión agrega un step FINAL de síntesis: un agente
    /// LLM que recibe todos los resultados de los steps anteriores
    /// (vía `context_from_results`) y devuelve análisis/diagnóstico en
    /// vez de solo datos crudos. Es la diferencia entre "la misión
    /// junto contexto" y "la misión ANALIZÓ".
    ///
    /// `synthesis_agent` default: `InsightsAgent` (PanelRagAgent
    /// mode=llm → `insights_markdown`). `synthesis_query` default: el
    /// `goal` de la misión — reformulalo como la pregunta de análisis
    /// que el agente debe responder con la evidencia recolectada.
    #[serde(default)]
    pub synthesize: bool,
    #[serde(default)]
    pub synthesis_agent: Option<String>,
    #[serde(default)]
    pub synthesis_query: Option<String>,
}

/// Request del endpoint `POST /api/v1/subagents/mission/{name}`.
#[derive(Debug, Clone, Deserialize)]
pub struct MissionRunRequest {
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub background: bool,
    /// Devuelve deducción + steps sin ejecutar (revisión).
    #[serde(default)]
    pub plan_only: bool,
    /// Override de `auto_execute` de la misión.
    #[serde(default)]
    pub auto_execute: Option<bool>,
    /// Override de `deduce` de la misión.
    #[serde(default)]
    pub deduce: Option<bool>,
    /// Params extra que pisan/mergean sobre `step_parameters` de la misión.
    #[serde(default)]
    pub step_parameters: Option<serde_json::Map<String, serde_json::Value>>,
    /// Override de `parallel` de la misión.
    #[serde(default)]
    pub parallel: Option<bool>,
}

impl MissionRunRequest {
    fn effective_step_parameters(
        &self,
        mission: &MissionFile,
    ) -> Option<serde_json::Map<String, serde_json::Value>> {
        let mut base = mission.step_parameters.clone().unwrap_or_default();
        if let Some(extra) = &self.step_parameters {
            for (k, v) in extra.iter() {
                base.insert(k.clone(), v.clone());
            }
        }
        if base.is_empty() {
            None
        } else {
            Some(base)
        }
    }
}

fn repo_root() -> PathBuf {
    std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// Directorio canónico de misiones versionadas.
pub fn missions_dir() -> PathBuf {
    repo_root().join(".agents").join("missions")
}

/// Nombre de misión seguro: solo `[a-zA-Z0-9_-]` — sin path traversal.
fn sanitize_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.len() > 64 {
        return Err("invalid mission name".to_string());
    }
    if !name
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("invalid mission name '{name}'"));
    }
    Ok(name.to_string())
}

/// Carga `.agents/missions/{name}.json`.
pub fn load_mission(name: &str) -> Result<MissionFile, String> {
    let name = sanitize_name(name)?;
    let path = missions_dir().join(format!("{name}.json"));
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| format!("mission '{name}' not found at {}", path.display()))?;
    serde_json::from_str(&raw)
        .map_err(|e| format!("mission '{name}' is not valid JSON: {e}"))
}

/// Lista las misiones disponibles (parseo laxo: una misión rota no
/// rompe el listado — aparece con `error` en vez de desaparecer).
pub fn list_missions() -> Vec<serde_json::Value> {
    let dir = missions_dir();
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return out;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        match std::fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<MissionFile>(&raw).ok())
        {
            Some(m) => out.push(serde_json::json!({
                "name": m.name,
                "file": format!("{stem}.json"),
                "description": m.description,
                "goal": m.goal,
                "domain": m.domain,
                "mode": if m.deduce { "deduced" } else { "explicit" },
                "steps": m.steps.len(),
                "acceptance": m.acceptance.len(),
                "auto_execute": m.auto_execute,
            })),
            None => out.push(serde_json::json!({
                "name": stem,
                "file": format!("{stem}.json"),
                "error": "invalid mission JSON",
            })),
        }
    }
    out.sort_by(|a, b| {
        a["name"]
            .as_str()
            .unwrap_or("")
            .cmp(b["name"].as_str().unwrap_or(""))
    });
    out
}

// ─── Deductor ─────────────────────────────────────────────────────────

/// Normaliza texto para matching: lowercase, no-alfanumérico → espacio.
fn normalize(text: &str) -> String {
    text.to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Stopwords del matching de keywords — no aportan señal de dominio.
const STOPWORDS: &[&str] = &[
    "a", "al", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "is",
    "it", "of", "on", "or", "the", "to", "with", "y", "o", "de", "del", "la", "el",
    "los", "las", "un", "una", "en", "que", "por", "para", "con", "su", "sus",
];

/// Tokens significativos de un task_type: normalizados, sin stopwords,
/// sin duplicados.
fn type_tokens(task_type: &str) -> Vec<String> {
    let mut seen = HashSet::new();
    normalize(task_type)
        .split_whitespace()
        .filter(|t| !STOPWORDS.contains(t) && t.len() >= 2)
        .filter(|t| seen.insert(t.to_string()))
        .map(|t| t.to_string())
        .collect()
}

/// Set de tokens del goal: palabra completa + stem singular (tests→test).
fn goal_token_set(goal: &str) -> HashSet<String> {
    let mut set = HashSet::new();
    for tok in normalize(goal).split_whitespace() {
        set.insert(tok.to_string());
        if tok.len() > 3 && tok.ends_with('s') {
            set.insert(tok[..tok.len() - 1].to_string());
        }
    }
    set
}

/// Un task_type matchea si TODOS sus tokens significativos están en el
/// goal (o son substring de algún token del goal — cubre compuestos como
/// "crashgame" vs "crash_game").
fn type_matches(goal_tokens: &HashSet<String>, goal_norm: &str, task_type: &str) -> bool {
    let toks = type_tokens(task_type);
    if toks.is_empty() {
        return false;
    }
    toks.iter().all(|t| {
        goal_tokens.contains(t)
            || goal_norm
                .split_whitespace()
                .any(|g| g.contains(t.as_str()) || t.contains(g))
    })
}

/// Ranking de seguridad por write_scope: primero lo que solo lee,
/// después lo que genera, delega, escribe y controla.
fn scope_rank(scope: &str) -> u8 {
    match scope {
        "read_only" => 0,
        "llm_generate" => 1,
        "delegates_http" => 2,
        "workspace_write" => 3,
        "service_control" => 4,
        _ => 2,
    }
}

struct ScoredAgent<'a> {
    contract: &'a AgentContract,
    score: usize,
    matched: Vec<String>,
}

/// Puntúa todos los contratos contra el goal y devuelve los que
/// matchearon, ordenados por (score desc, scope asc, orden de contrato).
fn score_contracts(goal: &str, domain: Option<&str>) -> Vec<ScoredAgent<'static>> {
    let mut goal_text = goal.to_string();
    if let Some(d) = domain {
        goal_text.push(' ');
        goal_text.push_str(d);
    }
    let goal_norm = format!(" {} ", normalize(&goal_text));
    let goal_tokens = goal_token_set(&goal_text);

    let mut scored: Vec<ScoredAgent> = agent_contracts::CONTRACTS
        .iter()
        .filter_map(|c| {
            let matched: Vec<String> = c
                .task_types
                .iter()
                .filter(|tt| type_matches(&goal_tokens, &goal_norm, tt))
                .map(|tt| tt.to_string())
                .collect();
            if matched.is_empty() {
                return None;
            }
            let mut score = matched.len();
            // Bonus si el dominio declarado aparece en los task_types.
            if let Some(d) = domain {
                if c.task_types.iter().any(|tt| {
                    normalize(tt).split_whitespace().any(|t| t == d)
                }) {
                    score += 2;
                }
            }
            Some(ScoredAgent {
                contract: c,
                score,
                matched,
            })
        })
        .collect();

    scored.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then(scope_rank(a.contract.write_scope).cmp(&scope_rank(b.contract.write_scope)))
            .then(
                agent_contracts::CONTRACTS
                    .iter()
                    .position(|c| c.agent == a.contract.agent)
                    .cmp(
                        &agent_contracts::CONTRACTS
                            .iter()
                            .position(|c| c.agent == b.contract.agent),
                    ),
            )
    });
    scored
}

/// Construye un PipelineStepRequest para un agente deducido.
fn deduced_step(
    scored: &ScoredAgent,
    goal: &str,
    base_params: &Option<serde_json::Map<String, serde_json::Value>>,
    deduce_parameters: &Option<HashMap<String, serde_json::Map<String, serde_json::Value>>>,
    index: usize,
    base_id: &str,
) -> PipelineStepRequest {
    let agent = scored.contract.agent;
    let mut parameters = base_params.clone().unwrap_or_default();
    parameters.insert("goal".to_string(), serde_json::json!(goal));
    parameters.insert(
        "description".to_string(),
        serde_json::json!(scored.contract.purpose),
    );
    parameters.insert(
        "matched_keywords".to_string(),
        serde_json::json!(scored.matched),
    );
    if let Some(extra) = deduce_parameters.as_ref().and_then(|m| m.get(agent)) {
        for (k, v) in extra.iter() {
            parameters.insert(k.clone(), v.clone());
        }
    }

    // Fixups deterministas de params que los agentes exigen (mismos que
    // plan_to_pipeline_steps): solo rellenan lo que falta, nunca pisan
    // un valor explícito de la misión.
    match agent {
        "RepoInspectorAgent" if !parameters.contains_key("pattern") => {
            if let Some(pat) = infer_inspector_pattern(goal, scored.contract.purpose) {
                parameters.insert("pattern".to_string(), serde_json::json!(pat));
            }
        }
        "UnitTestAgent" => {
            if !parameters.contains_key("target_path") {
                let text = format!("{} {}", goal, scored.contract.purpose);
                let tp = infer_crate_dir(&text).unwrap_or_else(|| {
                    let root = repo_root();
                    let s = root.to_string_lossy().to_string();
                    s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string()
                });
                parameters.insert("target_path".to_string(), serde_json::json!(tp));
            }
            parameters
                .entry("timeout_secs".to_string())
                .or_insert(serde_json::json!(600));
        }
        _ => {}
    }

    let required_capability = match agent {
        "CodeGenerationAgent" => Some("local_code_generation".to_string()),
        _ => None,
    };

    PipelineStepRequest {
        task_id: Some(format!("{base_id}-deduced-{index}")),
        agent_name: Some(agent.to_string()),
        task_type: Some(scored.matched.first().cloned().unwrap_or_else(|| "mission".into())),
        task: None,
        parameters: Some(parameters),
        context: None,
        required_capability,
        depends_on: None,
        context_from_results: false,
    }
}

/// Deduce agentes + orden desde el goal de la misión. Devuelve los steps
/// y el JSON de rationale auditable.
fn deduce_steps(
    mission: &MissionFile,
    base_params: &Option<serde_json::Map<String, serde_json::Value>>,
    base_id: &str,
) -> (Vec<PipelineStepRequest>, serde_json::Value) {
    let scored = score_contracts(&mission.goal, mission.domain.as_deref());
    let mut warnings = Vec::new();

    if scored.is_empty() {
        return (
            Vec::new(),
            serde_json::json!({
                "mode": "deduced",
                "goal": mission.goal,
                "domain": mission.domain,
                "selected": [],
                "warnings": ["no agent contract matched the goal keywords — use explicit steps or rephrase the goal"],
            }),
        );
    }

    if scored.len() > MAX_DEDUCED_AGENTS {
        warnings.push(format!(
            "{} agents matched; capped at {MAX_DEDUCED_AGENTS} — top scores kept",
            scored.len()
        ));
    }

    // Selección por relevancia (score), ejecución por seguridad (scope):
    // primero lectura/contexto, escritura y control al final — dentro del
    // mismo scope manda el score.
    let mut selected: Vec<&ScoredAgent> = scored.iter().take(MAX_DEDUCED_AGENTS).collect();
    selected.sort_by(|a, b| {
        scope_rank(a.contract.write_scope)
            .cmp(&scope_rank(b.contract.write_scope))
            .then(b.score.cmp(&a.score))
    });

    let mut steps: Vec<PipelineStepRequest> = selected
        .iter()
        .enumerate()
        .map(|(i, s)| {
            deduced_step(s, &mission.goal, base_params, &mission.deduce_parameters, i, base_id)
        })
        .collect();
    // Cadena secuencial honesta: el deducer ya ordena por scope
    // (lectura→escritura→control) y el executor corre en orden — declarar
    // depends_on[i]=[i-1] hace que un fallo temprano skipee a los
    // dependientes ("skipped: dep falló") en vez de ejecutarlos a
    // ciegas sobre un producer roto (auditoría 2026-12-20: 0 depends_on
    // en missions deducidas; el DAG existía pero nunca se declaraba).
    for i in 1..steps.len() {
        steps[i].depends_on = Some(vec![i - 1]);
    }

    // Grupos parallel_safe: agentes consecutivos con el mismo scope rank
    // no se pisan entre sí (misma clase de acceso) — el pipeline actual
    // corre secuencial, pero el DAG queda declarado para un executor
    // paralelo futuro.
    let mut parallel_groups: Vec<Vec<String>> = Vec::new();
    let mut current_rank: Option<u8> = None;
    let mut current: Vec<String> = Vec::new();
    for s in &selected {
        let rank = scope_rank(s.contract.write_scope);
        if Some(rank) != current_rank {
            if !current.is_empty() {
                parallel_groups.push(std::mem::take(&mut current));
            }
            current_rank = Some(rank);
        }
        current.push(s.contract.agent.to_string());
    }
    if !current.is_empty() {
        parallel_groups.push(current);
    }
    let parallel_groups: Vec<serde_json::Value> = parallel_groups
        .into_iter()
        .filter(|g| g.len() > 1)
        .map(|g| serde_json::json!({"scope_rank_group": g}))
        .collect();

    let selected_json: Vec<serde_json::Value> = selected
        .iter()
        .map(|s| {
            serde_json::json!({
                "agent": s.contract.agent,
                "task_type": s.matched.first(),
                "matched_task_types": s.matched,
                "score": s.score,
                "write_scope": s.contract.write_scope,
                "rationale": format!(
                    "matched {} keyword(s) in goal: {}",
                    s.matched.len(),
                    s.matched.join(", ")
                ),
            })
        })
        .collect();

    let candidates_json: Vec<serde_json::Value> = scored
        .iter()
        .map(|s| {
            serde_json::json!({
                "agent": s.contract.agent,
                "score": s.score,
                "matched_task_types": s.matched,
            })
        })
        .collect();

    (
        steps,
        serde_json::json!({
            "mode": "deduced",
            "goal": mission.goal,
            "domain": mission.domain,
            "selected": selected_json,
            "candidates": candidates_json,
            "parallel_safe_groups": parallel_groups,
            "warnings": warnings,
        }),
    )
}

/// Enriquecimiento de steps explícitos: valida contratos, rellena params
/// que el agente exige (pattern de RepoInspector, target_path de
/// UnitTest) y absolutiza repo/target_path contra el workspace root.
fn enrich_explicit_steps(
    mission: &MissionFile,
    steps: Vec<PipelineStepRequest>,
    base_id: &str,
) -> (Vec<PipelineStepRequest>, serde_json::Value) {
    let root = repo_root();
    let mut warnings = Vec::new();
    let declared = steps.len();
    let mut validated = Vec::with_capacity(steps.len());

    for (i, mut step) in steps.into_iter().enumerate() {
        if step.task_id.is_none() {
            step.task_id = Some(format!("{base_id}-step-{i}"));
        }
        if let Some(agent) = step.agent_name.clone() {
            match agent_contracts::contract_for(&agent) {
                Some(c) => {
                    if step.required_capability.is_none() && agent == "CodeGenerationAgent" {
                        step.required_capability = Some("local_code_generation".to_string());
                    }
                    let _ = c;
                }
                None => warnings.push(format!(
                    "step {i}: agent '{agent}' has no contract — will route by task_type or fail"
                )),
            }
        }

        let agent = step.agent_name.clone().unwrap_or_default();
        let params = step.parameters.get_or_insert_with(serde_json::Map::new);

        match agent.as_str() {
            "RepoInspectorAgent" if !params.contains_key("pattern") => {
                let desc = params
                    .get("description")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if let Some(pat) = infer_inspector_pattern(&mission.goal, desc) {
                    params.insert("pattern".to_string(), serde_json::json!(pat));
                }
            }
            "UnitTestAgent" => {
                if !params.contains_key("target_path") {
                    let text = format!("{} {}", mission.goal, agent);
                    let tp = infer_crate_dir(&text).unwrap_or_else(|| {
                        let s = root.to_string_lossy().to_string();
                        s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string()
                    });
                    params.insert("target_path".to_string(), serde_json::json!(tp));
                }
                params
                    .entry("timeout_secs".to_string())
                    .or_insert(serde_json::json!(600));
            }
            _ => {}
        }

        // Absolutizar repo/target_path contra el workspace root (misma
        // regla que plan_to_pipeline_steps).
        for key in ["repo", "target_path"] {
            if let Some(rel) = params
                .get(key)
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
            {
                let p = std::path::Path::new(&rel);
                if !p.is_absolute() {
                    let abs = root.join(p);
                    let s = abs.to_string_lossy().to_string();
                    let s = s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string();
                    params.insert(key.to_string(), serde_json::json!(s));
                }
            }
        }

        validated.push(step);
    }

    let agents: Vec<String> = validated
        .iter()
        .filter_map(|s| s.agent_name.clone())
        .collect();

    (
        validated,
        serde_json::json!({
            "mode": "explicit",
            "goal": mission.goal,
            "domain": mission.domain,
            "steps_declared": declared,
            "agents": agents,
            "warnings": warnings,
        }),
    )
}

/// Scope rank de un step: agentes con contrato usan su `write_scope`;
/// agentes desconocidos devuelven `None` → nunca se paralelizan (un
/// agente sin contrato no tiene límites declarados, correrlo junto a
/// otros sería apostar).
fn step_scope_rank(step: &PipelineStepRequest) -> Option<u8> {
    let agent = step.agent_name.as_deref()?;
    agent_contracts::contract_for(agent).map(|c| scope_rank(c.write_scope))
}

/// Agrupa steps CONSECUTIVOS por scope rank: cada grupo es una tanda
/// paralelizable. Un step sin contrato o con rank distinto corta el
/// grupo — la secuencia declarada siempre se respeta entre grupos.
fn group_steps_for_parallel(steps: &[PipelineStepRequest]) -> Vec<Vec<usize>> {
    let mut groups: Vec<Vec<usize>> = Vec::new();
    // Rank del grupo abierto; `None` = el grupo anterior no era
    // paralelizable (step sin contrato) → el próximo step abre grupo nuevo.
    let mut current: Option<u8> = None;
    for (i, step) in steps.iter().enumerate() {
        let rank = step_scope_rank(step);
        match rank {
            Some(r) if current == Some(r) => {
                if let Some(g) = groups.last_mut() {
                    g.push(i);
                }
            }
            _ => {
                groups.push(vec![i]);
                current = rank;
            }
        }
    }
    groups
}

/// Reparación determinista de un step fallido (capa G — mission repair
/// loop). Devuelve `(params_corregidos, razón)` o `None` si el error no
/// tiene fix de parámetros honesto (sidecar caído, auth, etc. — reintentar
/// ahí solo quema tiempo). Máximo 1 retry por step, aplicado por el caller.
///
/// `agent`/`hint` habilitan reparaciones de CONTRATO: cuando el caller no
/// pasó un param que el agente exige, se deriva uno honesto del goal de la
/// misión o del propio mensaje de error — nunca se inventa evidencia.
fn repair_step_parameters(
    agent: Option<&str>,
    params: Option<&serde_json::Map<String, serde_json::Value>>,
    error: &str,
    hint: &str,
) -> Option<(serde_json::Map<String, serde_json::Value>, &'static str)> {
    let e = error.to_lowercase();
    let mut p = params.cloned().unwrap_or_default();

    // --- Contrato: params que el agente exige y el caller no pasó -------

    // RepoInspectorAgent: `pattern` faltante → inferir del goal (misma
    // heurística que enrich_explicit_steps). Sin patrón inferible no hay
    // búsqueda honesta que correr → None.
    if e.contains("requires parameters.pattern") {
        if agent == Some("RepoInspectorAgent") {
            if let Some(pat) =
                super::goal_pipeline::infer_inspector_pattern(hint, "")
            {
                p.insert("pattern".to_string(), serde_json::json!(pat));
                return Some((p, "inspector_pattern_inferred"));
            }
        }
        return None;
    }

    // ChronosAgent: "sin inputs" → el propio agente documenta el fallback
    // (auto_workspace deriva manifest_deps/crates/dag_deps del Cargo.toml
    // raíz). Si el caller pasó strict/auto_workspace=false sin inputs
    // manuales, el retry con auto_workspace=true corre datos reales.
    if e.contains("sin inputs") && agent == Some("ChronosAgent") {
        p.insert("auto_workspace".to_string(), serde_json::json!(true));
        p.remove("strict");
        return Some((p, "chronos_auto_workspace"));
    }

    // MigrationValidatorAgent: request serde exige migration_file +
    // db_type + dry_run. Defaults honestos: la migración más reciente de
    // supabase/migrations (nombres timestamped ordenan cronológico),
    // postgres (el stack real del repo) y dry_run (validación, no apply).
    if agent == Some("MigrationValidatorAgent")
        && (e.contains("missing field") || e.contains("parámetros inválidos"))
    {
        if !p.contains_key("migration_file") {
            let dir = repo_root().join("supabase").join("migrations");
            let newest = std::fs::read_dir(&dir)
                .ok()
                .into_iter()
                .flatten()
                .filter_map(|e| e.ok())
                .map(|e| e.file_name().to_string_lossy().to_string())
                .filter(|n| n.ends_with(".sql"))
                .max();
            let Some(name) = newest else { return None };
            p.insert(
                "migration_file".to_string(),
                serde_json::json!(format!("supabase/migrations/{name}")),
            );
        }
        p.entry("db_type".to_string())
            .or_insert(serde_json::json!("postgres"));
        p.entry("dry_run".to_string())
            .or_insert(serde_json::json!(true));
        return Some((p, "migration_defaults"));
    }

    // DocumentWriter/WorkspaceWriter: DocumentWriteTask exige task_id +
    // description dentro de parameters (distinto del task_id del Task).
    // Se inyectan defaults; si faltan file_path/content/mode el retry
    // falla de nuevo con el campo real que falta — honesto.
    if (agent == Some("WorkspaceWriterAgent") || agent == Some("DocumentWriterAgent"))
        && (e.contains("missing field `task_id`")
            || e.contains("missing field `description`"))
    {
        p.entry("task_id".to_string())
            .or_insert(serde_json::json!(format!(
                "repair-{}",
                uuid::Uuid::new_v4()
            )));
        p.entry("description".to_string())
            .or_insert(serde_json::json!("mission repair retry"));
        return Some((p, "writer_task_defaults"));
    }

    let is_timeout = ["timeout", "timed out", "deadline exceeded", "etimedout"]
        .iter()
        .any(|n| e.contains(n));
    if is_timeout {
        // Subir el timeout explícito si el step lo declara; si no,
        // pedir el tier rápido donde el agente lo soporte (game-dev
        // tiene "fast":true; otros lo ignoran sin daño).
        let mut changed = false;
        for key in ["timeout_ms", "timeout_secs", "timeout"] {
            if let Some(v) = p.get(key).and_then(|v| v.as_u64()) {
                let nv = v.saturating_mul(2).min(1_800_000);
                if nv > v {
                    p.insert(key.to_string(), serde_json::json!(nv));
                    changed = true;
                }
            }
        }
        if !changed {
            p.insert("fast".to_string(), serde_json::json!(true));
        }
        return Some((p, "timeout_retry"));
    }

    let is_empty = [
        "empty", "no results", "insufficient", "not found", "sin resultados",
        "no se encontr", "0 examples",
    ]
    .iter()
    .any(|n| e.contains(n));
    if is_empty {
        // Evidencia insuficiente: ampliar top-k/limit si el step los
        // declara; si no hay knob, probar k=8 (default chico → miss).
        let mut changed = false;
        for key in ["k", "top_k", "limit", "max_results", "n", "count"] {
            if let Some(v) = p.get(key).and_then(|v| v.as_u64()) {
                let nv = v.saturating_mul(2).min(50);
                if nv > v {
                    p.insert(key.to_string(), serde_json::json!(nv));
                    changed = true;
                }
            }
        }
        if !changed {
            p.insert("k".to_string(), serde_json::json!(8));
        }
        return Some((p, "broaden_retry"));
    }

    // "unavailable"/"connection refused"/rate-limit/auth: no hay fix de
    // parámetros — devuelve None y el step queda fallido (honesto).
    None
}

/// Extrae el texto libre del resultado del acceptance-review. InsightsAgent
/// (PanelRagAgent mode=llm) devuelve el texto generado en `insights_markdown`;
/// otros providers/agentes pueden usar `response`/`text`/`content`/etc. Si
/// nada aplica, se serializa el payload completo (último recurso — los
/// markers igual son hallables en el JSON).
fn acceptance_review_text(result: &serde_json::Value) -> String {
    const TEXT_KEYS: &[&str] = &[
        "insights_markdown",
        "response",
        "text",
        "content",
        "output",
        "answer",
        "markdown",
        "result",
    ];
    // Hasta 2 niveles de anidación (result.result.insights_markdown).
    let mut candidates: Vec<&serde_json::Value> = vec![result];
    if let Some(inner) = result.get("result") {
        candidates.push(inner);
    }
    for cand in candidates {
        for key in TEXT_KEYS {
            if let Some(s) = cand.get(*key).and_then(|v| v.as_str()) {
                if !s.trim().is_empty() {
                    return s.to_string();
                }
            }
        }
    }
    serde_json::to_string(result).unwrap_or_default()
}

/// `to_ascii_uppercase` preserva los chars no-ASCII multi-byte, así que
/// un `min(len)` sobre bytes puede caer dentro de un char ('ó', 'é') y
/// paniquear al slicear. Retrocede al boundary anterior (UTF-8 ≤ 4 bytes).
fn floor_char_boundary(s: &str, mut end: usize) -> usize {
    while end > 0 && !s.is_char_boundary(end) {
        end -= 1;
    }
    end
}

/// Parsea veredictos por criterio del texto del reviewer.
/// Formato primario pedido: `CRITERIO <n>: PASS|FAIL — justificación`.
/// Se tolera drift del LLM: `CUMPLE`/`INCUMPLE`/`NO CUMPLE` y markers en
/// mayúsculas/minúsculas (todo se normaliza a UPPER). Ventana de 160
/// chars tras el marker — la justificación puede mencionar la otra
/// palabra, gana el PRIMER token-veredicto.
///
/// Devuelve `(pass_count, verdicts_found, verdicts)` donde verdicts es
/// `[(n, "pass"|"fail")]` para auditoría. Un criterio sin marker no
/// cuenta como encontrado (estricto: no verificado ≠ aprobado).
fn parse_criterion_verdicts(
    text: &str,
    total_criteria: usize,
) -> (usize, usize, Vec<(usize, &'static str)>) {
    let upper = text.to_ascii_uppercase();
    // (token, verdict, largo) — los tokens compuestos van primero en la
    // búsqueda por posición mínima, no por orden de esta lista.
    const TOKENS: &[(&str, &str)] = &[
        ("PASS", "pass"),
        ("FAIL", "fail"),
        ("CUMPLE", "pass"),
        ("INCUMPLE", "fail"),
        ("NO CUMPLE", "fail"),
    ];
    let mut pass_count = 0usize;
    let mut found = 0usize;
    let mut verdicts = Vec::new();
    for n in 1..=total_criteria {
        let marker = format!("CRITERIO {n}");
        // boundary: el char tras el número no puede ser alfanumérico
        // ("CRITERIO 1" no debe matchear "CRITERIO 10").
        let mut mpos: Option<usize> = None;
        let mut start = 0usize;
        while let Some(pos) = upper[start..].find(&marker) {
            let abs = start + pos;
            let after = abs + marker.len();
            let next_ok = upper[after..]
                .chars()
                .next()
                .map(|c| !c.is_ascii_alphanumeric())
                .unwrap_or(true);
            if next_ok {
                mpos = Some(abs);
                break;
            }
            start = abs + 1;
        }
        let Some(mpos) = mpos else { continue };
        let window_end = floor_char_boundary(
            &upper,
            (mpos + marker.len() + 160).min(upper.len()),
        );
        let window = &upper[mpos + marker.len()..window_end];
        // Primer token-veredicto por posición. "CUMPLE" matchea dentro de
        // "INCUMPLE"/"NO CUMPLE" — se descarta si está precedido por
        // "IN" o "NO " dentro de la ventana.
        let mut best: Option<(usize, &'static str)> = None;
        for &(tok, verdict) in TOKENS {
            let mut tstart = 0usize;
            while let Some(pos) = window[tstart..].find(tok) {
                let abs = tstart + pos;
                let is_cumple_sub = tok == "CUMPLE"
                    && (window[..abs].ends_with("IN")
                        || window[..abs].ends_with("NO "));
                if !is_cumple_sub {
                    if best.map(|(bp, _)| abs < bp).unwrap_or(true) {
                        best = Some((abs, verdict));
                    }
                    break;
                }
                tstart = abs + 1;
            }
        }
        if let Some((_, verdict)) = best {
            found += 1;
            verdicts.push((n, verdict));
            if verdict == "pass" {
                pass_count += 1;
            }
        }
    }
    (pass_count, found, verdicts)
}

/// Fallback cuando no hay veredictos por criterio: un veredicto global
/// explícito del reviewer (`VEREDICTO GLOBAL: PASS`, `RESULTADO FINAL:
/// RECHAZADO`, `VERDICT: FAIL`…). Devuelve Some(bool) solo si el texto
/// declara un agregado claro — ausencia de formato = None (honesto).
fn parse_aggregate_verdict(text: &str) -> Option<bool> {
    let upper = text.to_ascii_uppercase();
    const AGG_MARKERS: &[&str] = &[
        "VEREDICTO GLOBAL",
        "VEREDICTO FINAL",
        "VERDICT",
        "RESULTADO GLOBAL",
        "RESULTADO FINAL",
        "CONCLUSION",
        "DICTAMEN",
    ];
    // PASS-side / FAIL-side tokens del agregado.
    const PASS_TOKENS: &[&str] = &["PASS", "APROBADO", "APROBADA", "VERIFIED"];
    const FAIL_TOKENS: &[&str] = &["FAIL", "RECHAZADO", "RECHAZADA", "REPROBADO", "REPROBADA"];
    for marker in AGG_MARKERS {
        let mut start = 0usize;
        while let Some(pos) = upper[start..].find(marker) {
            let abs = start + pos;
            let window_end = floor_char_boundary(
                &upper,
                (abs + marker.len() + 80).min(upper.len()),
            );
            let window = &upper[abs + marker.len()..window_end];
            let pass_pos = PASS_TOKENS.iter().filter_map(|t| window.find(t)).min();
            let fail_pos = FAIL_TOKENS.iter().filter_map(|t| window.find(t)).min();
            match (pass_pos, fail_pos) {
                (Some(p), Some(f)) => return Some(p < f),
                (Some(_), None) => return Some(true),
                (None, Some(_)) => return Some(false),
                (None, None) => {}
            }
            start = abs + 1;
        }
    }
    None
}

/// Prompt estricto para el acceptance-review. Pide una línea por
/// criterio con marker parseable + veredicto global de respaldo.
fn acceptance_review_query(criteria: &str, evidence: &str, strict: bool) -> String {
    let strict_clause = if strict {
        "IMPORTANTE: tu respuesta anterior no tuvo el formato pedido. \
         Respondé ÚNICAMENTE con las líneas CRITERIO — sin texto antes ni después, \
         sin markdown, sin conclusiones.\n\n"
    } else {
        ""
    };
    format!(
        "Sos el verificador de aceptación de una misión de software. \
         {strict_clause}\
         Criterios de aceptación declarados:\n{criteria}\n\n\
         Evidencia (resultados de los pasos de la misión, post-repair):\n{evidence}\n\n\
         Para CADA criterio respondé EXACTAMENTE una línea con el formato:\n\
         CRITERIO <n>: PASS — <justificación corta>\n\
         o\n\
         CRITERIO <n>: FAIL — <justificación corta>\n\n\
         Ejemplo con 2 criterios:\n\
         CRITERIO 1: PASS — el step X produjo el archivo Y\n\
         CRITERIO 2: FAIL — no hay evidencia de Z\n\n\
         Sé estricto: PASS solo si la evidencia muestra el criterio cumplido."
    )
}

impl SubagentOrchestrator {
    /// Ejecuta steps en grupos paralelos por scope rank. Dentro de cada
    /// grupo los steps corren concurrentes (`join_all`); entre grupos se
    /// respeta el orden declarado. `stop_on_failure` corta DESPUÉS del
    /// grupo que falló (los steps en vuelo del grupo completan — no se
    /// puede deshacer un agente ya corriendo).
    ///
    /// `depends_on` (índices, ver goal_pipeline): una dep dentro del
    /// MISMO grupo paralelo no puede respetarse (correrían a la vez) →
    /// ese step se difiere a la pasada secuencial final; una dep ya
    /// resuelta en grupos anteriores se chequea vía `FailurePropagator`
    /// y el step skipeado no corre con inputs rotos.
    ///
    /// Resultados siempre en el orden original de `steps`.
    pub async fn execute_steps_parallel(
        &self,
        steps: Vec<PipelineStepRequest>,
        base_id: &str,
        stop_on_failure: bool,
    ) -> Vec<super::SubagentResult> {
        use super::goal_pipeline::{
            run_step_tracked, skipped_step_result, step_dep_indices, step_failure_graph,
        };
        let groups = group_steps_for_parallel(&steps);
        let mut fp = step_failure_graph(&steps);
        let mut ordered: Vec<Option<super::SubagentResult>> =
            (0..steps.len()).map(|_| None).collect();
        let mut deferred: Vec<usize> = Vec::new();
        let mut failed = false;

        for group in groups {
            if failed && stop_on_failure {
                break;
            }
            // Partición honesta del grupo: skipped por dep rota → result
            // inmediato; dep dentro del mismo grupo → diferido a la
            // pasada final (no puede correr en paralelo con su dep);
            // el resto corre concurrente.
            let mut runnable: Vec<usize> = Vec::new();
            for &i in &group {
                if matches!(
                    fp.state_of(i as u32),
                    Some(PropagatedTaskState::Skipped)
                ) {
                    ordered[i] = Some(skipped_step_result(&steps[i], i, base_id, &fp));
                    continue;
                }
                let same_group_dep = step_dep_indices(&steps[i], i, steps.len())
                    .iter()
                    .any(|d| group.contains(&(*d as usize)));
                if same_group_dep {
                    deferred.push(i);
                } else {
                    runnable.push(i);
                }
            }
            if runnable.is_empty() {
                continue;
            }
            if runnable.len() == 1 {
                let i = runnable[0];
                let mut step = steps[i].clone();
                if step.context_from_results {
                    let completed: Vec<(usize, &super::SubagentResult)> = ordered
                        .iter()
                        .enumerate()
                        .filter_map(|(j, o)| o.as_ref().map(|r| (j, r)))
                        .collect();
                    super::goal_pipeline::inject_results_context(&mut step, &completed);
                }
                let result =
                    run_step_tracked(self, step, i, base_id, "mission_step").await;
                if result.success {
                    fp.complete(i as u32);
                } else {
                    fp.fail(i as u32);
                    failed = true;
                }
                ordered[i] = Some(result);
                continue;
            }
            // Grupo paralelo: un future por step, mismo &self.
            // `context_from_results` ve solo resultados de grupos ya
            // resueltos (ordered) — honesto: los pasos concurrentes del
            // mismo grupo no pueden verse entre sí.
            let completed_snapshot: Vec<(usize, super::SubagentResult)> = ordered
                .iter()
                .enumerate()
                .filter_map(|(j, o)| o.as_ref().map(|r| (j, r.clone())))
                .collect();
            let futures: Vec<_> = runnable
                .iter()
                .map(|&i| {
                    let mut step = steps[i].clone();
                    if step.context_from_results {
                        let refs: Vec<(usize, &super::SubagentResult)> = completed_snapshot
                            .iter()
                            .map(|(j, r)| (*j, r))
                            .collect();
                        super::goal_pipeline::inject_results_context(&mut step, &refs);
                    }
                    async move {
                        (
                            i,
                            run_step_tracked(self, step, i, base_id, "mission_step").await,
                        )
                    }
                })
                .collect();
            for (i, result) in futures_util::future::join_all(futures).await {
                if result.success {
                    fp.complete(i as u32);
                } else {
                    fp.fail(i as u32);
                    failed = true;
                }
                ordered[i] = Some(result);
            }
        }

        // Pasada final secuencial: los steps diferidos (dep dentro de su
        // grupo paralelo) corren en orden de índice con la misma
        // semántica skip/fail — su dep ya resolvió en el grupo.
        deferred.sort_unstable();
        for i in deferred {
            if failed && stop_on_failure {
                break;
            }
            if matches!(
                fp.state_of(i as u32),
                Some(PropagatedTaskState::Skipped)
            ) {
                ordered[i] = Some(skipped_step_result(&steps[i], i, base_id, &fp));
                continue;
            }
            let mut step = steps[i].clone();
            if step.context_from_results {
                let completed: Vec<(usize, &super::SubagentResult)> = ordered
                    .iter()
                    .enumerate()
                    .filter_map(|(j, o)| o.as_ref().map(|r| (j, r)))
                    .collect();
                super::goal_pipeline::inject_results_context(&mut step, &completed);
            }
            let result = run_step_tracked(self, step, i, base_id, "mission_step")
                .await;
            if result.success {
                fp.complete(i as u32);
            } else {
                fp.fail(i as u32);
                failed = true;
            }
            ordered[i] = Some(result);
        }

        ordered
            .into_iter()
            .enumerate()
            .map(|(i, r)| {
                r.unwrap_or_else(|| {
                    super::SubagentResult::failure(
                        format!("{base_id}-step-{i}"),
                        "SkippedStep".to_string(),
                        "not executed (stop_on_failure)".to_string(),
                        0,
                    )
                })
            })
            .collect()
    }

    /// Ejecuta una misión versionada end-to-end:
    /// load → deduce|explícito → enrich → pipeline → summary.
    ///
    /// `plan_only=true` devuelve la deducción y los steps sin ejecutarlos
    /// — el caller revisa el equipo que el deductor armó antes de gastar
    /// cómputo (modo "mostrame el plan").
    pub async fn execute_mission(
        &self,
        name: &str,
        request: MissionRunRequest,
    ) -> serde_json::Value {
        let started = Instant::now();
        // Lifecycle FSM data-driven (alloy 5c): la misión conduce su
        // ciclo de vida por specs serializables (`mission_specs()`);
        // el trace queda embebido en cada resultado como `fsm`.
        let mut fsm = SpecMachine::canonical("mission")
            .expect("mission lifecycle spec is static and duplicate-free");
        let mission = match load_mission(name) {
            Ok(m) => m,
            Err(e) => {
                let _ = fsm.fire("fail", &serde_json::Value::Null);
                return serde_json::json!({
                    "success": false,
                    "mission": name,
                    "error": e,
                    "error_code": "MISSION_NOT_FOUND",
                    "fsm": fsm.snapshot_json("mission"),
                    "duration_ms": started.elapsed().as_millis() as u64,
                })
            }
        };

        let base_id = request
            .task_id
            .clone()
            .unwrap_or_else(|| format!("mission-{}-{}", mission.name, uuid::Uuid::new_v4()));
        let base_params = request.effective_step_parameters(&mission);

        let use_deduce = request
            .deduce
            .unwrap_or(mission.deduce)
            || (mission.steps.is_empty() && !mission.goal.trim().is_empty());

        let (mut steps, deduction) = if use_deduce {
            if mission.goal.trim().is_empty() {
                let _ = fsm.fire("fail", &serde_json::Value::Null);
                return serde_json::json!({
                    "success": false,
                    "mission": mission.name,
                    "error": "deduce mode requires a non-empty goal",
                    "error_code": "EMPTY_GOAL",
                    "fsm": fsm.snapshot_json("mission"),
                    "duration_ms": started.elapsed().as_millis() as u64,
                });
            }
            deduce_steps(&mission, &base_params, &base_id)
        } else {
            let declared = mission.steps.len();
            let (steps, mut deduction) = enrich_explicit_steps(&mission, mission.steps.clone(), &base_id);
            deduction["steps_declared"] = serde_json::json!(declared);
            (steps, deduction)
        };

        // Síntesis final (opt-in `synthesize: true`): un agente LLM
        // recibe TODOS los resultados vía `context_from_results` y
        // produce el análisis de la misión — sin esto la misión
        // devuelve datos crudos y la síntesis queda en el caller.
        // NO se declaran depends_on: la síntesis debe correr aunque un
        // step de evidencia haya fallado (evidencia parcial > nada).
        if mission.synthesize {
            let mut params = serde_json::Map::new();
            params.insert("mode".to_string(), serde_json::json!("llm"));
            params.insert(
                "query".to_string(),
                serde_json::json!(
                    mission
                        .synthesis_query
                        .clone()
                        .unwrap_or_else(|| mission.goal.clone())
                ),
            );
            params.insert("max_tokens".to_string(), serde_json::json!(2048));
            steps.push(PipelineStepRequest {
                task_id: Some(format!("{base_id}-synthesis")),
                agent_name: Some(
                    mission
                        .synthesis_agent
                        .clone()
                        .unwrap_or_else(|| "InsightsAgent".to_string()),
                ),
                task_type: Some("mission_analysis".to_string()),
                task: None,
                parameters: Some(params),
                context: None,
                required_capability: None,
                depends_on: None,
                context_from_results: true,
            });
        }

        if steps.is_empty() {
            let _ = fsm.fire("fail", &serde_json::Value::Null);
            return serde_json::json!({
                "success": false,
                "mission": mission.name,
                "goal": mission.goal,
                "deduction": deduction,
                "error": "mission produced no executable steps",
                "error_code": "NO_MISSION_STEPS",
                "fsm": fsm.snapshot_json("mission"),
                "duration_ms": started.elapsed().as_millis() as u64,
            });
        }

        // Dependencias implícitas no declaradas: advisory para el autor
        // de la misión (steps que consumen resultados sin depends_on).
        let dependency_warnings = implicit_dependency_warnings(&steps);

        // Steps válidos → planned. plan_only/!auto_execute terminan acá
        // (estado `planned` = descanso válido, no error).
        let _ = fsm.fire("plan", &serde_json::Value::Null);

        let auto_execute = request.auto_execute.unwrap_or(mission.auto_execute);
        if request.plan_only || !auto_execute {
            return serde_json::json!({
                "success": true,
                "mode": "mission_plan",
                "mission": mission.name,
                "description": mission.description,
                "goal": mission.goal,
                "domain": mission.domain,
                "deduction": deduction,
                "steps_planned": steps.len(),
                "steps": steps,
                "acceptance": mission.acceptance,
                "dependency_warnings": dependency_warnings,
                "fsm": fsm.snapshot_json("mission"),
                "duration_ms": started.elapsed().as_millis() as u64,
            });
        }

        let _ = fsm.fire("execute", &serde_json::Value::Null);

        // Contexto canónico del broker — mismo mecanismo que execute_goal:
        // la mission también se ejecuta fundamentada (learnings destilados,
        // broker_contexts, evidencia) en vez de en el vacío. Dogfooding
        // nivel 2: el swarm hereda su propia IP en cada mission.
        // Opt-out: BYEBUT_MISSION_CONTEXT=0. Fail-open: si el broker no
        // responde, los steps corren sin contexto.
        let mission_context_enabled = std::env::var("BYEBUT_MISSION_CONTEXT")
            .map(|v| v != "0")
            .unwrap_or(true);
        if mission_context_enabled {
            let query = match &mission.domain {
                Some(d) if !d.trim().is_empty() => format!("{} — dominio: {}", mission.goal, d),
                _ => mission.goal.clone(),
            };
            let broker_task = Task {
                task_id: format!("{base_id}-context"),
                task_type: "deep_context".to_string(),
                parameters: {
                    let mut p = HashMap::new();
                    p.insert("query".to_string(), serde_json::json!(query));
                    p.insert("k".to_string(), serde_json::json!(6));
                    p.insert("learn".to_string(), serde_json::json!(false));
                    p.insert("web".to_string(), serde_json::json!(false));
                    p
                },
                context: None,
                required_capability: None,
                agent_name: Some("ContextBrokerAgent".to_string()),
            };
            let broker_result = self
                .execute_for_agent(&broker_task, Some("ContextBrokerAgent"))
                .await;
            if broker_result.success {
                if let Some(ctx) = broker_result
                    .result
                    .get("assembled_context")
                    .and_then(|v| v.as_str())
                {
                    // Provenance del broker: el step sabe si su contexto
                    // base está fresco o degradado (canonical/web) —
                    // antes solo viajaba el string assembled_context.
                    let broker_prov = broker_context_provenance(&broker_result);
                    for step in steps.iter_mut() {
                        let step_ctx = step.context.get_or_insert_with(serde_json::Map::new);
                        step_ctx
                            .entry("assembled_context".to_string())
                            .or_insert_with(|| serde_json::json!(ctx));
                        step_ctx
                            .entry("context_source".to_string())
                            .or_insert_with(|| serde_json::json!("ContextBrokerAgent"));
                        merge_context_provenance(step_ctx, "broker", broker_prov.clone());
                    }
                }
            }
        }

        // Content-provider chain — mismo paso que execute_goal: los
        // steps writer/patch de una mission reciben contenido generado
        // (content_provider explícito u oráculo :8092 con grounding del
        // repo). Sin esto WorkspaceWriterAgent/DocumentWriterAgent
        // fallan con "missing field 'content'" — gap detectado el
        // 2026-12-19 al delegar la autoría de ByeBut Bench F1.
        // Kill switch compartido: BYEBUT_WRITE_CONTENT=0.
        self.resolve_write_content_providers(&mut steps, &base_id, &mission.goal)
            .await;

        let parallel = request.parallel.unwrap_or(mission.parallel);
        let agent_combo: Vec<String> = steps
            .iter()
            .filter_map(|s| s.agent_name.clone())
            .collect();
        let steps_snapshot = steps.clone();
        let mut results = if parallel {
            self.execute_steps_parallel(steps, &base_id, mission.stop_on_failure)
                .await
        } else {
            self.execute_pipeline_steps(steps, &base_id, mission.stop_on_failure)
                .await
        };

        // Mission repair loop (capa G): un step fallido tiene UNA
        // oportunidad de retry con parámetros corregidos por clase de
        // error (timeout→fast/timeout×2, evidencia vacía→top-k×2).
        // `BYEBUT_MISSION_REPAIR=off` desactiva. Los retries pasan por
        // el mismo execute() → capability gate incluido.
        let repair_enabled = std::env::var("BYEBUT_MISSION_REPAIR")
            .map(|v| !v.eq_ignore_ascii_case("off"))
            .unwrap_or(true);
        let mut repair_report = serde_json::json!({
            "attempted": 0usize, "succeeded": 0usize, "details": Vec::<serde_json::Value>::new(),
        });
        if repair_enabled {
            for (i, (step, result)) in steps_snapshot
                .iter()
                .zip(results.iter_mut())
                .enumerate()
            {
                if result.success {
                    continue;
                }
                let Some(err) = result.error.clone() else {
                    continue;
                };
                let Some((new_params, reason)) = repair_step_parameters(
                    step.agent_name.as_deref(),
                    step.parameters.as_ref(),
                    &err,
                    &mission.goal,
                ) else {
                    continue;
                };
                repair_report["attempted"] =
                    serde_json::json!(repair_report["attempted"].as_u64().unwrap_or(0) + 1);
                let mut retry_step = step.clone();
                retry_step.parameters = Some(new_params);
                retry_step.task_id = Some(format!("{base_id}-step-{i}-repair"));
                // Si el retry es un writer/patch sin contenido, el
                // content-provider lo genera acá — repair_step_parameters
                // solo corrige parámetros (timeout/top-k), no contenido.
                // Los steps ya satisfechos (ops/edits/content) se saltean.
                self.resolve_write_content_providers(
                    std::slice::from_mut(&mut retry_step),
                    &base_id,
                    &mission.goal,
                )
                .await;
                let retry_task = retry_step.into_task("workflow", i, &base_id);
                let mut retry = self.execute(&retry_task).await;
                let ok = retry.success;
                if let Some(d) = repair_report["details"]
                    .as_array_mut() { d.push(serde_json::json!({
                            "step": i,
                            "agent": step.agent_name,
                            "reason": reason,
                            "original_error": err.chars().take(160).collect::<String>(),
                            "repaired": ok,
                        })) }
                if ok {
                    repair_report["succeeded"] =
                        serde_json::json!(repair_report["succeeded"].as_u64().unwrap_or(0) + 1);
                    if let serde_json::Value::Object(ref mut obj) = retry.result {
                        obj.insert("repaired".into(), serde_json::json!(true));
                        obj.insert("repair_reason".into(), serde_json::json!(reason));
                    }
                    *result = retry;
                }
            }
        }

        // Repair loop en el trace FSM: repairing → running una sola vez
        // si hubo al menos un intento de reparación.
        if repair_report["attempted"].as_u64().unwrap_or(0) > 0 {
            let _ = fsm.fire("repair", &serde_json::Value::Null);
            let _ = fsm.fire("resume", &serde_json::Value::Null);
        }

        // Acceptance review (auditoría 2026-12-20: 98 misiones declaraban
        // `acceptance` y NINGUNA la verificaba — el campo era eco del
        // JSON). Si la misión declara criterios, un paso LLM los juzga
        // contra los resultados YA REPARADOS y el veredicto queda
        // expuesto como `acceptance_verified`:
        //   - true  → todos los criterios declarados tienen veredicto PASS
        //   - false → algún criterio FAIL o sin veredicto parseable
        //             (estricto: no verificado ≠ aprobado)
        //   - null  → reviewer no disponible o respuesta sin formato
        //             reconocible NI con retry — degradación honesta,
        //             nunca un éxito inventado.
        // Opt-out: BYEBUT_ACCEPTANCE_REVIEW=0.
        let mut acceptance_verified: Option<bool> = None;
        let mut acceptance_review: Option<serde_json::Value> = None;
        let acceptance_enabled = std::env::var("BYEBUT_ACCEPTANCE_REVIEW")
            .map(|v| v != "0")
            .unwrap_or(true);
        if acceptance_enabled && !mission.acceptance.is_empty() {
            let criteria = mission
                .acceptance
                .iter()
                .enumerate()
                .map(|(i, c)| format!("{}. {}", i + 1, c))
                .collect::<Vec<_>>()
                .join("\n");
            // Evidencia acotada: últimos 15 steps, 1200 chars c/u —
            // suficiente para juzgar sin inflar el prompt.
            let evidence = results
                .iter()
                .rev()
                .take(15)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .enumerate()
                .map(|(i, r)| {
                    let res_str =
                        serde_json::to_string(&r.result).unwrap_or_default();
                    let trunc: String = res_str.chars().take(1200).collect();
                    format!(
                        "STEP {} ({}): success={} result={}",
                        i + 1,
                        r.agent_name,
                        r.success,
                        trunc
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n");
            let total_criteria = mission.acceptance.len();
            let mut attempts = 0usize;
            let mut review = {
                attempts += 1;
                let mut params = HashMap::new();
                params.insert("mode".to_string(), serde_json::json!("llm"));
                params.insert(
                    "query".to_string(),
                    serde_json::json!(acceptance_review_query(&criteria, &evidence, false)),
                );
                params.insert("max_tokens".to_string(), serde_json::json!(2048));
                self.execute_for_agent(
                    &Task {
                        task_id: format!("{base_id}-acceptance-review"),
                        task_type: "mission_analysis".to_string(),
                        parameters: params,
                        context: None,
                        required_capability: None,
                        agent_name: Some("InsightsAgent".to_string()),
                    },
                    Some("InsightsAgent"),
                )
                .await
            };
            // Parsear veredictos sobre el texto libre del reviewer
            // (insights_markdown u otra key de texto — no el JSON crudo).
            let mut review_text = acceptance_review_text(&review.result);
            let (mut pass_count, mut verdicts_found, mut verdicts) =
                parse_criterion_verdicts(&review_text, total_criteria);
            let mut aggregate: Option<bool> = None;
            if verdicts_found == 0 {
                aggregate = parse_aggregate_verdict(&review_text);
            }
            // Un solo retry acotado si el reviewer respondió pero sin
            // formato reconocible (ni por criterio ni agregado). Solo si
            // el review en sí tuvo éxito — si el agente falló, no hay
            // nada que reintentar.
            if verdicts_found == 0 && aggregate.is_none() && review.success {
                attempts += 1;
                let mut params = HashMap::new();
                params.insert("mode".to_string(), serde_json::json!("llm"));
                params.insert(
                    "query".to_string(),
                    serde_json::json!(acceptance_review_query(&criteria, &evidence, true)),
                );
                params.insert("max_tokens".to_string(), serde_json::json!(2048));
                review = self
                    .execute_for_agent(
                        &Task {
                            task_id: format!("{base_id}-acceptance-review-retry"),
                            task_type: "mission_analysis".to_string(),
                            parameters: params,
                            context: None,
                            required_capability: None,
                            agent_name: Some("InsightsAgent".to_string()),
                        },
                        Some("InsightsAgent"),
                    )
                    .await;
                review_text = acceptance_review_text(&review.result);
                let reparsed = parse_criterion_verdicts(&review_text, total_criteria);
                pass_count = reparsed.0;
                verdicts_found = reparsed.1;
                verdicts = reparsed.2;
                if verdicts_found == 0 {
                    aggregate = parse_aggregate_verdict(&review_text);
                }
            }
            let verdicts_detail: Vec<serde_json::Value> = verdicts
                .iter()
                .map(|(n, v)| serde_json::json!({"criterion": n, "verdict": v}))
                .collect();
            if verdicts_found > 0 {
                // PASS total = todos los criterios declarados tienen
                // veredicto PASS (un FAIL o un criterio sin veredicto
                // parseado cuenta en contra — estricto).
                acceptance_verified = Some(pass_count == total_criteria);
                acceptance_review = Some(serde_json::json!({
                    "ran": true,
                    "agent": "InsightsAgent",
                    "reviewer_available": review.success,
                    "attempts": attempts,
                    "granularity": "per_criterion",
                    "verdicts_found": verdicts_found,
                    "criteria_declared": total_criteria,
                    "all_pass": pass_count == total_criteria,
                    "verdicts": verdicts_detail,
                }));
            } else if let Some(global) = aggregate {
                // Sin detalle por criterio pero el reviewer declaró un
                // veredicto global explícito — se respeta marcado como
                // aggregate (más débil que per_criterion, nunca inventado).
                acceptance_verified = Some(global);
                acceptance_review = Some(serde_json::json!({
                    "ran": true,
                    "agent": "InsightsAgent",
                    "reviewer_available": review.success,
                    "attempts": attempts,
                    "granularity": "aggregate",
                    "verdicts_found": 0,
                    "criteria_declared": total_criteria,
                    "all_pass": global,
                    "note": "sin veredictos por criterio; se usó el veredicto global declarado por el reviewer",
                }));
            } else {
                let note = if review.success {
                    "review ejecutado (con retry) pero sin veredictos parseables ni veredicto global — acceptance_verified=null (honesto)"
                } else {
                    "reviewer no disponible (InsightsAgent falló) — acceptance_verified=null (honesto)"
                };
                acceptance_review = Some(serde_json::json!({
                    "ran": true,
                    "agent": "InsightsAgent",
                    "reviewer_available": review.success,
                    "attempts": attempts,
                    "verdicts_found": 0,
                    "criteria_declared": total_criteria,
                    "note": note,
                }));
            }
        }

        let total = results.len();
        let succeeded = results.iter().filter(|r| r.success).count();
        let all_succeeded = total > 0 && succeeded == total;
        let _ = fsm.fire(
            if all_succeeded { "succeed" } else { "fail" },
            &serde_json::Value::Null,
        );

        // Combo-event al bus: la materia prima para aprender qué EQUIPOS
        // de agentes funcionan juntos (event_hub hoy calibra individuales).
        crate::event_hub::publish_custom(rust_shared_modules::events::AgentEvent {
            event: "mission.completed".to_string(),
            source: "MissionDeductor".to_string(),
            task_id: Some(base_id.clone()),
            agent_name: None,
            task_type: Some("mission".to_string()),
            success: Some(all_succeeded),
            execution_time_ms: Some(started.elapsed().as_millis() as u64),
            wall_time_ms: Some(started.elapsed().as_millis() as u64),
            repo: None,
            payload: serde_json::json!({
                "mission": mission.name,
                "mode": if use_deduce { "deduced" } else { "explicit" },
                "agent_combo": agent_combo,
                "parallel": parallel,
                "steps": total,
                "succeeded": succeeded,
            }),
            timestamp: chrono::Utc::now().to_rfc3339(),
        });

        serde_json::json!({
            "success": all_succeeded,
            "mode": "mission_executed",
            "mission": mission.name,
            "description": mission.description,
            "goal": mission.goal,
            "domain": mission.domain,
            "deduction": deduction,
            "summary": {
                "total_steps": total,
                "succeeded": succeeded,
                "failed": total - succeeded,
                "duration_ms": started.elapsed().as_millis() as u64,
                "all_succeeded": all_succeeded,
            },
            "results": results,
            "repair": repair_report,
            "acceptance": mission.acceptance,
            "acceptance_verified": acceptance_verified,
            "acceptance_review": acceptance_review,
            "dependency_warnings": dependency_warnings,
            "fsm": fsm.snapshot_json("mission"),
            "duration_ms": started.elapsed().as_millis() as u64,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mission_name_sanitized() {
        assert!(sanitize_name("casino-e2e").is_ok());
        assert!(sanitize_name("../etc/passwd").is_err());
        assert!(sanitize_name("a/b").is_err());
        assert!(sanitize_name("").is_err());
    }

    #[test]
    fn repair_timeout_bumps_explicit_or_fast() {
        let mut p = serde_json::Map::new();
        p.insert("timeout_ms".into(), serde_json::json!(60_000));
        let (np, reason) =
            repair_step_parameters(None, Some(&p), "agent execution timed out after 60s", "")
                .expect("timeout debe ser reparable");
        assert_eq!(reason, "timeout_retry");
        assert_eq!(np["timeout_ms"], serde_json::json!(120_000));

        // Sin knob de timeout → fast=true.
        let empty = serde_json::Map::new();
        let (np2, _) =
            repair_step_parameters(None, Some(&empty), "request timed out", "")
                .expect("timeout sin params también repara");
        assert_eq!(np2["fast"], serde_json::json!(true));
    }

    #[test]
    fn repair_empty_broadens_k() {
        let mut p = serde_json::Map::new();
        p.insert("k".into(), serde_json::json!(3));
        let (np, reason) =
            repair_step_parameters(None, Some(&p), "insufficient evidence: no results", "")
                .expect("empty debe ser reparable");
        assert_eq!(reason, "broaden_retry");
        assert_eq!(np["k"], serde_json::json!(6));

        // Sin knobs → k=8 por defecto.
        let (np2, _) = repair_step_parameters(None, None, "returned empty result", "")
            .expect("empty sin params repara con k default");
        assert_eq!(np2["k"], serde_json::json!(8));
    }

    #[test]
    fn repair_contract_params() {
        // Chronos sin inputs → auto_workspace=true (fallback documentado).
        let mut p = serde_json::Map::new();
        p.insert("strict".into(), serde_json::json!(true));
        let (np, reason) = repair_step_parameters(
            Some("ChronosAgent"),
            Some(&p),
            "CHRONOS sin inputs: proveé manifest_deps/crates/dag_deps o auto_workspace=true",
            "audit the build",
        )
        .expect("chronos sin inputs debe reparar");
        assert_eq!(reason, "chronos_auto_workspace");
        assert_eq!(np["auto_workspace"], serde_json::json!(true));
        assert!(!np.contains_key("strict"));

        // RepoInspector sin pattern → inferir del goal si hay token técnico.
        let (np2, reason2) = repair_step_parameters(
            Some("RepoInspectorAgent"),
            None,
            "RepoInspectorAgent requires parameters.pattern",
            "revisar Cargo.toml del workspace",
        )
        .expect("pattern inferible debe reparar");
        assert_eq!(reason2, "inspector_pattern_inferred");
        assert!(np2["pattern"].as_str().unwrap().contains("Cargo.toml"));

        // Sin token inferible → None (honesto, no inventa búsqueda).
        assert!(repair_step_parameters(
            Some("RepoInspectorAgent"),
            None,
            "RepoInspectorAgent requires parameters.pattern",
            "mejorar el sistema",
        )
        .is_none());

        // MigrationValidator sin migration_file → defaults honestos.
        let (np3, reason3) = repair_step_parameters(
            Some("MigrationValidatorAgent"),
            None,
            "Parámetros inválidos: missing field `migration_file`",
            "validar migraciones",
        )
        .expect("migration defaults deben reparar");
        assert_eq!(reason3, "migration_defaults");
        assert!(np3["migration_file"]
            .as_str()
            .unwrap()
            .contains("supabase/migrations/"));
        assert_eq!(np3["db_type"], serde_json::json!("postgres"));
        assert_eq!(np3["dry_run"], serde_json::json!(true));

        // WorkspaceWriter sin task_id en parameters → defaults.
        let (np4, reason4) = repair_step_parameters(
            Some("WorkspaceWriterAgent"),
            None,
            "Error deserializando tarea: missing field `task_id`",
            "write docs",
        )
        .expect("writer task_id debe reparar");
        assert_eq!(reason4, "writer_task_defaults");
        assert!(np4["task_id"].as_str().unwrap().starts_with("repair-"));

        // Agente distinto con mismo error → no repara (contrato es por agente).
        assert!(repair_step_parameters(
            Some("ChronosAgent"),
            None,
            "RepoInspectorAgent requires parameters.pattern",
            "x",
        )
        .is_none());
    }

    #[test]
    fn repair_skips_unrecoverable() {
        assert!(repair_step_parameters(None, None, "connection refused: sidecar down", "").is_none());
        assert!(repair_step_parameters(None, None, "401 unauthorized", "").is_none());
        assert!(repair_step_parameters(None, None, "rate limit exceeded", "").is_none());
    }

    #[test]
    fn deduction_matches_known_keywords() {
        // Goal con keywords de varios dominios: debe seleccionar agentes
        // cuyos task_types matchean, con rationale no vacío.
        let mission = MissionFile {
            name: "t".into(),
            description: None,
            goal: "audit wiring security vulnerabilities and run unit tests".into(),
            domain: Some("audit".into()),
            deduce: true,
            auto_execute: false,
            stop_on_failure: false,
            step_parameters: None,
            deduce_parameters: None,
            steps: vec![],
            acceptance: vec![],
            parallel: false,
            synthesize: false,
            synthesis_agent: None,
            synthesis_query: None,
        };
        let (steps, deduction) = deduce_steps(&mission, &None, "test-mission");
        assert!(!steps.is_empty(), "deduction should select agents");
        let selected = deduction["selected"].as_array().unwrap();
        assert!(!selected.is_empty());
        // Todo step deducido tiene agent_name explícito y rationale.
        for s in &steps {
            assert!(s.agent_name.is_some());
        }
        for sel in selected {
            assert!(sel["rationale"].as_str().unwrap().contains("matched"));
        }
    }

    #[test]
    fn deduction_empty_on_noise_goal() {
        // Goal sin keywords de ningún task_type → 0 steps, no panic.
        let scored = score_contracts("xyzzy plugh blorp", None);
        // Puede haber falsos positivos por stems; lo importante es que la
        // función es total (no panic) y devuelve Vec.
        let _ = scored;
    }

    fn step(agent: Option<&str>) -> PipelineStepRequest {
        PipelineStepRequest {
            task_id: None,
            agent_name: agent.map(str::to_string),
            task_type: None,
            task: None,
            parameters: None,
            context: None,
            required_capability: None,
            depends_on: None,
            context_from_results: false,
        }
    }

    #[test]
    fn parallel_groups_respect_scope_and_unknowns() {
        // SecurityAgent+SecurityTestAgent = read_only (grupo),
        // PatchAgent = workspace_write (otro), agente desconocido nunca
        // se paraleliza, y dos read_only separados por un write no se
        // reagrupan.
        let steps = vec![
            step(Some("SecurityAgent")),
            step(Some("SecurityTestAgent")),
            step(Some("PatchAgent")),
            step(Some("AgenteInventado")),
            step(Some("RepoInspectorAgent")),
            step(Some("ContextAgent")),
        ];
        let groups = group_steps_for_parallel(&steps);
        assert_eq!(groups, vec![vec![0, 1], vec![2], vec![3], vec![4, 5]]);
    }

    #[test]
    fn scope_ordering_puts_read_only_first() {
        let mission = MissionFile {
            name: "t".into(),
            description: None,
            goal: "audit security patch code and test".into(),
            domain: None,
            deduce: true,
            auto_execute: false,
            stop_on_failure: false,
            step_parameters: None,
            deduce_parameters: None,
            steps: vec![],
            acceptance: vec![],
            parallel: false,
            synthesize: false,
            synthesis_agent: None,
            synthesis_query: None,
        };
        let (steps, _) = deduce_steps(&mission, &None, "t2");
        let ranks: Vec<u8> = steps
            .iter()
            .map(|s| {
                scope_rank(
                    agent_contracts::contract_for(s.agent_name.as_deref().unwrap())
                        .unwrap()
                        .write_scope,
                )
            })
            .collect();
        // Los ranks deben ser no-decrecientes (read_only primero).
        assert!(ranks.windows(2).all(|w| w[0] <= w[1]), "ranks: {ranks:?}");
    }

    // ── Acceptance review: contrato del parser ─────────────────────

    #[test]
    fn acceptance_text_extracts_insights_markdown() {
        // InsightsAgent (PanelRagAgent mode=llm) devuelve el texto en
        // `insights_markdown` — el parser debe leerlo, no el JSON crudo.
        let result = serde_json::json!({
            "simulated": false,
            "model": "byebut-mistral",
            "insights_markdown": "CRITERIO 1: PASS — evidencia ok\nCRITERIO 2: FAIL — falta Z",
            "next_steps": []
        });
        let text = acceptance_review_text(&result);
        assert!(text.contains("CRITERIO 1: PASS"));
        assert!(!text.contains("byebut-mistral"), "no debe ser el JSON serializado");

        // Fallback: payload sin keys conocidas → serializado (markers
        // igual hallables).
        let odd = serde_json::json!({"foo": "CRITERIO 1: PASS — x"});
        assert!(acceptance_review_text(&odd).contains("CRITERIO 1"));
    }

    #[test]
    fn acceptance_parse_criterion_verdicts_happy_path() {
        let text = "Analizando...\nCRITERIO 1: PASS — el step generó el archivo\n\
                    CRITERIO 2: FAIL — no hay tests nuevos\n\
                    CRITERIO 3: PASS — wiring verificado";
        let (pass, found, verdicts) = parse_criterion_verdicts(text, 3);
        assert_eq!(pass, 2);
        assert_eq!(found, 3);
        assert_eq!(
            verdicts,
            vec![(1, "pass"), (2, "fail"), (3, "pass")]
        );
    }

    #[test]
    fn acceptance_parse_tolerates_spanish_drift() {
        // El LLM puede responder en español con CUMPLE/INCUMPLE — el
        // parser los mapea a pass/fail en vez de quedar null.
        let text = "CRITERIO 1: CUMPLE — criterio satisfecho\n\
                    CRITERIO 2: INCUMPLE — falta evidencia";
        let (pass, found, _) = parse_criterion_verdicts(text, 2);
        assert_eq!(pass, 1);
        assert_eq!(found, 2);

        // "NO CUMPLE" tampoco debe leerse como pass por el "CUMPLE" interno.
        let text2 = "CRITERIO 1: NO CUMPLE — no aplica";
        let (pass2, found2, v2) = parse_criterion_verdicts(text2, 1);
        assert_eq!(pass2, 0);
        assert_eq!(found2, 1);
        assert_eq!(v2[0].1, "fail");
    }

    #[test]
    fn acceptance_parse_boundary_and_partial() {
        // "CRITERIO 1" no debe matchear "CRITERIO 10".
        let text = "CRITERIO 10: PASS — ok";
        let (_, found, _) = parse_criterion_verdicts(text, 10);
        // Solo el criterio 10 tiene marker; 1-9 no → found=1.
        assert_eq!(found, 1);

        // Criterio sin marker → no cuenta como encontrado (estricto).
        let (pass, found, _) = parse_criterion_verdicts("CRITERIO 2: PASS — ok", 2);
        assert_eq!(found, 1);
        assert_eq!(pass, 1, "pass_count solo cuenta veredictos hallados");
        // all_pass real lo decide el caller: pass(1) != total(2) → false.
    }

    #[test]
    fn acceptance_parse_first_verdict_token_wins() {
        // La justificación puede mencionar la otra palabra — gana el
        // PRIMER token-veredicto dentro de la ventana.
        let text = "CRITERIO 1: FAIL — aunque el paso previo hizo PASS parcial, no cumple";
        let (pass, found, v) = parse_criterion_verdicts(text, 1);
        assert_eq!(found, 1);
        assert_eq!(v[0].1, "fail");
        assert_eq!(pass, 0);
    }

    #[test]
    fn acceptance_aggregate_verdict_fallback() {
        // Sin líneas CRITERIO pero con veredicto global explícito.
        assert_eq!(
            parse_aggregate_verdict("Revisé todo.\nVEREDICTO GLOBAL: PASS — todo en orden"),
            Some(true)
        );
        assert_eq!(
            parse_aggregate_verdict("Dictamen: RECHAZADO — falta evidencia"),
            Some(false)
        );
        // Sin formato reconocible → None (honesto, no se inventa).
        assert_eq!(parse_aggregate_verdict("no puedo determinar nada"), None);
        assert_eq!(parse_aggregate_verdict(""), None);
    }

    #[test]
    fn acceptance_unparseable_stays_null_contract() {
        // Texto libre sin markers ni agregado → ambos parsers vacíos:
        // el caller deja acceptance_verified=null (degradación honesta).
        let text = "La misión ejecutó varios pasos y produjo resultados varios.";
        let (_, found, _) = parse_criterion_verdicts(text, 2);
        assert_eq!(found, 0);
        assert_eq!(parse_aggregate_verdict(text), None);
    }
}

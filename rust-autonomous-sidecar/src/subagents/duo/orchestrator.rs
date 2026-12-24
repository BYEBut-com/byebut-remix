//! DuoOrchestrator — ejecuta el loop propose→verify→judge→revise.
//!
//! Vive como `impl SubagentOrchestrator` (mismo patrón que
//! `mission_deducer.rs`): cada ronda llama a `execute_for_agent`, así
//! TODOS los hooks del pipeline (predictor, capability gate, nervio,
//! carbon, battery SFT, learning :8080, feedback :8087, wall_budget)
//! corren por cada ejecución del debate — el dúo aprende del loop
//! existente en vez de duplicarlo.
//!
//! Invariantes:
//! - El verifier NUNCA muta: `DUO_PAIRS` + validación runtime exigen
//!   `write_scope ∈ {read_only, llm_generate, delegates_http}`.
//! - El proposer puede mutar (esa es su función) — pasa por el mismo
//!   `repair_policy::gate` que cualquier ejecución; un
//!   `pending_approval` aborta el dúo propagando el approval_id.
//! - `approve` exige ≥1 señal positiva de verifier (ver `verdict.rs`).
//! - Nada de parámetros `duo_*` llega a los agentes: viajan por
//!   `task.context`, que es el canal de handoff (los schemas estrictos
//!   de los agentes no se contaminan y el capability gate hashea solo
//!   `parameters` — las rondas no generan approvals duplicados).

use futures_util::future::join_all;
use serde_json::{json, Value};
use std::time::Instant;
use tracing::warn;

use super::verdict::{self, Assessment, Verdict};
use super::{duo_disabled, duo_timeout, resolve, trace_path_for, traces_jsonl_path, ResolvedDuo};
use crate::subagents::deadline;
use crate::subagents::{SubagentOrchestrator, SubagentResult, Task};
use rust_shared_modules::events::AgentEvent;

/// Keys de `task.parameters` que NO se propagan a proposer/verifiers:
/// son metadata del mecanismo de encadenamiento, no del agente.
const ORCHESTRATOR_PARAM_KEYS: &[&str] = &["duo", "chain", "approval_id"];

/// Tope del `duo_proposal` inyectado al context del verifier (~12KB).
const PROPOSAL_CONTEXT_CAP: usize = 12_000;

fn agent_display_name(resolved: &ResolvedDuo) -> String {
    format!("DuoOrchestrator:{}", resolved.name)
}

/// `parameters` del task original limpio de keys de orquestación.
fn stripped_parameters(task: &Task) -> std::collections::HashMap<String, Value> {
    task.parameters
        .iter()
        .filter(|(k, _)| !ORCHESTRATOR_PARAM_KEYS.contains(&k.as_str()))
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect()
}

/// Primer path de archivo que el task toca: `file_path` (PatchAgent)
/// o `allowed_files[0].path` (CodeGenerationAgent).
fn task_file_path(task: &Task) -> Option<String> {
    if let Some(p) = task.parameters.get("file_path").and_then(|v| v.as_str()) {
        return Some(p.to_string());
    }
    task.parameters
        .get("allowed_files")
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|f| f.get("path"))
        .and_then(|p| p.as_str())
        .map(|s| s.to_string())
}

/// Repo root del workspace (padre de rust-autonomous-sidecar).
fn repo_root() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .canonicalize()
        .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."))
}

/// Crate que contiene `file_path`: sube desde el dir del archivo hasta
/// encontrar un Cargo.toml (máx 5 niveles). Devuelve
/// (manifest_abs, dir_rel_al_root) — None si el path no resuelve a un
/// crate (el verifier queda con params heredados, falla honesto).
fn crate_for_file(file_path: &str) -> Option<(String, String)> {
    let root = repo_root();
    let rel = std::path::Path::new(file_path);
    if rel.is_absolute() {
        warn!(
            file_path,
            "duo.crate_for_file: path absoluto, no resuelve a crate relativo al workspace"
        );
        return None;
    }
    let file_dir = root.join(rel);
    let mut dir = match file_dir.parent() {
        Some(p) => p.to_path_buf(),
        None => {
            warn!(file_path, "duo.crate_for_file: sin directorio padre");
            return None;
        }
    };
    // Sin este check, un path inexistente camina hasta el Cargo.toml del
    // workspace root y "resuelve" el crate equivocado (workspace entero).
    if !dir.is_dir() {
        warn!(
            file_path,
            dir = %dir.display(),
            "duo.crate_for_file: directorio del archivo no existe, verifier heredará params del proposer"
        );
        return None;
    }
    for _ in 0..5 {
        let manifest = dir.join("Cargo.toml");
        if manifest.is_file() {
            let dir_rel = dir
                .strip_prefix(&root)
                .ok()
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or_default();
            // dir_rel "." = el Cargo.toml del workspace root (manifiesto
            // virtual): scopear ahí significa `cargo check/test` de TODOS
            // los miembros — el caso pesado que este helper evita.
            // Archivos sueltos en raíz/docs no son de un crate → None.
            if dir_rel.is_empty() {
                return None;
            }
            return Some((
                manifest.to_string_lossy().to_string(),
                dir_rel,
            ));
        }
        if !dir.pop() || dir == root.parent().unwrap_or(&dir) {
            break;
        }
    }
    warn!(
        file_path,
        "duo.crate_for_file: no se encontró Cargo.toml en 5 niveles, verifier heredará params del proposer"
    );
    None
}

/// Params específicos por verifier conocido — los agents de test/
/// compilación no pueden adivinar el crate correcto desde los params
/// del proposer (error real observado: UnitTestAgent corría `cargo
/// test` en el crate equivocado y CompilerFixAgent moría sin
/// `error_message`).
fn verifier_param_overrides(
    verifier: &str,
    task: &Task,
) -> std::collections::HashMap<String, Value> {
    let mut out = std::collections::HashMap::new();
    let Some(file) = task_file_path(task) else {
        return out;
    };
    let crate_info = crate_for_file(&file);
    match verifier {
        "DiffReviewAgent" => {
            let explicit_files: Vec<String> = task
                .parameters
                .get("files")
                .and_then(|v| v.as_array())
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect();
            let files = if explicit_files.is_empty() {
                task
                    .parameters
                    .get("allowed_files")
                    .and_then(|v| v.as_array())
                    .into_iter()
                    .flatten()
                    .filter_map(|entry| entry.get("path").and_then(Value::as_str))
                    .map(str::to_string)
                    .collect()
            } else {
                explicit_files
            };
            let has_diff = task
                .parameters
                .get("diff")
                .and_then(Value::as_str)
                .is_some_and(|diff| !diff.trim().is_empty());
            if files.is_empty() && !has_diff {
                return out;
            }
            if !files.is_empty() {
                out.insert("files".to_string(), json!(files));
            }
            let request = task
                .parameters
                .get("instruction")
                .and_then(Value::as_str)
                .unwrap_or("");
            out.insert(
                "instruction".to_string(),
                json!(format!(
                    "Verificá el código generado contra el objetivo. Cuestioná explícitamente \
                     imports innecesarios o faltantes, estructura, tipos, errores y casos límite. \
                     Reportá solo problemas concretos y evidenciables.\n\nObjetivo original:\n{request}"
                )),
            );
        }
        "CompilerFixAgent" => {
            // Solo si el archivo vive en un crate: sin manifest_path el
            // cargo check caería al workspace entero (timeout 300s).
            let Some((manifest, _)) = crate_info else {
                warn!(
                    verifier,
                    file_path = %file,
                    "duo.verifier_param_overrides: no se resolvió crate para CompilerFixAgent, \
                     verifier queda con params heredados del proposer (riesgo de cargo check sobre workspace entero)"
                );
                return out;
            };
            out.insert("file_path".to_string(), json!(file));
            out.insert("manifest_path".to_string(), json!(manifest));
            out.insert("run_cargo_check".to_string(), json!(true));
        }
        "RepoInspectorAgent" => {
            // Sin `pattern` el agente falla con "requires parameters.pattern"
            // → Signal::Error y el par no puede reunir Pass (visto en vivo:
            // analysis-duo revise_exhausted por verifier mudo). Se deriva
            // el patrón del texto del goal/instruction/query con la misma
            // heurística del mission deducer; si no hay target técnico
            // reconocible se deja fallar honesto.
            if !task.parameters.contains_key("pattern") {
                let text = ["goal", "instruction", "query", "task"]
                    .iter()
                    .filter_map(|k| task.parameters.get(*k).and_then(|v| v.as_str()))
                    .collect::<Vec<_>>()
                    .join(" ");
                if let Some(pat) =
                    crate::subagents::goal_pipeline::infer_inspector_pattern(&text, "")
                {
                    out.insert("pattern".to_string(), json!(pat));
                }
            }
            // Scope del grep: `paths` desde `target_path`/`paths` si el
            // caller los trajo (un grep de "." en todo el repo es lento
            // y ruidoso).
            if !task.parameters.contains_key("paths") {
                if let Some(tp) = task
                    .parameters
                    .get("target_path")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty() && *s != ".")
                {
                    out.insert("paths".to_string(), json!([tp]));
                }
            }
            // Como verifier el agente tiene que emitir pass/fail: sin
            // require_match devuelve matches pero nunca `passed` →
            // Signal::Inconclusive eterno (mismo bug que tenía duo-loop
            // por shape de /duo/pairs).
            if !task.parameters.contains_key("require_match") {
                out.insert("require_match".to_string(), json!(true));
            }
        }
        "UnitTestAgent" | "IntegrationTestAgent" => {
            // Solo si el task no trajo target_path explícito.
            if task.parameters.contains_key("target_path") {
                return out;
            }
            // Con crate → su dir. Sin crate (docs/, raíz) → el dir del
            // archivo: detect_test_command no halla manifiesto ahí y
            // reporta skipped rápido, en vez de `cargo test` del
            // workspace entero (timeout 300s observado en vivo).
            let dir_rel = crate_info
                .map(|(_, d)| d)
                .or_else(|| file_parent_rel(&file));
            if let Some(d) = dir_rel {
                out.insert("target_path".to_string(), json!(d));
            }
        }
        _ => {}
    }
    out
}

/// Directorio padre del archivo relativo al repo root (para target_path
/// de verifiers cuando el archivo no pertenece a un crate).
fn file_parent_rel(file_path: &str) -> Option<String> {
    let rel = std::path::Path::new(file_path);
    if rel.is_absolute() {
        return None;
    }
    let parent = rel.parent()?;
    if parent.as_os_str().is_empty() {
        return None;
    }
    Some(parent.to_string_lossy().replace('\\', "/"))
}

/// Context base del task + campos `duo_*` del rol correspondiente.
fn build_context(
    task: &Task,
    extra: &[(&str, Value)],
) -> Option<std::collections::HashMap<String, Value>> {
    let mut ctx = task.context.clone().unwrap_or_default();
    for (k, v) in extra {
        ctx.insert(k.to_string(), v.clone());
    }
    if ctx.is_empty() {
        None
    } else {
        Some(ctx)
    }
}

/// Recorta un Value para inyección por context: si serializado supera
/// `cap` chars se reemplaza por un string truncado (nunca se corta JSON
/// a la mitad — rompería el parse del agente que lo lea).
fn cap_value(v: Value, cap: usize) -> Value {
    let s = v.to_string();
    if s.chars().count() <= cap {
        v
    } else {
        let cut: String = s.chars().take(cap).collect();
        json!({ "_truncated": true, "preview": format!("{cut}…[truncated]") })
    }
}

fn publish_duo_event(
    kind: &str,
    task: &Task,
    resolved: &ResolvedDuo,
    success: Option<bool>,
    wall_ms: u64,
    payload: Value,
) {
    let mut ev = AgentEvent::new(kind, "rust-autonomous-sidecar");
    ev.task_id = Some(task.task_id.clone());
    ev.agent_name = Some(agent_display_name(resolved));
    ev.task_type = Some("duo".to_string());
    ev.success = success;
    ev.execution_time_ms = Some(wall_ms);
    ev.repo = Some(crate::repo_scope::resolved_repo(task));
    ev.payload = payload;
    crate::event_hub::publish_custom(ev);
}

impl SubagentOrchestrator {
    /// Punto de entrada del DuoOrchestrator — invocado desde
    /// `execute()` cuando `is_duo_request(task)`.
    pub async fn execute_duo(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let wall = || start.elapsed().as_millis() as u64;

        if duo_disabled() {
            return SubagentResult::failure(
                task.task_id.clone(),
                "DuoOrchestrator".to_string(),
                "DUO_DISABLED: BYEBUT_DUO=off".to_string(),
                wall(),
            );
        }

        let resolved = match resolve(task) {
            Ok(r) => r,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    "DuoOrchestrator".to_string(),
                    e,
                    wall(),
                )
            }
        };

        // Validación runtime: agentes registrados + scopes.
        if let Err(e) = self.validate_duo_spec(&resolved) {
            return SubagentResult::failure(
                task.task_id.clone(),
                agent_display_name(&resolved),
                e,
                wall(),
            );
        }

        // Capability gate a nivel DÚO: si el proposer muta
        // (workspace_write/service_control) UNA aprobación humana cubre
        // todas las rondas — se emite un duo_pass que viaja en
        // task.context de cada ejecución interna y el capability gate
        // de execute_for_agent lo valida. Sin esto cada ronda creaba su
        // propia approval y la re-ejecución re-entraba al dúo → loop
        // infinito de aprobaciones (bug 2026-11-27).
        // Proposers read_only/llm_generate/delegates_http no se gatean:
        // sus execute_for_agent internos tampoco disparan el gate.
        let mut duo_pass: Option<String> = None;
        let proposer_scope = crate::agent_contracts::contract_for(&resolved.proposer)
            .map(|c| c.write_scope)
            .unwrap_or("read_only");
        // tx_commit: el request escaló desde el capability gate como
        // transacción especulativa (BYEBUT_TX_WRITES) — el veredicto
        // del verifier ES la aprobación: converged=commit, no
        // converged=rollback por backups. Solo workspace_write es
        // elegible para escalar (service_control no es reversible).
        let tx_commit = task
            .context
            .as_ref()
            .and_then(|c| c.get("tx_commit"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
            && proposer_scope == "workspace_write";
        if tx_commit {
            duo_pass = Some(crate::repair_policy::issue_duo_pass(&resolved.proposer));
        } else if matches!(proposer_scope, "workspace_write" | "service_control") {
            let params_val = serde_json::to_value(&task.parameters).unwrap_or_default();
            match crate::repair_policy::gate(
                &resolved.proposer,
                &task.task_type,
                &params_val,
                Some(&task.task_id),
            ) {
                crate::repair_policy::GateOutcome::Allow => {
                    duo_pass = Some(crate::repair_policy::issue_duo_pass(&resolved.proposer));
                }
                crate::repair_policy::GateOutcome::Pending { approval_id } => {
                    return SubagentResult {
                        task_id: task.task_id.clone(),
                        agent_name: agent_display_name(&resolved),
                        success: false,
                        result: serde_json::json!({
                            "status": "pending_approval",
                            "approval_id": approval_id,
                            "agent": resolved.proposer,
                            "task_type": task.task_type,
                            "duo": true,
                            "pair": resolved.name,
                            "next": format!(
                                "POST /api/v1/subagents/repair-approvals/{}/decision {{\"decision\":\"approve\"}}",
                                approval_id
                            ),
                        }),
                        execution_time_ms: wall(),
                        error: Some(format!("pending_approval:{}", approval_id)),
                    };
                }
                crate::repair_policy::GateOutcome::Denied { reason } => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        agent_display_name(&resolved),
                        format!("duo capability gate denied: {}", reason),
                        wall(),
                    );
                }
            }
        }

        let mut outcome = self
            .run_duo_rounds(task, &resolved, start, duo_pass.as_deref())
            .await;

        // Rollback de writes no aprobados: si el dúo no converge, los
        // archivos que el proposer mutó vuelven a su contenido original.
        // Sin esto el veredicto `reject` era solo una etiqueta — el
        // workspace quedaba modificado igual (bug detectado 2026-11-30 en
        // cohesion-remediate-2: patch rechazado por el duo quedó aplicado).
        if !outcome.converged && !outcome.rollback_entries.is_empty() {
            let (restored, errors) = apply_duo_rollback(&outcome.rollback_entries);
            outcome.rolled_back = restored;
            outcome.rollback_errors = errors;
        }

        let final_verdict = outcome.final_verdict.clone();
        let converged = outcome.converged;
        let feedback_failure_kind = if converged {
            None
        } else {
            Some(duo_failure_kind(&outcome))
        };

        // Trazas + eventos + feedback — todo fire-and-forget al final.
        let trace_rel = self.persist_duo_trace(task, &resolved, &outcome);
        self.publish_duo_completed(task, &resolved, &outcome, wall());
        self.report_duo_feedback(&resolved, converged, wall(), feedback_failure_kind);

        let mut result = serde_json::json!({
            "simulated": false,
            "duo": true,
            "pair": resolved.name,
            "pair_declared": resolved.from_pair,
            "auto_duo": resolved.auto,
            "proposer": resolved.proposer,
            "verifiers": resolved.verifiers,
            "verifier_mode": "tools",
            "rounds": outcome.rounds,
            "rounds_run": outcome.rounds_run,
            "final_verdict": final_verdict,
            "converged": converged,
            "proposal": outcome.proposal,
            "objections": outcome.objections,
            "warnings": outcome.warnings,
            "abort_reason": outcome.abort_reason,
            "rolled_back": outcome.rolled_back,
            "rollback_errors": outcome.rollback_errors,
            "trace_path": trace_rel,
            "wall_time_ms": wall(),
        });
        if let Some(obj) = result.as_object_mut() {
            obj.insert(
                "next_steps".to_string(),
                duo_next_steps(&resolved, converged),
            );
        }

        if converged {
            SubagentResult::success(
                task.task_id.clone(),
                agent_display_name(&resolved),
                result,
                wall(),
            )
        } else {
            SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: agent_display_name(&resolved),
                success: false,
                result,
                execution_time_ms: wall(),
                error: Some(format!(
                    "DUO_NOT_CONVERGED: {} — ver result.objections y result.rounds",
                    final_verdict
                )),
            }
        }
    }

    /// Existencia de agentes + scopes válidos. Devuelve `DUO_SPEC:` errors.
    fn validate_duo_spec(&self, resolved: &ResolvedDuo) -> Result<(), String> {
        for name in std::iter::once(&resolved.proposer).chain(resolved.verifiers.iter()) {
            if !self.agents.contains_key(name) {
                return Err(format!(
                    "DUO_SPEC: agente '{name}' no registrado — GET /api/v1/subagents/agents"
                ));
            }
        }
        for v in &resolved.verifiers {
            // Agentes sin contrato (solo posible en tests — la cobertura
            // forzada de agent_contracts garantiza contrato para todo
            // agente real registrado) pasan el check de scope.
            if let Some(c) = crate::agent_contracts::contract_for(v) {
                if !crate::agent_contracts::duo_verifier_scope_allowed(c.write_scope) {
                    return Err(format!(
                        "DUO_SPEC: verifier '{v}' tiene write_scope '{}' (mutante) — los verifiers de dúo no pueden escribir",
                        c.write_scope
                    ));
                }
            }
        }
        if !resolved.allow_mutation {
            let scope = crate::agent_contracts::contract_for(&resolved.proposer)
                .map(|c| c.write_scope)
                .unwrap_or("unknown");
            if matches!(scope, "workspace_write" | "service_control") {
                return Err(format!(
                    "DUO_SPEC: proposer '{}' tiene write_scope '{scope}' y allow_mutation=false — el dúo no puede garantizar dry-run para este agente",
                    resolved.proposer
                ));
            }
        }
        Ok(())
    }

    /// Loop de rondas. Cada ronda: proposer → verifiers (paralelos) → judge.
    /// `duo_pass` es el nonce emitido por el gate a nivel dúo — viaja en
    /// el context del proposer para que el capability gate interno lo
    /// reconozca (una aprobación humana cubre todas las rondas).
    async fn run_duo_rounds(
        &self,
        task: &Task,
        resolved: &ResolvedDuo,
        start: Instant,
        duo_pass: Option<&str>,
    ) -> DuoOutcome {
        let mut outcome = DuoOutcome::default();
        let timeout = duo_timeout();
        let mut feedback: Option<Vec<String>> = None;
        let mut history: Vec<Value> = Vec::new();

        for round in 1..=resolved.max_rounds {
            if start.elapsed() > timeout {
                outcome.final_verdict = "timeout".to_string();
                outcome.abort_reason =
                    Some(format!("wall-clock budget {:?} excedido", timeout));
                break;
            }
            // Deadline propagation (B6): el deadline absoluto del
            // request viaja en parameters del task padre y los hijos
            // (proposer/verifiers) lo heredan vía stripped_parameters —
            // cada execute_for_agent interno ya aplica min(contrato,
            // restante) + fast-fail. Este check corta el loop entre
            // rondas sin gastar ni una ejecución más.
            if let Some(d) = deadline::deadline_of(task) {
                if d.expired() {
                    outcome.final_verdict = "deadline_exceeded".to_string();
                    outcome.abort_reason =
                        Some("request deadline exhausted between rounds".to_string());
                    break;
                }
            }

            // Idempotencia transaccional: si la ronda anterior no
            // converjió, los archivos mutados vuelven a su estado
            // original ANTES de la próxima propuesta. Sin esto el
            // proposer reintenta sobre un archivo ya parcheado y su
            // anchor `search` no matchea → DUO_NOT_CONVERGED aunque el
            // patch era correcto (observado en patch-verify,
            // 2026-12-17). Los backups son first-per-file = originales.
            if round > 1 && !outcome.rollback_entries.is_empty() {
                let (restored, errors) = apply_duo_rollback(&outcome.rollback_entries);
                if errors.is_empty() {
                    tracing::info!(
                        "duo r{}: {} archivo(s) restaurados a estado original antes de re-proponer",
                        round,
                        restored.len()
                    );
                } else {
                    tracing::warn!("duo r{}: rollback pre-ronda con errores: {:?}", round, errors);
                }
            }

            // ── Ronda: PROPOSER ──────────────────────────────────────
            let mut p_extra: Vec<(&str, Value)> = vec![
                ("duo_role", json!("proposer")),
                ("duo_partner", json!(resolved.verifiers)),
                ("duo_round", json!(round)),
                (
                    "duo_feedback",
                    feedback
                        .as_ref()
                        .map(|f| json!(f))
                        .unwrap_or(Value::Null),
                ),
                ("duo_history", json!(history)),
            ];
            if let Some(pass) = duo_pass {
                p_extra.push(("duo_pass", json!(pass)));
            }
            let p_ctx = build_context(task, &p_extra);
            let p_task = Task {
                task_id: format!("{}-r{}-propose", task.task_id, round),
                task_type: task.task_type.clone(),
                parameters: stripped_parameters(task),
                context: p_ctx,
                required_capability: task.required_capability.clone(),
                agent_name: Some(resolved.proposer.clone()),
            };
            let p_res = self
                .execute_for_agent(&p_task, Some(&resolved.proposer))
                .await;

            // Capability gate del proposer: pending_approval aborta el
            // dúo entero — el humano decide UNA vez, no por ronda.
            if let Some(err) = p_res.error.as_deref() {
                if err.starts_with("pending_approval:") {
                    outcome.rounds_run = round;
                    outcome.final_verdict = "pending_approval".to_string();
                    outcome.abort_reason = p_res.error.clone();
                    outcome.rounds.push(json!({
                        "round": round,
                        "proposer": proposer_record(&p_res),
                        "verifiers": [],
                        "verdict": "pending_approval",
                        "objections": [],
                    }));
                    return outcome;
                }
            }

            outcome.proposal = Some(p_res.result.clone());
            outcome.rounds_run = round;

            // Backups de rollback emitidos por el proposer (hoy PatchAgent
            // y WorkspaceWriterAgent; cualquier agente mutante puede emitir
            // `result.rollback`). WriteEngine además emite
            // `result.rollback_entries[]` para planes multi-archivo — se
            // prefieren cuando existen (cubren TODOS los files).
            // Se conserva la PRIMERA entrada por file_path — la ronda más
            // temprana tiene el contenido más cercano al original.
            // `existed:false` = archivo nuevo → rollback = delete.
            let rollback_candidates: Vec<&serde_json::Value> =
                match p_res.result.get("rollback_entries").and_then(|v| v.as_array()) {
                    Some(entries) if !entries.is_empty() => entries.iter().collect(),
                    _ => p_res.result.get("rollback").into_iter().collect(),
                };
            for rb in rollback_candidates {
                if let Some(fp) = rb["file_path"].as_str() {
                    let existed = rb["existed"].as_bool().unwrap_or(true);
                    let bk = rb["backup"].as_str().unwrap_or("");
                    // Multi-root: el workspace viaja en la entry — dos
                    // repos pueden tener el mismo file_path relativo.
                    let ws = rb["target_workspace"].as_str().unwrap_or("");
                    let usable = !existed || !bk.is_empty();
                    if usable
                        && !outcome.rollback_entries.iter().any(|e| {
                            e["file_path"] == json!(fp)
                                && e["target_workspace"].as_str().unwrap_or("") == ws
                        })
                    {
                        outcome.rollback_entries.push(json!({
                            "round": round,
                            "file_path": fp,
                            "backup": bk,
                            "existed": existed,
                            "target_workspace": ws,
                        }));
                    }
                }
            }

            if !p_res.success {
                outcome.final_verdict = "proposer_failed".to_string();
                outcome.objections = vec![format!(
                    "proposer {} falló: {}",
                    resolved.proposer,
                    p_res.error.clone().unwrap_or_default()
                )];
                outcome.rounds.push(json!({
                    "round": round,
                    "proposer": proposer_record(&p_res),
                    "verifiers": [],
                    "verdict": "proposer_failed",
                    "objections": outcome.objections,
                }));
                return outcome;
            }

            for verifier in &resolved.verifiers {
                if let Err(error) = crate::subagents::nervio_hook::handoff(
                    &p_task,
                    &resolved.proposer,
                    verifier,
                )
                .await
                {
                    outcome.final_verdict = "nervio_handoff_failed".to_string();
                    outcome.abort_reason = Some(format!(
                        "no se pudo registrar el handoff {} → {}: {error}",
                        resolved.proposer, verifier
                    ));
                    return outcome;
                }
            }

            // ── Ronda: VERIFIERS (paralelos — todos read-only) ──────
            let proposal_ctx = cap_value(p_res.result.clone(), PROPOSAL_CONTEXT_CAP);
            let v_futures: Vec<_> = resolved
                .verifiers
                .iter()
                .enumerate()
                .map(|(i, v)| {
                    let peer_verifiers: Vec<&str> = resolved
                        .verifiers
                        .iter()
                        .filter(|pv| pv.as_str() != v.as_str())
                        .map(|pv| pv.as_str())
                        .collect();
                    let v_ctx = build_context(
                        task,
                        &[
                            ("duo_role", json!("verifier")),
                            ("duo_proposer", json!(resolved.proposer)),
                            ("duo_peer_verifiers", json!(peer_verifiers)),
                            ("duo_task", json!({
                                "task_type": task.task_type,
                                "task_id": task.task_id,
                            })),
                            ("duo_proposal", proposal_ctx.clone()),
                            ("duo_round", json!(round)),
                            ("duo_index", json!(i)),
                            (
                                "duo_previous_feedback",
                                feedback
                                    .as_ref()
                                    .map(|f| json!(f))
                                    .unwrap_or(Value::Null),
                            ),
                            ("duo_history", json!(history)),
                        ],
                    );
                    let mut v_params = stripped_parameters(task);
                    // Params derivados del archivo tocado: CompilerFix
                    // recibe manifest_path+run_cargo_check (cargo check
                    // scoped al crate), UnitTest recibe target_path —
                    // sin esto heredaban los params del proposer y
                    // morían por campos faltantes o crate equivocado.
                    for (k, val) in verifier_param_overrides(v, task) {
                        v_params.insert(k, val);
                    }
                    let v_task = Task {
                        task_id: format!("{}-r{}-verify-{}", task.task_id, round, i),
                        task_type: task.task_type.clone(),
                        parameters: v_params,
                        context: v_ctx,
                        required_capability: None,
                        agent_name: Some(v.clone()),
                    };
                    async move { self.execute_for_agent(&v_task, Some(v.as_str())).await }
                })
                .collect();
            let v_results = join_all(v_futures).await;

            let assessments: Vec<Assessment> = v_results
                .iter()
                .map(|r| verdict::assess(&r.agent_name, r))
                .collect();
            let judged = verdict::judge(&assessments);

            let round_record = json!({
                "round": round,
                "proposer": proposer_record(&p_res),
                "verifiers": v_results.iter().map(|r| json!({
                    "agent": r.agent_name,
                    "success": r.success,
                    "execution_time_ms": r.execution_time_ms,
                    "error": r.error,
                    "signal": assessments.iter()
                        .find(|a| a.agent == r.agent_name)
                        .map(|a| format!("{:?}", a.signal)),
                    "objections": assessments.iter()
                        .find(|a| a.agent == r.agent_name)
                        .map(|a| a.objections.clone())
                        .unwrap_or_default(),
                })).collect::<Vec<_>>(),
                "verdict": format!("{:?}", judged.verdict).to_lowercase(),
                "objections": judged.objections,
                "warnings": judged.warnings,
            });
            outcome.rounds.push(round_record.clone());

            // Evento por ronda — telemetría viva del debate en el bus.
            publish_duo_event(
                "duo.round",
                task,
                resolved,
                Some(judged.verdict == Verdict::Approve),
                wall_of(start),
                json!({
                    "round": round,
                    "verdict": format!("{:?}", judged.verdict).to_lowercase(),
                    "proposer": resolved.proposer,
                    "verifiers": resolved.verifiers,
                    "objections": judged.objections.len(),
                }),
            );

            match judged.verdict {
                Verdict::Approve => {
                    outcome.converged = true;
                    outcome.final_verdict = "approve".to_string();
                    outcome.warnings = judged.warnings;
                    break;
                }
                Verdict::Reject => {
                    outcome.final_verdict = "reject".to_string();
                    outcome.objections = judged.objections;
                    outcome.warnings = judged.warnings;
                    break;
                }
                Verdict::Revise => {
                    let stalled = !judged.objections.is_empty()
                        && feedback.as_ref() == Some(&judged.objections);
                    history.push(json!({
                        "round": round,
                        "verdict": "revise",
                        "objections": judged.objections,
                    }));
                    feedback = Some(judged.objections.clone());
                    outcome.objections = judged.objections;
                    outcome.warnings = judged.warnings;
                    if stalled && round < resolved.max_rounds {
                        outcome.final_verdict = "revise_exhausted".to_string();
                        outcome.abort_reason = Some(format!(
                            "debate estancado en ronda {}: las objeciones son idénticas a la ronda anterior",
                            round
                        ));
                        break;
                    }
                    if round == resolved.max_rounds {
                        outcome.final_verdict = "revise_exhausted".to_string();
                    }
                }
            }
        }

        if outcome.final_verdict.is_empty() {
            outcome.final_verdict = "not_converged".to_string();
        }
        outcome
    }

    /// Persiste trace completo + línea JSONL. Devuelve path relativo.
    fn persist_duo_trace(
        &self,
        task: &Task,
        resolved: &ResolvedDuo,
        outcome: &DuoOutcome,
    ) -> Option<String> {
        let path = trace_path_for(&task.task_id);
        let trace = json!({
            "task_id": task.task_id,
            "task_type": task.task_type,
            "pair": resolved.name,
            "proposer": resolved.proposer,
            "verifiers": resolved.verifiers,
            "auto": resolved.auto,
            "converged": outcome.converged,
            "final_verdict": outcome.final_verdict,
            "rounds": outcome.rounds,
            "objections": outcome.objections,
            "warnings": outcome.warnings,
            "abort_reason": outcome.abort_reason,
            "rolled_back": outcome.rolled_back,
            "rollback_errors": outcome.rollback_errors,
            "repo": crate::repo_scope::resolved_repo(task),
            "recorded_at": chrono::Utc::now().to_rfc3339(),
        });
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if std::fs::write(&path, serde_json::to_string_pretty(&trace).unwrap_or_default()).is_err() {
            return None;
        }

        // Resumen append-only para análisis agregado (qué pares convergen).
        let summary = json!({
            "ts": chrono::Utc::now().to_rfc3339(),
            "task_id": task.task_id,
            "task_type": task.task_type,
            "pair": resolved.name,
            "proposer": resolved.proposer,
            "verifiers": resolved.verifiers,
            "auto": resolved.auto,
            "converged": outcome.converged,
            "final_verdict": outcome.final_verdict,
            "rounds": outcome.rounds_run,
            "rolled_back": outcome.rolled_back.len(),
            "repo": crate::repo_scope::resolved_repo(task),
        });
        if let Some(dir) = traces_jsonl_path().parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(traces_jsonl_path())
        {
            use std::io::Write;
            let _ = writeln!(f, "{}", summary);
        }

        // Path relativo portable para el result JSON.
        path.file_name()
            .map(|n| format!(".agents/data/duo/{}", n.to_string_lossy()))
    }

    fn publish_duo_completed(
        &self,
        task: &Task,
        resolved: &ResolvedDuo,
        outcome: &DuoOutcome,
        wall_ms: u64,
    ) {
        publish_duo_event(
            "duo.completed",
            task,
            resolved,
            Some(outcome.converged),
            wall_ms,
            json!({
                "pair": resolved.name,
                "proposer": resolved.proposer,
                "verifiers": resolved.verifiers,
                "rounds": outcome.rounds_run,
                "final_verdict": outcome.final_verdict,
                "converged": outcome.converged,
                "abort_reason": outcome.abort_reason,
            }),
        );
    }

    /// Feedback del dúo a :8087 — el par `duo:{name}` aprende su tasa
    /// de convergencia real (mismo loop que los agentes individuales).
    fn report_duo_feedback(
        &self,
        resolved: &ResolvedDuo,
        converged: bool,
        wall_ms: u64,
        failure_kind: Option<&'static str>,
    ) {
        if let Some(bridge) = self.prediction_bridge.clone() {
            let task_type = format!("duo:{}", resolved.name);
            tokio::spawn(async move {
                let _ = bridge
                    .record_execution(
                        "DuoOrchestrator",
                        &task_type,
                        converged,
                        wall_ms,
                        None,
                        failure_kind,
                    )
                    .await;
                let _ = bridge.record_timing(&task_type, wall_ms).await;
            });
        }
    }
}

fn duo_failure_kind(outcome: &DuoOutcome) -> &'static str {
    if let Some(reason) = outcome.abort_reason.as_deref() {
        return crate::subagents::classify_failure_kind(Some(reason));
    }

    match outcome.final_verdict.as_str() {
        "reject" | "revise_exhausted" | "not_converged" | "proposer_failed" => "agent_error",
        verdict => crate::subagents::classify_failure_kind(Some(verdict)),
    }
}

fn wall_of(start: Instant) -> u64 {
    start.elapsed().as_millis() as u64
}

// ============================================================================
// ROLLBACK DE WRITES NO APROBADOS
// ============================================================================
//
// Los proposers mutantes (hoy PatchAgent) escriben el workspace DENTRO de
// la ronda, antes del veredicto. Si el dúo no converge, esas mutaciones
// no tienen aprobación — se revierten acá. Protocolo: el proposer emite
// `result.rollback = {file_path, backup}` donde `backup` es un blob
// content-addressed en `.agents/data/patch_backups/` con el contenido
// original. Cualquier agente mutante puede adoptar el mismo contrato.

/// Workspace root — misma resolución que `subagents/mod.rs` al registrar
/// los agentes (CARGO_MANIFEST_DIR/.. = raíz del repo). Solo tests: el
/// rollback multi-root resuelve via `WorkspaceRegistry::shared()`.
#[cfg(test)]
fn duo_workspace_root() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| std::path::PathBuf::from("."))
}

/// Restaura backups para cada `file_path` (primera entrada gana — las
/// entradas ya vienen deduplicadas por (workspace, file_path) desde
/// `run_duo_rounds`, pero se re-deduplica por las dudas). Devuelve
/// (restaurados, errores).
///
/// Multi-root: cada entry puede traer `workspace` (nombre registrado en
/// `WorkspaceRegistry`). El blob de backup SIEMPRE vive bajo el root
/// primario (auditoría central); el archivo target se restaura contra el
/// root que la entry declara. Workspace desconocido → error, nunca se
/// escribe en el primario por accidente.
fn apply_duo_rollback(entries: &[Value]) -> (Vec<Value>, Vec<Value>) {
    let registry = crate::subagents::workspace_registry::WorkspaceRegistry::shared();
    let backup_root = registry.primary();
    let mut seen = std::collections::HashSet::new();
    let mut restored = Vec::new();
    let mut errors = Vec::new();
    for e in entries {
        let fp = e["file_path"].as_str().unwrap_or("");
        let bk = e["backup"].as_str().unwrap_or("");
        let existed = e["existed"].as_bool().unwrap_or(true);
        let ws_name = e["target_workspace"].as_str().unwrap_or("");
        let ws_opt = if ws_name.is_empty() {
            None
        } else {
            Some(ws_name)
        };
        let target_root = match registry.resolve(ws_opt) {
            Ok(root) => root,
            Err(err) => {
                errors.push(json!({
                    "file_path": fp,
                    "backup": bk,
                    "error": format!("rollback workspace inválido: {err}"),
                }));
                continue;
            }
        };
        let dedup_key = format!("{ws_name}|{fp}");
        if fp.is_empty() || (existed && bk.is_empty()) || !seen.insert(dedup_key) {
            continue;
        }
        let result = if existed {
            restore_one(&backup_root, &target_root, fp, bk)
        } else {
            remove_one(&target_root, fp)
        };
        match result {
            Ok(bytes) => restored.push(json!({
                "file_path": fp,
                "backup": bk,
                "target_workspace": ws_name,
                "bytes": bytes,
            })),
            Err(err) => errors.push(json!({
                "file_path": fp,
                "backup": bk,
                "target_workspace": ws_name,
                "error": err,
            })),
        }
    }
    (restored, errors)
}

#[cfg(test)]
fn apply_duo_rollback_in(ws: &std::path::Path, entries: &[Value]) -> (Vec<Value>, Vec<Value>) {
    // Tests: un solo root para backup y target (comportamiento histórico).
    let mut seen = std::collections::HashSet::new();
    let mut restored = Vec::new();
    let mut errors = Vec::new();
    for e in entries {
        let fp = e["file_path"].as_str().unwrap_or("");
        let bk = e["backup"].as_str().unwrap_or("");
        let existed = e["existed"].as_bool().unwrap_or(true);
        if fp.is_empty() || (existed && bk.is_empty()) || !seen.insert(fp.to_string()) {
            continue;
        }
        let result = if existed {
            restore_one(ws, ws, fp, bk)
        } else {
            remove_one(ws, fp)
        };
        match result {
            Ok(bytes) => restored.push(json!({
                "file_path": fp,
                "backup": bk,
                "bytes": bytes,
            })),
            Err(err) => errors.push(json!({
                "file_path": fp,
                "backup": bk,
                "error": err,
            })),
        }
    }
    (restored, errors)
}

/// Path del target validado: relativo, solo componentes `Normal` —
/// misma regla que `PatchAgent::resolve_safe_path`.
fn safe_rollback_target(
    ws: &std::path::Path,
    file_path: &str,
) -> Result<std::path::PathBuf, String> {
    use std::path::Component;
    let req = std::path::Path::new(file_path);
    if req.is_absolute()
        || req
            .components()
            .any(|c| !matches!(c, Component::Normal(_)))
    {
        return Err(format!("file_path inseguro para rollback: {file_path}"));
    }
    Ok(ws.join(req))
}

/// Rollback de archivo NUEVO (`existed:false`): lo elimina. NotFound es
/// OK — el objetivo del rollback es "que no quede", ya no está.
fn remove_one(ws: &std::path::Path, file_path: &str) -> Result<u64, String> {
    let target = safe_rollback_target(ws, file_path)?;
    match std::fs::remove_file(&target) {
        Ok(()) => Ok(0),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(0),
        Err(e) => Err(format!("falló delete de {file_path}: {e}")),
    }
}

/// Restaura `file_path` desde el blob `backup_rel`. El backup se lee del
/// root primario (`backup_ws`); el target se escribe bajo `target_ws`
/// (multi-root: pueden ser repos distintos). Misma regla de paths que
/// PatchAgent::resolve_safe_path para el target, y el backup debe vivir
/// bajo `.agents/data/patch_backups/` (nada de leer/escribir fuera).
fn restore_one(
    backup_ws: &std::path::Path,
    target_ws: &std::path::Path,
    file_path: &str,
    backup_rel: &str,
) -> Result<u64, String> {
    use std::path::Component;
    let bk = std::path::Path::new(backup_rel);
    let bk_comps: Vec<Component> = bk.components().collect();
    let under_backups = bk_comps.len() >= 4
        && bk_comps[0] == Component::Normal(std::ffi::OsStr::new(".agents"))
        && bk_comps[1] == Component::Normal(std::ffi::OsStr::new("data"))
        && bk_comps[2] == Component::Normal(std::ffi::OsStr::new("patch_backups"));
    if bk.is_absolute() || !under_backups {
        return Err(format!("backup fuera de .agents/data/patch_backups: {backup_rel}"));
    }
    let bytes = std::fs::read(backup_ws.join(bk))
        .map_err(|e| format!("backup ilegible {backup_rel}: {e}"))?;
    let n = bytes.len() as u64;
    let target = safe_rollback_target(target_ws, file_path)?;
    if let Some(parent) = target.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = target.with_extension("rollback_tmp");
    std::fs::write(&tmp, &bytes)
        .and_then(|_| std::fs::rename(&tmp, &target))
        .map_err(|e| format!("falló restauración de {file_path}: {e}"))?;
    Ok(n)
}

/// Record compacto del proposer dentro de `rounds[]` del trace.
fn proposer_record(res: &SubagentResult) -> Value {
    json!({
        "agent": res.agent_name,
        "success": res.success,
        "execution_time_ms": res.execution_time_ms,
        "error": res.error,
        "result_preview": cap_value(res.result.clone(), 4_000),
    })
}

/// Estado interno del loop — se convierte en el `result.duo` final.
#[derive(Default)]
struct DuoOutcome {
    converged: bool,
    final_verdict: String,
    rounds_run: u8,
    rounds: Vec<Value>,
    proposal: Option<Value>,
    objections: Vec<String>,
    warnings: Vec<String>,
    abort_reason: Option<String>,
    /// Entradas `{round, file_path, backup}` recolectadas de
    /// `result.rollback` de cada ronda del proposer.
    rollback_entries: Vec<Value>,
    /// Archivos restaurados al contenido original cuando el dúo no
    /// converge (`{file_path, backup, bytes}`).
    rolled_back: Vec<Value>,
    /// Errores de restauración (el archivo queda mutado — se reporta).
    rollback_errors: Vec<Value>,
}

/// Siguientes pasos ejecutables tras un dúo (mismo formato que
/// `next_steps_for`: action/via/hint — nada de placeholders).
fn duo_next_steps(resolved: &ResolvedDuo, converged: bool) -> Value {
    if converged {
        json!([
            {
                "action": "Revisar la traza completa del debate",
                "via": "GET /api/v1/subagents/duo/trace/{task_id}",
                "hint": "Cada ronda tiene proposer + verifiers con signals — la evidencia del approve está en result.rounds",
            },
            {
                "action": "Verificar el resultado final antes de confiar en él",
                "via": "cargo check / tests sobre el workspace",
                "hint": format!("El proposer fue {} — su resultado final está en result.proposal", resolved.proposer),
            },
            {
                "action": "Re-correr el dúo con más rondas si la primera convergió justito",
                "via": format!("POST /api/v1/subagents/duo {{\"duo\":{{\"pair\":\"{}\",\"max_rounds\":5}}}}", resolved.name),
                "hint": "max_rounds clamp 1..=5; más rondas = más costo CPU",
            },
        ])
    } else {
        json!([
            {
                "action": "Leer las objeciones del verifier",
                "via": "result.objections + result.rounds[i].verifiers[].objections",
                "hint": "Están redactadas para reinyectarse al proposer en la próxima ronda",
            },
            {
                "action": "Reintentar el dúo con los parámetros del verifier corregidos",
                "via": "POST /api/v1/subagents/duo — ajustar parameters (target_path, file_path, etc.)",
                "hint": "Si el verifier fue inconclusive, probablemente le faltan sus params de entrada",
            },
            {
                "action": "Ejecutar el proposer solo si el debate no converge",
                "via": format!("POST /api/v1/subagents/execute {{\"agent_name\":\"{}\"}}", resolved.proposer),
                "hint": "Sin verifier el resultado es el de siempre — el dúo es una capa de verificación, no un requisito",
            },
        ])
    }
}

#[cfg(test)]
mod tests {
    //! Tests del loop con agentes mock: ejercitan resolve→rounds→judge→
    //! persistencia SIN depender de LLM, runners ni sidecars externos.
    //! Los mocks se insertan en `orch.agents` (campo accesible desde
    //! módulos descendientes de `subagents`).

    use super::*;
    use crate::subagents::{Subagent, Task};
    use async_trait::async_trait;
    use serde_json::json;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    /// Serializa los tests del módulo: el kill-switch test muta
    /// BYEBUT_DUO y sin lock podría correr en paralelo con los demás.
    static DUO_TEST_LOCK: Mutex<()> = Mutex::new(());

    // Los agentes mock no deben depender del sidecar Nervio local.
    struct DuoTestGuard {
        _lock: std::sync::MutexGuard<'static, ()>,
        previous_nervio_hook: Option<std::ffi::OsString>,
    }

    impl DuoTestGuard {
        fn new() -> Self {
            let lock = DUO_TEST_LOCK.lock().unwrap();
            let previous_nervio_hook = std::env::var_os("BYEBUT_NERVIO_HOOK");
            std::env::set_var("BYEBUT_NERVIO_HOOK", "off");
            Self {
                _lock: lock,
                previous_nervio_hook,
            }
        }
    }

    impl Drop for DuoTestGuard {
        fn drop(&mut self) {
            if let Some(value) = self.previous_nervio_hook.take() {
                std::env::set_var("BYEBUT_NERVIO_HOOK", value);
            } else {
                std::env::remove_var("BYEBUT_NERVIO_HOOK");
            }
        }
    }

    /// Agente fake: devuelve un resultado fijo y graba los context que vio
    /// (para afirmar que duo_feedback/duo_proposal llegaron por context).
    struct MockAgent {
        name: String,
        result: Value,
        fail: bool,
        seen_contexts: Arc<Mutex<Vec<Option<HashMap<String, Value>>>>>,
    }

    #[async_trait]
    impl Subagent for MockAgent {
        async fn execute(&self, task: &Task) -> SubagentResult {
            self.seen_contexts
                .lock()
                .unwrap()
                .push(task.context.clone());
            if self.fail {
                SubagentResult::failure(
                    task.task_id.clone(),
                    self.name.clone(),
                    "mock failure".to_string(),
                    1,
                )
            } else {
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name.clone(),
                    self.result.clone(),
                    1,
                )
            }
        }
        fn name(&self) -> String {
            self.name.clone()
        }
        fn capabilities(&self) -> Vec<String> {
            vec![]
        }
        fn priority(&self) -> u32 {
            0
        }
        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(Self {
                name: self.name.clone(),
                result: self.result.clone(),
                fail: self.fail,
                seen_contexts: self.seen_contexts.clone(),
            })
        }
    }

    fn mock(name: &str, result: Value, seen: &Arc<Mutex<Vec<Option<HashMap<String, Value>>>>>) -> Box<dyn Subagent> {
        Box::new(MockAgent {
            name: name.to_string(),
            result,
            fail: false,
            seen_contexts: seen.clone(),
        })
    }

    fn duo_task(duo: Value) -> Task {
        let mut parameters = HashMap::new();
        parameters.insert("duo".to_string(), duo);
        parameters.insert("target_path".to_string(), json!("."));
        Task {
            task_id: format!("duo-test-{}", uuid::Uuid::new_v4()),
            task_type: "duo".to_string(),
            parameters,
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    /// Orchestrator sin predictor/bridge + mocks registrados.
    /// Devuelve (orch, contexts del proposer, contexts del verifier).
    fn orch_with_mocks(
        proposer_result: Value,
        verifier_result: Value,
    ) -> (
        SubagentOrchestrator,
        Arc<Mutex<Vec<Option<HashMap<String, Value>>>>>,
        Arc<Mutex<Vec<Option<HashMap<String, Value>>>>>,
    ) {
        let mut orch = SubagentOrchestrator::new_without_predictor();
        let p_seen = Arc::new(Mutex::new(Vec::new()));
        let v_seen = Arc::new(Mutex::new(Vec::new()));
        orch.agents.insert(
            "MockProposer".to_string(),
            mock("MockProposer", proposer_result, &p_seen),
        );
        orch.agents.insert(
            "MockVerifier".to_string(),
            mock("MockVerifier", verifier_result, &v_seen),
        );
        (orch, p_seen, v_seen)
    }

    #[tokio::test]
    async fn duo_converges_on_first_round_when_verifier_passes() {
        let _g = DuoTestGuard::new();
        let (orch, _p, _v) = orch_with_mocks(
            json!({"proposal": "do the thing"}),
            json!({"passed": true, "output": "all green"}),
        );
        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["MockVerifier"],
            "max_rounds": 3,
        }));
        let res = orch.execute_duo(&task).await;
        assert!(res.success, "duo debería converger: {:?}", res.error);
        assert_eq!(res.agent_name, "DuoOrchestrator:custom");
        let r = &res.result;
        assert_eq!(r["converged"], json!(true));
        assert_eq!(r["final_verdict"], json!("approve"));
        assert_eq!(r["rounds_run"], json!(1));
        assert_eq!(r["rounds"].as_array().unwrap().len(), 1);
        // Trace persistido.
        let trace_path = r["trace_path"].as_str().unwrap();
        assert!(trace_path.starts_with(".agents/data/duo/"));
    }

    #[tokio::test]
    async fn duo_revises_with_feedback_until_approve() {
        let _g = DuoTestGuard::new();
        // Verifier que falla la ronda 1 y aprueba la 2 — el proposer debe
        // ver duo_feedback en su context de la ronda 2.
        struct FlakyVerifier {
            seen: Arc<Mutex<Vec<Option<HashMap<String, Value>>>>>,
            calls: Arc<std::sync::atomic::AtomicUsize>,
        }
        #[async_trait]
        impl Subagent for FlakyVerifier {
            async fn execute(&self, task: &Task) -> SubagentResult {
                self.seen.lock().unwrap().push(task.context.clone());
                let n = self.calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                let result = if n == 0 {
                    json!({"passed": false, "output": "round 1 fails"})
                } else {
                    json!({"passed": true})
                };
                SubagentResult::success(task.task_id.clone(), "FlakyVerifier".into(), result, 1)
            }
            fn name(&self) -> String { "FlakyVerifier".into() }
            fn capabilities(&self) -> Vec<String> { vec![] }
            fn priority(&self) -> u32 { 0 }
            fn clone_box(&self) -> Box<dyn Subagent> { Box::new(Self { seen: self.seen.clone(), calls: self.calls.clone() }) }
        }

        let mut orch = SubagentOrchestrator::new_without_predictor();
        let p_seen = Arc::new(Mutex::new(Vec::new()));
        let v_seen = Arc::new(Mutex::new(Vec::new()));
        let calls = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        orch.agents.insert("MockProposer".to_string(), mock("MockProposer", json!({"ok":true}), &p_seen));
        orch.agents.insert(
            "FlakyVerifier".to_string(),
            Box::new(FlakyVerifier { seen: v_seen.clone(), calls }),
        );

        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["FlakyVerifier"],
            "max_rounds": 3,
        }));
        let res = orch.execute_duo(&task).await;
        assert!(res.success, "debió converger en ronda 2: {:?}", res.error);
        assert_eq!(res.result["rounds_run"], json!(2));
        assert_eq!(res.result["final_verdict"], json!("approve"));

        // El proposer de la ronda 2 recibió duo_feedback con las objeciones.
        let contexts = p_seen.lock().unwrap();
        assert_eq!(contexts.len(), 2, "proposer corrió 2 rondas");
        let ctx2 = contexts[1].as_ref().expect("context ronda 2");
        let feedback = ctx2.get("duo_feedback").expect("duo_feedback en ronda 2");
        let fb = feedback.as_array().unwrap();
        assert!(!fb.is_empty(), "duo_feedback debe tener objeciones de la ronda 1");
        // El verifier vio la propuesta del proposer por context.
        let vctx = v_seen.lock().unwrap();
        let proposal = vctx[0].as_ref().unwrap().get("duo_proposal").unwrap();
        assert_eq!(proposal["ok"], json!(true));
    }

    #[tokio::test]
    async fn duo_exhausts_rounds_and_reports_not_converged() {
        let _g = DuoTestGuard::new();
        let (orch, _p, _v) = orch_with_mocks(
            json!({"proposal": "x"}),
            json!({"passed": false, "output": "always fails"}),
        );
        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["MockVerifier"],
            "max_rounds": 2,
        }));
        let res = orch.execute_duo(&task).await;
        assert!(!res.success);
        assert!(res.error.unwrap().starts_with("DUO_NOT_CONVERGED"));
        assert_eq!(res.result["final_verdict"], json!("revise_exhausted"));
        assert_eq!(res.result["rounds_run"], json!(2));
        assert_eq!(res.result["rounds"].as_array().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn duo_rejects_when_all_verifiers_down() {
        let _g = DuoTestGuard::new();
        struct DownVerifier;
        #[async_trait]
        impl Subagent for DownVerifier {
            async fn execute(&self, task: &Task) -> SubagentResult {
                SubagentResult::failure(task.task_id.clone(), "DownVerifier".into(), "sidecar caído".into(), 1)
            }
            fn name(&self) -> String { "DownVerifier".into() }
            fn capabilities(&self) -> Vec<String> { vec![] }
            fn priority(&self) -> u32 { 0 }
            fn clone_box(&self) -> Box<dyn Subagent> { Box::new(DownVerifier) }
        }
        let mut orch = SubagentOrchestrator::new_without_predictor();
        let p_seen = Arc::new(Mutex::new(Vec::new()));
        orch.agents.insert("MockProposer".to_string(), mock("MockProposer", json!({"ok":1}), &p_seen));
        orch.agents.insert("DownVerifier".to_string(), Box::new(DownVerifier));

        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["DownVerifier"],
        }));
        let res = orch.execute_duo(&task).await;
        assert!(!res.success);
        assert_eq!(res.result["final_verdict"], json!("reject"));
        // Un solo round: no tiene sentido re-proponer si no hay quién verifique.
        assert_eq!(res.result["rounds_run"], json!(1));
    }

    #[tokio::test]
    async fn duo_rejects_mutating_verifier_spec() {
        let _g = DuoTestGuard::new();
        // PatchAgent es workspace_write — no puede ser verifier.
        let (orch, _p, _v) = orch_with_mocks(json!({}), json!({}));
        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["PatchAgent"],
        }));
        let res = orch.execute_duo(&task).await;
        assert!(!res.success);
        assert!(res.error.unwrap().contains("DUO_SPEC"));
    }

    #[tokio::test]
    async fn duo_rejects_unknown_pair() {
        let _g = DuoTestGuard::new();
        let (orch, _p, _v) = orch_with_mocks(json!({}), json!({}));
        let task = duo_task(json!({"pair": "no-existe"}));
        let res = orch.execute_duo(&task).await;
        assert!(!res.success);
        assert!(res.error.unwrap().contains("DUO_SPEC"));
    }

    #[tokio::test]
    async fn duo_disabled_killswitch() {
        let _g = DuoTestGuard::new();
        // BYEBUT_DUO=off → fallo honesto sin ejecutar nada.
        std::env::set_var("BYEBUT_DUO", "off");
        let (orch, _p, _v) = orch_with_mocks(json!({}), json!({}));
        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["MockVerifier"],
        }));
        let res = orch.execute_duo(&task).await;
        std::env::remove_var("BYEBUT_DUO");
        assert!(!res.success);
        assert!(res.error.unwrap().contains("DUO_DISABLED"));
    }

    #[tokio::test]
    async fn duo_non_converged_restores_proposer_file() {
        let _g = DuoTestGuard::new();
        // Archivo real dentro del workspace (.agents/data está gitignored).
        let ws = duo_workspace_root();
        let rel_file = format!(".agents/data/duo_rollback_{}.txt", uuid::Uuid::new_v4());
        let target = ws.join(&rel_file);
        std::fs::create_dir_all(target.parent().unwrap()).unwrap();
        std::fs::write(&target, "ORIGINAL").unwrap();

        // Backup content-addressed, igual que PatchAgent::backup_original.
        let hash = {
            use sha2::{Digest, Sha256};
            format!("{:x}", Sha256::digest(b"ORIGINAL"))
        };
        let bk_rel = format!(".agents/data/patch_backups/{hash}.bak");
        let bk_path = ws.join(&bk_rel);
        std::fs::create_dir_all(bk_path.parent().unwrap()).unwrap();
        std::fs::write(&bk_path, "ORIGINAL").unwrap();

        // El proposer "escribió" — el archivo quedó mutado pre-veredicto.
        std::fs::write(&target, "MUTATED-BY-PROPOSER").unwrap();

        let (orch, _p, _v) = orch_with_mocks(
            json!({
                "file_path": rel_file,
                "rollback": {"file_path": rel_file, "backup": bk_rel},
            }),
            json!({"passed": false, "output": "tests failing"}),
        );
        let task = duo_task(json!({
            "proposer": "MockProposer",
            "verifiers": ["MockVerifier"],
            "max_rounds": 1,
        }));
        let res = orch.execute_duo(&task).await;
        assert!(!res.success, "duo no debe converger con verifier en fail");
        assert_eq!(
            std::fs::read_to_string(&target).unwrap(),
            "ORIGINAL",
            "rollback debe restaurar el contenido pre-duo"
        );
        let rolled = res.result["rolled_back"].as_array().cloned().unwrap_or_default();
        assert_eq!(rolled.len(), 1);
        assert_eq!(rolled[0]["file_path"], json!(rel_file));
        let _ = std::fs::remove_file(&target);
    }

    #[test]
    fn rollback_rejects_unsafe_paths() {
        let dir = std::env::temp_dir().join(format!("duo_rb_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join(".agents/data/patch_backups")).unwrap();
        std::fs::write(dir.join(".agents/data/patch_backups/x.bak"), "data").unwrap();
        // file_path con traversal → error, no escribe.
        assert!(restore_one(&dir, &dir, "../escape.txt", ".agents/data/patch_backups/x.bak").is_err());
        // backup fuera del dir permitido → error.
        assert!(restore_one(&dir, &dir, "ok.txt", "../secret.bak").is_err());
        // backup inexistente → error.
        assert!(restore_one(&dir, &dir, "ok.txt", ".agents/data/patch_backups/nope.bak").is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rollback_restores_first_entry_per_file() {
        let dir = std::env::temp_dir().join(format!("duo_rb2_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::create_dir_all(dir.join(".agents/data/patch_backups")).unwrap();
        std::fs::write(dir.join(".agents/data/patch_backups/a.bak"), "V1").unwrap();
        std::fs::write(dir.join(".agents/data/patch_backups/b.bak"), "V2").unwrap();
        std::fs::write(dir.join("sub/f.txt"), "CURRENT").unwrap();
        let entries = vec![
            json!({"round":1,"file_path":"sub/f.txt","backup":".agents/data/patch_backups/a.bak"}),
            json!({"round":2,"file_path":"sub/f.txt","backup":".agents/data/patch_backups/b.bak"}),
        ];
        let (restored, errors) = apply_duo_rollback_in(&dir, &entries);
        assert!(errors.is_empty());
        assert_eq!(restored.len(), 1, "dedup por file_path");
        // La PRIMERA entrada gana: ronda 1 = más cerca del original.
        assert_eq!(std::fs::read_to_string(dir.join("sub/f.txt")).unwrap(), "V1");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rollback_existed_false_deletes_created_file() {
        let dir = std::env::temp_dir().join(format!("duo_rb3_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("sub/new.txt"), "CREATED-BY-PROPOSER").unwrap();
        let entries = vec![json!({
            "round": 1,
            "file_path": "sub/new.txt",
            "backup": "",
            "existed": false,
        })];
        let (restored, errors) = apply_duo_rollback_in(&dir, &entries);
        assert!(errors.is_empty(), "{errors:?}");
        assert_eq!(restored.len(), 1);
        assert!(!dir.join("sub/new.txt").exists(), "archivo nuevo debe eliminarse");
        let _ = std::fs::remove_dir_all(&dir);
    }

    // ─── verifier_param_overrides ────────────────────────────────────
    // Regresión del bug real: los verifiers del dúo heredaban los params
    // del proposer → CompilerFixAgent moría sin error_message y
    // UnitTestAgent corría cargo test en el crate equivocado.

    fn task_with_params(params: &[(&str, Value)]) -> Task {
        Task {
            task_id: "t".into(),
            task_type: "patch".into(),
            parameters: params.iter().map(|(k, v)| (k.to_string(), v.clone())).collect(),
            context: None,
            required_capability: None,
            agent_name: Some("PatchAgent".into()),
        }
    }

    #[test]
    fn crate_for_file_resolves_prediction_sidecar() {
        let (manifest, dir_rel) =
            crate_for_file("rust-prediction-sidecar/src/api/oracles/energy_solar_cf.rs")
                .expect("debe resolver el crate");
        assert!(manifest.replace('\\', "/").ends_with("rust-prediction-sidecar/Cargo.toml"));
        assert_eq!(dir_rel, "rust-prediction-sidecar");
    }

    #[test]
    fn crate_for_file_walks_up_to_workspace_member() {
        // src/ raíz del crate autonomous — sube hasta encontrar Cargo.toml.
        let (manifest, dir_rel) = crate_for_file("rust-autonomous-sidecar/src/subagents/duo/orchestrator.rs")
            .expect("debe resolver");
        assert!(manifest.replace('\\', "/").ends_with("rust-autonomous-sidecar/Cargo.toml"));
        assert_eq!(dir_rel, "rust-autonomous-sidecar");
    }

    #[test]
    fn crate_for_file_rejects_absolute_and_unknown() {
        assert!(crate_for_file("C:/Windows/file.rs").is_none());
        assert!(crate_for_file("no/such/crate/file.rs").is_none());
    }

    #[test]
    fn verifier_overrides_scoped_per_agent() {
        let t = task_with_params(&[("file_path", json!("rust-prediction-sidecar/src/x.rs"))]);

        let cf = verifier_param_overrides("CompilerFixAgent", &t);
        assert_eq!(cf.get("file_path"), Some(&json!("rust-prediction-sidecar/src/x.rs")));
        assert!(cf.get("manifest_path").unwrap().as_str().unwrap().contains("rust-prediction-sidecar"));
        assert_eq!(cf.get("run_cargo_check"), Some(&json!(true)));

        let ut = verifier_param_overrides("UnitTestAgent", &t);
        assert_eq!(ut.get("target_path"), Some(&json!("rust-prediction-sidecar")));
        assert!(!ut.contains_key("manifest_path"));

        // target_path explícito del task gana sobre el derivado.
        let t2 = task_with_params(&[
            ("file_path", json!("rust-prediction-sidecar/src/x.rs")),
            ("target_path", json!("custom-dir")),
        ]);
        let ut2 = verifier_param_overrides("UnitTestAgent", &t2);
        assert!(!ut2.contains_key("target_path"), "no pisar target_path explícito");

        // DiffReview sin input revisable → no inyectar una instrucción vacía.
        assert!(verifier_param_overrides("DiffReviewAgent", &t).is_empty());
        let review_task = task_with_params(&[
            ("file_path", json!("rust-prediction-sidecar/src/x.rs")),
            ("files", json!(["rust-prediction-sidecar/src/x.rs"])),
        ]);
        let review = verifier_param_overrides("DiffReviewAgent", &review_task);
        assert_eq!(review.get("files"), Some(&json!(["rust-prediction-sidecar/src/x.rs"])));
        assert!(review.contains_key("instruction"));
        let t3 = task_with_params(&[]);
        assert!(verifier_param_overrides("UnitTestAgent", &t3).is_empty());
    }

    #[test]
    fn verifier_overrides_docs_file_avoids_workspace_cargo() {
        // Regresión del timeout real: docs/_probe.md no es de un crate —
        // CompilerFixAgent NO debe recibir manifest_path del workspace
        // root (cargo check de todo = 300s), y UnitTestAgent debe caer
        // al dir del archivo (docs/) donde no hay tests que correr.
        let t = task_with_params(&[(
            "allowed_files",
            json!([{"path": "docs/_probe_codegen_tmp.md", "mode": "Create"}]),
        )]);
        assert!(verifier_param_overrides("CompilerFixAgent", &t).is_empty());
        let ut = verifier_param_overrides("UnitTestAgent", &t);
        assert_eq!(ut.get("target_path"), Some(&json!("docs")));
    }
}

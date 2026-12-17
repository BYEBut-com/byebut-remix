//! Cycle — el loop de mejora de TECH_LEAD.
//!
//! Por ciclo:
//! 1. Observer: salud de agentes desde agent_perf.jsonl → prioridad.
//! 2. Registry: resuelve archivo fuente del agente top-N.
//! 3. Engine.diagnose: LLM evalúa si hay mejora clara.
//! 4. Engine.propose_edits: LLM genera edits quirúrgicos.
//! 5. Safety.validate_path + patcher.apply_edit (dry-run primero).
//! 6. Si mode=auto y risk!=high: aplica + verifier.cargo_check.
//!    Si check falla → rollback desde backup.
//! 7. battery.record + audit.jsonl.

use crate::battery::{self, BatteryRecord};
use crate::config::Config;
use crate::engine::{Diagnosis, Engine};
use crate::observer;
use crate::patcher;
use crate::pending::{self, PendingEdit, PendingFile};
use crate::registry;
use crate::safety::{self, SafetyState};
use crate::verifier;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::Mutex;

/// Estado compartido del sidecar.
pub struct AppState {
    pub cfg: Config,
    pub engine: Engine,
    pub http: reqwest::Client,
    pub safety: Mutex<SafetyState>,
    /// Ciclos completados (historial en memoria, últimas 50).
    pub cycles: Mutex<Vec<Value>>,
    /// Ciclo en curso (solo uno a la vez).
    pub running: Mutex<bool>,
    pub started: std::time::Instant,
    /// Contadores de sesión.
    pub stats: Mutex<Stats>,
}

#[derive(Debug, Default)]
pub struct Stats {
    pub cycles_run: u64,
    pub agents_diagnosed: u64,
    pub patches_applied: u64,
    pub patches_dry_run: u64,
    pub patches_review_rejected: u64,
    pub verify_failures: u64,
    pub rollbacks: u64,
    pub llm_errors: u64,
}

/// Un ciclo completo. `target_agent` = Some(name) fuerza un agente;
/// None = el de mayor priority_score.
pub async fn run_cycle(state: &Arc<AppState>, target_agent: Option<&str>) -> Value {
    // Guard anti-concurrencia.
    {
        let mut running = state.running.lock().await;
        if *running {
            return json!({"status":"busy","error":"ciclo en curso"});
        }
        *running = true;
    }
    let result = cycle_inner(state, target_agent).await;
    *state.running.lock().await = false;
    result
}

async fn cycle_inner(state: &Arc<AppState>, target_agent: Option<&str>) -> Value {
    let cfg = &state.cfg;
    let cycle_id = uuid::Uuid::new_v4().to_string();
    let started = std::time::Instant::now();

    // Kill-switch.
    let env_off = std::env::var("BYEBUT_TECHLEAD")
        .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "off" | "0" | "false" | "no"))
        .unwrap_or(false);
    if safety::is_halted(&cfg.root, env_off) {
        return json!({"status":"halted","cycle_id":cycle_id});
    }

    // 1. Salud de agentes.
    let health_map = observer::load_health(&cfg.agent_perf_abs(), cfg.perf_window_hours);
    if health_map.is_empty() {
        return json!({"status":"no_data","error":"agent_perf.jsonl vacío o ilegible","cycle_id":cycle_id});
    }

    // Priorización.
    let mut ranked: Vec<_> = health_map.values().cloned().collect();
    ranked.sort_by(|a, b| b.priority_score.partial_cmp(&a.priority_score).unwrap_or(std::cmp::Ordering::Equal));

    let mut targets: Vec<String> = Vec::new();
    if let Some(a) = target_agent {
        targets.push(a.to_string());
    } else {
        for h in ranked.iter().take(cfg.max_agents_per_cycle) {
            // Skip agentes sin señal de problema (success_rate > 95% y pocos errores).
            if h.attributable_rate > 0.95 && h.agent_errors < 3 {
                continue;
            }
            targets.push(h.agent.clone());
        }
    }

    if targets.is_empty() {
        return json!({"status":"all_healthy","agents_checked":health_map.len(),"cycle_id":cycle_id});
    }

    let mut report = json!({
        "status":"ok",
        "cycle_id":cycle_id,
        "mode":cfg.mode.as_str(),
        "targets":targets,
        "results":[],
    });
    let results = report["results"].as_array_mut().unwrap();

    // Mission file: roadmap de auditoría vivo que el humano edita.
    // Se inyecta en cada diagnóstico para orientar el trabajo.
    let mission = load_mission(cfg);

    for agent_name in &targets {
        let health = match health_map.get(agent_name) {
            Some(h) => h.clone(),
            None => {
                results.push(json!({"agent":agent_name,"status":"no_metrics"}));
                continue;
            }
        };

        // Resolver archivo fuente.
        let file = match registry::resolve_agent_file(&cfg.root, agent_name, &cfg.allowed_roots) {
            Some(f) => f,
            None => {
                results.push(json!({"agent":agent_name,"status":"no_source_file"}));
                continue;
            }
        };

        // Safety: caps + freeze.
        {
            let mut safety = state.safety.lock().await;
            if let Err(reason) = safety.can_touch(agent_name, cfg) {
                results.push(json!({"agent":agent_name,"status":"blocked","reason":reason}));
                continue;
            }
        }

        // Tamaño del archivo.
        let meta = match std::fs::metadata(&file) {
            Ok(m) => m,
            Err(e) => {
                results.push(json!({"agent":agent_name,"status":"read_error","error":e.to_string()}));
                continue;
            }
        };
        if meta.len() > cfg.max_source_bytes {
            results.push(json!({"agent":agent_name,"status":"too_large","bytes":meta.len()}));
            continue;
        }

        // Digest del código.
        let digest = match crate::reader::digest_file(&file, 12_000) {
            Ok(d) => d,
            Err(e) => {
                results.push(json!({"agent":agent_name,"status":"digest_error","error":e}));
                continue;
            }
        };

        // Errores recientes del agente.
        let perf_path = cfg.agent_perf_abs();
        let recent: Vec<Value> = observer::tail_records(&perf_path, 200)
            .into_iter()
            .filter(|r| r.get("agent_name").and_then(|a| a.as_str()) == Some(agent_name.as_str()))
            .take(10)
            .collect();

        // Diagnose.
        state.stats.lock().await.agents_diagnosed += 1;
        let diagnosis = match state.engine.diagnose(agent_name, &health, &digest, &recent, &mission).await {
            Ok(Some(d)) => d,
            Ok(None) => {
                results.push(json!({"agent":agent_name,"status":"healthy_no_improvement"}));
                continue;
            }
            Err(e) => {
                state.stats.lock().await.llm_errors += 1;
                results.push(json!({"agent":agent_name,"status":"llm_error","error":e}));
                continue;
            }
        };

        // Verify diagnosis: el LLM debe citar evidencia literal del código.
        // Sin evidencia que matchee el archivo real → se descarta el
        // diagnóstico (anti-alucinación — validado en vivo 2026-12-17:
        // 2/3 diagnósticos eran wrong/stale).
        let file_content = std::fs::read_to_string(&file).unwrap_or_default();
        match state
            .engine
            .verify_diagnosis(agent_name, &diagnosis, &file_content)
            .await
        {
            Ok(v) => {
                let evidence_ok = v
                    .evidence
                    .iter()
                    .any(|ev| evidence_matches(&file_content, ev));
                if v.verdict != "confirmed" || !evidence_ok {
                    results.push(json!({
                        "agent": agent_name,
                        "status": "diagnosis_unverified",
                        "diagnosis": diagnosis.summary,
                        "verify": {"verdict": v.verdict, "reason": v.reason,
                                   "evidence_matched": evidence_ok},
                    }));
                    continue;
                }
            }
            Err(_) => {
                // Verify falla (LLM caído/timeout) → fail-open: seguimos a
                // propose. La verificación filtra alucinaciones cuando el
                // LLM responde; no puede ser gate de disponibilidad.
            }
        }

        // Propose edits.
        // Juntamos excerpt del archivo principal + candidates del diagnosis.
        let mut file_contents: Vec<(String, String)> = Vec::new();
        let rel = file.strip_prefix(&cfg.root).unwrap_or(&file).to_string_lossy().to_string();
        let excerpt = crate::reader::excerpt_around(&file, 0, 8_000).unwrap_or_default();
        file_contents.push((rel.clone(), excerpt));

        // Si el diagnosis sugiere otros archivos, los agregamos.
        if let Some(files) = diagnosis.raw.get("files").and_then(|f| f.as_array()) {
            for f in files.iter().filter_map(|x| x.as_str()).take(cfg.max_files_per_agent - 1) {
                if let Ok(abs) = safety::validate_path(&cfg.root, f, &cfg.allowed_roots) {
                    if abs == file {
                        continue;
                    }
                    if let Ok(exc) = crate::reader::excerpt_around(&abs, 0, 6_000) {
                        file_contents.push((f.to_string(), exc));
                    }
                }
            }
        }

        let mut edits = match state.engine.propose_edits(agent_name, &diagnosis, &file_contents, None).await {
            Ok(e) if !e.is_empty() => e,
            Ok(_) => {
                results.push(json!({"agent":agent_name,"status":"no_edits_proposed","diagnosis":diagnosis.summary}));
                continue;
            }
            Err(e) => {
                state.stats.lock().await.llm_errors += 1;
                results.push(json!({"agent":agent_name,"status":"propose_error","error":e}));
                continue;
            }
        };

        // Anchor retry: si algún `search` no aparece literal en el archivo,
        // un reintento con feedback concreto (qué searches fallaron).
        // Se adopta el retry solo si reduce la cantidad de misses.
        let misses = unmatched_anchors(cfg, &edits);
        if !misses.is_empty() {
            let feedback = misses.join("\n");
            if let Ok(retry) = state
                .engine
                .propose_edits(agent_name, &diagnosis, &file_contents, Some(&feedback))
                .await
            {
                if !retry.is_empty() && unmatched_anchors(cfg, &retry).len() < misses.len() {
                    edits = retry;
                }
            }
        }

        // Aplicar según modo.
        let outcome = apply_proposal(state, agent_name, &diagnosis, &edits, &file, &cycle_id).await;
        results.push(outcome);
    }

    report["duration_ms"] = json!(started.elapsed().as_millis() as u64);
    state.stats.lock().await.cycles_run += 1;

    // Guardar en historial.
    {
        let mut cycles = state.cycles.lock().await;
        cycles.push(report.clone());
        if cycles.len() > 50 {
            cycles.remove(0);
        }
    }
    report
}

/// Aplica una propuesta de edits con verify+rollback según modo.
async fn apply_proposal(
    state: &Arc<AppState>,
    agent: &str,
    diagnosis: &Diagnosis,
    edits: &[crate::engine::ProposedEdit],
    main_file: &PathBuf,
    cycle_id: &str,
) -> Value {
    let cfg = &state.cfg;
    let mode = cfg.mode;

    // Pre-filtro con el reviewer local (Qwen 1.5B vía Ollama :11434):
    // caza dead code, duplicados, placeholders y panics UTF-8 antes de
    // gastar dry-run, cargo check o atención humana. Fail-open: si el
    // reviewer está caído la propuesta sigue el camino normal.
    let edits_block = edits
        .iter()
        .take(12)
        .map(|e| {
            let trunc = |s: &str| {
                if s.chars().count() > 1200 {
                    s.chars().take(1200).collect::<String>() + "…[trunc]"
                } else {
                    s.to_string()
                }
            };
            format!(
                "--- {} ---\nSEARCH:\n{}\nREPLACE:\n{}",
                e.file,
                trunc(&e.search),
                trunc(&e.replace)
            )
        })
        .collect::<Vec<_>>()
        .join("\n\n");
    match state
        .engine
        .review_patch(agent, &diagnosis.summary, &edits_block)
        .await
    {
        Ok((true, _)) => {}
        Ok((false, issues)) => {
            state.stats.lock().await.patches_review_rejected += 1;
            return json!({
                "agent": agent,
                "status": "patch_rejected",
                "diagnosis": diagnosis.summary,
                "risk": diagnosis.risk,
                "review_issues": issues,
            });
        }
        Err(_) => {
            // Reviewer caído → fail-open, no gatea disponibilidad.
        }
    }

    // Agrupar edits por archivo.
    let mut by_file: std::collections::HashMap<String, Vec<&crate::engine::ProposedEdit>> =
        std::collections::HashMap::new();
    for e in edits {
        by_file.entry(e.file.clone()).or_default().push(e);
    }

    let mut applied_files: Vec<PathBuf> = Vec::new();
    let mut applied_backups: Vec<(PathBuf, String)> = Vec::new(); // (file, backup_path)
    let mut dry_results: Vec<Value> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    // Propuestas risk=high que pasaron dry-run → cola de aprobación humana.
    let mut pending_files: Vec<PendingFile> = Vec::new();

    for (rel_path, file_edits) in by_file.iter() {
        // Validar path.
        let abs = match safety::validate_path(&cfg.root, rel_path, &cfg.allowed_roots) {
            Ok(p) => p,
            Err(e) => {
                errors.push(format!("{rel_path}: {e}"));
                continue;
            }
        };

        // Validar tamaño.
        if let Ok(meta) = std::fs::metadata(&abs) {
            if meta.len() > cfg.max_source_bytes {
                errors.push(format!("{rel_path}: excede max_source_bytes"));
                continue;
            }
        }

        // Dry-run primero: validar que search matchea.
        let mut file_ok = true;
        for e in file_edits.iter().take(cfg.max_edits_per_file) {
            let dry = patcher::apply_edit(&cfg.root, &abs, &e.search, &e.replace, &e.rationale, true);
            if let Some(err) = dry.error {
                errors.push(format!("{rel_path}: {err}"));
                file_ok = false;
                break;
            }
            dry_results.push(json!({
                "file": rel_path,
                "rationale": e.rationale,
                "diff": dry.diff_summary,
            }));
        }
        if !file_ok {
            continue;
        }

        if !mode.can_write() {
            // propose/observe: solo reportar.
            continue;
        }

        // Risk gate: high → encolar para aprobación humana (persistente).
        // Solo cuando el modo permite escribir — en observe/propose el
        // dry-run ya es el resultado final.
        if diagnosis.risk == "high" {
            if mode.can_write() {
                pending_files.push(PendingFile {
                    path: rel_path.clone(),
                    edits: file_edits
                        .iter()
                        .take(cfg.max_edits_per_file)
                        .map(|e| PendingEdit {
                            rationale: e.rationale.clone(),
                            search: e.search.clone(),
                            replace: e.replace.clone(),
                        })
                        .collect(),
                });
            }
            errors.push(format!("{rel_path}: risk=high → encolado para aprobación humana"));
            continue;
        }

        // Aplicar edits reales.
        let mut file_applied = false;
        for e in file_edits.iter().take(cfg.max_edits_per_file) {
            let res = patcher::apply_edit(&cfg.root, &abs, &e.search, &e.replace, &e.rationale, false);
            if res.applied {
                file_applied = true;
                if let Some(bp) = &res.backup_path {
                    applied_backups.push((abs.clone(), bp.clone()));
                }
            } else if let Some(err) = res.error {
                errors.push(format!("{rel_path}: apply falló: {err}"));
            }
        }
        if file_applied {
            applied_files.push(abs);
        }
    }

    // Encolar propuesta si quedó algo pendiente de aprobación humana.
    let pending_id = if !pending_files.is_empty() {
        Some(pending::enqueue(
            &cfg.root,
            agent,
            &diagnosis.summary,
            &diagnosis.risk,
            cycle_id,
            pending_files,
        ))
    } else {
        None
    };

    // Verificación con cargo check si aplicamos algo.
    let mut verify_ok = true;
    let mut verify_detail: Vec<Value> = Vec::new();
    if !applied_files.is_empty() {
        state.stats.lock().await.patches_applied += 1;
        let (ok, results) = verifier::verify_files(&cfg.root, &applied_files, cfg.check_timeout_secs);
        verify_ok = ok;
        for (pkg, r) in results {
            verify_detail.push(json!({"package":pkg,"ok":r.ok,"timed_out":r.timed_out,"ms":r.duration_ms,"tail":r.tail}));
        }
    } else if !dry_results.is_empty() {
        state.stats.lock().await.patches_dry_run += 1;
    }

    // Rollback si verify falló.
    let mut rolled_back = false;
    if !verify_ok && !applied_files.is_empty() {
        rolled_back = true;
        state.stats.lock().await.rollbacks += 1;
        state.stats.lock().await.verify_failures += 1;
        state.safety.lock().await.record_failure(agent);
        for (file, backup) in &applied_backups {
            let _ = patcher::restore(&cfg.root, backup, file);
        }
    } else if !applied_files.is_empty() {
        state.safety.lock().await.record_touch(agent);
    }

    // Battery record.
    let outcome = if rolled_back {
        "rolled_back"
    } else if !applied_files.is_empty() {
        "applied"
    } else if !dry_results.is_empty() {
        "dry_run"
    } else {
        "skipped"
    };
    let files_touched: Vec<String> = applied_files
        .iter()
        .map(|f| f.strip_prefix(&cfg.root).unwrap_or(f).to_string_lossy().to_string())
        .collect();
    battery::record(
        &state.http,
        &cfg.battery_url,
        &cfg.root,
        &BatteryRecord {
            agent: agent.to_string(),
            diagnosis: diagnosis.summary.clone(),
            risk: diagnosis.risk.clone(),
            outcome: outcome.to_string(),
            files_touched: files_touched.clone(),
            diff_summary: dry_results
                .iter()
                .map(|d| d.get("diff").and_then(|x| x.as_str()).unwrap_or("").to_string())
                .collect::<Vec<_>>()
                .join("; "),
            confidence: if outcome == "applied" { 0.8 } else if outcome == "rolled_back" { 0.3 } else { 0.5 },
            metadata: json!({
                "mode": mode.as_str(),
                "verify": verify_detail,
                "main_file": main_file.strip_prefix(&cfg.root).unwrap_or(main_file).to_string_lossy(),
            }),
        },
    )
    .await;

    json!({
        "agent": agent,
        "status": if rolled_back { "rolled_back" } else if !applied_files.is_empty() { "applied" } else if !dry_results.is_empty() { "dry_run" } else { "skipped" },
        "diagnosis": diagnosis.summary,
        "risk": diagnosis.risk,
        "files_touched": files_touched,
        "dry_run_edits": dry_results,
        "verify": verify_detail,
        "errors": errors,
        "backups": applied_backups.iter().map(|(_,b)| b.clone()).collect::<Vec<_>>(),
        "pending_id": pending_id,
    })
}

/// Aprueba una propuesta pendiente: re-valida paths + dry-run de cada
/// search contra el archivo ACTUAL (pudo cambiar desde que se generó),
/// aplica, verifica con cargo check y rollback si falla.
/// La aprobación humana bypasea el risk gate pero NO la verificación.
pub async fn approve_pending(state: &Arc<AppState>, id: &str) -> Value {
    let cfg = &state.cfg;
    let Some(mut p) = pending::load(&cfg.root, id) else {
        return json!({"status":"error","error":"pending no encontrado"});
    };
    if p.status != "pending" {
        return json!({"status":"error","error":format!("pending ya resuelto: {}", p.status)});
    }

    // Fase 1: re-validar TODO antes de tocar nada (atómico en validación).
    let mut plan: Vec<(PathBuf, Vec<(String, String, String)>)> = Vec::new(); // (abs, [(search,replace,rationale)])
    let mut errors: Vec<String> = Vec::new();
    for file in &p.files {
        let abs = match safety::validate_path(&cfg.root, &file.path, &cfg.allowed_roots) {
            Ok(a) => a,
            Err(e) => {
                errors.push(format!("{}: {e}", file.path));
                continue;
            }
        };
        for e in file.edits.iter().take(cfg.max_edits_per_file) {
            let dry = patcher::apply_edit(&cfg.root, &abs, &e.search, &e.replace, &e.rationale, true);
            if let Some(err) = dry.error {
                errors.push(format!("{}: {err}", file.path));
            } else {
                plan.push((abs.clone(), vec![(e.search.clone(), e.replace.clone(), e.rationale.clone())]));
            }
        }
    }
    if !errors.is_empty() || plan.is_empty() {
        pending::resolve(&cfg.root, &mut p, "stale", &format!("validación falló: {}", errors.join("; ")));
        return json!({"status":"stale","pending_id":id,"errors":errors});
    }

    // Fase 2: aplicar edits reales (agrupados por archivo).
    let mut by_file: std::collections::HashMap<PathBuf, Vec<(String, String, String)>> =
        std::collections::HashMap::new();
    for (abs, edits) in plan {
        by_file.entry(abs).or_default().extend(edits);
    }
    let mut applied_files: Vec<PathBuf> = Vec::new();
    let mut applied_backups: Vec<(PathBuf, String)> = Vec::new();
    let mut apply_errors: Vec<String> = Vec::new();
    for (abs, file_edits) in &by_file {
        let rel = abs.strip_prefix(&cfg.root).unwrap_or(abs).to_string_lossy().to_string();
        let mut file_applied = false;
        for (search, replace, rationale) in file_edits {
            let res = patcher::apply_edit(&cfg.root, abs, search, replace, rationale, false);
            if res.applied {
                file_applied = true;
                if let Some(bp) = &res.backup_path {
                    applied_backups.push((abs.clone(), bp.clone()));
                }
            } else if let Some(err) = res.error {
                apply_errors.push(format!("{rel}: {err}"));
            }
        }
        if file_applied {
            applied_files.push(abs.clone());
        }
    }

    // Fase 3: cargo check + rollback si falla.
    let (verify_ok, verify_detail) = if applied_files.is_empty() {
        (true, Vec::new())
    } else {
        verifier::verify_files(&cfg.root, &applied_files, cfg.check_timeout_secs)
    };
    let verify_json: Vec<Value> = verify_detail
        .iter()
        .map(|(pkg, r)| json!({"package":pkg,"ok":r.ok,"timed_out":r.timed_out,"ms":r.duration_ms}))
        .collect();
    let mut rolled_back = false;
    if !verify_ok && !applied_files.is_empty() {
        rolled_back = true;
        state.stats.lock().await.verify_failures += 1;
        state.stats.lock().await.rollbacks += 1;
        state.safety.lock().await.record_failure(&p.agent);
        for (file, backup) in &applied_backups {
            let _ = patcher::restore(&cfg.root, backup, file);
        }
    } else if !applied_files.is_empty() {
        state.stats.lock().await.patches_applied += 1;
        state.safety.lock().await.record_touch(&p.agent);
    }

    let outcome = if rolled_back { "rolled_back" } else { "applied" };
    let files_touched: Vec<String> = applied_files
        .iter()
        .map(|f| f.strip_prefix(&cfg.root).unwrap_or(f).to_string_lossy().to_string())
        .collect();
    battery::record(
        &state.http,
        &cfg.battery_url,
        &cfg.root,
        &BatteryRecord {
            agent: p.agent.clone(),
            diagnosis: p.diagnosis.clone(),
            risk: p.risk.clone(),
            outcome: format!("approved_{outcome}"),
            files_touched,
            diff_summary: format!("pending {}", p.id),
            confidence: if rolled_back { 0.3 } else { 0.85 },
            metadata: json!({"pending_id": p.id, "approved_by": "human", "verify": verify_json}),
        },
    )
    .await;

    pending::resolve(
        &cfg.root,
        &mut p,
        outcome,
        &format!("aprobado por humano — verify_ok={verify_ok}"),
    );

    json!({
        "status": outcome,
        "pending_id": id,
        "agent": p.agent,
        "files_touched": applied_files.iter().map(|f| f.strip_prefix(&cfg.root).unwrap_or(f).to_string_lossy().to_string()).collect::<Vec<_>>(),
        "verify": verify_json,
        "apply_errors": apply_errors,
        "backups": applied_backups.iter().map(|(_,b)| b.clone()).collect::<Vec<_>>(),
    })
}

/// Rechaza una propuesta pendiente (humano la vio y dijo que no).
pub async fn reject_pending(state: &Arc<AppState>, id: &str) -> Value {
    let cfg = &state.cfg;
    let Some(mut p) = pending::load(&cfg.root, id) else {
        return json!({"status":"error","error":"pending no encontrado"});
    };
    if p.status != "pending" {
        return json!({"status":"error","error":format!("pending ya resuelto: {}", p.status)});
    }
    pending::resolve(&cfg.root, &mut p, "rejected", "rechazado por humano");
    json!({"status":"rejected","pending_id":id,"agent":p.agent})
}

/// Carga el MISSION.md de auditoría (roadmap vivo, editable por el humano).
/// Env override: BYEBUT_TECHLEAD_MISSION. Default:
/// `.agents/data/techlead/MISSION.md`. Trunca a 3000 chars.
fn load_mission(cfg: &Config) -> String {
    let path = std::env::var("BYEBUT_TECHLEAD_MISSION")
        .map(PathBuf::from)
        .unwrap_or_else(|_| cfg.root.join(".agents/data/techlead/MISSION.md"));
    std::fs::read_to_string(&path)
        .map(|s| s.chars().take(3000).collect())
        .unwrap_or_default()
}

/// Devuelve los edits cuyo `search` NO aparece literalmente en el
/// archivo target (EOL-normalizado). Sirve para feedback de retry.
fn unmatched_anchors(cfg: &Config, edits: &[crate::engine::ProposedEdit]) -> Vec<String> {
    let mut misses = Vec::new();
    for e in edits {
        let Ok(abs) = safety::validate_path(&cfg.root, &e.file, &cfg.allowed_roots) else {
            continue;
        };
        let Ok(content) = std::fs::read_to_string(&abs) else {
            continue;
        };
        let hay = content.replace("\r\n", "\n");
        let needle = e.search.replace("\r\n", "\n");
        if needle.is_empty() || !hay.contains(&needle) {
            let preview: String = e.search.chars().take(80).collect();
            misses.push(format!("{} :: `{}`", e.file, preview.replace('\n', "\\n")));
        }
    }
    misses
}

/// ¿La evidencia citada por el LLM aparece en el archivo real?
/// Match verbatim primero; fallback: todas las líneas sustantivas del
/// snippet (trim, len>=10) deben aparecer como líneas trimmeadas del
/// archivo — tolera diferencias de indentación, no de contenido.
fn evidence_matches(content: &str, evidence: &str) -> bool {
    let ev = evidence.trim();
    if ev.len() < 10 {
        return false;
    }
    if content.contains(ev) {
        return true;
    }
    let file_lines: std::collections::HashSet<&str> = content
        .lines()
        .map(|l| l.trim())
        .filter(|l| l.len() >= 10)
        .collect();
    let ev_lines: Vec<&str> = ev
        .lines()
        .map(|l| l.trim())
        .filter(|l| l.len() >= 10)
        .collect();
    !ev_lines.is_empty() && ev_lines.iter().all(|l| file_lines.contains(l))
}

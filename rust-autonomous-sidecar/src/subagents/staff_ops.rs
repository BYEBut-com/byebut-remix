//! Staff ops — agentes de la "capa organizativa" que EXECUTAN trabajo.
//!
//! docs/AGENT_ROLES.md §"Capa organizativa": los roles que antes eran
//! manuales ahora son pipelines dedicados end-to-end. Estos 7 escriben
//! reportes, spawnean comandos reales, delegan HTTP al propio orquestador
//! o mutan estado externo (GitHub, DB) — siempre con gates explícitos.
//!
//! Helpers de análisis compartidos viven en `staff_analysts.rs`.

use super::staff_analysts::{dev_outcomes_path, latest_report, read_json_file, read_jsonl_tail, repo_root};
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

// ── Helpers ────────────────────────────────────────────────────────────

fn param_str<'a>(task: &'a Task, key: &str) -> Option<&'a str> {
    task.parameters.get(key).and_then(|v| v.as_str())
}

fn param_bool(task: &Task, key: &str, default: bool) -> bool {
    task.parameters
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

fn param_usize(task: &Task, key: &str, default: usize, max: usize) -> usize {
    task.parameters
        .get(key)
        .and_then(|v| v.as_u64())
        .map(|n| (n as usize).min(max))
        .unwrap_or(default)
}

/// Corre un comando con timeout. Devuelve (exit_ok, stdout, stderr).
/// Fail-open: programa inexistente → (false, "", error).
pub(crate) async fn run_cmd(
    program: &str,
    args: &[&str],
    cwd: &Path,
    timeout_ms: u64,
) -> (bool, String, String) {
    let fut = crate::hidden_command::hidden_tokio_command(program)
        .args(args)
        .current_dir(cwd)
        .output();
    match tokio::time::timeout(std::time::Duration::from_millis(timeout_ms), fut).await {
        Ok(Ok(o)) => (
            o.status.success(),
            String::from_utf8_lossy(&o.stdout).to_string(),
            String::from_utf8_lossy(&o.stderr).to_string(),
        ),
        Ok(Err(e)) => (false, String::new(), e.to_string()),
        Err(_) => (false, String::new(), format!("timeout after {}ms", timeout_ms)),
    }
}

fn now_ts() -> String {
    // RFC3339 aproximado sin deps extra: epoch secs + sufijo UTC.
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{}", secs)
}

// ══════════════════════════════════════════════════════════════════════
// ChiefOfStaffAgent — propone trabajo priorizado al swarm.
// ══════════════════════════════════════════════════════════════════════

pub struct ChiefOfStaffAgent;

impl ChiefOfStaffAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for ChiefOfStaffAgent {
    fn default() -> Self {
        Self::new()
    }
}

/// Extrae la lista de propuestas de un reporte de improvements.
fn extract_proposals(report: &Value) -> Vec<Value> {
    for key in ["top_proposals", "proposals", "cards", "items"] {
        if let Some(arr) = report.get(key).and_then(|v| v.as_array()) {
            return arr.clone();
        }
    }
    Vec::new()
}

#[async_trait]
impl Subagent for ChiefOfStaffAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let max_proposals = param_usize(task, "max_proposals", 10, 50);
        let mut proposals: Vec<Value> = Vec::new();
        let mut sources: Vec<String> = Vec::new();

        // 1) Briefing del operador (GuardianBriefingAgent).
        let briefing_path = workspace.join(".agents/guardian/briefing-latest.json");
        if let Some(briefing) = read_json_file(&briefing_path) {
            sources.push(".agents/guardian/briefing-latest.json".into());
            // Señales críticas del briefing → propuesta de atención.
            if let Some(items) = briefing
                .get("priorities")
                .or_else(|| briefing.get("items"))
                .or_else(|| briefing.get("alerts"))
                .and_then(|v| v.as_array())
            {
                for item in items.iter().take(3) {
                    let text = item
                        .get("title")
                        .or_else(|| item.get("item"))
                        .or_else(|| item.get("description"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("señal del briefing");
                    proposals.push(json!({
                        "title": format!("Atender prioridad del briefing: {}", text.chars().take(80).collect::<String>()),
                        "source": "guardian_briefing",
                        "priority": 4,
                        "suggested_executor": "GuardianBriefingAgent",
                        "rationale": "El briefing del operador marcó este ítem como prioritario",
                    }));
                }
            }
        }

        // 2) Propuestas de mejora de Darwin (ImprovementDiscoveryAgent).
        if let Some((rel, report)) = latest_report(&workspace, "improvements-") {
            sources.push(rel);
            for p in extract_proposals(&report).into_iter().take(5) {
                let pid = p.get("pattern_id").and_then(|v| v.as_str()).unwrap_or("?");
                let exec = p
                    .get("suggested_executor")
                    .and_then(|v| v.as_str())
                    .unwrap_or("ImprovementDiscoveryAgent");
                proposals.push(json!({
                    "title": format!("Ejecutar mejora propuesta {}", pid),
                    "source": "improvement_discovery",
                    "priority": 3,
                    "suggested_executor": exec,
                    "rationale": p.get("predicted_effect").and_then(|v| v.as_str()).unwrap_or("mejora rankeada por el motor determinista"),
                    "pattern_id": pid,
                }));
            }
        }

        // 3) Docs stale (DocFreshnessAgent).
        if let Some((rel, fresh)) = latest_report(&workspace, "doc-freshness-") {
            sources.push(rel);
            let stale = fresh
                .get("docs_stale")
                .or_else(|| fresh.get("stale_docs"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if stale > 0 {
                proposals.push(json!({
                    "title": format!("{} docs con drift — ciclo de addendums", stale),
                    "source": "doc_freshness",
                    "priority": 2,
                    "suggested_executor": "DocFreshnessAgent",
                    "rationale": "Docs canónicos desactualizados vs actividad del repo",
                }));
            }
        }

        // 4) Salud de tests desde el stream de outcomes.
        let events = read_jsonl_tail(&dev_outcomes_path(), 5000);
        let mut t_runs = 0u64;
        let mut t_fail = 0u64;
        for e in &events {
            if e.get("event_type").and_then(|v| v.as_str()).unwrap_or("").contains("test") {
                t_runs += 1;
                if e.get("success").and_then(|v| v.as_bool()) == Some(false) {
                    t_fail += 1;
                }
            }
        }
        if t_runs >= 5 && t_fail * 5 > t_runs {
            proposals.push(json!({
                "title": format!("Tests con {}% de fallos recientes ({} runs)", t_fail * 100 / t_runs, t_runs),
                "source": "dev_outcomes",
                "priority": 5,
                "suggested_executor": "CiDoctorAgent",
                "rationale": "El stream de outcomes muestra fallos de test por encima del 20%",
            }));
        }

        // Ordenar por prioridad desc y recortar.
        proposals.sort_by(|a, b| {
            b["priority"].as_u64().cmp(&a["priority"].as_u64())
        });
        proposals.truncate(max_proposals);

        // Persistir el plan del día.
        let out_dir = workspace.join(".agents/staff");
        let mut write_error: Option<String> = None;
        if let Err(e) = std::fs::create_dir_all(&out_dir) {
            write_error = Some(e.to_string());
        }
        let out_path = out_dir.join("proposals-latest.json");
        let payload = json!({
            "generated_at": now_ts(),
            "proposals": proposals,
            "sources": sources,
        });
        if write_error.is_none() {
            if let Err(e) = std::fs::write(&out_path, serde_json::to_string_pretty(&payload).unwrap_or_default()) {
                write_error = Some(e.to_string());
            }
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "ChiefOfStaffAgent",
                "proposals": proposals,
                "sources": sources,
                "report_path": ".agents/staff/proposals-latest.json",
                "write_error": write_error,
                "honest_note": "Propone trabajo priorizado desde señales reales del sistema — la ejecución queda a cargo del orquestador/humano; este agente NO ejecuta las propuestas.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ChiefOfStaffAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["chief_of_staff".into(), "work_proposals".into(), "prioritize_work".into()]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ChiefOfStaffAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// CodeHealthAgent — dependencias al día + salud del repo.
// ══════════════════════════════════════════════════════════════════════

pub struct CodeHealthAgent;

impl CodeHealthAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for CodeHealthAgent {
    fn default() -> Self {
        Self::new()
    }
}

/// Corre `npm outdated --json` en un dir con package.json.
/// npm outdated sale con exit 1 cuando HAY outdated — parseamos stdout igual.
async fn npm_outdated(dir: &Path, label: &str) -> Value {
    let (ok, stdout, stderr) = run_cmd("npm", &["outdated", "--json"], dir, 90_000).await;
    if !stdout.trim().is_empty() {
        if let Ok(v) = serde_json::from_str::<Value>(&stdout) {
            let count = v.as_object().map(|o| o.len()).unwrap_or(0);
            let mut top: Vec<Value> = v
                .as_object()
                .map(|o| {
                    o.iter()
                        .take(15)
                        .map(|(pkg, info)| {
                            json!({
                                "package": pkg,
                                "current": info.get("current").and_then(|x| x.as_str()),
                                "wanted": info.get("wanted").and_then(|x| x.as_str()),
                                "latest": info.get("latest").and_then(|x| x.as_str()),
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            top.sort_by(|a, b| a["package"].as_str().cmp(&b["package"].as_str()));
            return json!({
                "label": label, "available": true, "outdated_count": count,
                "top": top, "note": "npm outdated exit!=0 es esperado cuando hay outdated",
            });
        }
    }
    json!({
        "label": label, "available": false,
        "error": if stderr.is_empty() { "sin output".to_string() } else { stderr.chars().take(200).collect() },
        "exit_ok": ok,
    })
}

#[async_trait]
impl Subagent for CodeHealthAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let max_pkgs = param_usize(task, "max_dirs", 6, 20);

        // package.json detectados en dirs conocidos del monorepo.
        let candidates = [
            ("root", workspace.clone()),
            ("landing-next", workspace.join("landing-next")),
            ("server", workspace.join("server")),
            ("rust-shared-modules", workspace.join("rust-shared-modules")),
        ];
        let mut npm_reports: Vec<Value> = Vec::new();
        let mut checked = 0usize;
        for (label, dir) in candidates.iter() {
            if checked >= max_pkgs {
                break;
            }
            if dir.join("package.json").exists() {
                checked += 1;
                npm_reports.push(npm_outdated(dir, label).await);
            }
        }

        // Rust: cargo outdated probablemente no está instalado — fail-open honesto.
        let cargo_dir = workspace.join("rust-autonomous-sidecar");
        let (cargo_ok, cargo_out, cargo_err) = if cargo_dir.join("Cargo.toml").exists() {
            run_cmd("cargo", &["outdated", "--depth", "1"], &cargo_dir, 120_000).await
        } else {
            (false, String::new(), "no Cargo.toml".to_string())
        };
        let cargo_report = if cargo_ok || !cargo_out.is_empty() {
            json!({"available": true, "output_tail": cargo_out.chars().rev().take(2000).collect::<String>().chars().rev().collect::<String>()})
        } else {
            json!({
                "available": false,
                "note": "cargo-outdated no instalado o falló",
                "error_tail": cargo_err.chars().take(200).collect::<String>(),
            })
        };

        let total_outdated: u64 = npm_reports
            .iter()
            .filter_map(|r| r["outdated_count"].as_u64())
            .sum();
        let _ = param_bool(task, "include_audit", false); // npm audit es de SecurityTestAgent — no duplicar

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "CodeHealthAgent",
                "npm": npm_reports,
                "cargo": cargo_report,
                "total_outdated_npm": total_outdated,
                "honest_note": "Outdated ≠ vulnerable: esto mide deriva de versiones, no seguridad (eso es Cerbero/SecurityTestAgent). Actualizar deps es decisión humana — el agente reporta, no aplica.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "CodeHealthAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["code_health".into(), "deps_health".into(), "outdated_deps".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(CodeHealthAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// WorkflowImporterAgent — releva un agente existente / scaffold de import.
// ══════════════════════════════════════════════════════════════════════

pub struct WorkflowImporterAgent;

impl WorkflowImporterAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for WorkflowImporterAgent {
    fn default() -> Self {
        Self::new()
    }
}

/// snake_case de un AgentName: CodeGenerationAgent → code_generation_agent.
fn to_snake(name: &str) -> String {
    let mut out = String::new();
    for (i, c) in name.chars().enumerate() {
        if c.is_uppercase() && i > 0 {
            out.push('_');
        }
        out.push(c.to_ascii_lowercase());
    }
    out
}

/// Busca el archivo .rs de un agente en subagents/ (nombre o contenido).
fn find_agent_file(workspace: &Path, agent_name: &str) -> Option<PathBuf> {
    let dir = workspace.join("rust-autonomous-sidecar/src/subagents");
    let snake = to_snake(agent_name);
    let direct = dir.join(format!("{}.rs", snake));
    if direct.exists() {
        return Some(direct);
    }
    // Fallback: buscar "AgentName" literal en los .rs (máx 120 archivos).
    let rd = std::fs::read_dir(&dir).ok()?;
    for e in rd.flatten().take(120) {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()) != Some("rs") {
            continue;
        }
        if let Ok(text) = std::fs::read_to_string(&p) {
            if text.contains(&format!("\"{}\"", agent_name)) || text.contains(&format!("pub struct {}", agent_name)) {
                return Some(p);
            }
        }
    }
    None
}

#[async_trait]
impl Subagent for WorkflowImporterAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let agent_name = param_str(task, "agent_name")
            .or_else(|| param_str(task, "source_agent"))
            .unwrap_or("")
            .to_string();
        let mode = param_str(task, "mode").unwrap_or("analyze");

        if agent_name.is_empty() {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parámetros inválidos: falta agent_name (o source_agent)".to_string(),
                start.elapsed().as_millis() as u64,
            );
        }

        let file = param_str(task, "source_path")
            .map(|p| workspace.join(p))
            .filter(|p| p.exists())
            .or_else(|| find_agent_file(&workspace, &agent_name));

        let contract = crate::agent_contracts::contract_for(&agent_name);
        let pantheon = crate::pantheon::pantheon_for(&agent_name);

        let analysis = json!({
            "agent_name": agent_name,
            "file_found": file.is_some(),
            "file": file.as_ref().map(|p| p.strip_prefix(&workspace).map(|x| x.to_string_lossy().replace('\\', "/")).unwrap_or_default()),
            "registered_contract": contract.is_some(),
            "contract_task_types": contract.map(|c| c.task_types.to_vec()).unwrap_or_default(),
            "contract_write_scope": contract.map(|c| c.write_scope).unwrap_or("?"),
            "pantheon": pantheon.map(|p| json!({"figure": p.figure, "domain": p.domain})),
        });

        if mode == "scaffold" {
            // Genera el scaffold de importación: contrato + panteón + checklist.
            let rel = file
                .as_ref()
                .and_then(|p| p.file_name())
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| format!("{}.rs", to_snake(&agent_name)));
            let scaffold = format!(
                "# Import scaffold — {}\n\n\
                 Generado por WorkflowImporterAgent ({})\n\n\
                 ## Estado relevado\n\
                 - Archivo: `{}`\n\
                 - Contrato existente: {}\n\
                 - Panteón: {}\n\n\
                 ## Checklist de registro (mismo commit)\n\
                 1. `subagents/mod.rs`: `pub mod` + `agents.insert` en `with_prediction_bridge`\n\
                 2. `subagents/mod.rs`: keywords en `AgentRegistry::new()` + rama en `resolve_agent_rule_based` (ANTES de branches genéricos)\n\
                 3. `agent_contracts.rs`: `AgentContract` en `CONTRACTS` (orden alfabético)\n\
                 4. `pantheon.rs`: fila `PANTHEON` (figure + domain)\n\
                 5. Si `delegates_http`: smoke probe en `SMOKE_PROBES`\n\
                 6. `cargo test --lib agent_contracts` + `cargo test --lib pantheon`\n\
                 7. Docs: `docs/SUBAGENT_REGISTRY.md` + ficha en `docs/AGENT_ROLES.md`\n",
                agent_name,
                now_ts(),
                rel,
                if contract.is_some() { "sí" } else { "NO — crear" },
                pantheon
                    .map(|p| format!("{} ({})", p.figure, p.domain))
                    .unwrap_or_else(|| "falta — asignar figura+dominio".to_string()),
            );
            let out_rel = format!("docs/imports/{}_import.md", to_snake(&agent_name));
            let out_path = workspace.join(&out_rel);
            let mut written = false;
            let mut write_error: Option<String> = None;
            if param_bool(task, "write", false) {
                if let Some(parent) = out_path.parent() {
                    let _ = std::fs::create_dir_all(parent);
                }
                match std::fs::write(&out_path, &scaffold) {
                    Ok(_) => written = true,
                    Err(e) => write_error = Some(e.to_string()),
                }
            }
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({
                    "agent": "WorkflowImporterAgent",
                    "mode": "scaffold",
                    "analysis": analysis,
                    "scaffold": scaffold,
                    "written": written,
                    "write_error": write_error,
                    "output_path": out_rel,
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "WorkflowImporterAgent",
                "mode": "analyze",
                "analysis": analysis,
                "coverage": {
                    "contract": contract.is_some(),
                    "pantheon": pantheon.is_some(),
                    "file": file.is_some(),
                },
                "hint": "mode=\"scaffold\" genera el checklist de registro; write=true lo persiste en docs/imports/",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "WorkflowImporterAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["workflow_importer".into(), "import_workflow".into(), "agent_import".into(), "relevamiento".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(WorkflowImporterAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// InternalToolsAgent — scaffolds deterministas de herramientas internas.
// ══════════════════════════════════════════════════════════════════════

pub struct InternalToolsAgent;

impl InternalToolsAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for InternalToolsAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn sanitize_name(name: &str) -> Option<String> {
    let n = name.trim().to_ascii_lowercase();
    if n.is_empty() || n.len() > 48 {
        return None;
    }
    if n.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_') {
        Some(n)
    } else {
        None
    }
}

fn tool_scaffold(name: &str, kind: &str, description: &str) -> String {
    let exit_line = match kind {
        "check" => "process.exitCode = ok ? 0 : 1;",
        _ => "",
    };
    format!(
        "#!/usr/bin/env node\n\
         /**\n * {} — {}\n * Generado por InternalToolsAgent (ByeBut swarm).\n * Uso: node scripts/{}.mjs [args]\n */\n\n\
         const args = process.argv.slice(2);\n\n\
         function main() {{\n\
         \x20 // TODO: implementar — este scaffold es el punto de partida.\n\
         \x20 console.log('{}: scaffold generado — implementar lógica acá');\n\
         }}\n\n\
         main();\n{}\n",
        name, description, name, name, exit_line
    )
}

#[async_trait]
impl Subagent for InternalToolsAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let name = param_str(task, "name").unwrap_or("");
        let kind = param_str(task, "kind").unwrap_or("script");
        let description = param_str(task, "description").unwrap_or("herramienta interna");

        let Some(safe) = sanitize_name(name) else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parámetros inválidos: name debe ser [a-z0-9-_] máx 48 chars".to_string(),
                start.elapsed().as_millis() as u64,
            );
        };
        if !matches!(kind, "script" | "check" | "cli") {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("kind inválido: {} (script|check|cli)", kind),
                start.elapsed().as_millis() as u64,
            );
        }

        // target_dir allowlist — nunca escribir fuera de dirs de tooling.
        let target_dir = param_str(task, "target_dir").unwrap_or("scripts");
        let allowed = ["scripts", "tools", ".agents/scripts"];
        if !allowed.contains(&target_dir) {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("target_dir no permitido: {} ({} )", target_dir, allowed.join("|")),
                start.elapsed().as_millis() as u64,
            );
        }

        let dir = workspace.join(target_dir);
        let file_path = dir.join(format!("{}.mjs", safe));
        let rel = format!("{}/{}.mjs", target_dir, safe);

        if file_path.exists() && !param_bool(task, "overwrite", false) {
            return SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                json!({
                    "agent": "InternalToolsAgent",
                    "written": false,
                    "reason": "exists",
                    "path": rel,
                    "hint": "overwrite=true para reemplazar",
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        let content = tool_scaffold(&safe, kind, description);
        let mut write_error: Option<String> = None;
        let mut written = false;
        if let Err(e) = std::fs::create_dir_all(&dir) {
            write_error = Some(e.to_string());
        } else {
            match std::fs::write(&file_path, &content) {
                Ok(_) => written = true,
                Err(e) => write_error = Some(e.to_string()),
            }
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "agent": "InternalToolsAgent",
                "written": written,
                "write_error": write_error,
                "path": rel,
                "kind": kind,
                "honest_note": "Genera scaffold determinista — la lógica real la escribe CodeGenerationAgent/PatchAgent sobre este esqueleto.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "InternalToolsAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["internal_tools".into(), "tool_smith".into(), "scaffold_tool".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(InternalToolsAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// MigrationEngineerAgent — planifica/valida/scaffold migraciones SQL.
// apply está doble-gated (param + env) — nunca auto-aplica.
// ══════════════════════════════════════════════════════════════════════

pub struct MigrationEngineerAgent;

impl MigrationEngineerAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for MigrationEngineerAgent {
    fn default() -> Self {
        Self::new()
    }
}

/// Validación sintáctica liviana de SQL (honesta: no es parser completo).
fn validate_sql(sql: &str) -> (bool, Vec<String>, Vec<String>) {
    let mut errors = Vec::new();
    let mut warnings = Vec::new();
    let trimmed = sql.trim();
    if trimmed.is_empty() {
        errors.push("SQL vacío".to_string());
        return (false, warnings, errors);
    }
    let lower = trimmed.to_lowercase();
    if lower.contains("drop table") && !lower.contains("if exists") {
        warnings.push("DROP TABLE sin IF EXISTS — destructivo si la tabla no existe".to_string());
    }
    if lower.contains("drop database") || lower.contains("truncate") {
        warnings.push("Operación de alto impacto detectada — revisar antes de aplicar".to_string());
    }
    if lower.matches('(').count() != lower.matches(')').count() {
        errors.push("Paréntesis desbalanceados".to_string());
    }
    if lower.contains("password") || lower.contains("secret") || lower.contains("api_key") {
        warnings.push("Posible secreto embebido en el SQL — verificar".to_string());
    }
    if !lower.contains(';') {
        warnings.push("Sin punto y coma final — algunos runners lo requieren".to_string());
    }
    (errors.is_empty(), warnings, errors)
}

fn read_sql_source(workspace: &Path, task: &Task) -> Option<String> {
    if let Some(sql) = param_str(task, "sql") {
        return Some(sql.to_string());
    }
    if let Some(file) = param_str(task, "file") {
        let p = workspace.join(file);
        return std::fs::read_to_string(p).ok();
    }
    None
}

#[async_trait]
impl Subagent for MigrationEngineerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let mode = param_str(task, "mode").unwrap_or("plan");

        match mode {
            "validate" => {
                let Some(sql) = read_sql_source(&workspace, task) else {
                    return SubagentResult::failure(
                        task.task_id.clone(), self.name(),
                        "parámetros inválidos: falta sql o file".to_string(),
                        start.elapsed().as_millis() as u64,
                    );
                };
                let (valid, warnings, errors) = validate_sql(&sql);
                return SubagentResult::success(
                    task.task_id.clone(), self.name(),
                    json!({"agent": "MigrationEngineerAgent", "mode": "validate", "valid": valid, "warnings": warnings, "errors": errors,
                           "honest_note": "Validación sintáctica liviana — para validación completa usar MigrationValidatorAgent (Teseo)."}),
                    start.elapsed().as_millis() as u64,
                );
            }
            "apply" => {
                // Doble gate: param confirm_apply + env BYEBUT_MIGRATION_APPLY=on.
                let env_ok = std::env::var("BYEBUT_MIGRATION_APPLY")
                    .map(|v| v.trim().eq_ignore_ascii_case("on"))
                    .unwrap_or(false);
                if !(param_bool(task, "confirm_apply", false) && env_ok) {
                    return SubagentResult::success(
                        task.task_id.clone(), self.name(),
                        json!({
                            "agent": "MigrationEngineerAgent", "mode": "apply",
                            "applied": false, "gated": true,
                            "reason": "apply requiere confirm_apply=true Y BYEBUT_MIGRATION_APPLY=on — las migraciones a DB real nunca son automáticas por default",
                        }),
                        start.elapsed().as_millis() as u64,
                    );
                }
                let (ok, out, err) = run_cmd("npx", &["supabase", "db", "push"], &workspace, 300_000).await;
                return SubagentResult::success(
                    task.task_id.clone(), self.name(),
                    json!({
                        "agent": "MigrationEngineerAgent", "mode": "apply",
                        "applied": ok,
                        "stdout_tail": out.chars().rev().take(2000).collect::<String>().chars().rev().collect::<String>(),
                        "stderr_tail": err.chars().take(1000).collect::<String>(),
                    }),
                    start.elapsed().as_millis() as u64,
                );
            }
            "scaffold" | "plan" => {
                let name = param_str(task, "name").unwrap_or("migration");
                let safe_name: String = name
                    .chars()
                    .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
                    .collect();
                let Some(sql) = read_sql_source(&workspace, task) else {
                    // Sin SQL: devolver checklist de plan (honesto, sin LLM).
                    return SubagentResult::success(
                        task.task_id.clone(), self.name(),
                        json!({
                            "agent": "MigrationEngineerAgent", "mode": "plan",
                            "plan": {
                                "step_1": "Definir entidades/tablas afectadas y relaciones",
                                "step_2": "Redactar SQL up (CREATE/ALTER) — usar mode=\"scaffold\" con sql=<texto>",
                                "step_3": "Validar con mode=\"validate\" o MigrationValidatorAgent",
                                "step_4": "Scaffold a supabase/migrations/ con timestamp",
                                "step_5": "apply solo con doble gate humano",
                            },
                            "hint": "pasar parameters.sql o parameters.file para scaffold/validate",
                        }),
                        start.elapsed().as_millis() as u64,
                    );
                };
                let (valid, warnings, errors) = validate_sql(&sql);
                if mode == "plan" {
                    return SubagentResult::success(
                        task.task_id.clone(), self.name(),
                        json!({
                            "agent": "MigrationEngineerAgent", "mode": "plan",
                            "validation": {"valid": valid, "warnings": warnings, "errors": errors},
                            "next": "mode=\"scaffold\" para persistir en supabase/migrations/",
                        }),
                        start.elapsed().as_millis() as u64,
                    );
                }
                // scaffold: escribir supabase/migrations/<ts>_<name>.sql
                let ts = now_ts();
                let mig_dir = workspace.join("supabase/migrations");
                let file_rel = format!("supabase/migrations/{}_{}.sql", ts, safe_name);
                let file_path = workspace.join(&file_rel);
                let content = format!(
                    "-- Migración generada por MigrationEngineerAgent ({})\n\
                     -- name: {}\n-- rollback: revisar y escribir DOWN manual antes de aplicar\n\n{}\n",
                    ts, safe_name, sql.trim()
                );
                let mut written = false;
                let mut write_error: Option<String> = None;
                if let Err(e) = std::fs::create_dir_all(&mig_dir) {
                    write_error = Some(e.to_string());
                } else {
                    match std::fs::write(&file_path, &content) {
                        Ok(_) => written = true,
                        Err(e) => write_error = Some(e.to_string()),
                    }
                }
                return SubagentResult::success(
                    task.task_id.clone(), self.name(),
                    json!({
                        "agent": "MigrationEngineerAgent", "mode": "scaffold",
                        "written": written, "write_error": write_error,
                        "path": file_rel,
                        "validation": {"valid": valid, "warnings": warnings, "errors": errors},
                        "next": "revisar archivo → MigrationValidatorAgent → apply con doble gate",
                    }),
                    start.elapsed().as_millis() as u64,
                );
            }
            _ => {
                return SubagentResult::failure(
                    task.task_id.clone(), self.name(),
                    format!("mode inválido: {} (plan|validate|scaffold|apply)", mode),
                    start.elapsed().as_millis() as u64,
                );
            }
        }
    }

    fn name(&self) -> String {
        "MigrationEngineerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["migration_engineer".into(), "migration_exec".into(), "db_migration".into()]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(MigrationEngineerAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// PrShepherdAgent — lleva PRs aprobados hasta la fusión (gh CLI).
// ══════════════════════════════════════════════════════════════════════

pub struct PrShepherdAgent;

impl PrShepherdAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for PrShepherdAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for PrShepherdAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let workspace = repo_root();
        let mode = param_str(task, "mode").unwrap_or("status");

        if std::env::var("BYEBUT_PR_SHEPHERD")
            .map(|v| matches!(v.trim().to_lowercase().as_str(), "off" | "0" | "false"))
            .unwrap_or(false)
        {
            return SubagentResult::success(
                task.task_id.clone(), self.name(),
                json!({"agent": "PrShepherdAgent", "disabled": true, "reason": "BYEBUT_PR_SHEPHERD=off"}),
                start.elapsed().as_millis() as u64,
            );
        }

        // gh disponible?
        let (gh_ok, _, gh_err) = run_cmd("gh", &["--version"], &workspace, 10_000).await;
        if !gh_ok {
            return SubagentResult::success(
                task.task_id.clone(), self.name(),
                json!({
                    "agent": "PrShepherdAgent", "available": false,
                    "error": gh_err.chars().take(200).collect::<String>(),
                    "hint": "instalar GitHub CLI + `gh auth login` para habilitar",
                }),
                start.elapsed().as_millis() as u64,
            );
        }

        // Listar PRs abiertos con estado de review.
        let limit = param_usize(task, "limit", 30, 100);
        let limit_s = limit.to_string();
        let (ok, out, err) = run_cmd(
            "gh",
            &["pr", "list", "--json", "number,title,author,reviewDecision,mergeStateStatus,isDraft,createdAt", "--limit", &limit_s],
            &workspace,
            30_000,
        )
        .await;
        if !ok {
            return SubagentResult::success(
                task.task_id.clone(), self.name(),
                json!({"agent": "PrShepherdAgent", "available": true, "error": err.chars().take(300).collect::<String>()}),
                start.elapsed().as_millis() as u64,
            );
        }
        let prs: Vec<Value> = serde_json::from_str(&out).unwrap_or_default();

        let mut approved_green: Vec<&Value> = Vec::new();
        let mut needs_review: Vec<&Value> = Vec::new();
        let mut other: Vec<&Value> = Vec::new();
        for pr in &prs {
            let review = pr.get("reviewDecision").and_then(|v| v.as_str()).unwrap_or("");
            let merge = pr.get("mergeStateStatus").and_then(|v| v.as_str()).unwrap_or("");
            let draft = pr.get("isDraft").and_then(|v| v.as_bool()).unwrap_or(false);
            if !draft && review == "APPROVED" && merge == "CLEAN" {
                approved_green.push(pr);
            } else if review.is_empty() || review == "REVIEW_REQUIRED" {
                needs_review.push(pr);
            } else {
                other.push(pr);
            }
        }
        // Más viejo primero en needs_review.
        needs_review.sort_by(|a, b| {
            a.get("createdAt").and_then(|v| v.as_str()).cmp(&b.get("createdAt").and_then(|v| v.as_str()))
        });

        let mut merges: Vec<Value> = Vec::new();
        if mode == "shepherd" {
            let confirm = param_bool(task, "confirm", false);
            let method = param_str(task, "method").unwrap_or("squash");
            for pr in &approved_green {
                let num = pr.get("number").and_then(|v| v.as_u64()).unwrap_or(0);
                if confirm {
                    let (mok, mout, merr) = run_cmd(
                        "gh",
                        &["pr", "merge", &num.to_string(), &format!("--{}", method)],
                        &workspace,
                        60_000,
                    )
                    .await;
                    merges.push(json!({
                        "pr": num, "merged": mok,
                        "output": mout.chars().take(300).collect::<String>(),
                        "error": merr.chars().take(300).collect::<String>(),
                    }));
                } else {
                    merges.push(json!({"pr": num, "merged": false, "dry_run": true, "would_merge": format!("--{}", method)}));
                }
            }
        }

        SubagentResult::success(
            task.task_id.clone(), self.name(),
            json!({
                "agent": "PrShepherdAgent", "mode": mode,
                "open_prs": prs.len(),
                "approved_green": approved_green.iter().map(|p| json!({"number": p["number"], "title": p["title"]})).collect::<Vec<_>>(),
                "needs_review_oldest_first": needs_review.iter().take(10).map(|p| json!({"number": p["number"], "title": p["title"], "createdAt": p["createdAt"]})).collect::<Vec<_>>(),
                "other": other.len(),
                "merges": merges,
                "honest_note": "Merge real solo con mode=shepherd + confirm=true — default es dry_run. Kill-switch BYEBUT_PR_SHEPHERD=off.",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "PrShepherdAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["pr_shepherd".into(), "pr_status".into(), "merge_pr".into(), "pull_request".into()]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(PrShepherdAgent::new())
    }
}

// ══════════════════════════════════════════════════════════════════════
// ReleaseTesterAgent — pipeline de regresión delegando en el swarm.
// ══════════════════════════════════════════════════════════════════════

pub struct ReleaseTesterAgent;

impl ReleaseTesterAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for ReleaseTesterAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for ReleaseTesterAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let base_url = param_str(task, "base_url")
            .unwrap_or("http://127.0.0.1:8084")
            .trim_end_matches('/')
            .to_string();
        let per_step_timeout = param_usize(task, "timeout_ms", 600_000, 1_800_000) as u64;

        // Steps: array de agent names, o preset por `preset`.
        let steps: Vec<String> = if let Some(arr) = task.parameters.get("steps").and_then(|v| v.as_array()) {
            arr.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()
        } else {
            match param_str(task, "preset").unwrap_or("quick") {
                "quick" => vec!["UnitTestAgent".to_string()],
                "full" => vec![
                    "UnitTestAgent".to_string(),
                    "IntegrationTestAgent".to_string(),
                    "E2ETestAgent".to_string(),
                    "PerformanceTestAgent".to_string(),
                ],
                _ => vec!["UnitTestAgent".to_string()],
            }
        };

        let client = match reqwest::Client::builder()
            .timeout(std::time::Duration::from_millis(per_step_timeout))
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(), self.name(),
                    format!("http client: {}", e),
                    start.elapsed().as_millis() as u64,
                )
            }
        };

        let mut results: Vec<Value> = Vec::new();
        let mut all_passed = true;
        for agent in &steps {
            let body = json!({
                "task_type": "release_step",
                "agent_name": agent,
                "parameters": {"source": "ReleaseTesterAgent", "mode": "regression"},
                "background": false,
            });
            let step_start = std::time::Instant::now();
            let resp = client
                .post(format!("{}/api/v1/subagents/execute", base_url))
                .json(&body)
                .send()
                .await;
            let step_ms = step_start.elapsed().as_millis() as u64;
            match resp {
                Ok(r) => {
                    let status = r.status().as_u16();
                    let json_body: Value = r.json().await.unwrap_or(json!({}));
                    let success = json_body.get("success").and_then(|v| v.as_bool()).unwrap_or(false) && status == 200;
                    if !success {
                        all_passed = false;
                    }
                    results.push(json!({
                        "agent": agent, "http_status": status, "success": success,
                        "ms": step_ms,
                        "error": json_body.get("error").cloned().unwrap_or(Value::Null),
                        "result_preview": json_body.get("result").map(|v| {
                            let s = v.to_string();
                            json!(s.chars().take(500).collect::<String>())
                        }).unwrap_or(Value::Null),
                    }));
                }
                Err(e) => {
                    all_passed = false;
                    results.push(json!({
                        "agent": agent, "success": false, "ms": step_ms,
                        "error": format!("request failed: {}", e),
                    }));
                }
            }
        }

        SubagentResult::success(
            task.task_id.clone(), self.name(),
            json!({
                "agent": "ReleaseTesterAgent",
                "all_passed": all_passed,
                "steps": results,
                "total_ms": start.elapsed().as_millis() as u64,
                "honest_note": "Ejecuta agentes REALES del swarm vía HTTP :8084 — cada step es una ejecución completa con sus propios gates. En modo VC enforce puede requerir x-agent-vc (audit por default).",
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "ReleaseTesterAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["release_tester".into(), "release_test".into(), "regression".into(), "release_check".into()]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(ReleaseTesterAgent::new())
    }
}

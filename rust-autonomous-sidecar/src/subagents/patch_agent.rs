//! PatchAgent — edición quirúrgica search/replace dentro del workspace.
//!
//! Generado por el swarm (CodeGenerationAgent + qwen2.5-coder) y corregido
//! en bootstrap 2026-11-11: es la capacidad que permite al swarm modificar
//! su propio código sin intervención externa (auto-modificación).
//!
//! Contrato: `parameters.file_path` (relativo al root del workspace) +
//! `parameters.edits[]` = `{search, replace}`. Cada `search` debe aparecer
//! exactamente una vez; la escritura es atómica (temp + rename). El match
//! tolera diferencias de fin de línea (LF vs CRLF) en ambas direcciones.
//!
//! Multi-root (2026-12): `parameters.target_workspace` (opcional) selecciona un
//! root registrado en `WorkspaceRegistry` (env `BYEBUT_WORKSPACE_ROOTS`).
//! Ausente → root primario (comportamiento histórico). El nombre se
//! resuelve contra la allowlist del registry — nunca es un path libre.
//!
//! WriteEngine (2026-12-17): la ejecución delega en
//! `write_engine::WriteEngine` con `WritePolicy::Patch` — mismo boundary de
//! seguridad de siempre (paths relativos, lista estricta de sensibles) más
//! las ops avanzadas del engine (`ops[]`: write/insert_after/insert_before/
//! replace_lines/regex_replace) y flags `dry_run`/`verify`/`atomic`.
//! El agente sigue sin inventar contenido: los edits vienen del caller.

use async_trait::async_trait;
use serde_json::json;
use std::path::PathBuf;
use std::time::Instant;

use super::workspace_registry::WorkspaceRegistry;
use super::write_engine::{self, WriteEngine, WritePolicy};
use super::{Subagent, SubagentResult, Task};

#[derive(Clone)]
pub struct PatchAgent {
    roots: WorkspaceRegistry,
}

impl PatchAgent {
    pub fn new(project_root: PathBuf) -> Self {
        Self {
            roots: WorkspaceRegistry::single(project_root),
        }
    }

    /// Constructor multi-root: el registry decide qué `workspace` puede
    /// escribir la tarea (allowlist de env, no paths arbitrarios).
    pub fn with_registry(roots: WorkspaceRegistry) -> Self {
        Self { roots }
    }
}

#[async_trait]
impl Subagent for PatchAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;

        // parameters.proposal (ImprovementDiscoveryAgent u otros):
        // files[0] (anotado "path (N ...)") → file_path implicito;
        // edits/patches → edits implicitos. Un objeto suelto también se
        // acepta como edits de un solo elemento (lo normaliza el engine).
        let proposal = task.parameters.get("proposal");
        // `proposal` a veces llega serializada como string JSON (dispatchers
        // que no anidan objetos). Se parsea una vez y se usa como objeto.
        let proposal_owned;
        let proposal = match proposal {
            Some(serde_json::Value::String(s)) => {
                proposal_owned = serde_json::from_str::<serde_json::Value>(s)
                    .unwrap_or(serde_json::Value::Null);
                if proposal_owned.is_object() {
                    Some(&proposal_owned)
                } else {
                    None
                }
            }
            other => other,
        };
        let proposal_file = proposal
            .and_then(|p| {
                p.get("files")
                    .or_else(|| p.get("evidence").and_then(|e| e.get("files")))
            })
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.split(" (").next().unwrap_or(s).to_string());
        let proposal_edits = proposal.and_then(|p| p.get("edits").or_else(|| p.get("patches")));

        // Parameters + fallbacks de proposal → plan del engine.
        let mut params = serde_json::Map::new();
        for (k, v) in task.parameters.iter() {
            params.insert(k.clone(), v.clone());
        }
        // Espejo multi-repo: el stage-2 strip del orchestrator remueve
        // `workspace`/`workspace_root`/`root`/`repo_root` de parameters y
        // los copia a `context` — `target_workspace` NO se strippea y es
        // el nombre canónico, pero un caller que solo declaró `workspace`
        // (nombre) o `workspace_root` (path) quedaría escribiendo en el
        // PRIMARY. Se rescata desde context: nombre directo, o path →
        // nombre vía `name_containing` (solo roots registrados).
        if !params.contains_key("target_workspace") && !params.contains_key("workspace") {
            let ctx = task.context.as_ref();
            let name = ctx
                .and_then(|c| {
                    c.get("workspace")
                        .or_else(|| c.get("target_workspace"))
                        .and_then(|v| v.as_str())
                })
                .map(str::to_string)
                .or_else(|| {
                    ctx.and_then(|c| {
                        ["workspace_root", "root", "repo_root"]
                            .iter()
                            .find_map(|k| c.get(*k).and_then(|v| v.as_str()))
                    })
                    .and_then(|p| self.roots.name_containing(std::path::Path::new(p)))
                });
            if let Some(ws) = name {
                params.insert("target_workspace".to_string(), json!(ws));
            }
        }
        if !params.contains_key("file_path") && !params.contains_key("path") {
            if let Some(fp) = proposal_file {
                params.insert("file_path".to_string(), json!(fp));
            }
        }
        if !params.contains_key("edits") && !params.contains_key("patches") {
            if let Some(e) = proposal_edits {
                params.insert("edits".to_string(), e.clone());
            }
        }

        let plan = match write_engine::plan_from_parameters(&params) {
            Ok(p) => p,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("parameters.file_path (string) o proposal.files[0] requerido: {e}"),
                    elapsed(),
                )
            }
        };

        let policy = if plan.allow_manifest_write {
            if !(plan.dry_run || (plan.verify && plan.is_atomic())) {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    "allow_manifest_write requiere dry_run:true o (verify:true y atomic:true)".to_string(),
                    elapsed(),
                );
            }
            WritePolicy::ManifestApproved
        } else {
            WritePolicy::Patch
        };

        let engine = WriteEngine::new(self.roots.clone(), "PatchAgent");
        let result = engine.execute(&plan, policy, None);
        let elapsed_ms = result.elapsed_ms.max(elapsed());

        if !result.success {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                result.error.clone().unwrap_or_else(|| "plan falló".to_string()),
                elapsed_ms,
            );
        }

        // Result JSON: shape del engine + keys legacy de un solo archivo
        // (file_path/edits_applied/bytes_written/rollback) que consumen el
        // goal pipeline y reportes históricos.
        let mut value = serde_json::to_value(&result).unwrap_or(serde_json::Value::Null);
        if let Some(obj) = value.as_object_mut() {
            let rollbacks: Vec<serde_json::Value> = result
                .files
                .iter()
                .filter_map(|f| f.rollback.clone())
                .collect();
            obj.insert(
                "rollback_entries".to_string(),
                serde_json::Value::Array(rollbacks.clone()),
            );
            if let Some(first) = result.files.first() {
                obj.insert("file_path".to_string(), json!(first.file_path));
                obj.insert(
                    "edits_applied".to_string(),
                    json!(result.files.iter().map(|f| f.ops_applied).sum::<usize>()),
                );
                obj.insert(
                    "bytes_written".to_string(),
                    json!(result.files.iter().map(|f| f.bytes).sum::<usize>()),
                );
            }
            if let Some(rb) = rollbacks.into_iter().next() {
                obj.insert("rollback".to_string(), rb);
            }
        }

        SubagentResult::success(task.task_id.clone(), self.name(), value, elapsed_ms)
    }

    fn name(&self) -> String {
        "PatchAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["code_patch".to_string(), "surgical_edit".to_string()]
    }

    fn priority(&self) -> u32 {
        6
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn mk_task(file_path: &str, edits: serde_json::Value) -> Task {
        let mut parameters = HashMap::new();
        parameters.insert("file_path".to_string(), json!(file_path));
        parameters.insert("edits".to_string(), edits);
        Task {
            task_id: format!("patch-test-{}", uuid::Uuid::new_v4()),
            task_type: "patch".to_string(),
            parameters,
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    fn temp_root() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("patch_agent_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[tokio::test]
    async fn apply_writes_file_and_reports_rollback_backup() {
        let dir = temp_root();
        std::fs::write(dir.join("sample.txt"), "hello world").unwrap();
        let agent = PatchAgent::new(dir.clone());
        let task = mk_task(
            "sample.txt",
            json!([{"search": "world", "replace": "byebut"}]),
        );
        let res = agent.execute(&task).await;
        assert!(res.success, "{:?}", res.error);
        assert_eq!(std::fs::read_to_string(dir.join("sample.txt")).unwrap(), "hello byebut");

        let rb = &res.result["rollback"];
        assert_eq!(rb["file_path"], json!("sample.txt"));
        let backup = dir.join(rb["backup"].as_str().unwrap());
        assert_eq!(std::fs::read_to_string(&backup).unwrap(), "hello world");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn backup_is_content_addressed_and_deduped() {
        let dir = temp_root();
        // Dos archivos con el MISMO contenido original → mismo blob.
        std::fs::write(dir.join("a.txt"), "same").unwrap();
        std::fs::write(dir.join("b.txt"), "same").unwrap();
        let agent = PatchAgent::new(dir.clone());
        for f in ["a.txt", "b.txt"] {
            let task = mk_task(f, json!([{"search": "same", "replace": "diff"}]));
            let res = agent.execute(&task).await;
            assert!(res.success);
        }
        let backups: Vec<_> = std::fs::read_dir(dir.join(".agents/data/patch_backups"))
            .unwrap()
            .filter_map(|e| e.ok())
            .collect();
        assert_eq!(backups.len(), 1, "mismo original = un solo blob");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn failed_match_leaves_no_backup() {
        let dir = temp_root();
        std::fs::write(dir.join("c.txt"), "content").unwrap();
        let agent = PatchAgent::new(dir.clone());
        let task = mk_task("c.txt", json!([{"search": "NOEXISTE", "replace": "x"}]));
        let res = agent.execute(&task).await;
        assert!(!res.success);
        assert!(!dir.join(".agents/data/patch_backups").exists());
        assert_eq!(std::fs::read_to_string(dir.join("c.txt")).unwrap(), "content");
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn mk_task_ws(workspace: &str, file_path: &str, edits: serde_json::Value) -> Task {
        let mut task = mk_task(file_path, edits);
        task.parameters
            .insert("target_workspace".to_string(), json!(workspace));
        task
    }

    #[tokio::test]
    async fn multi_root_writes_to_named_workspace() {
        let primary = temp_root();
        let secondary = temp_root();
        std::fs::write(secondary.join("ext.txt"), "hola").unwrap();

        let mut registry = WorkspaceRegistry::single(&primary);
        assert!(registry.add_root("extra", &secondary));
        let agent = PatchAgent::with_registry(registry);

        let task = mk_task_ws("extra", "ext.txt", json!([{"search": "hola", "replace": "chau"}]));
        let res = agent.execute(&task).await;
        assert!(res.success, "{:?}", res.error);
        assert_eq!(
            std::fs::read_to_string(secondary.join("ext.txt")).unwrap(),
            "chau"
        );
        // Backup centralizado en el root PRIMARIO.
        let rb = &res.result["rollback"];
        assert_eq!(rb["target_workspace"], json!("extra"));
        assert!(primary.join(rb["backup"].as_str().unwrap()).exists());

        let _ = std::fs::remove_dir_all(&primary);
        let _ = std::fs::remove_dir_all(&secondary);
    }

    #[tokio::test]
    async fn multi_root_rejects_unknown_workspace() {
        let dir = temp_root();
        let agent = PatchAgent::new(dir.clone());
        let task = mk_task_ws("nope", "x.txt", json!([{"search": "a", "replace": "b"}]));
        let res = agent.execute(&task).await;
        assert!(!res.success);
        assert!(res.error.unwrap().contains("target_workspace desconocido"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn multi_root_cannot_escape_via_relative_path() {
        let primary = temp_root();
        let secondary = temp_root();
        let mut registry = WorkspaceRegistry::single(&primary);
        registry.add_root("extra", &secondary);
        let agent = PatchAgent::with_registry(registry);

        // file_path con traversal sigue rechazado aunque el root sea válido.
        let task = mk_task_ws("extra", "../escape.txt", json!([{"search": "a", "replace": "b"}]));
        let res = agent.execute(&task).await;
        assert!(!res.success);

        let _ = std::fs::remove_dir_all(&primary);
        let _ = std::fs::remove_dir_all(&secondary);
    }

    /// Regresión stage-2 strip: `workspace` llega en context (el
    /// orchestrator lo strippea de parameters) → el engine debe
    /// resolver el workspace nombrado, NO escribir en primary.
    #[tokio::test]
    async fn context_workspace_name_rescues_stripped_param() {
        let primary = temp_root();
        let secondary = temp_root();
        std::fs::write(secondary.join("ctx.txt"), "hola").unwrap();
        std::fs::write(primary.join("ctx.txt"), "primario").unwrap();

        let mut registry = WorkspaceRegistry::single(&primary);
        registry.add_root("extra", &secondary);
        let agent = PatchAgent::with_registry(registry);

        let mut task = mk_task("ctx.txt", json!([{"search": "hola", "replace": "chau"}]));
        let mut ctx = HashMap::new();
        ctx.insert("workspace".to_string(), json!("extra"));
        task.context = Some(ctx);

        let res = agent.execute(&task).await;
        assert!(res.success, "{:?}", res.error);
        assert_eq!(
            std::fs::read_to_string(secondary.join("ctx.txt")).unwrap(),
            "chau"
        );
        assert_eq!(
            std::fs::read_to_string(primary.join("ctx.txt")).unwrap(),
            "primario",
            "primary no debe tocarse"
        );

        let _ = std::fs::remove_dir_all(&primary);
        let _ = std::fs::remove_dir_all(&secondary);
    }

    /// `workspace_root` (path) en context → name_containing lo mapea al
    /// nombre del registry; path fuera de todo root → primary (fail-safe
    /// documentado: nunca path arbitrario).
    #[tokio::test]
    async fn context_workspace_root_path_maps_to_name() {
        let primary = temp_root();
        let secondary = temp_root();
        std::fs::write(secondary.join("p.txt"), "hola").unwrap();

        let mut registry = WorkspaceRegistry::single(&primary);
        registry.add_root("extra", &secondary);
        let agent = PatchAgent::with_registry(registry);

        let mut task = mk_task("p.txt", json!([{"search": "hola", "replace": "chau"}]));
        let mut ctx = HashMap::new();
        ctx.insert("workspace_root".to_string(), json!(secondary.to_string_lossy().to_string()));
        task.context = Some(ctx);

        let res = agent.execute(&task).await;
        assert!(res.success, "{:?}", res.error);
        assert_eq!(
            std::fs::read_to_string(secondary.join("p.txt")).unwrap(),
            "chau"
        );

        let _ = std::fs::remove_dir_all(&primary);
        let _ = std::fs::remove_dir_all(&secondary);
    }
}

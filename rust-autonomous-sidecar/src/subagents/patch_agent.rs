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

use async_trait::async_trait;
use crate::event_hub::publish_proposal_implemented;
use serde_json::json;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::Instant;

use super::workspace_registry::{WorkspaceRegistry, PRIMARY_WORKSPACE};
use super::{Subagent, SubagentResult, Task};

const MAX_EDITS: usize = 20;
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;

const SENSITIVE_COMPONENTS: &[&str] = &[
    ".git",
    ".env",
    "node_modules",
    "target",
    "build",
    "dist",
    "secrets",
    "credentials",
    "migrations",
];
const SENSITIVE_NAMES: &[&str] = &[
    "cargo.toml",
    "cargo.lock",
    "package.json",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
    "go.mod",
    "go.sum",
    "pyproject.toml",
    "requirements.txt",
    "composer.json",
    "composer.lock",
];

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

    /// Resuelve file_path relativo contra `root` y valida que no
    /// escape del workspace ni toque componentes sensibles.
    fn resolve_safe_path(&self, file_path: &str, root: &Path) -> Result<PathBuf, String> {
        let requested = Path::new(file_path);
        if requested.is_absolute()
            || requested
                .components()
                .any(|c| !matches!(c, Component::Normal(_)))
        {
            return Err(format!("file_path debe ser relativo sin traversal: {file_path}"));
        }
        for component in requested.components() {
            let Component::Normal(name) = component else {
                return Err(format!("componente de ruta no permitido: {file_path}"));
            };
            let name = name.to_string_lossy().to_ascii_lowercase();
            if name.starts_with(".env")
                || name.contains("secret")
                || name.contains("credential")
                || SENSITIVE_COMPONENTS.contains(&name.as_str())
                || SENSITIVE_NAMES.contains(&name.as_str())
                || name.ends_with(".lock")
                || name.ends_with(".pem")
                || name.ends_with(".key")
            {
                return Err(format!("componente sensible rechazado: {file_path}"));
            }
        }
        Ok(root.join(requested))
    }

    /// Persiste el contenido original en `.agents/data/patch_backups/
    /// <sha256>.bak` (content-addressed) bajo el root PRIMARIO — auditoría
    /// centralizada en el monorepo aunque el patch haya tocado un repo
    /// externo. Devuelve el objeto `rollback` para el result JSON, o
    /// `null` si el backup no se pudo escribir (el patch igual aplica —
    /// el rollback simplemente no estará disponible para ese archivo).
    fn backup_original(&self, file_path: &str, original: &str) -> serde_json::Value {
        use sha2::{Digest, Sha256};
        let hash = format!("{:x}", Sha256::digest(original.as_bytes()));
        let rel = format!(".agents/data/patch_backups/{hash}.bak");
        let path = self.roots.primary().join(&rel);
        if !path.exists() {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            if std::fs::write(&path, original.as_bytes()).is_err() {
                return serde_json::Value::Null;
            }
        }
        json!({
            "file_path": file_path,
            "backup": rel,
            "original_sha256": hash,
            "original_bytes": original.len(),
        })
    }
}

#[async_trait]
impl Subagent for PatchAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;

        // parameters.proposal (ImprovementDiscoveryAgent u otros):
        // files[0] (anotado "path (N ...)") → file_path implicito.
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

        let file_path_owned = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or(proposal_file);
        let Some(file_path) = file_path_owned.as_deref() else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.file_path (string) o proposal.files[0] requerido".to_string(),
                elapsed(),
            );
        };
        // Multi-root: `workspace` selecciona el root dentro de la
        // allowlist del registry (nunca un path arbitrario).
        let target_workspace = task
            .parameters
            .get("target_workspace")
            .and_then(|v| v.as_str())
            .map(str::to_string);
        let root = match self.roots.resolve(target_workspace.as_deref()) {
            Ok(root) => root,
            Err(e) => {
                return SubagentResult::failure(task.task_id.clone(), self.name(), e, elapsed())
            }
        };

        // Normaliza edits desde parameters.edits o proposal.edits/proposal.patches.
        // Acepta {search,replace} y aliases frecuentes de planners/LLMs:
        // {find,replace_with}, {old,new}, {old_string,new_string},
        // {before,after}, {original,patched}, {original_content,patched_content}.
        // Un objeto suelto también se acepta como edits de un solo elemento.
        let edits_raw = task
            .parameters
            .get("edits")
            .or_else(|| proposal.and_then(|p| p.get("edits").or_else(|| p.get("patches"))));
        let edits_items: Vec<serde_json::Value> = match edits_raw {
            Some(serde_json::Value::Array(arr)) => arr.clone(),
            Some(v @ serde_json::Value::Object(_)) => vec![v.clone()],
            _ => Vec::new(),
        };
        let pick = |e: &serde_json::Value, keys: &[&str]| {
            keys.iter()
                .find_map(|k| e.get(*k).and_then(|v| v.as_str()))
                .map(str::to_string)
        };
        let normalized_edits: Vec<serde_json::Value> = edits_items
            .iter()
            .map(|e| {
                let search = pick(e, &["search", "find", "old", "old_string", "original", "before", "original_content"]);
                let replace = pick(e, &["replace", "replace_with", "new", "new_string", "patched", "after", "patched_content", "replacement"]);
                serde_json::json!({ "search": search, "replace": replace })
            })
            .collect();
        let edits = &normalized_edits;
        if edits.is_empty() || edits.len() > MAX_EDITS {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("edits debe tener entre 1 y {MAX_EDITS} elementos"),
                elapsed(),
            );
        }

        let full_path = match self.resolve_safe_path(file_path, &root) {
            Ok(p) => p,
            Err(e) => {
                return SubagentResult::failure(task.task_id.clone(), self.name(), e, elapsed())
            }
        };

        let metadata = match fs::metadata(&full_path) {
            Ok(m) if m.is_file() => m,
            _ => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("archivo inexistente o no es file: {file_path}"),
                    elapsed(),
                )
            }
        };
        if metadata.len() > MAX_FILE_BYTES {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("archivo supera {MAX_FILE_BYTES} bytes"),
                elapsed(),
            );
        }

        let mut content = match fs::read_to_string(&full_path) {
            Ok(c) => c,
            Err(e) => {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("no se pudo leer {file_path}: {e}"),
                    elapsed(),
                )
            }
        };
        // Original pre-edición: el dúo puede rechazar el veredicto DESPUÉS
        // de que el archivo ya fue mutado — este backup es lo único que
        // permite restaurar (ver orchestrator::apply_duo_rollback).
        let original_content = content.clone();

        let mut applied = 0usize;
        for (i, edit) in edits.iter().enumerate() {
            let (Some(search), Some(replace)) = (
                edit.get("search").and_then(|v| v.as_str()),
                edit.get("replace").and_then(|v| v.as_str()),
            ) else {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("edit #{i} requiere strings 'search' y 'replace'"),
                    elapsed(),
                );
            };

            // Normalización de fin de línea: archivos Windows usan CRLF pero
            // los edits suelen llegar en LF (y viceversa). Si el match
            // exacto no aplica, reintentar con el EOL detectado del archivo.
            let crlf: String = [13u8, 10].iter().map(|&b| b as char).collect();
            let lf_str = char::from(10u8).to_string();
            let crlf_ref = crlf.as_str();
            let file_is_crlf = content.contains(crlf_ref);
            let search_alt;
            let replace_alt;
            let (search, replace) = if file_is_crlf && !search.contains(char::from(13u8)) {
                search_alt = search.replace(char::from(10u8), crlf_ref);
                replace_alt = replace.replace(char::from(10u8), crlf_ref);
                (search_alt.as_str(), replace_alt.as_str())
            } else if !file_is_crlf && search.contains(crlf_ref) {
                search_alt = search.replace(crlf_ref, lf_str.as_str());
                replace_alt = replace.replace(crlf_ref, lf_str.as_str());
                (search_alt.as_str(), replace_alt.as_str())
            } else {
                (search, replace)
            };
            let occurrences = content.matches(search).count();
            if occurrences != 1 {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!(
                        "edit #{i}: 'search' aparece {occurrences} veces en {file_path} (debe ser exactamente 1)"
                    ),
                    elapsed(),
                );
            }
            content = content.replacen(search, replace, 1);
            applied += 1;
        }

        // Backup del original ANTES de escribir: content-addressed por
        // sha256 → dedup natural (mismo contenido = mismo blob), y si el
        // archivo ya existía no se re-escribe (first-write-wins: el
        // contenido más viejo es el que un rollback necesita).
        // El objeto rollback lleva `workspace` cuando no es el primario:
        // apply_duo_rollback lo usa para restaurar el archivo en el repo
        // correcto (el blob de backup siempre vive en el primario).
        let mut rollback = self.backup_original(file_path, &original_content);
        if let Some(obj) = rollback.as_object_mut() {
            if let Some(ws) = target_workspace
                .as_deref()
                .filter(|w| *w != PRIMARY_WORKSPACE)
            {
                obj.insert("target_workspace".to_string(), json!(ws));
            }
        }

        // Escritura atómica: temp en el mismo directorio + rename.
        let tmp_path = full_path.with_extension("patch_tmp");
        let write_result = fs::write(&tmp_path, content.as_bytes())
            .and_then(|_| fs::rename(&tmp_path, &full_path));
        if let Err(e) = write_result {
            let _ = fs::remove_file(&tmp_path);
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("falló escritura atómica de {file_path}: {e}"),
                elapsed(),
            );
        }

        // MultiAgentCapture: publicar proposal implementada
        if let Some(proposal_id) = task.parameters.get("proposal_id").and_then(|v| v.as_str()) {
            publish_proposal_implemented(
                "PatchAgent",
                proposal_id,
                &format!("edits_applied={}", applied),
            );
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "file_path": file_path,
                "edits_applied": applied,
                "bytes_written": content.len(),
                "rollback": rollback,
            }),
            elapsed(),
        )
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
}

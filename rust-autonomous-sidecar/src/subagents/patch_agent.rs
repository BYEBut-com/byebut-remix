//! PatchAgent — edición quirúrgica search/replace dentro del workspace.
//!
//! Generado por el swarm (CodeGenerationAgent + qwen2.5-coder) y corregido
//! en bootstrap 2026-11-11: es la capacidad que permite al swarm modificar
//! su propio código sin intervención externa (auto-modificación).
//!
//! Contrato: `parameters.file_path` (relativo al project_root) +
//! `parameters.edits[]` = `{search, replace}`. Cada `search` debe aparecer
//! exactamente una vez; la escritura es atómica (temp + rename). El match
//! tolera diferencias de fin de línea (LF vs CRLF) en ambas direcciones.

use async_trait::async_trait;
use serde_json::json;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::Instant;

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
    project_root: PathBuf,
}

impl PatchAgent {
    pub fn new(project_root: PathBuf) -> Self {
        Self { project_root }
    }

    /// Resuelve file_path relativo contra project_root y valida que no
    /// escape del workspace ni toque componentes sensibles.
    fn resolve_safe_path(&self, file_path: &str) -> Result<PathBuf, String> {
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
        Ok(self.project_root.join(requested))
    }
}

#[async_trait]
impl Subagent for PatchAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let elapsed = || start.elapsed().as_millis() as u64;

        let Some(file_path) = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
        else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.file_path (string) requerido".to_string(),
                elapsed(),
            );
        };
        let Some(edits) = task.parameters.get("edits").and_then(|v| v.as_array()) else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.edits (array de {search, replace}) requerido".to_string(),
                elapsed(),
            );
        };
        if edits.is_empty() || edits.len() > MAX_EDITS {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                format!("edits debe tener entre 1 y {MAX_EDITS} elementos"),
                elapsed(),
            );
        }

        let full_path = match self.resolve_safe_path(file_path) {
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

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            json!({
                "file_path": file_path,
                "edits_applied": applied,
                "bytes_written": content.len(),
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

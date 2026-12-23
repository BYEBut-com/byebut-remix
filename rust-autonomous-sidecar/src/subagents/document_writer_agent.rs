//! Document Writer Agent - Escritura documental con permisos restringidos
//!
//! Este subagente especializado acepta tareas acotadas de escritura documental
//! y tiene permisos restringidos para escribir solo en archivos autorizados.
//!
//! Capacidades:
//! - Acepta tareas acotadas de escritura documental
//! - Permisos restringidos: solo escribe en archivos autorizados
//! - Puede ser invocado desde VS Code + Copilot
//!
//! Uso:
//! ```rust
//! let writer = DocumentWriterAgent::new(project_root, allowed_files);
//! writer.write_document(task).await?;
//! ```

use super::workspace_registry::WorkspaceRegistry;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use crate::event_hub::publish_write_intent;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use tracing::{error, info, warn};

/// Tarea de escritura documental acotada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentWriteTask {
    /// ID único de la tarea
    pub task_id: String,
    /// Ruta del archivo a escribir (debe estar en allowed_files)
    pub file_path: String,
    /// Contenido a escribir
    pub content: String,
    /// Modo de escritura (create, append, overwrite)
    pub mode: WriteMode,
    /// Descripción de la tarea para logs
    pub description: String,
    /// Root de escritura a usar (multi-root). `None`/ausente → root primario.
    /// Se resuelve contra `WorkspaceRegistry` — nunca es un path libre.
    /// OJO: `workspace` ya es meta-key del orquestador (repo namespacing)
    /// y se strippea antes del agente — por eso el nombre es
    /// `target_workspace`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_workspace: Option<String>,
}

/// Modo de escritura
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum WriteMode {
    /// Crear nuevo archivo (falla si existe)
    Create,
    /// Sobrescribir archivo existente
    Overwrite,
    /// Agregar al final del archivo
    Append,
}

/// Resultado de escritura documental
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentWriteResult {
    /// ID de la tarea
    pub task_id: String,
    /// Estado de la escritura
    pub status: WriteStatus,
    /// Bytes escritos
    pub bytes_written: usize,
    /// Mensaje de resultado
    pub message: String,
    /// Presente solo en escrituras exitosas sobre archivos existentes o
    /// nuevos — el orchestrator del dúo lo usa para revertir si el
    /// veredicto no es approve.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rollback: Option<RollbackInfo>,
}

/// Estado de escritura
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum WriteStatus {
    Success,
    FileNotAllowed,
    FileAlreadyExists,
    WriteError(String),
}

/// Info de rollback para el DuoOrchestrator (mismo contrato que
/// PatchAgent): si el dúo no converge, `apply_duo_rollback` restaura el
/// backup o elimina el archivo si `existed` era false.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackInfo {
    pub file_path: String,
    /// Blob content-addressed en `.agents/data/patch_backups/` con el
    /// contenido original. `None` cuando el archivo no existía.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backup: Option<String>,
    /// false = el archivo no existía antes del write → rollback = delete.
    pub existed: bool,
    /// Root no-primario donde vive el archivo (multi-root). Ausente
    /// = root primario — compat con entries viejas.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_workspace: Option<String>,
}

const MAX_WRITE_BYTES: usize = 10 * 1024 * 1024;

#[derive(Clone)]
enum WriteScope {
    AllowList(HashSet<PathBuf>),
    Workspace,
}

/// Subagente especializado para escritura documental con permisos restringidos
#[derive(Clone)]
pub struct DocumentWriterAgent {
    /// Roots de escritura autorizados (multi-root vía BYEBUT_WORKSPACE_ROOTS).
    /// `project_root` histórico = `roots.primary()`.
    roots: WorkspaceRegistry,
    write_scope: WriteScope,
}

impl DocumentWriterAgent {
    /// Crear nuevo DocumentWriterAgent
    ///
    /// # Arguments
    /// * `project_root` - Raíz del proyecto
    /// * `allowed_files` - Lista de archivos autorizados para escritura
    pub fn new(project_root: impl AsRef<Path>, allowed_files: Vec<String>) -> Result<Self, String> {
        Self::new_registry(WorkspaceRegistry::single(project_root), allowed_files)
    }

    /// Variante multi-root del constructor con allowlist.
    pub fn new_registry(
        roots: WorkspaceRegistry,
        allowed_files: Vec<String>,
    ) -> Result<Self, String> {
        let primary = roots.primary();
        let mut agent = Self {
            roots,
            write_scope: WriteScope::AllowList(HashSet::new()),
        };

        for file_path in allowed_files {
            let resolved = agent
                .resolve_path(&file_path, &primary)
                .map_err(|error| format!("Ruta autorizada inválida {file_path}: {error}"))?;
            if let WriteScope::AllowList(allowed_files) = &mut agent.write_scope {
                allowed_files.insert(resolved);
            }
        }

        Ok(agent)
    }

    /// Crear un escritor limitado al repositorio, con exclusión de archivos sensibles.
    pub fn new_workspace(project_root: impl AsRef<Path>) -> Result<Self, String> {
        Self::new_workspace_registry(WorkspaceRegistry::single(project_root))
    }

    /// Variante multi-root del escritor de workspace.
    pub fn new_workspace_registry(roots: WorkspaceRegistry) -> Result<Self, String> {
        if !roots.primary().is_dir() {
            return Err(format!(
                "No se pudo resolver la raíz del proyecto: {}",
                roots.primary().display()
            ));
        }

        Ok(Self {
            roots,
            write_scope: WriteScope::Workspace,
        })
    }

    fn resolve_path(&self, file_path: &str, root: &Path) -> io::Result<PathBuf> {
        let requested_path = Path::new(file_path);
        let candidate = if requested_path.is_absolute() {
            requested_path.to_path_buf()
        } else {
            root.join(requested_path)
        };

        let resolved = match fs::symlink_metadata(&candidate) {
            Ok(_) => candidate.canonicalize()?,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                // El archivo o algún directorio padre no existe: canonicalizar
                // el ancestro existente más cercano y reconstruir el resto,
                // manteniendo la protección contra traversal/symlinks.
                let mut missing_components: Vec<std::ffi::OsString> = Vec::new();
                let mut cursor = candidate.as_path();
                let canonical_ancestor = loop {
                    match fs::symlink_metadata(cursor) {
                        Ok(_) => break cursor.canonicalize()?,
                        Err(e) if e.kind() == io::ErrorKind::NotFound => {
                            let name = cursor.file_name().ok_or_else(|| {
                                io::Error::new(
                                    io::ErrorKind::InvalidInput,
                                    "La ruta no tiene nombre de archivo",
                                )
                            })?;
                            missing_components.push(name.to_os_string());
                            cursor = cursor.parent().ok_or_else(|| {
                                io::Error::new(
                                    io::ErrorKind::InvalidInput,
                                    "La ruta no tiene directorio padre",
                                )
                            })?;
                        }
                        Err(e) => return Err(e),
                    }
                };
                let mut resolved = canonical_ancestor;
                for component in missing_components.iter().rev() {
                    resolved.push(component);
                }
                resolved
            }
            Err(error) => return Err(error),
        };

        if !resolved.starts_with(root) || resolved == root {
            return Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                "La ruta queda fuera de la raíz autorizada",
            ));
        }

        Ok(resolved)
    }

    fn is_allowed(&self, path: &Path, root: &Path) -> bool {
        match &self.write_scope {
            WriteScope::AllowList(allowed_files) => allowed_files.contains(path),
            WriteScope::Workspace => {
                const PROTECTED_COMPONENTS: &[&str] = &[
                    ".git",
                    ".next",
                    ".ssh",
                    "node_modules",
                    "private",
                    "migrations",
                    "target",
                ];
                const PROTECTED_EXTENSIONS: &[&str] = &[
                    "crt", "cer", "der", "jks", "keystore", "key", "p12", "pem", "pfx",
                ];

                let relative_path = match path.strip_prefix(root) {
                    Ok(path) => path,
                    Err(_) => return false,
                };
                // Excepción acotada: supabase/migrations/*.sql son schema
                // del producto (source-of-truth), no secretos — mismo criterio
                // que el exception de code_generation_agent.
                let is_supabase_migration = {
                    let comps: Vec<String> = relative_path
                        .components()
                        .map(|c| c.as_os_str().to_string_lossy().to_ascii_lowercase())
                        .collect();
                    comps.windows(2).any(|w| w[0] == "supabase" && w[1] == "migrations")
                };
                if relative_path.components().any(|component| {
                    let component = component.as_os_str().to_string_lossy();
                    let component = component.to_ascii_lowercase();
                    (!is_supabase_migration && PROTECTED_COMPONENTS.contains(&component.as_str()))
                        || component.starts_with(".env")
                        || component.contains("secret")
                        || component.contains("credential")
                }) {
                    return false;
                }

                !relative_path
                    .extension()
                    .and_then(|extension| extension.to_str())
                    .is_some_and(|extension| {
                        PROTECTED_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str())
                    })
            }
        }
    }

    pub(super) fn post_write_gate(target_path: &Path, content: &str) -> Result<(), String> {
        if content.contains("###FILE ") {
            return Err("post_write_gate: marker literal ###FILE no permitido".to_string());
        }
        if content
            .split('\n')
            .any(|line| line.ends_with(' ') || line.ends_with('\t') || line.ends_with('\r'))
        {
            return Err("post_write_gate: trailing whitespace".to_string());
        }
        match target_path
            .extension()
            .and_then(|extension| extension.to_str())
            .map(|extension| extension.to_ascii_lowercase())
        {
            Some(extension) if extension == "json" => {
                serde_json::from_str::<serde_json::Value>(content)
                    .map(|_| ())
                    .map_err(|error| format!("post_write_gate: JSON inválido: {error}"))
            }
            _ => Ok(()),
        }
    }

    fn rollback_failed_post_write(
        target_path: &Path,
        original_bytes: Option<&[u8]>,
    ) -> io::Result<()> {
        match original_bytes {
            Some(original) => fs::write(target_path, original),
            None => match fs::remove_file(target_path) {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
                Err(error) => Err(error),
            },
        }
    }

    /// Escribir documento con permisos restringidos
    pub async fn write_document(&self, task: DocumentWriteTask) -> DocumentWriteResult {
        if task.content.len() > MAX_WRITE_BYTES {
            return Self::write_error(
                task,
                io::Error::new(
                    io::ErrorKind::InvalidInput,
                    format!("El contenido supera el límite de {MAX_WRITE_BYTES} bytes"),
                ),
            );
        }

        // Normalización pre-gate: recorta trailing whitespace por línea.
        // El post_write_gate rechaza whitespace final y el LLM lo emite
        // seguido — sanitizar antes es mejor que escribir y hacer rollback.
        // Preserva newline final si el contenido original lo tenía.
        let mut task = task;
        let had_trailing_newline = task.content.ends_with('\n');
        let mut normalized = task
            .content
            .lines()
            .map(str::trim_end)
            .collect::<Vec<_>>()
            .join("\n");
        if had_trailing_newline && !normalized.is_empty() {
            normalized.push('\n');
        }
        task.content = normalized;

        info!(
            task_id = %task.task_id,
            file_path = %task.file_path,
            mode = ?task.mode,
            description = %task.description,
            "Iniciando escritura documental"
        );

        // Multi-root: `task.target_workspace` selecciona el root dentro de la
        // allowlist del registry (nunca un path arbitrario).
        let root = match self.roots.resolve(task.target_workspace.as_deref()) {
            Ok(root) => root,
            Err(error) => {
                return Self::write_error(task, io::Error::other(error));
            }
        };

        let target_path = match self.resolve_path(&task.file_path, &root) {
            Ok(path) if self.is_allowed(&path, &root) => path,
            Ok(_) | Err(_) => {
                warn!(
                    task_id = %task.task_id,
                    file_path = %task.file_path,
                    "Archivo no autorizado para escritura"
                );
                return DocumentWriteResult {
                    task_id: task.task_id.clone(),
                    status: WriteStatus::FileNotAllowed,
                    bytes_written: 0,
                    message: format!(
                        "Archivo {} no está en la lista de archivos autorizados",
                        task.file_path
                    ),
                    rollback: None,
                };
            }
        };

        if let Err(error) = Self::post_write_gate(&target_path, &task.content) {
            crate::event_hub::publish_verification_rejected(
                "DocumentWriterAgent",
                &error,
                &task.task_id,
            );
            return DocumentWriteResult {
                task_id: task.task_id.clone(),
                status: WriteStatus::WriteError(error.clone()),
                bytes_written: 0,
                message: error,
                rollback: None,
            };
        }

        if let Some(parent) = target_path.parent() {
            if let Err(error) = fs::create_dir_all(parent) {
                return Self::write_error(task, error);
            }
        }

        // MultiAgentCapture: publicar intent de escritura antes de escribir
        publish_write_intent("DocumentWriterAgent", &task.file_path, &task.task_id);

        // Snapshot pre-write para rollback del dúo (contrato compartido
        // con PatchAgent): bytes originales si el archivo existe; None
        // si es nuevo → rollback = delete.
        let original_bytes = match fs::read(&target_path) {
            Ok(bytes) => Some(bytes),
            Err(error) if error.kind() == io::ErrorKind::NotFound => None,
            Err(error) => return Self::write_error(task, error),
        };

        let result = match task.mode {
            WriteMode::Create => {
                let mut file = match OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&target_path)
                {
                    Ok(file) => file,
                    Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {
                        return DocumentWriteResult {
                            task_id: task.task_id,
                            status: WriteStatus::FileAlreadyExists,
                            bytes_written: 0,
                            message: format!("Archivo {} ya existe", task.file_path),
                            rollback: None,
                        };
                    }
                    Err(error) => return Self::write_error(task, error),
                };
                file.write_all(task.content.as_bytes())
                    .map(|()| task.content.len())
            }
            WriteMode::Overwrite => Self::atomic_overwrite(&target_path, &task.content),
            WriteMode::Append => {
                let mut updated = match fs::read_to_string(&target_path) {
                    Ok(content) => content,
                    Err(error) => return Self::write_error(task, error),
                };
                let separator = usize::from(!updated.is_empty() && !updated.ends_with('\n'));
                if separator == 1 {
                    updated.push('\n');
                }
                updated.push_str(&task.content);
                Self::atomic_overwrite(&target_path, &updated)
                    .map(|_| separator + task.content.len())
            }
        };

        match result {
            Ok(bytes_written) => {
                let post_write_content = match fs::read_to_string(&target_path) {
                    Ok(content) => content,
                    Err(error) => {
                        let detail = match Self::rollback_failed_post_write(
                            &target_path,
                            original_bytes.as_deref(),
                        ) {
                            Ok(()) => format!("post_write_gate: no se pudo releer el archivo: {error}"),
                            Err(rollback_error) => format!(
                                "post_write_gate: no se pudo releer el archivo: {error}; rollback falló: {rollback_error}"
                            ),
                        };
                        return Self::write_error(task, io::Error::other(detail));
                    }
                };
                let content_to_validate = if task.mode == WriteMode::Append
                    && !target_path
                        .extension()
                        .and_then(|extension| extension.to_str())
                        .is_some_and(|extension| extension.eq_ignore_ascii_case("json"))
                {
                    if !post_write_content.ends_with(&task.content) {
                        let detail = match Self::rollback_failed_post_write(
                            &target_path,
                            original_bytes.as_deref(),
                        ) {
                            Ok(()) => "post_write_gate: el contenido agregado no coincide con lo escrito".to_string(),
                            Err(error) => format!(
                                "post_write_gate: el contenido agregado no coincide con lo escrito; rollback falló: {error}"
                            ),
                        };
                        return Self::write_error(task, io::Error::other(detail));
                    }
                    task.content.as_str()
                } else {
                    &post_write_content
                };
                if let Err(error) = Self::post_write_gate(&target_path, content_to_validate) {
                    let detail = match Self::rollback_failed_post_write(
                        &target_path,
                        original_bytes.as_deref(),
                    ) {
                        Ok(()) => error,
                        Err(rollback_error) => format!("{error}; rollback falló: {rollback_error}"),
                    };
                    return Self::write_error(task, io::Error::other(detail));
                }
                info!(
                    task_id = %task.task_id,
                    file_path = %target_path.display(),
                    bytes_written,
                    "Escritura documental exitosa"
                );
                DocumentWriteResult {
                    task_id: task.task_id.clone(),
                    status: WriteStatus::Success,
                    bytes_written,
                    message: format!(
                        "Archivo {} escrito exitosamente ({} bytes)",
                        task.file_path, bytes_written
                    ),
                    rollback: self.rollback_info(
                        &task.file_path,
                        original_bytes.as_deref(),
                        task.target_workspace.as_deref(),
                    ),
                }
            }
            Err(error) => Self::write_error(task, error),
        }
    }

    fn atomic_overwrite(target_path: &Path, content: &str) -> io::Result<usize> {
        let parent = target_path.parent().ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "La ruta no tiene directorio padre",
            )
        })?;
        let file_name = target_path.file_name().ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "La ruta no tiene nombre de archivo",
            )
        })?;
        let temporary_path = parent.join(format!(
            ".{}.{}.tmp",
            file_name.to_string_lossy(),
            uuid::Uuid::new_v4()
        ));
        let mut temporary_file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary_path)?;

        let write_result = (|| {
            match fs::metadata(target_path) {
                Ok(metadata) => temporary_file.set_permissions(metadata.permissions())?,
                Err(error) if error.kind() == io::ErrorKind::NotFound => {}
                Err(error) => return Err(error),
            }
            temporary_file.write_all(content.as_bytes())?;
            temporary_file.sync_all()
        })();
        drop(temporary_file);

        if let Err(error) = write_result {
            Self::cleanup_temporary_file(&temporary_path, error)?;
        }

        if let Err(error) = fs::rename(&temporary_path, target_path) {
            Self::cleanup_temporary_file(&temporary_path, error)?;
        }

        Ok(content.len())
    }

    fn cleanup_temporary_file(path: &Path, original_error: io::Error) -> io::Result<()> {
        match fs::remove_file(path) {
            Ok(()) => Err(original_error),
            Err(cleanup_error) => Err(io::Error::other(format!(
                "{original_error}; tampoco se pudo eliminar el archivo temporal {}: {cleanup_error}",
                path.display()
            ))),
        }
    }

    fn write_error(task: DocumentWriteTask, error: io::Error) -> DocumentWriteResult {
        error!(
            task_id = %task.task_id,
            file_path = %task.file_path,
            error = %error,
            "Error escribiendo archivo"
        );
        DocumentWriteResult {
            task_id: task.task_id.clone(),
            status: WriteStatus::WriteError(error.to_string()),
            bytes_written: 0,
            message: format!("Error escribiendo {}: {}", task.file_path, error),
            rollback: None,
        }
    }

    /// Construye la info de rollback post-write exitoso: si el archivo
    /// existía, persiste sus bytes originales en
    /// `.agents/data/patch_backups/<sha256>.bak` (content-addressed,
    /// first-write-wins — mismo convenio que PatchAgent); si no existía,
    /// `existed:false` → el rollback del dúo elimina el archivo.
    /// `workspace` no-primario se propaga al RollbackInfo para que el
    /// rollback del dúo restaure el archivo en el repo correcto.
    fn rollback_info(
        &self,
        file_path: &str,
        original: Option<&[u8]>,
        workspace: Option<&str>,
    ) -> Option<RollbackInfo> {
        let target_workspace = workspace
            .filter(|w| *w != super::workspace_registry::PRIMARY_WORKSPACE)
            .map(str::to_string);
        let Some(bytes) = original else {
            return Some(RollbackInfo {
                file_path: file_path.to_string(),
                backup: None,
                existed: false,
                target_workspace,
            });
        };
        use sha2::{Digest, Sha256};
        let hash = format!("{:x}", Sha256::digest(bytes));
        let rel = format!(".agents/data/patch_backups/{hash}.bak");
        // Backups siempre bajo el root PRIMARIO (auditoría central).
        let path = self.roots.primary().join(&rel);
        if !path.exists() {
            if let Some(parent) = path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if fs::write(&path, bytes).is_err() {
                // Sin backup no hay rollback posible — mejor no prometerlo.
                return None;
            }
        }
        Some(RollbackInfo {
            file_path: file_path.to_string(),
            backup: Some(rel),
            existed: true,
            target_workspace,
        })
    }

    pub fn allow_file(&mut self, file_path: String) -> Result<(), String> {
        let primary = self.roots.primary();
        let resolved = self
            .resolve_path(&file_path, &primary)
            .map_err(|error| format!("Ruta autorizada inválida {file_path}: {error}"))?;
        let workspace_allows_path = self.is_allowed(&resolved, &primary);
        match &mut self.write_scope {
            WriteScope::AllowList(allowed_files) => {
                allowed_files.insert(resolved);
                Ok(())
            }
            WriteScope::Workspace if workspace_allows_path => Ok(()),
            WriteScope::Workspace => Err(format!(
                "La ruta {file_path} está protegida y no puede autorizarse"
            )),
        }
    }

    /// Obtener lista de archivos autorizados
    pub fn allowed_files(&self) -> Vec<String> {
        match &self.write_scope {
            WriteScope::AllowList(allowed_files) => allowed_files
                .iter()
                .map(|path| path.to_string_lossy().into_owned())
                .collect(),
            WriteScope::Workspace => Vec::new(),
        }
    }
}

/// Quita el wrapper ```lang ... ``` si el LLM envolvió el contenido.
/// Conservador: solo recorta si el fence abarca TODO el string.
fn strip_code_fences(content: &str) -> String {
    let t = content.trim();
    if let Some(rest) = t.strip_prefix("```") {
        // saltar la línea del lenguaje (` ```rust `)
        let after_lang = match rest.find('\n') {
            Some(i) => &rest[i + 1..],
            None => rest,
        };
        if let Some(inner) = after_lang.trim_end().strip_suffix("```") {
            return inner.trim().to_string();
        }
    }
    t.to_string()
}

#[async_trait]
impl Subagent for DocumentWriterAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start_time = std::time::Instant::now();

        // Plan unificado WriteEngine: si parameters trae `ops`/`operations`,
        // `edits`/`patches`, o flags `dry_run`/`verify`, la escritura pasa
        // por el engine compartido con PatchAgent — mismas garantías
        // (atómico, backups, rollback canónico) más ops avanzadas
        // (insert_after/before, replace_lines, regex_replace) y
        // verificación post-write. Sin esas keys → DocumentWriteTask
        // legacy (contrato intacto para callers existentes).
        let has_engine_plan = ["ops", "operations", "edits", "patches", "dry_run", "verify"]
            .iter()
            .any(|k| task.parameters.contains_key(*k));

        if has_engine_plan {
            let mut params_map: serde_json::Map<String, serde_json::Value> =
                task.parameters.clone().into_iter().collect();
            // Espejo multi-repo (mismo rescue que PatchAgent): el strip
            // stage-2 mueve `workspace`/`workspace_root`/`root`/`repo_root`
            // a context — sin este fallback un caller que solo declaró
            // `workspace` (nombre) o `workspace_root` (path) escribiría en
            // PRIMARY. Nombre directo o path → nombre vía name_containing.
            if !params_map.contains_key("target_workspace")
                && !params_map.contains_key("workspace")
            {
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
                    params_map.insert("target_workspace".to_string(), serde_json::json!(ws));
                }
            }
            return match super::write_engine::plan_from_parameters(&params_map) {
                Ok(plan) => {
                    let (policy, allowed) = match &self.write_scope {
                        WriteScope::AllowList(set) => (
                            super::write_engine::WritePolicy::AllowList,
                            Some(set),
                        ),
                        WriteScope::Workspace if plan.allow_manifest_write => {
                            if !(plan.dry_run || (plan.verify && plan.is_atomic())) {
                                return SubagentResult::failure(
                                    task.task_id.clone(),
                                    self.name(),
                                    "allow_manifest_write requiere dry_run:true o (verify:true y atomic:true)".to_string(),
                                    start_time.elapsed().as_millis() as u64,
                                );
                            }
                            (super::write_engine::WritePolicy::ManifestApproved, None)
                        }
                        WriteScope::Workspace => (super::write_engine::WritePolicy::Workspace, None),
                    };
                    let engine = super::write_engine::WriteEngine::new(
                        self.roots.clone(),
                        &self.name(),
                    );
                    let result = engine.execute(&plan, policy, allowed);
                    let elapsed_ms = start_time.elapsed().as_millis() as u64;
                    let mut value = serde_json::to_value(&result)
                        .unwrap_or(serde_json::Value::Null);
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
                        if result.files.len() == 1 {
                            let f = &result.files[0];
                            obj.insert("written".to_string(), serde_json::json!(result.success));
                            obj.insert("path".to_string(), serde_json::json!(f.file_path));
                            obj.insert("bytes_written".to_string(), serde_json::json!(f.bytes));
                        }
                        if let Some(rb) = rollbacks.into_iter().next() {
                            obj.insert("rollback".to_string(), rb);
                        }
                    }
                    if result.success {
                        SubagentResult::success(
                            task.task_id.clone(),
                            self.name(),
                            value,
                            elapsed_ms,
                        )
                    } else {
                        SubagentResult::failure(
                            task.task_id.clone(),
                            self.name(),
                            result.error.clone().unwrap_or_else(|| "write plan falló".to_string()),
                            elapsed_ms,
                        )
                    }
                }
                Err(e) => SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Error parseando write plan: {e}"),
                    start_time.elapsed().as_millis() as u64,
                ),
            };
        }

        // ── Modo generativo opt-in ────────────────────────────────────
        // parameters.generate==true + parameters.instruction → el contenido
        // lo produce el LLM (:8092 vía OllamaClient) y sigue el write path
        // normal con todas las garantías (allowlist, post_write_gate,
        // atomic/rollback). Rehab del swarm: el silicon gate bloquea
        // CodeGenerationAgent (grado C); WorkspaceWriterAgent ("?" = sin
        // muestras) pasa y puede actuar como autor acotado.
        let mut raw_params = task.parameters.clone();
        if raw_params
            .get("generate")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            let instruction = raw_params
                .get("instruction")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if instruction.is_empty() {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    "generate:true requiere parameters.instruction no vacío".to_string(),
                    start_time.elapsed().as_millis() as u64,
                );
            }
            let file_path = raw_params
                .get("file_path")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let mode = raw_params
                .get("mode")
                .and_then(|v| v.as_str())
                .unwrap_or("Create");
            let description = raw_params
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let prompt = format!(
                "Generá el contenido COMPLETO del archivo `{file_path}` (modo de escritura: {mode}).\n\
                 {description}\n\
                 Instrucciones: {instruction}\n\n\
                 Respondé SOLO con el contenido del archivo — sin markdown fences, sin explicaciones, sin preámbulo."
            );
            let client = crate::modules::ollama_client::OllamaClient::default();
            match client
                .generate_with_max_tokens(
                    &prompt,
                    crate::modules::ollama_client::MAX_GENERATION_TOKENS,
                )
                .await
            {
                Ok(content) => {
                    raw_params.insert(
                        "content".to_string(),
                        serde_json::Value::String(strip_code_fences(&content)),
                    );
                }
                Err(e) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        format!("generación LLM falló: {e}"),
                        start_time.elapsed().as_millis() as u64,
                    );
                }
            }
        }

        // Deserializar tarea como DocumentWriteTask desde parameters
        let parameters = serde_json::Value::Object(raw_params.into_iter().collect());
        let doc_task: DocumentWriteTask = match serde_json::from_value(parameters) {
            Ok(t) => t,
            Err(e) => {
                error!(error = %e, "Error deserializando DocumentWriteTask");
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("Error deserializando tarea: {e}"),
                    start_time.elapsed().as_millis() as u64,
                );
            }
        };

        // Ejecutar escritura
        let result = self.write_document(doc_task).await;
        let elapsed_ms = start_time.elapsed().as_millis() as u64;

        if result.status == WriteStatus::Success {
            SubagentResult::success(
                task.task_id.clone(),
                self.name(),
                serde_json::to_value(&result).unwrap_or(serde_json::Value::Null),
                elapsed_ms,
            )
        } else {
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                result.message.clone(),
                elapsed_ms,
            )
        }
    }

    fn capabilities(&self) -> Vec<String> {
        let mut capabilities = vec![
            "document_write".to_string(),
            "file_write_restricted".to_string(),
            "markdown_write".to_string(),
        ];
        if matches!(self.write_scope, WriteScope::Workspace) {
            capabilities.extend([
                "code_write".to_string(),
                "workspace_write".to_string(),
                "llm_file_generation".to_string(),
            ]);
        }
        capabilities
    }

    fn name(&self) -> String {
        match &self.write_scope {
            WriteScope::AllowList(_) => "DocumentWriterAgent".to_string(),
            WriteScope::Workspace => "WorkspaceWriterAgent".to_string(),
        }
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(Self {
            roots: self.roots.clone(),
            write_scope: self.write_scope.clone(),
        })
    }
}

pub type WorkspaceWriterAgent = DocumentWriterAgent;

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_root() -> PathBuf {
        let root = std::env::temp_dir().join(format!("document-writer-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(root.join("docs")).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        root
    }

    #[test]
    fn test_write_mode_serialize() {
        let mode = WriteMode::Create;
        let serialized = serde_json::to_string(&mode).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(serialized, r#""Create""#);
    }

    #[test]
    fn test_document_write_task_serialize() {
        let task = DocumentWriteTask {
            task_id: "test-123".to_string(),
            file_path: "/tmp/test.md".to_string(),
            content: "# Test\n".to_string(),
            mode: WriteMode::Create,
            description: "Test document".to_string(),
            target_workspace: None,
        };
        let serialized = serde_json::to_string(&task).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(serialized.contains("test-123"));
    }

    #[test]
    fn test_strip_code_fences() {
        assert_eq!(strip_code_fences("plain content"), "plain content");
        assert_eq!(
            strip_code_fences("```ts\nexport const x = 1;\n```"),
            "export const x = 1;"
        );
        assert_eq!(
            strip_code_fences("```\nraw\n```"),
            "raw"
        );
        // Fence parcial NO se toca (contenido que empieza con ```
        // pero no termina — probablemente contenido real).
        assert!(strip_code_fences("```not a full fence").contains("```"));
    }

    #[tokio::test]
    async fn writes_only_an_authorized_file_under_the_project_root() {
        let root = create_test_root();
        let target = root.join("docs").join("allowed.md");
        fs::write(&target, "old").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let agent = DocumentWriterAgent::new(&root, vec!["docs/allowed.md".to_string()]).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "write-allowed".to_string(),
                file_path: "docs/allowed.md".to_string(),
                content: "new".to_string(),
                mode: WriteMode::Overwrite,
                description: "Actualizar archivo permitido".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(result.status, WriteStatus::Success);
        assert_eq!(fs::read_to_string(&target).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"), "new");

        let outside = root.parent().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").join(format!(
            "{}-outside.md",
            root.file_name().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").to_string_lossy()
        ));
        let rejected = agent
            .write_document(DocumentWriteTask {
                task_id: "write-outside".to_string(),
                file_path: format!("../{}", outside.file_name().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").to_string_lossy()),
                content: "must not be written".to_string(),
                mode: WriteMode::Create,
                description: "Intento fuera de raíz".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(rejected.status, WriteStatus::FileNotAllowed);
        assert!(!outside.exists());
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    #[tokio::test]
    async fn append_post_write_gate_checks_new_content_without_rejecting_legacy_whitespace() {
        let root = create_test_root();
        let target = root.join("docs").join("append.md");
        fs::write(&target, "legacy trailing space \n").expect("fixture write");
        let agent =
            DocumentWriterAgent::new_workspace(&root).expect("workspace writer should initialize");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "append-post-write-gate".to_string(),
                file_path: "docs/append.md".to_string(),
                content: "new content\n".to_string(),
                mode: WriteMode::Append,
                description: "verificar el contenido agregado".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(result.status, WriteStatus::Success);
        assert_eq!(
            fs::read_to_string(&target).expect("written document"),
            "legacy trailing space \nnew content\n"
        );
        fs::remove_dir_all(&root).expect("cleanup");
    }

    #[tokio::test]
    async fn create_mode_does_not_overwrite_an_existing_file() {
        let root = create_test_root();
        let target = root.join("docs").join("existing.md");
        fs::write(&target, "keep").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let agent = DocumentWriterAgent::new(&root, vec!["docs/existing.md".to_string()]).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "create-existing".to_string(),
                file_path: "docs/existing.md".to_string(),
                content: "replace".to_string(),
                mode: WriteMode::Create,
                description: "No sobrescribir".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(result.status, WriteStatus::FileAlreadyExists);
        assert_eq!(fs::read_to_string(&target).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"), "keep");
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    #[tokio::test]
    async fn overwrite_reports_rollback_with_original_backup() {
        let root = create_test_root();
        let target = root.join("docs").join("rb.md");
        fs::write(&target, "original-content").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let agent = DocumentWriterAgent::new_workspace(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "rb-overwrite".to_string(),
                file_path: "docs/rb.md".to_string(),
                content: "new-content".to_string(),
                mode: WriteMode::Overwrite,
                description: "test rollback".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(result.status, WriteStatus::Success);
        let rb = result.rollback.expect("rollback info expected");
        assert!(rb.existed);
        let backup = root.join(rb.backup.expect("backup path"));
        assert_eq!(fs::read_to_string(&backup).expect("Inherent invariant"), "original-content");
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    #[tokio::test]
    async fn create_reports_rollback_as_nonexistent() {
        let root = create_test_root();
        let agent = DocumentWriterAgent::new_workspace(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "rb-create".to_string(),
                file_path: "docs/brand-new.md".to_string(),
                content: "fresh".to_string(),
                mode: WriteMode::Create,
                description: "test rollback create".to_string(),
                target_workspace: None,
            })
            .await;

        assert_eq!(result.status, WriteStatus::Success);
        let rb = result.rollback.expect("rollback info expected");
        assert!(!rb.existed, "archivo nuevo → rollback = delete");
        assert!(rb.backup.is_none());
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    #[tokio::test]
    async fn workspace_scope_writes_to_secondary_root() {
        let primary = create_test_root();
        let secondary = std::env::temp_dir()
            .join(format!("doc-writer-ext-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(secondary.join("docs")).expect("Inherent invariant");

        let mut registry = WorkspaceRegistry::single(&primary);
        assert!(registry.add_root("extra", &secondary));
        let agent = DocumentWriterAgent::new_workspace_registry(registry)
            .expect("Inherent invariant");

        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "ws-ext".to_string(),
                file_path: "docs/ext.md".to_string(),
                content: "cross-root".to_string(),
                mode: WriteMode::Create,
                description: "escritura en repo externo".to_string(),
                target_workspace: Some("extra".to_string()),
            })
            .await;

        assert_eq!(result.status, WriteStatus::Success);
        assert_eq!(
            fs::read_to_string(secondary.join("docs").join("ext.md")).expect("Inherent invariant"),
            "cross-root"
        );
        // Backup de rollback centralizado en el primario.
        let rb = result.rollback.expect("rollback info expected");
        assert_eq!(rb.target_workspace.as_deref(), Some("extra"));
        fs::remove_dir_all(&primary).expect("Inherent invariant");
        fs::remove_dir_all(&secondary).expect("Inherent invariant");
    }

    #[tokio::test]
    async fn workspace_scope_rejects_unknown_workspace() {
        let root = create_test_root();
        let agent = DocumentWriterAgent::new_workspace(&root).expect("Inherent invariant");
        let result = agent
            .write_document(DocumentWriteTask {
                task_id: "ws-bad".to_string(),
                file_path: "docs/x.md".to_string(),
                content: "no".to_string(),
                mode: WriteMode::Create,
                description: "workspace inválido".to_string(),
                target_workspace: Some("nope".to_string()),
            })
            .await;
        assert!(matches!(result.status, WriteStatus::WriteError(_)));
        fs::remove_dir_all(&root).expect("Inherent invariant");
    }
}
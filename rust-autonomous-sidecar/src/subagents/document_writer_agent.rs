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

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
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
}

/// Estado de escritura
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum WriteStatus {
    Success,
    FileNotAllowed,
    FileAlreadyExists,
    WriteError(String),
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
    project_root: PathBuf,
    write_scope: WriteScope,
}

impl DocumentWriterAgent {
    /// Crear nuevo DocumentWriterAgent
    ///
    /// # Arguments
    /// * `project_root` - Raíz del proyecto
    /// * `allowed_files` - Lista de archivos autorizados para escritura
    pub fn new(project_root: impl AsRef<Path>, allowed_files: Vec<String>) -> Result<Self, String> {
        let project_root = project_root
            .as_ref()
            .canonicalize()
            .map_err(|error| format!("No se pudo resolver la raíz del proyecto: {error}"))?;
        let mut agent = Self {
            project_root,
            write_scope: WriteScope::AllowList(HashSet::new()),
        };

        for file_path in allowed_files {
            let resolved = agent
                .resolve_path(&file_path)
                .map_err(|error| format!("Ruta autorizada inválida {file_path}: {error}"))?;
            if let WriteScope::AllowList(allowed_files) = &mut agent.write_scope {
                allowed_files.insert(resolved);
            }
        }

        Ok(agent)
    }

    /// Crear un escritor limitado al repositorio, con exclusión de archivos sensibles.
    pub fn new_workspace(project_root: impl AsRef<Path>) -> Result<Self, String> {
        let project_root = project_root
            .as_ref()
            .canonicalize()
            .map_err(|error| format!("No se pudo resolver la raíz del proyecto: {error}"))?;

        Ok(Self {
            project_root,
            write_scope: WriteScope::Workspace,
        })
    }

    fn resolve_path(&self, file_path: &str) -> io::Result<PathBuf> {
        let requested_path = Path::new(file_path);
        let candidate = if requested_path.is_absolute() {
            requested_path.to_path_buf()
        } else {
            self.project_root.join(requested_path)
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

        if !resolved.starts_with(&self.project_root) || resolved == self.project_root {
            return Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                "La ruta queda fuera de la raíz autorizada",
            ));
        }

        Ok(resolved)
    }

    fn is_allowed(&self, path: &Path) -> bool {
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

                let relative_path = match path.strip_prefix(&self.project_root) {
                    Ok(path) => path,
                    Err(_) => return false,
                };
                if relative_path.components().any(|component| {
                    let component = component.as_os_str().to_string_lossy();
                    let component = component.to_ascii_lowercase();
                    PROTECTED_COMPONENTS.contains(&component.as_str())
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

        info!(
            task_id = %task.task_id,
            file_path = %task.file_path,
            mode = ?task.mode,
            description = %task.description,
            "Iniciando escritura documental"
        );

        let target_path = match self.resolve_path(&task.file_path) {
            Ok(path) if self.is_allowed(&path) => path,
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
                };
            }
        };

        if let Some(parent) = target_path.parent() {
            if let Err(error) = fs::create_dir_all(parent) {
                return Self::write_error(task, error);
            }
        }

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
        }
    }

    pub fn allow_file(&mut self, file_path: String) -> Result<(), String> {
        let resolved = self
            .resolve_path(&file_path)
            .map_err(|error| format!("Ruta autorizada inválida {file_path}: {error}"))?;
        let workspace_allows_path = self.is_allowed(&resolved);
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

#[async_trait]
impl Subagent for DocumentWriterAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start_time = std::time::Instant::now();

        // Deserializar tarea como DocumentWriteTask desde parameters
        let parameters = serde_json::Value::Object(task.parameters.clone().into_iter().collect());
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
            capabilities.extend(["code_write".to_string(), "workspace_write".to_string()]);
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
            project_root: self.project_root.clone(),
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
        };
        let serialized = serde_json::to_string(&task).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(serialized.contains("test-123"));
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
            })
            .await;

        assert_eq!(rejected.status, WriteStatus::FileNotAllowed);
        assert!(!outside.exists());
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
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
            })
            .await;

        assert_eq!(result.status, WriteStatus::FileAlreadyExists);
        assert_eq!(fs::read_to_string(&target).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"), "keep");
        fs::remove_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }
}
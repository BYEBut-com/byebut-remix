//! File System Module (INTERNAL - Dashboard only)
//! Provides real file system operations with safety sandboxing.

use crate::api::agent::AgentAuth;
use actix_web::{post, web, HttpResponse, Responder};
use notify::{Config as NotifyConfig, Event, EventKind, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::fs as async_fs;
use tokio::sync::mpsc;
use tracing::{error, info};
use walkdir::WalkDir;

#[derive(Debug, Serialize, Deserialize)]
pub struct ReadRequest {
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReadResult {
    pub path: String,
    pub content: String,
    pub size: u64,
    pub is_file: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WriteRequest {
    pub path: String,
    pub content: String,
    #[serde(default)]
    pub overwrite: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WriteResult {
    pub path: String,
    pub bytes_written: u64,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DeleteRequest {
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DeleteResult {
    pub path: String,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListRequest {
    pub path: String,
    #[serde(default)]
    pub recursive: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListResult {
    pub path: String,
    pub entries: Vec<FileEntry>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_file: bool,
    pub size: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WatchRequest {
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WatchResult {
    pub path: String,
    pub watching: bool,
    pub watch_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEvent {
    pub path: String,
    pub event_type: String, // "create", "modify", "delete", "rename"
    pub timestamp: i64,
}

/// Watch state for active file watchers
#[derive(Clone)]
#[allow(dead_code)]
struct WatchState {
    path: PathBuf,
    event_sender: mpsc::UnboundedSender<FileEvent>,
}

/// Safe file system operations with path validation
pub struct FileSystem {
    allowed_base_path: PathBuf,
    watch_states: Arc<tokio::sync::RwLock<Vec<WatchState>>>,
}

impl FileSystem {
    pub fn new(base_path: Option<String>) -> Self {
        let base = base_path
            .map(PathBuf::from)
            .unwrap_or_else(|| std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")));

        Self {
            allowed_base_path: base,
            watch_states: Arc::new(tokio::sync::RwLock::new(Vec::new())),
        }
    }

    /// Validate path is within allowed base directory with enhanced security
    fn validate_path(&self, path: &str) -> Result<PathBuf, String> {
        let requested_path = PathBuf::from(path);

        // Sanitize path - remove null bytes and control characters
        let sanitized = path.chars().filter(|c| !c.is_control()).collect::<String>();

        if sanitized != path {
            return Err("Path contains invalid characters".to_string());
        }

        // Check for obvious path traversal attempts
        if sanitized.contains("..") || sanitized.contains("~") {
            return Err("Path traversal detected: .. or ~ not allowed".to_string());
        }

        // Resolve to absolute path
        let absolute_path = if requested_path.is_absolute() {
            requested_path
        } else {
            self.allowed_base_path.join(&requested_path)
        };

        // Check if path is within allowed base
        let canonical_requested =
            fs::canonicalize(&absolute_path).map_err(|e| format!("Invalid path: {}", e))?;

        let canonical_base = fs::canonicalize(&self.allowed_base_path)
            .map_err(|e| format!("Invalid base path: {}", e))?;

        if !canonical_requested.starts_with(&canonical_base) {
            return Err("Path traversal detected: path outside allowed directory".to_string());
        }

        // Additional check: ensure we're not accessing symlinks outside base
        if let Ok(metadata) = fs::symlink_metadata(&canonical_requested) {
            if metadata.file_type().is_symlink() {
                if let Ok(link_target) = fs::read_link(&canonical_requested) {
                    let canonical_link =
                        fs::canonicalize(&link_target).unwrap_or_else(|_| link_target.clone());
                    if !canonical_link.starts_with(&canonical_base) {
                        return Err(
                            "Symlink traversal detected: target outside allowed directory"
                                .to_string(),
                        );
                    }
                }
            }
        }

        Ok(canonical_requested)
    }

    /// Read file content
    pub async fn read(&self, path: &str) -> Result<ReadResult, String> {
        info!("Reading file: {}", path);

        let validated_path = self.validate_path(path)?;

        let metadata = async_fs::metadata(&validated_path)
            .await
            .map_err(|e| format!("Failed to get metadata: {}", e))?;

        let content = async_fs::read_to_string(&validated_path)
            .await
            .map_err(|e| format!("Failed to read file: {}", e))?;

        Ok(ReadResult {
            path: validated_path.to_string_lossy().to_string(),
            content,
            size: metadata.len(),
            is_file: metadata.is_file(),
        })
    }

    /// Write file content
    pub async fn write(
        &self,
        path: &str,
        content: &str,
        overwrite: bool,
    ) -> Result<WriteResult, String> {
        info!("Writing file: {} (overwrite: {})", path, overwrite);

        let validated_path = self.validate_path(path)?;

        // Check if file exists and overwrite is false
        if validated_path.exists() && !overwrite {
            return Err("File already exists and overwrite is false".to_string());
        }

        // Create parent directories if they don't exist
        if let Some(parent) = validated_path.parent() {
            async_fs::create_dir_all(parent)
                .await
                .map_err(|e| format!("Failed to create directories: {}", e))?;
        }

        async_fs::write(&validated_path, content)
            .await
            .map_err(|e| format!("Failed to write file: {}", e))?;

        let bytes_written = content.len() as u64;

        Ok(WriteResult {
            path: validated_path.to_string_lossy().to_string(),
            bytes_written,
            success: true,
        })
    }

    /// Delete file or directory
    pub async fn delete(&self, path: &str) -> Result<DeleteResult, String> {
        info!("Deleting: {}", path);

        let validated_path = self.validate_path(path)?;

        if !validated_path.exists() {
            return Err("Path does not exist".to_string());
        }

        if validated_path.is_dir() {
            async_fs::remove_dir_all(&validated_path)
                .await
                .map_err(|e| format!("Failed to delete directory: {}", e))?;
        } else {
            async_fs::remove_file(&validated_path)
                .await
                .map_err(|e| format!("Failed to delete file: {}", e))?;
        }

        Ok(DeleteResult {
            path: validated_path.to_string_lossy().to_string(),
            success: true,
        })
    }

    /// List directory contents
    pub async fn list(&self, path: &str, recursive: bool) -> Result<ListResult, String> {
        info!("Listing directory: {} (recursive: {})", path, recursive);

        let validated_path = self.validate_path(path)?;

        if !validated_path.exists() {
            return Err("Path does not exist".to_string());
        }

        let mut entries = Vec::new();

        if recursive {
            for entry in WalkDir::new(&validated_path)
                .min_depth(1)
                .into_iter()
                .filter_map(|e| e.ok())
            {
                let metadata = entry.metadata().ok();
                entries.push(FileEntry {
                    name: entry.file_name().to_string_lossy().to_string(),
                    path: entry.path().to_string_lossy().to_string(),
                    is_file: metadata.as_ref().map(|m| m.is_file()).unwrap_or(false),
                    size: metadata.as_ref().map(|m| m.len()).unwrap_or(0),
                });
            }
        } else {
            let mut dir = async_fs::read_dir(&validated_path)
                .await
                .map_err(|e| format!("Failed to read directory: {}", e))?;

            while let Some(entry) = dir
                .next_entry()
                .await
                .map_err(|e| format!("Failed to read entry: {}", e))?
            {
                let path = entry.path();
                let metadata = entry
                    .metadata()
                    .await
                    .map_err(|e| format!("Failed to get metadata: {}", e))?;

                entries.push(FileEntry {
                    name: entry.file_name().to_string_lossy().to_string(),
                    path: path.to_string_lossy().to_string(),
                    is_file: metadata.is_file(),
                    size: metadata.len(),
                });
            }
        }

        Ok(ListResult {
            path: validated_path.to_string_lossy().to_string(),
            entries,
        })
    }

    /// Start watching a directory with real file watching using notify crate
    pub async fn watch(&self, path: &str) -> Result<WatchResult, String> {
        info!("Watching directory: {}", path);

        let validated_path = self.validate_path(path)?;

        if !validated_path.exists() {
            return Err("Path does not exist".to_string());
        }

        // Create channel for file events
        let (event_sender, _event_receiver) = mpsc::unbounded_channel::<FileEvent>();

        // Setup notify watcher - simplified implementation for stability
        let path_clone = validated_path.clone();
        let sender_clone = event_sender.clone();

        tokio::task::spawn_blocking(move || {
            let event_fn = move |res: Result<Event, notify::Error>| {
                if let Ok(event) = res {
                    for path in event.paths {
                        let event_type = match event.kind {
                            EventKind::Create(_) => "create",
                            EventKind::Modify(_) => "modify",
                            EventKind::Remove(_) => "delete",
                            EventKind::Any => "any",
                            _ => "other",
                        };

                        let file_event = FileEvent {
                            path: path.to_string_lossy().to_string(),
                            event_type: event_type.to_string(),
                            timestamp: chrono::Utc::now().timestamp(),
                        };

                        let _ = sender_clone.send(file_event);
                    }
                }
            };

            // Use the recommended watcher for the platform
            let watcher_result: Result<notify::RecommendedWatcher, notify::Error> = Watcher::new(
                event_fn,
                NotifyConfig::default().with_poll_interval(Duration::from_secs(2)),
            );

            if let Ok(mut watcher) = watcher_result {
                let _ = watcher.watch(&path_clone, RecursiveMode::Recursive);
                // Keep watcher alive
                loop {
                    std::thread::sleep(Duration::from_secs(1));
                }
            }
        });

        // Store watch state
        let watch_state = WatchState {
            path: validated_path.clone(),
            event_sender,
        };

        let mut watch_states = self.watch_states.write().await;
        watch_states.push(watch_state);

        let watch_id = format!("watch_{}", watch_states.len());

        info!(
            "Started watching: {} with ID: {}",
            validated_path.display(),
            watch_id
        );

        Ok(WatchResult {
            path: validated_path.to_string_lossy().to_string(),
            watching: true,
            watch_id: Some(watch_id),
        })
    }
}

impl Default for FileSystem {
    fn default() -> Self {
        Self::new(None)
    }
}

#[post("/read")]
async fn read(_auth: AgentAuth, req: web::Json<ReadRequest>) -> impl Responder {
    let fs = FileSystem::default();

    match fs.read(&req.path).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Read failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "path": req.path
            }))
        }
    }
}

#[post("/write")]
async fn write(_auth: AgentAuth, req: web::Json<WriteRequest>) -> impl Responder {
    let fs = FileSystem::default();
    let overwrite = req.overwrite.unwrap_or(false);

    match fs.write(&req.path, &req.content, overwrite).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Write failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "path": req.path
            }))
        }
    }
}

#[post("/delete")]
async fn delete(_auth: AgentAuth, req: web::Json<DeleteRequest>) -> impl Responder {
    let fs = FileSystem::default();

    match fs.delete(&req.path).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Delete failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "path": req.path
            }))
        }
    }
}

#[post("/list")]
async fn list(_auth: AgentAuth, req: web::Json<ListRequest>) -> impl Responder {
    let fs = FileSystem::default();
    let recursive = req.recursive.unwrap_or(false);

    match fs.list(&req.path, recursive).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("List failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "path": req.path
            }))
        }
    }
}

#[post("/watch")]
async fn watch(_auth: AgentAuth, req: web::Json<WatchRequest>) -> impl Responder {
    let fs = FileSystem::default();

    match fs.watch(&req.path).await {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Watch failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "path": req.path
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(read)
        .service(write)
        .service(delete)
        .service(list)
        .service(watch);
}

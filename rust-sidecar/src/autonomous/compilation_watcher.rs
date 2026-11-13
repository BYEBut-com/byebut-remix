//! CompilationWatcher - File system watcher for Rust source files
//!
//! Monitors changes in `rust-sidecar/src/**/*.rs` using notify crate
//! Triggers automatic `cargo check --lib` when changes are detected
//! Implements debouncing to avoid multiple rapid triggers
//!
//! Loop 1 of 12 for autonomous self-sufficiency

use chrono::{DateTime, Utc};
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Mutex;
use tracing::{error, info, warn};

/// Compilation event type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CompilationEventType {
    FileChanged(PathBuf),
    FileCreated(PathBuf),
    FileDeleted(PathBuf),
    DirectoryChanged(PathBuf),
}

/// Compilation event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompilationEvent {
    pub event_type: CompilationEventType,
    pub timestamp: DateTime<Utc>,
    pub file_path: PathBuf,
}

/// Watcher statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatcherStats {
    pub total_events: usize,
    pub files_changed: usize,
    pub last_event: Option<DateTime<Utc>>,
    pub compilation_triggers: usize,
}

/// Callback for when a file change is detected
pub type OnChangeCallback = Arc<dyn Fn(CompilationEvent) + Send + Sync>;

/// CompilationWatcher - Monitors Rust source files for changes
pub struct CompilationWatcher {
    watch_path: PathBuf,
    on_change: OnChangeCallback,
    debounce_ms: u64,
    stats: Arc<Mutex<WatcherStats>>,
    watcher: Option<RecommendedWatcher>,
    is_running: Arc<Mutex<bool>>,
}

impl CompilationWatcher {
    /// Create a new compilation watcher
    pub fn new<P: AsRef<Path>>(
        watch_path: P,
        on_change: OnChangeCallback,
        debounce_ms: u64,
    ) -> Result<Self, notify::Error> {
        let watch_path = watch_path.as_ref().to_path_buf();
        let stats = Arc::new(Mutex::new(WatcherStats {
            total_events: 0,
            files_changed: 0,
            last_event: None,
            compilation_triggers: 0,
        }));

        let is_running = Arc::new(Mutex::new(false));

        Ok(Self {
            watch_path,
            on_change,
            debounce_ms,
            stats,
            watcher: None,
            is_running,
        })
    }

    /// Start watching for file changes
    pub async fn start(&mut self) -> Result<(), String> {
        let mut is_running = self.is_running.lock().await;
        if *is_running {
            return Err("Watcher is already running".to_string());
        }
        *is_running = true;
        drop(is_running);

        info!(
            "[CompilationWatcher] Starting to watch: {}",
            self.watch_path.display()
        );

        let watch_path = self.watch_path.clone();
        let on_change = self.on_change.clone();
        let stats = self.stats.clone();
        let debounce_ms = self.debounce_ms;

        // Create a channel for events
        let (tx, mut rx) = tokio::sync::mpsc::channel(100);

        // Create the watcher
        let mut watcher = RecommendedWatcher::new(
            move |res: Result<notify::Event, notify::Error>| {
                if let Ok(event) = res {
                    let _ = tx.blocking_send(event);
                }
            },
            notify::Config::default(),
        )
        .map_err(|e| format!("Failed to create watcher: {}", e))?;

        // Watch the directory recursively
        watcher
            .watch(&watch_path, RecursiveMode::Recursive)
            .map_err(|e| format!("Failed to watch path: {}", e))?;

        self.watcher = Some(watcher);

        // Spawn task to process events
        let is_running_clone = self.is_running.clone();
        tokio::spawn(async move {
            let mut last_change_time: Option<DateTime<Utc>> = None;
            let mut pending_files: Vec<PathBuf> = Vec::new();

            while let Some(event) = rx.recv().await {
                // Check if we should continue running
                {
                    let running = is_running_clone.lock().await;
                    if !*running {
                        break;
                    }
                }

                // Process the event
                let timestamp = Utc::now();
                let mut relevant_file = None;

                for path in event.paths {
                    // Only process .rs files
                    if path.extension().map_or(false, |ext| ext == "rs") {
                        relevant_file = Some(path.clone());

                        // Update stats
                        let mut stats = stats.lock().await;
                        stats.total_events += 1;
                        stats.files_changed += 1;
                        stats.last_event = Some(timestamp);
                        drop(stats);

                        break;
                    }
                }

                if let Some(file_path) = relevant_file {
                    // Debounce logic
                    let should_trigger = if let Some(last_time) = last_change_time {
                        let elapsed = timestamp.signed_duration_since(last_time);
                        elapsed.num_milliseconds() >= debounce_ms as i64
                    } else {
                        true
                    };

                    pending_files.push(file_path.clone());

                    if should_trigger {
                        last_change_time = Some(timestamp);

                        // Trigger compilation check
                        let event = CompilationEvent {
                            event_type: CompilationEventType::FileChanged(file_path.clone()),
                            timestamp,
                            file_path: file_path.clone(),
                        };

                        // Update compilation trigger count
                        let mut stats = stats.lock().await;
                        stats.compilation_triggers += 1;
                        drop(stats);

                        // Call the callback
                        on_change(event);

                        // Clear pending files
                        pending_files.clear();
                    }
                }
            }
        });

        info!("[CompilationWatcher] Watcher started successfully");
        Ok(())
    }

    /// Stop watching for file changes
    pub async fn stop(&mut self) {
        let mut is_running = self.is_running.lock().await;
        *is_running = false;
        drop(is_running);

        if let Some(watcher) = self.watcher.take() {
            info!("[CompilationWatcher] Stopping watcher");
            // The watcher will be dropped when the task exits
        }
    }

    /// Get watcher statistics
    pub async fn get_stats(&self) -> WatcherStats {
        let stats = self.stats.lock().await;
        stats.clone()
    }

    /// Check if the watcher is running
    pub async fn is_running(&self) -> bool {
        let is_running = self.is_running.lock().await;
        *is_running
    }
}

impl Drop for CompilationWatcher {
    fn drop(&mut self) {
        // The watcher will be stopped when dropped
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};

    #[tokio::test]
    async fn test_compilation_watcher_creation() {
        let callback_triggered = Arc::new(AtomicBool::new(false));
        let callback = Arc::new(move |_event| {
            callback_triggered.store(true, Ordering::SeqCst);
        });

        let watcher = CompilationWatcher::new(
            std::env::current_dir().unwrap().join("src"),
            callback,
            1000,
        );

        assert!(watcher.is_ok());
    }

    #[tokio::test]
    async fn test_watcher_stats() {
        let callback = Arc::new(|_event| {});
        let watcher = CompilationWatcher::new(
            std::env::current_dir().unwrap().join("src"),
            callback,
            1000,
        )
        .unwrap();

        let stats = watcher.get_stats().await;
        assert_eq!(stats.total_events, 0);
        assert_eq!(stats.compilation_triggers, 0);
    }
}

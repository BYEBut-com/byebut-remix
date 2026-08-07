//! File Watcher - Monitors codebase changes and updates agent learning memory
//!
//! This module provides real-time monitoring of file changes to enable
//! the agent to learn from development activities.

use notify::{RecommendedWatcher, RecursiveMode, Watcher, Event, EventKind};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::{mpsc, Mutex};
use std::fs;

use super::agent_runtime::AutonomousAgent;

#[derive(Debug, Clone)]
pub struct FileChangeEvent {
    pub path: PathBuf,
    pub event_type: String,
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

pub struct CodebaseWatcher {
    agent: Arc<Mutex<AutonomousAgent>>,
    watched_paths: Vec<PathBuf>,
}

impl CodebaseWatcher {
    pub fn new(agent: Arc<Mutex<AutonomousAgent>>) -> Self {
        Self {
            agent,
            watched_paths: Vec::new(),
        }
    }

    pub fn watch_path(&mut self, path: PathBuf) {
        self.watched_paths.push(path);
    }

    pub async fn start(&self) -> notify::Result<()> {
        let (tx, mut rx) = mpsc::channel(100);
        let agent = self.agent.clone();

        // Create watcher for each path
        for path in &self.watched_paths {
            if !path.exists() {
                tracing::warn!("Watch path does not exist: {:?}", path);
                continue;
            }

            let tx_clone = tx.clone();
            let mut watcher: RecommendedWatcher = Watcher::new(
                move |res: Result<Event, _>| {
                    if let Ok(event) = res {
                        if let Some(path) = event.paths.first() {
                            let event_type = match event.kind {
                                EventKind::Create(_) => "created".to_string(),
                                EventKind::Modify(_) => "modified".to_string(),
                                EventKind::Remove(_) => "removed".to_string(),
                                _ => "other".to_string(),
                            };

                            let change = FileChangeEvent {
                                path: path.clone(),
                                event_type,
                                timestamp: chrono::Utc::now(),
                            };

                            if let Err(e) = tx_clone.blocking_send(change) {
                                tracing::error!("Failed to send file change event: {}", e);
                            }
                        }
                    }
                },
                notify::Config::default(),
            )?;

            watcher.watch(path, RecursiveMode::Recursive)?;
            tracing::info!("Watching path: {:?}", path);
        }

        // Process events in background
        tokio::spawn(async move {
            while let Some(change) = rx.recv().await {
                let mut agent = agent.lock().await;
                Self::process_change_static(&mut agent, change).await;
            }
        });

        Ok(())
    }

    async fn process_change_static(agent: &mut AutonomousAgent, change: FileChangeEvent) {
        // Only process relevant file types
        if !is_relevant_file(&change.path) {
            return;
        }

        let observation = format!(
            "File {} at {:?}",
            change.event_type,
            change.path.file_name()
        );

        let decision = format!(
            "Update learning memory for {} change",
            change.event_type
        );

        let lesson = format!(
            "Track changes in {:?} to understand development patterns",
            change.path.extension()
        );

        agent.add_memory(&observation, &decision, &lesson);

        // Log the change to a suggestions file
        Self::log_suggestion_static(&change).await;

        tracing::info!("Processed file change: {}", observation);
    }

    async fn log_suggestion_static(change: &FileChangeEvent) {
        let suggestions_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("agent_suggestions.md");

        let timestamp = change.timestamp.format("%Y-%m-%d %H:%M:%S UTC");
        let entry = format!(
            "\n## [{}] File Change Detected\n- **Path**: {:?}\n- **Type**: {}\n- **Action**: Agent has logged this change for learning\n",
            timestamp,
            change.path,
            change.event_type
        );

        if let Some(parent) = suggestions_path.parent() {
            let _ = fs::create_dir_all(parent);
        }

        if let Ok(mut content) = fs::read_to_string(&suggestions_path) {
            content.push_str(&entry);
            let _ = fs::write(&suggestions_path, content);
        } else {
            let header = "# Agent Suggestions & Activity Log\n\nThis file contains real-time observations and suggestions from the Rust agent.\n";
            let initial_content = format!("{}{}", header, entry);
            let _ = fs::write(&suggestions_path, initial_content);
        }
    }
}

fn is_relevant_file(path: &Path) -> bool {
    if let Some(ext) = path.extension() {
        let ext_str = ext.to_string_lossy().to_lowercase();
        matches!(ext_str.as_str(), "rs" | "tsx" | "ts" | "json" | "md")
    } else {
        false
    }
}

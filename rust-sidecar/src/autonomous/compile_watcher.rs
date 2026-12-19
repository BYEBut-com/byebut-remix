//! Compile Watcher - Monitors compilation errors and suggests fixes
//!
//! This module runs cargo check periodically and reports compilation
//! errors to the agent learning system.

use std::sync::Arc;
use std::time::Duration;
use tokio::sync::Mutex;
use tokio::time::interval;

use super::agent_runtime::AutonomousAgent;

pub struct CompileWatcher {
    agent: Arc<Mutex<AutonomousAgent>>,
    check_interval: Duration,
}

impl CompileWatcher {
    pub fn new(agent: Arc<Mutex<AutonomousAgent>>, check_interval: Duration) -> Self {
        Self {
            agent,
            check_interval,
        }
    }

    pub async fn start(&self) {
        let mut interval = interval(self.check_interval);
        let agent = self.agent.clone();

        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = interval.tick() => {}
                    _ = crate::background::shutdown_notified() => break,
                }
                if crate::background::shutdown_requested() {
                    break;
                }
                if let Some(errors) = Self::check_compilation() {
                    let mut agent = agent.lock().await;
                    Self::process_errors_static(&mut agent, errors).await;
                }
            }
        });
    }

    fn check_compilation() -> Option<Vec<String>> {
        let output = crate::hidden_command::hidden_command("cargo")
            .args(["check", "--message-format=short"])
            .current_dir(env!("CARGO_MANIFEST_DIR"))
            .output();

        match output {
            Ok(result) => {
                if !result.status.success() {
                    let stderr = String::from_utf8_lossy(&result.stderr);
                    let errors: Vec<String> = stderr
                        .lines()
                        .filter(|line| line.contains("error") || line.contains("warning"))
                        .map(|line| line.to_string())
                        .collect();

                    if !errors.is_empty() {
                        Some(errors)
                    } else {
                        None
                    }
                } else {
                    None
                }
            }
            Err(e) => {
                tracing::error!("Failed to run cargo check: {}", e);
                None
            }
        }
    }

    async fn process_errors_static(agent: &mut AutonomousAgent, errors: Vec<String>) {
        let error_count = errors.len();

        let observation = format!("Detected {} compilation error(s) in codebase", error_count);

        let decision = "Log compilation errors for analysis and potential fixes".to_string();

        let lesson = "Track compilation patterns to prevent future errors".to_string();

        agent.add_memory(&observation, &decision, &lesson);

        // Write errors to suggestions file
        let suggestions_path =
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("agent_suggestions.md");

        let timestamp = chrono::Utc::now()
            .format("%Y-%m-%d %H:%M:%S UTC")
            .to_string();
        let entry = format!(
            "\n## [{}] Compilation Errors Detected\n- **Count**: {}\n- **Errors**:\n{}\n- **Action**: Agent has logged these errors for analysis\n",
            timestamp,
            error_count,
            errors.iter()
                .map(|e| format!("  - {}", e))
                .collect::<Vec<_>>()
                .join("\n")
        );

        if let Ok(mut content) = std::fs::read_to_string(&suggestions_path) {
            content.push_str(&entry);
            let _ = std::fs::write(&suggestions_path, content);
        } else {
            let header = "# Agent Suggestions & Activity Log\n\nThis file contains real-time observations and suggestions from the Rust agent.\n";
            let initial_content = format!("{}{}", header, entry);
            let _ = std::fs::write(&suggestions_path, initial_content);
        }

        tracing::warn!("Compilation errors detected: {}", error_count);
    }
}

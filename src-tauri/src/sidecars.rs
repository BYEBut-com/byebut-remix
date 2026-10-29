/**
 * Sidecars Module
 *
 * Manages the lifecycle of Rust sidecars (autonomous, core, media, etc.)
 * Sidecars run as separate processes and communicate via HTTP/localhost.
 */

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::{Child, Command};
use std::sync::Arc;
use tokio::sync::Mutex as TokioMutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SidecarInfo {
    pub name: String,
    pub port: u16,
    pub status: SidecarStatus,
    pub pid: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SidecarStatus {
    Stopped,
    Starting,
    Running,
    Error(String),
}

pub struct SidecarManager {
    sidecars: Arc<TokioMutex<HashMap<String, SidecarInfo>>>,
    processes: Arc<TokioMutex<HashMap<String, Child>>>,
}

impl SidecarManager {
    pub fn new() -> Self {
        let mut sidecars = HashMap::new();

        // Register known sidecars
        sidecars.insert(
            "autonomous".to_string(),
            SidecarInfo {
                name: "rust-autonomous-sidecar".to_string(),
                port: 8084,
                status: SidecarStatus::Stopped,
                pid: None,
            },
        );

        sidecars.insert(
            "core".to_string(),
            SidecarInfo {
                name: "rust-sidecar-core".to_string(),
                port: 8080,
                status: SidecarStatus::Stopped,
                pid: None,
            },
        );

        sidecars.insert(
            "media".to_string(),
            SidecarInfo {
                name: "rust-media-sidecar".to_string(),
                port: 8083,
                status: SidecarStatus::Stopped,
                pid: None,
            },
        );

        sidecars.insert(
            "prediction".to_string(),
            SidecarInfo {
                name: "rust-prediction-sidecar".to_string(),
                port: 8087,
                status: SidecarStatus::Stopped,
                pid: None,
            },
        );

        Self {
            sidecars: Arc::new(TokioMutex::new(sidecars)),
            processes: Arc::new(TokioMutex::new(HashMap::new())),
        }
    }

    pub async fn start_sidecar(&self, sidecar_id: &str) -> Result<(), String> {
        let sidecars = self.sidecars.lock().await;

        let sidecar = sidecars
            .get(sidecar_id)
            .ok_or_else(|| format!("Sidecar {} not found", sidecar_id))?
            .clone();

        if matches!(sidecar.status, SidecarStatus::Running) {
            return Ok(()); // Already running
        }

        drop(sidecars);

        // Start the sidecar process
        let sidecar_path = format!("./{}", sidecar.name);
        let child = Command::new("cargo")
            .args(["run", "--manifest-path", &format!("{}/Cargo.toml", sidecar_path)])
            .current_dir(&sidecar_path)
            .spawn()
            .map_err(|e| format!("Failed to start sidecar: {}", e))?;

        let pid = child.id();

        // Update status
        let mut sidecars = self.sidecars.lock().await;
        if let Some(s) = sidecars.get_mut(sidecar_id) {
            s.status = SidecarStatus::Starting;
            s.pid = Some(pid);
        }

        // Store process handle
        let mut processes = self.processes.lock().await;
        processes.insert(sidecar_id.to_string(), child);

        // Simulate startup (in production, would check health endpoint)
        tokio::time::sleep(tokio::time::Duration::from_secs(2)).await;

        let mut sidecars = self.sidecars.lock().await;
        if let Some(s) = sidecars.get_mut(sidecar_id) {
            s.status = SidecarStatus::Running;
        }

        Ok(())
    }

    pub async fn stop_sidecar(&self, sidecar_id: &str) -> Result<(), String> {
        let mut processes = self.processes.lock().await;

        if let Some(mut child) = processes.remove(sidecar_id) {
            child
                .kill()
                .map_err(|e| format!("Failed to kill sidecar: {}", e))?;
        }

        let mut sidecars = self.sidecars.lock().await;
        if let Some(s) = sidecars.get_mut(sidecar_id) {
            s.status = SidecarStatus::Stopped;
            s.pid = None;
        }

        Ok(())
    }

    pub async fn start_all(&self) -> Result<(), String> {
        let sidecar_ids = ["autonomous", "core", "media", "prediction"];

        for id in sidecar_ids {
            if let Err(e) = self.start_sidecar(id).await {
                eprintln!("Failed to start {}: {}", id, e);
            }
        }

        Ok(())
    }

    pub async fn stop_all(&self) -> Result<(), String> {
        let sidecar_ids = ["autonomous", "core", "media", "prediction"];

        for id in sidecar_ids {
            if let Err(e) = self.stop_sidecar(id).await {
                eprintln!("Failed to stop {}: {}", id, e);
            }
        }

        Ok(())
    }

    pub async fn get_status(&self, sidecar_id: &str) -> Option<SidecarInfo> {
        let sidecars = self.sidecars.lock().await;
        sidecars.get(sidecar_id).cloned()
    }

    pub async fn get_all_status(&self) -> Vec<SidecarInfo> {
        let sidecars = self.sidecars.lock().await;
        sidecars.values().cloned().collect()
    }
}

impl Default for SidecarManager {
    fn default() -> Self {
        Self::new()
    }
}

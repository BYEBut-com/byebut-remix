/**
 * AssetDiscoveryAgent - Descubre activos no trackeados en el repo
 */

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetDiscoveryRequest {
    pub scan_dirs: Vec<String>,
    pub max_files: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DiscoveredAsset {
    pub asset_type: String,
    pub asset_key: String,
    pub name: String,
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssetDiscoveryResponse {
    pub discovered: Vec<DiscoveredAsset>,
    pub scanned_files: usize,
    pub scan_duration_ms: u64,
}

pub struct AssetDiscoveryAgent;

fn workspace_root() -> PathBuf {
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| manifest.to_path_buf())
}

impl Default for AssetDiscoveryAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl AssetDiscoveryAgent {
    pub fn new() -> Self {
        Self
    }

    pub fn discover(&self, req: AssetDiscoveryRequest) -> AssetDiscoveryResponse {
        let start = std::time::Instant::now();
        let mut discovered = Vec::new();
        let mut scanned_files = 0;

        let root = workspace_root();
        for dir in &req.scan_dirs {
            let raw = Path::new(dir);
            let path = if raw.is_absolute() {
                raw.to_path_buf()
            } else {
                root.join(raw)
            };
            if path.exists() {
                self.scan_directory(&path, &mut discovered, &mut scanned_files, req.max_files);
            }
        }

        let duration_ms = start.elapsed().as_millis() as u64;

        AssetDiscoveryResponse {
            discovered,
            scanned_files,
            scan_duration_ms: duration_ms,
        }
    }

    fn scan_directory(&self, dir: &Path, discovered: &mut Vec<DiscoveredAsset>, scanned_files: &mut usize, max_files: usize) {
        if *scanned_files >= max_files {
            return;
        }

        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                if *scanned_files >= max_files {
                    break;
                }

                let path = entry.path();
                if path.is_dir() {
                    self.scan_directory(&path, discovered, scanned_files, max_files);
                } else if path.is_file() {
                    *scanned_files += 1;
                    self.check_file(&path, discovered);
                }
            }
        }
    }

    fn check_file(&self, path: &Path, discovered: &mut Vec<DiscoveredAsset>) {
        let file_name = path.file_name().unwrap_or_default().to_string_lossy();
        let path_str = path.to_string_lossy().replace('\\', "/");

        // Detectar sidecars Rust
        if file_name == "Cargo.toml" && path_str.contains("rust-") {
            if let Some(sidecar_name) = self.extract_sidecar_name(&path_str) {
                discovered.push(DiscoveredAsset {
                    asset_type: "sidecar".to_string(),
                    asset_key: sidecar_name.clone(),
                    name: format!("Rust {}", sidecar_name),
                    path: path_str.clone(),
                });
            }
        }

        // Detectar rutas de dashboard
        if path_str.contains("landing-next/src/app/dashboard/") && file_name == "page.tsx" {
            if let Some(vertical) = self.extract_vertical(&path_str) {
                discovered.push(DiscoveredAsset {
                    asset_type: "vertical".to_string(),
                    asset_key: vertical.clone(),
                    name: format!("Vertical {}", vertical),
                    path: path_str.clone(),
                });
            }
        }

        // Detectar route files de Express
        if path_str.contains("server/routes/") && file_name.ends_with(".ts") {
            if let Some(route_name) = self.extract_route_name(&file_name) {
                discovered.push(DiscoveredAsset {
                    asset_type: "product".to_string(),
                    asset_key: route_name.clone(),
                    name: format!("Route {}", route_name),
                    path: path_str,
                });
            }
        }
    }

    fn extract_sidecar_name(&self, path: &str) -> Option<String> {
        for part in path.split('/') {
            if part.starts_with("rust-") && part.ends_with("-sidecar") {
                return Some(part.to_string());
            }
        }
        None
    }

    fn extract_vertical(&self, path: &str) -> Option<String> {
        let parts: Vec<&str> = path.split('/').collect();
        for (i, part) in parts.iter().enumerate() {
            if *part == "dashboard" && i + 1 < parts.len() {
                return Some(parts[i + 1].to_string());
            }
        }
        None
    }

    fn extract_route_name(&self, file_name: &str) -> Option<String> {
        file_name.strip_suffix(".ts").map(|s| s.to_string())
    }
}

#[async_trait]
impl Subagent for AssetDiscoveryAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let scan_dirs: Vec<String> = task
            .parameters
            .get("scan_dirs")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(str::to_string))
                    .collect()
            })
            .filter(|v: &Vec<String>| !v.is_empty())
            .unwrap_or_else(|| {
                vec![
                    "landing-next/src/app/dashboard".to_string(),
                    "server/routes".to_string(),
                    "rust-autonomous-sidecar/src/subagents".to_string(),
                ]
            });
        let max_files = task
            .parameters
            .get("max_files")
            .and_then(|v| v.as_u64())
            .unwrap_or(250)
            .clamp(1, 1000) as usize;

        let resp = self.discover(AssetDiscoveryRequest {
            scan_dirs: scan_dirs.clone(),
            max_files,
        });
        let mut by_type = std::collections::BTreeMap::<String, usize>::new();
        for a in &resp.discovered {
            *by_type.entry(a.asset_type.clone()).or_default() += 1;
        }
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            serde_json::json!({
                "agent": "AssetDiscoveryAgent",
                "scan_dirs": scan_dirs,
                "scanned_files": resp.scanned_files,
                "discovered_count": resp.discovered.len(),
                "by_type": by_type,
                "discovered": resp.discovered,
                "scan_duration_ms": resp.scan_duration_ms,
                "next_step": {"agent_name": "GapAnalyzerAgent", "reason": "evaluar cobertura de tests y docs sobre activos descubiertos"},
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "AssetDiscoveryAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "asset_discovery".to_string(),
            "inventory".to_string(),
            "repo_assets".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(AssetDiscoveryAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_asset_discovery() {
        let agent = AssetDiscoveryAgent::new();
        let req = AssetDiscoveryRequest {
            scan_dirs: vec!["rust-sidecar".to_string()],
            max_files: 100,
        };
        let response = agent.discover(req);
        assert!(response.scanned_files > 0);
    }
}

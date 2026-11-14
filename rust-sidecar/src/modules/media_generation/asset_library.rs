//! Asset Library Engine (IAL-VC)
//!
//! Sistema de gestión de assets con versioning y rollback.
//! - Versioning automático (SHA-256 based)
//! - Visual rollback dashboard
//! - Asset branching para A/B testing
//! - Asset lineage tracking

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::info;

// ============================================================================
// TYPES
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetVersion {
    pub id: String,
    pub asset_id: String,
    pub version: u32,
    pub prompt_hash: String,
    pub data_base64: String,
    pub created_at: DateTime<Utc>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone)]
pub struct AssetLibrary {
    assets: Arc<RwLock<HashMap<String, Vec<AssetVersion>>>>,
    dependencies: Arc<RwLock<HashMap<String, Vec<String>>>>, // asset_id -> dependent_ids
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddAssetRequest {
    pub asset_id: String,
    pub prompt: String,
    pub data_base64: String,
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackRequest {
    pub asset_id: String,
    pub target_version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BranchRequest {
    pub asset_id: String,
    pub prompt: String,
    pub branch_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LineageGraph {
    pub asset_id: String,
    pub versions: Vec<AssetVersion>,
    pub dependents: Vec<String>,
    pub dependencies: Vec<String>,
}

// ============================================================================
// ASSET LIBRARY ENGINE
// ============================================================================

impl AssetLibrary {
    pub fn new() -> Self {
        Self {
            assets: Arc::new(RwLock::new(HashMap::new())),
            dependencies: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Agrega nueva versión de asset con versioning automático
    pub async fn add_asset(&self, request: AddAssetRequest) -> Result<AssetVersion, String> {
        let mut assets = self.assets.write().await;
        let versions = assets
            .entry(request.asset_id.clone())
            .or_insert_with(Vec::new);

        // Calcular hash del prompt
        let mut hasher = Sha256::new();
        hasher.update(request.prompt.as_bytes());
        let prompt_hash = format!("{:x}", hasher.finalize());

        // Determinar nueva versión
        let new_version = versions.len() as u32 + 1;

        let version = AssetVersion {
            id: format!("{}-v{}", request.asset_id, new_version),
            asset_id: request.asset_id.clone(),
            version: new_version,
            prompt_hash,
            data_base64: request.data_base64,
            created_at: Utc::now(),
            metadata: request.metadata.unwrap_or_default(),
        };

        versions.push(version.clone());

        info!(
            "[AssetLibrary] Added asset: id={}, version={}",
            request.asset_id, new_version
        );

        Ok(version)
    }

    /// Obtiene la versión más reciente de un asset
    pub async fn get_latest(&self, asset_id: &str) -> Option<AssetVersion> {
        let assets = self.assets.read().await;
        assets.get(asset_id)?.last().cloned()
    }

    /// Obtiene una versión específica de un asset
    pub async fn get_version(&self, asset_id: &str, version: u32) -> Option<AssetVersion> {
        let assets = self.assets.read().await;
        assets
            .get(asset_id)?
            .iter()
            .find(|v| v.version == version)
            .cloned()
    }

    /// Revierte a una versión específica
    pub async fn rollback(&self, request: RollbackRequest) -> Result<AssetVersion, String> {
        let assets = self.assets.read().await;

        let versions = assets
            .get(&request.asset_id)
            .ok_or_else(|| format!("Asset {} not found", request.asset_id))?;

        let target = versions
            .iter()
            .find(|v| v.version == request.target_version)
            .ok_or_else(|| {
                format!(
                    "Version {} not found for asset {}",
                    request.target_version, request.asset_id
                )
            })?;

        // Crear nueva versión con el contenido de la versión target
        let add_request = AddAssetRequest {
            asset_id: request.asset_id.clone(),
            prompt: format!("Rollback to version {}", request.target_version),
            data_base64: target.data_base64.clone(),
            metadata: Some(serde_json::json!({
                "rollback_from": target.version,
                "rollback_at": Utc::now(),
            })),
        };

        drop(assets); // Release read lock before acquiring write lock
        self.add_asset(add_request).await
    }

    /// Crea una variación A/B (branch)
    pub async fn create_branch(&self, request: BranchRequest) -> Result<AssetVersion, String> {
        let branch_id = format!("{}-{}", request.asset_id, request.branch_name);

        let add_request = AddAssetRequest {
            asset_id: branch_id.clone(),
            prompt: request.prompt,
            data_base64: String::new(), // El usuario debe proporcionar el contenido
            metadata: Some(serde_json::json!({
                "branch_of": request.asset_id,
                "branch_name": request.branch_name,
            })),
        };

        self.add_asset(add_request).await
    }

    /// Obtiene el grafo de dependencias de un asset
    pub async fn get_lineage(&self, asset_id: &str) -> LineageGraph {
        let assets = self.assets.read().await;
        let dependencies = self.dependencies.read().await;

        let versions = assets.get(asset_id).cloned().unwrap_or_default();
        // `dependencies` maps dependent_id -> ids it depends on.
        // Dependents of `asset_id` are the keys whose list contains it.
        let dependents: Vec<String> = dependencies
            .iter()
            .filter(|(_, deps)| deps.contains(&asset_id.to_string()))
            .map(|(id, _)| id.clone())
            .collect();
        let asset_dependencies = dependencies.get(asset_id).cloned().unwrap_or_default();

        LineageGraph {
            asset_id: asset_id.to_string(),
            versions,
            dependents,
            dependencies: asset_dependencies,
        }
    }

    /// Configura dependencia entre assets
    pub async fn add_dependency(&self, asset_id: &str, depends_on: &str) {
        let mut dependencies = self.dependencies.write().await;
        dependencies
            .entry(asset_id.to_string())
            .or_insert_with(Vec::new)
            .push(depends_on.to_string());

        info!(
            "[AssetLibrary] Added dependency: {} depends on {}",
            asset_id, depends_on
        );
    }

    /// Marca assets dependientes como stale
    pub async fn mark_dependents_stale(&self, asset_id: &str) -> Vec<String> {
        let dependencies = self.dependencies.read().await;
        // `dependencies` maps dependent_id -> ids it depends on; dependents of
        // `asset_id` are the keys whose dependency list contains it.
        let stale_assets: Vec<String> = dependencies
            .iter()
            .filter(|(_, deps)| deps.contains(&asset_id.to_string()))
            .map(|(id, _)| id.clone())
            .collect();

        info!(
            "[AssetLibrary] Marked {} dependents as stale for {}",
            stale_assets.len(),
            asset_id
        );

        stale_assets
    }

    /// Genera código de dashboard React para visualizar versiones
    pub fn generate_dashboard_code(&self, asset_id: &str) -> String {
        format!(
            r#"
'use client';

import {{ useState }} from 'react';

interface AssetVersion {{
  id: string;
  version: number;
  created_at: string;
  prompt_hash: string;
}}

export function AssetDashboard() {{
  const [versions, setVersions] = useState<AssetVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);

  // Fetch versions from API
  useEffect(() => {{
    fetch('/api/v1/media/assets/{asset_id}/versions')
      .then(res => res.json())
      .then(data => setVersions(data.versions));
  }}, []);

  const handleRollback = async (version: number) => {{
    await fetch('/api/v1/media/assets/rollback', {{
      method: 'POST',
      headers: {{ 'Content-Type': 'application/json' }},
      body: JSON.stringify({{ asset_id: '{asset_id}', target_version: version }}),
    }});
  }};

  return (
    <div className="asset-dashboard">
      <h2>Asset: {asset_id}</h2>
      <div className="versions-list">
        {{versions.map((v) => (
          <div key={{v.id}} className="version-item">
            <span>Version {{v.version}}</span>
            <span>{{new Date(v.created_at).toLocaleString()}}</span>
            <button onClick={{() => handleRollback(v.version)}}>Rollback</button>
          </div>
        ))}}
      </div>
    </div>
  );
}}
"#
        )
    }
}

impl Default for AssetLibrary {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_add_asset() {
        let library = AssetLibrary::new();

        let request = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "test logo".to_string(),
            data_base64: "dGVzdA==".to_string(), // "test" in base64
            metadata: None,
        };

        let version = library.add_asset(request).await.unwrap();
        assert_eq!(version.version, 1);
        assert_eq!(version.asset_id, "logo");
    }

    #[tokio::test]
    async fn test_versioning_auto() {
        let library = AssetLibrary::new();

        for i in 0..3 {
            let request = AddAssetRequest {
                asset_id: "logo".to_string(),
                prompt: format!("version {}", i),
                data_base64: "dGVzdA==".to_string(),
                metadata: None,
            };
            library.add_asset(request).await.unwrap();
        }

        let latest = library.get_latest("logo").await.unwrap();
        assert_eq!(latest.version, 3);
    }

    #[tokio::test]
    async fn test_get_version() {
        let library = AssetLibrary::new();

        let request = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "test".to_string(),
            data_base64: "dGVzdA==".to_string(),
            metadata: None,
        };
        library.add_asset(request).await.unwrap();

        let version = library.get_version("logo", 1).await.unwrap();
        assert_eq!(version.version, 1);
    }

    #[tokio::test]
    async fn test_rollback() {
        let library = AssetLibrary::new();

        // Agregar versión 1
        let request1 = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "version 1".to_string(),
            data_base64: "dmVyc2lvbjE=".to_string(), // "version1"
            metadata: None,
        };
        library.add_asset(request1).await.unwrap();

        // Agregar versión 2
        let request2 = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "version 2".to_string(),
            data_base64: "dmVyc2lvbjI=".to_string(), // "version2"
            metadata: None,
        };
        library.add_asset(request2).await.unwrap();

        // Rollback a versión 1
        let rollback = RollbackRequest {
            asset_id: "logo".to_string(),
            target_version: 1,
        };
        let rolled_back = library.rollback(rollback).await.unwrap();

        assert_eq!(rolled_back.version, 3); // Nueva versión creada
                                            // data_base64 stores base64; "version1" encodes as "dmVyc2lvbjE=".
        assert_eq!(rolled_back.data_base64, "dmVyc2lvbjE=");
    }

    #[tokio::test]
    async fn test_branching() {
        let library = AssetLibrary::new();

        let request = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "test".to_string(),
            data_base64: "dGVzdA==".to_string(),
            metadata: None,
        };
        library.add_asset(request).await.unwrap();

        let branch = BranchRequest {
            asset_id: "logo".to_string(),
            prompt: "branch test".to_string(),
            branch_name: "variant-a".to_string(),
        };

        let branched = library.create_branch(branch).await.unwrap();
        assert!(branched.asset_id.contains("variant-a"));
    }

    #[tokio::test]
    async fn test_lineage_tracking() {
        let library = AssetLibrary::new();

        // Configurar dependencia: favicon depende de logo
        library.add_dependency("favicon", "logo").await;

        let lineage = library.get_lineage("logo").await;
        assert!(lineage.dependents.contains(&"favicon".to_string()));
    }

    #[tokio::test]
    async fn test_mark_dependents_stale() {
        let library = AssetLibrary::new();

        library.add_dependency("favicon", "logo").await;
        library.add_dependency("watermark", "logo").await;

        let stale = library.mark_dependents_stale("logo").await;
        assert_eq!(stale.len(), 2);
        assert!(stale.contains(&"favicon".to_string()));
        assert!(stale.contains(&"watermark".to_string()));
    }

    #[test]
    fn test_generate_dashboard_code() {
        let library = AssetLibrary::new();
        let code = library.generate_dashboard_code("logo");

        assert!(code.contains("AssetDashboard"));
        assert!(code.contains("logo"));
        assert!(code.contains("Rollback"));
    }

    #[tokio::test]
    async fn test_get_latest_nonexistent() {
        let library = AssetLibrary::new();
        let latest = library.get_latest("nonexistent").await;
        assert!(latest.is_none());
    }

    #[tokio::test]
    async fn test_rollback_nonexistent_version() {
        let library = AssetLibrary::new();

        let request = AddAssetRequest {
            asset_id: "logo".to_string(),
            prompt: "test".to_string(),
            data_base64: "dGVzdA==".to_string(),
            metadata: None,
        };
        library.add_asset(request).await.unwrap();

        let rollback = RollbackRequest {
            asset_id: "logo".to_string(),
            target_version: 999,
        };

        let result = library.rollback(rollback).await;
        assert!(result.is_err());
    }
}

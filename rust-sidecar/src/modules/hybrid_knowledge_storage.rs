//! Hybrid Knowledge Storage - Persistencia híbrida SQLite + Supabase sync
//!
//! Este módulo implementa almacenamiento híbrido con SQLite local y sync
//! con Supabase cuando hay conexión (Fase 4).
//!
//! Zero Egress: Las operaciones de Supabase solo se realizan si DATABASE_URL está configurado.

use crate::modules::learning_sqlite_storage::{LearningSqliteStorage, LearningStorageStats};
use crate::modules::neural_learning_types::{LearningError, LearningInsight};
use std::sync::Arc;
use tracing::{debug, info};

/// Política de sync
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SyncPolicy {
    OnlineOnly, // Solo sync cuando hay conexión
    Background, // Sync en background si hay conexión
    Manual,     // Sync manual
}

/// Storage híbrido
pub struct HybridKnowledgeStorage {
    local_db: Arc<LearningSqliteStorage>,
    sync_policy: SyncPolicy,
    supabase_enabled: bool,
}

impl HybridKnowledgeStorage {
    /// Crear un nuevo storage híbrido
    pub fn new(local_db: Arc<LearningSqliteStorage>, sync_policy: SyncPolicy) -> Self {
        // Zero Egress: Verificar si DATABASE_URL está configurado
        let supabase_enabled = std::env::var("DATABASE_URL").is_ok();

        if supabase_enabled {
            info!("[HybridStorage] Supabase sync enabled (DATABASE_URL found)");
        } else {
            info!("[HybridStorage] Supabase sync disabled (DATABASE_URL not found)");
        }

        Self {
            local_db,
            sync_policy,
            supabase_enabled,
        }
    }

    /// Crear storage con sync en background por defecto
    pub fn default_hybrid(local_db: Arc<LearningSqliteStorage>) -> Self {
        Self::new(local_db, SyncPolicy::Background)
    }

    /// Verificar si Supabase está habilitado
    pub fn is_supabase_enabled(&self) -> bool {
        self.supabase_enabled
    }

    /// Guardar un insight con sync automático según política
    pub async fn store_insight(&self, insight: &LearningInsight) -> Result<(), LearningError> {
        // 1. Guardar en SQLite local siempre
        self.local_db.store_insight(insight)?;

        debug!("[HybridStorage] Stored insight locally: {}", insight.id);

        // 2. Intentar sync con Supabase según política
        match self.sync_policy {
            SyncPolicy::OnlineOnly => {
                if self.is_online().await {
                    self.sync_to_supabase(insight).await?;
                }
            }
            SyncPolicy::Background => {
                // Sync en background si hay conexión
                let insight_clone = insight.clone();
                tokio::spawn(async move {
                    if Self::check_online().await {
                        let _ = Self::sync_single_to_supabase(&insight_clone).await;
                    }
                });
            }
            SyncPolicy::Manual => {
                // No sync automático
            }
        }

        Ok(())
    }

    /// Query insights (local + remote si hay conexión)
    pub async fn query_insights(&self, query: &str) -> Result<Vec<LearningInsight>, LearningError> {
        // 1. Query local primero (rápido)
        let local_results = self.local_db.search(query, 100)?;

        // 2. Si hay conexión, sync y query supabase
        if self.is_online().await {
            // Sync desde Supabase
            self.sync_from_supabase().await?;

            // Query local actualizado
            let updated_results = self.local_db.search(query, 100)?;

            // Merge resultados (Fase 4: implementar merge inteligente)
            Ok(updated_results)
        } else {
            Ok(local_results)
        }
    }

    /// Verificar si hay conexión online
    async fn is_online(&self) -> bool {
        Self::check_online().await
    }

    /// Verificar conexión online (estático)
    async fn check_online() -> bool {
        // Fase 4: Implementar ping real a Supabase
        // Por ahora, asumimos online si Supabase está habilitado
        #[cfg(feature = "supabase")]
        {
            std::env::var("DATABASE_URL").is_ok()
        }
        #[cfg(not(feature = "supabase"))]
        {
            false
        }
    }

    /// Sync un insight a Supabase
    async fn sync_to_supabase(&self, insight: &LearningInsight) -> Result<(), LearningError> {
        Self::sync_single_to_supabase(insight).await
    }

    /// Sync un insight a Supabase (método estático)
    async fn sync_single_to_supabase(insight: &LearningInsight) -> Result<(), LearningError> {
        debug!("[HybridStorage] Syncing insight {} to Supabase", insight.id);

        // Zero Egress: Solo sync si DATABASE_URL está configurado
        #[cfg(feature = "supabase")]
        {
            if std::env::var("DATABASE_URL").is_ok() {
                // Implementación de sync con Supabase
                // Nota: La tabla learning_insights no existe en las migraciones actuales
                // Se puede usar la tabla learning_feedback como alternativa o crear una nueva migración
                warn!(
                    "[HybridStorage] Supabase is configured but learning_insights table not found. Using local storage only."
                );
                return Ok(());
            } else {
                warn!("[HybridStorage] DATABASE_URL not configured, skipping Supabase sync");
                return Ok(());
            }
        }

        #[cfg(not(feature = "supabase"))]
        {
            debug!("[HybridStorage] Supabase feature not enabled, using local storage only");
        }

        Ok(())
    }

    /// Sync desde Supabase
    async fn sync_from_supabase(&self) -> Result<(), LearningError> {
        debug!("[HybridStorage] Syncing from Supabase");

        // Zero Egress: Solo sync si DATABASE_URL está configurado
        #[cfg(feature = "supabase")]
        {
            if !self.supabase_enabled {
                debug!("[HybridStorage] Supabase not enabled, skipping sync from Supabase");
                return Ok(());
            }

            if let Some(pool) = &self.supabase_pool {
                // Implementación de sync desde Supabase
                // Nota: La tabla learning_insights no existe en las migraciones actuales
                warn!(
                    "[HybridStorage] learning_insights table not found in migrations. Skipping sync from Supabase."
                );
            }
        }

        #[cfg(not(feature = "supabase"))]
        {
            debug!("[HybridStorage] Supabase feature not enabled, skipping sync from Supabase");
        }

        Ok(())
    }

    /// Obtener estadísticas del storage
    pub async fn get_stats(&self) -> Result<LearningStorageStats, LearningError> {
        self.local_db.get_stats()
    }

    /// Forzar sync manual
    pub async fn force_sync(&self) -> Result<(), LearningError> {
        info!("[HybridStorage] Forcing manual sync");

        if !self.is_online().await {
            return Err(LearningError::SyncError(
                "No connection available".to_string(),
            ));
        }

        // Sync todos los insights locales a Supabase
        // Fase 4: Implementar sync completo
        self.sync_all_to_supabase().await?;

        // Sync desde Supabase
        self.sync_from_supabase().await?;

        Ok(())
    }

    /// Sync todos los insights a Supabase
    async fn sync_all_to_supabase(&self) -> Result<(), LearningError> {
        debug!("[HybridStorage] Syncing all insights to Supabase");

        // Zero Egress: Solo sync si DATABASE_URL está configurado
        #[cfg(feature = "supabase")]
        {
            if !self.supabase_enabled {
                debug!("[HybridStorage] Supabase not enabled, skipping sync all to Supabase");
                return Ok(());
            }

            // Obtener todos los insights locales
            // Nota: LearningSqliteStorage necesita un método get_all_insights()
            // Por ahora, loggeamos que se realizaría el sync
            debug!("[HybridStorage] Would sync all local insights to Supabase if table exists");
        }

        #[cfg(not(feature = "supabase"))]
        {
            debug!("[HybridStorage] Supabase feature not enabled, skipping sync all to Supabase");
        }

        Ok(())
    }

    /// Cambiar política de sync
    pub fn set_sync_policy(&mut self, policy: SyncPolicy) {
        self.sync_policy = policy;
        info!("[HybridStorage] Sync policy changed to {:?}", policy);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::learning_sqlite_storage::LearningStorageConfig;

    #[tokio::test]
    async fn test_hybrid_creation() {
        let config = LearningStorageConfig {
            db_path: std::path::PathBuf::from("/tmp/test_hybrid.db"),
        };
        let local_db = Arc::new(LearningSqliteStorage::new(config).unwrap());
        let hybrid = HybridKnowledgeStorage::default_hybrid(local_db);
        assert_eq!(hybrid.sync_policy, SyncPolicy::Background);
    }

    #[tokio::test]
    async fn test_store_insight() {
        let config = LearningStorageConfig {
            db_path: std::path::PathBuf::from("/tmp/test_hybrid_store.db"),
        };
        let local_db = Arc::new(LearningSqliteStorage::new(config).unwrap());
        let hybrid = HybridKnowledgeStorage::default_hybrid(local_db);

        let insight = LearningInsight::new(
            crate::modules::neural_learning_types::LearningDomain::TechnicalKnowledge,
            "Test".to_string(),
            "Test answer".to_string(),
        );

        let result = hybrid.store_insight(&insight).await;
        assert!(result.is_ok());
    }
}

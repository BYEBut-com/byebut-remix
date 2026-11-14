//! Learning SQLite Storage - Almacenamiento local-first para learning insights
//!
//! Este módulo implementa el almacenamiento en SQLite para los insights de aprendizaje,
//! permitiendo persistencia local rápida y eficiente.

use crate::modules::neural_learning_types::{LearningDomain, LearningError, LearningInsight};
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension, Result as SqliteResult};
use std::path::PathBuf;
use std::sync::Arc;
use tracing::{debug, info};

/// Configuración del storage SQLite
#[derive(Debug, Clone)]
pub struct LearningStorageConfig {
    pub db_path: PathBuf,
}

impl Default for LearningStorageConfig {
    fn default() -> Self {
        Self {
            db_path: PathBuf::from("data/learning/knowledge.db"),
        }
    }
}

/// Storage SQLite para learning insights
pub struct LearningSqliteStorage {
    db_path: PathBuf,
}

impl LearningSqliteStorage {
    /// Crear un nuevo storage SQLite
    pub fn new(config: LearningStorageConfig) -> Result<Self, LearningError> {
        let storage = Self {
            db_path: config.db_path,
        };

        // Crear directorio si no existe
        if let Some(parent) = storage.db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| {
                LearningError::StorageError(format!("Failed to create directory: {}", e))
            })?;
        }

        // Inicializar schema
        storage.initialize_schema()?;

        info!(
            "[LearningSqliteStorage] Initialized at {}",
            storage.db_path.display()
        );

        Ok(storage)
    }

    /// Crear storage con configuración por defecto
    pub fn default_storage() -> Result<Self, LearningError> {
        Self::new(LearningStorageConfig::default())
    }

    /// Inicializar schema de la base de datos
    fn initialize_schema(&self) -> Result<(), LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        conn.execute(
            "CREATE TABLE IF NOT EXISTS learning_insights (
                id TEXT PRIMARY KEY,
                domain TEXT NOT NULL,
                question TEXT NOT NULL,
                answer TEXT NOT NULL,
                confidence REAL NOT NULL,
                sources TEXT,
                created_at TEXT NOT NULL,
                last_accessed TEXT NOT NULL,
                access_count INTEGER NOT NULL DEFAULT 0,
                tags TEXT,
                roadmap_id TEXT,
                roadmap_step TEXT
            )",
            [],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to create table: {}", e)))?;

        // Crear índices para queries eficientes
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_domain ON learning_insights(domain)",
            [],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to create index: {}", e)))?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_roadmap ON learning_insights(roadmap_id)",
            [],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to create index: {}", e)))?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_access_count ON learning_insights(access_count DESC)",
            [],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to create index: {}", e)))?;

        debug!("[LearningSqliteStorage] Schema initialized");

        Ok(())
    }

    /// Guardar un insight
    pub fn store_insight(&self, insight: &LearningInsight) -> Result<(), LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let sources_json = serde_json::to_string(&insight.sources).unwrap_or_default();
        let tags_json = serde_json::to_string(&insight.tags).unwrap_or_default();
        let roadmap_id = insight
            .roadmap_context
            .as_ref()
            .map(|c| c.roadmap_id.as_str());
        let roadmap_step = insight
            .roadmap_context
            .as_ref()
            .map(|c| c.current_step.as_str());

        conn.execute(
            "INSERT OR REPLACE INTO learning_insights
                (id, domain, question, answer, confidence, sources, created_at, last_accessed, access_count, tags, roadmap_id, roadmap_step)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                insight.id,
                insight.domain.as_str(),
                insight.question,
                insight.answer,
                insight.confidence,
                sources_json,
                insight.created_at.to_rfc3339(),
                insight.last_accessed.to_rfc3339(),
                insight.access_count as i64,
                tags_json,
                roadmap_id,
                roadmap_step,
            ],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to insert insight: {}", e)))?;

        debug!("[LearningSqliteStorage] Stored insight: {}", insight.id);

        Ok(())
    }

    /// Obtener un insight por ID
    pub fn get_insight(&self, id: &str) -> Result<Option<LearningInsight>, LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let mut stmt = conn
            .prepare("SELECT * FROM learning_insights WHERE id = ?1")
            .map_err(|e| LearningError::StorageError(format!("Failed to prepare query: {}", e)))?;

        let insight = stmt
            .query_row(params![id], |row| self.row_to_insight(row))
            .optional()
            .map_err(|e| LearningError::StorageError(format!("Failed to query insight: {}", e)))?;

        Ok(insight)
    }

    /// Query insights por dominio
    pub fn query_by_domain(
        &self,
        domain: LearningDomain,
        limit: usize,
    ) -> Result<Vec<LearningInsight>, LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let mut stmt = conn
            .prepare("SELECT * FROM learning_insights WHERE domain = ?1 ORDER BY access_count DESC LIMIT ?2")
            .map_err(|e| LearningError::StorageError(format!("Failed to prepare query: {}", e)))?;

        let insights = stmt
            .query_map(params![domain.as_str(), limit as i64], |row| {
                self.row_to_insight(row)
            })
            .map_err(|e| LearningError::StorageError(format!("Failed to query insights: {}", e)))?
            .filter_map(|r| r.ok())
            .collect();

        Ok(insights)
    }

    /// Query insights por roadmap
    pub fn query_by_roadmap(
        &self,
        roadmap_id: &str,
        limit: usize,
    ) -> Result<Vec<LearningInsight>, LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let mut stmt = conn
            .prepare("SELECT * FROM learning_insights WHERE roadmap_id = ?1 ORDER BY access_count DESC LIMIT ?2")
            .map_err(|e| LearningError::StorageError(format!("Failed to prepare query: {}", e)))?;

        let insights = stmt
            .query_map(params![roadmap_id, limit as i64], |row| {
                self.row_to_insight(row)
            })
            .map_err(|e| LearningError::StorageError(format!("Failed to query insights: {}", e)))?
            .filter_map(|r| r.ok())
            .collect();

        Ok(insights)
    }

    /// Buscar insights por query de texto
    pub fn search(&self, query: &str, limit: usize) -> Result<Vec<LearningInsight>, LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let search_pattern = format!("%{}%", query);

        let mut stmt = conn
            .prepare("SELECT * FROM learning_insights WHERE question LIKE ?1 OR answer LIKE ?1 ORDER BY access_count DESC LIMIT ?2")
            .map_err(|e| LearningError::StorageError(format!("Failed to prepare query: {}", e)))?;

        let insights = stmt
            .query_map(params![search_pattern, limit as i64], |row| {
                self.row_to_insight(row)
            })
            .map_err(|e| LearningError::StorageError(format!("Failed to search insights: {}", e)))?
            .filter_map(|r| r.ok())
            .collect();

        Ok(insights)
    }

    /// Actualizar access count de un insight
    pub fn record_access(&self, id: &str) -> Result<(), LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        conn.execute(
            "UPDATE learning_insights SET access_count = access_count + 1, last_accessed = ?1 WHERE id = ?2",
            params![Utc::now().to_rfc3339(), id],
        )
        .map_err(|e| LearningError::StorageError(format!("Failed to update access count: {}", e)))?;

        Ok(())
    }

    /// Obtener estadísticas del storage
    pub fn get_stats(&self) -> Result<LearningStorageStats, LearningError> {
        let conn = Connection::open(&self.db_path)
            .map_err(|e| LearningError::StorageError(format!("Failed to open database: {}", e)))?;

        let total_insights: i64 = conn
            .query_row("SELECT COUNT(*) FROM learning_insights", [], |row| {
                row.get(0)
            })
            .map_err(|e| LearningError::StorageError(format!("Failed to get stats: {}", e)))?;

        let avg_confidence: f64 = conn
            .query_row("SELECT AVG(confidence) FROM learning_insights", [], |row| {
                row.get(0)
            })
            .unwrap_or(0.0);

        let total_accesses: i64 = conn
            .query_row(
                "SELECT SUM(access_count) FROM learning_insights",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);

        Ok(LearningStorageStats {
            total_insights: total_insights as u64,
            avg_confidence,
            total_accesses: total_accesses as u64,
        })
    }

    /// Convertir una row de SQLite a LearningInsight
    fn row_to_insight(&self, row: &rusqlite::Row) -> SqliteResult<LearningInsight> {
        let sources_json: String = row.get(5)?;
        let tags_json: String = row.get(9)?;
        let roadmap_id: Option<String> = row.get(10)?;
        let roadmap_step: Option<String> = row.get(11)?;

        let sources: Vec<String> = serde_json::from_str(&sources_json).unwrap_or_default();
        let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

        let roadmap_context =
            if let (Some(roadmap_id), Some(roadmap_step)) = (roadmap_id, roadmap_step) {
                Some(crate::modules::neural_learning_types::RoadmapContext {
                    roadmap_id,
                    current_step: roadmap_step,
                    completed_steps: vec![],
                    pending_steps: vec![],
                    execution_metrics: std::collections::HashMap::new(),
                    last_execution_result: None,
                })
            } else {
                None
            };

        Ok(LearningInsight {
            id: row.get(0)?,
            domain: LearningDomain::from_str(&row.get::<_, String>(1)?)
                .unwrap_or(LearningDomain::TechnicalKnowledge),
            question: row.get(2)?,
            answer: row.get(3)?,
            confidence: row.get(4)?,
            sources,
            created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                .map_err(|e| {
                    rusqlite::Error::FromSqlConversionFailure(
                        6,
                        rusqlite::types::Type::Text,
                        Box::new(e),
                    )
                })?
                .with_timezone(&Utc),
            last_accessed: DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                .map_err(|e| {
                    rusqlite::Error::FromSqlConversionFailure(
                        7,
                        rusqlite::types::Type::Text,
                        Box::new(e),
                    )
                })?
                .with_timezone(&Utc),
            access_count: row.get::<_, i64>(8)? as u64,
            tags,
            roadmap_context,
        })
    }
}

/// Estadísticas del storage
#[derive(Debug, Clone)]
pub struct LearningStorageStats {
    pub total_insights: u64,
    pub avg_confidence: f64,
    pub total_accesses: u64,
}

/// Wrapper Arc para compartir entre threads
pub type SharedLearningStorage = Arc<LearningSqliteStorage>;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::neural_learning_types::RoadmapContext;

    fn test_db_path(name: &str) -> PathBuf {
        // Archivo único por test en temp_dir y borrado previo: los paths
        // fijos persisten entre corridas y contaminan los asserts de conteo.
        let path = std::env::temp_dir().join(format!("byebut_test_{}.db", name));
        let _ = std::fs::remove_file(&path);
        path
    }

    #[test]
    fn test_storage_creation() {
        let config = LearningStorageConfig {
            db_path: test_db_path("learning_create"),
        };
        let storage = LearningSqliteStorage::new(config);
        assert!(storage.is_ok());
    }

    #[test]
    fn test_insight_storage() {
        let config = LearningStorageConfig {
            db_path: test_db_path("learning_storage"),
        };
        let storage = LearningSqliteStorage::new(config).unwrap();

        let insight = LearningInsight::new(
            LearningDomain::RoadmapBlockchain,
            "Test question".to_string(),
            "Test answer".to_string(),
        )
        .with_roadmap_context(RoadmapContext {
            roadmap_id: "test".to_string(),
            current_step: "step1".to_string(),
            completed_steps: vec![],
            pending_steps: vec![],
            execution_metrics: std::collections::HashMap::new(),
            last_execution_result: None,
        });

        let result = storage.store_insight(&insight);
        assert!(result.is_ok());

        let retrieved = storage.get_insight(&insight.id).unwrap();
        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().question, "Test question");
    }

    #[test]
    fn test_query_by_domain() {
        let config = LearningStorageConfig {
            db_path: test_db_path("learning_query"),
        };
        let storage = LearningSqliteStorage::new(config).unwrap();

        let insight = LearningInsight::new(
            LearningDomain::RoadmapBlockchain,
            "Test question".to_string(),
            "Test answer".to_string(),
        );

        storage.store_insight(&insight).unwrap();

        let results = storage
            .query_by_domain(LearningDomain::RoadmapBlockchain, 10)
            .unwrap();
        assert_eq!(results.len(), 1);
    }
}

//! Agent Memory - Memoria persistente del agente
//!
//! Sistema de memoria que:
//! - Almacena observaciones, decisiones y lecciones aprendidas
//! - Usa SQLite para persistencia local
//! - Permite recuperación de contexto histórico
//! - Implementa trimming para evitar crecimiento ilimitado

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use tracing::{info, warn};

const MAX_MEMORY_ITEMS: usize = 1000; // Maximum items per memory vector

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MemoryType {
    Observation,
    Decision,
    Lesson,
    TaskResult,
    Prediction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryItem {
    pub id: String,
    pub memory_type: MemoryType,
    pub content: String,
    pub timestamp: DateTime<Utc>,
    pub metadata: serde_json::Value,
    pub source: String, // Qué motor o sistema generó este memory item
}

#[derive(Debug, Clone)]
pub struct AgentMemory {
    pool: SqlitePool,
    max_items: usize,
}

impl AgentMemory {
    /// Crear nueva memoria del agente con SQLite
    pub async fn new(db_path: &str) -> Result<Self, sqlx::Error> {
        // Crear directorio si no existe
        if let Some(parent) = Path::new(db_path).parent() {
            std::fs::create_dir_all(parent).map_err(|e| {
                sqlx::Error::Io(std::io::Error::other(format!(
                    "Failed to create directory: {}",
                    e
                )))
            })?;
        }

        // Crear pool de SQLite (crear archivo si no existe)
        use sqlx::sqlite::SqliteConnectOptions;
        use std::str::FromStr;

        let connect_options = SqliteConnectOptions::from_str(db_path)
            .unwrap_or_else(|_| SqliteConnectOptions::new().filename(db_path))
            .create_if_missing(true);
        let pool = SqlitePool::connect_with(connect_options).await?;

        // Crear tablas
        sqlx::query(
            r#"
            CREATE TABLE IF NOT EXISTS memory_items (
                id TEXT PRIMARY KEY,
                memory_type TEXT NOT NULL,
                content TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                metadata TEXT NOT NULL,
                source TEXT NOT NULL
            )
            "#,
        )
        .execute(&pool)
        .await?;

        // Crear índices
        sqlx::query(
            r#"
            CREATE INDEX IF NOT EXISTS idx_memory_type ON memory_items(memory_type);
            CREATE INDEX IF NOT EXISTS idx_memory_timestamp ON memory_items(timestamp);
            CREATE INDEX IF NOT EXISTS idx_memory_source ON memory_items(source);
            "#,
        )
        .execute(&pool)
        .await?;

        info!("[AgentMemory] Inicializada con base de datos: {}", db_path);

        Ok(Self {
            pool,
            max_items: MAX_MEMORY_ITEMS,
        })
    }

    /// Agregar un item a la memoria
    pub async fn add(&self, item: MemoryItem) -> Result<(), sqlx::Error> {
        // Trim memory si excede máximo
        self.trim_if_needed().await?;

        let metadata_json =
            serde_json::to_string(&item.metadata).unwrap_or_else(|_| "{}".to_string());

        sqlx::query(
            r#"
            INSERT INTO memory_items (id, memory_type, content, timestamp, metadata, source)
            VALUES (?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&item.id)
        .bind(format!("{:?}", item.memory_type))
        .bind(&item.content)
        .bind(item.timestamp.to_rfc3339())
        .bind(&metadata_json)
        .bind(&item.source)
        .execute(&self.pool)
        .await?;

        info!(
            "[AgentMemory] Item agregado: {} ({:?})",
            item.id, item.memory_type
        );
        Ok(())
    }

    /// Recuperar items por tipo
    pub async fn get_by_type(
        &self,
        memory_type: MemoryType,
        limit: usize,
    ) -> Result<Vec<MemoryItem>, sqlx::Error> {
        let rows = sqlx::query(
            r#"
            SELECT id, memory_type, content, timestamp, metadata, source
            FROM memory_items
            WHERE memory_type = ?
            ORDER BY timestamp DESC
            LIMIT ?
            "#,
        )
        .bind(format!("{:?}", memory_type))
        .bind(limit as i64)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            let metadata_str: String = row.get("metadata");
            let metadata = serde_json::from_str(&metadata_str)
                .unwrap_or_else(|_| serde_json::Value::Object(serde_json::Map::new()));

            let timestamp_str: String = row.get("timestamp");
            let timestamp = DateTime::parse_from_rfc3339(&timestamp_str)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());

            items.push(MemoryItem {
                id: row.get("id"),
                memory_type: memory_type.clone(),
                content: row.get("content"),
                timestamp,
                metadata,
                source: row.get("source"),
            });
        }

        Ok(items)
    }

    /// Recuperar items recientes
    pub async fn get_recent(&self, limit: usize) -> Result<Vec<MemoryItem>, sqlx::Error> {
        let rows = sqlx::query(
            r#"
            SELECT id, memory_type, content, timestamp, metadata, source
            FROM memory_items
            ORDER BY timestamp DESC
            LIMIT ?
            "#,
        )
        .bind(limit as i64)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            let metadata_str: String = row.get("metadata");
            let metadata = serde_json::from_str(&metadata_str)
                .unwrap_or_else(|_| serde_json::Value::Object(serde_json::Map::new()));

            let timestamp_str: String = row.get("timestamp");
            let timestamp = DateTime::parse_from_rfc3339(&timestamp_str)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());

            let memory_type_str: String = row.get("memory_type");
            let memory_type = match memory_type_str.as_str() {
                "Observation" => MemoryType::Observation,
                "Decision" => MemoryType::Decision,
                "Lesson" => MemoryType::Lesson,
                "TaskResult" => MemoryType::TaskResult,
                "Prediction" => MemoryType::Prediction,
                _ => MemoryType::Observation,
            };

            items.push(MemoryItem {
                id: row.get("id"),
                memory_type,
                content: row.get("content"),
                timestamp,
                metadata,
                source: row.get("source"),
            });
        }

        Ok(items)
    }

    /// Buscar items por contenido (simple LIKE)
    pub async fn search(&self, query: &str, limit: usize) -> Result<Vec<MemoryItem>, sqlx::Error> {
        let pattern = format!("%{}%", query);
        let rows = sqlx::query(
            r#"
            SELECT id, memory_type, content, timestamp, metadata, source
            FROM memory_items
            WHERE content LIKE ?
            ORDER BY timestamp DESC
            LIMIT ?
            "#,
        )
        .bind(&pattern)
        .bind(limit as i64)
        .fetch_all(&self.pool)
        .await?;

        let mut items = Vec::new();
        for row in rows {
            let metadata_str: String = row.get("metadata");
            let metadata = serde_json::from_str(&metadata_str)
                .unwrap_or_else(|_| serde_json::Value::Object(serde_json::Map::new()));

            let timestamp_str: String = row.get("timestamp");
            let timestamp = DateTime::parse_from_rfc3339(&timestamp_str)
                .map(|dt| dt.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());

            let memory_type_str: String = row.get("memory_type");
            let memory_type = match memory_type_str.as_str() {
                "Observation" => MemoryType::Observation,
                "Decision" => MemoryType::Decision,
                "Lesson" => MemoryType::Lesson,
                "TaskResult" => MemoryType::TaskResult,
                "Prediction" => MemoryType::Prediction,
                _ => MemoryType::Observation,
            };

            items.push(MemoryItem {
                id: row.get("id"),
                memory_type,
                content: row.get("content"),
                timestamp,
                metadata,
                source: row.get("source"),
            });
        }

        Ok(items)
    }

    /// Obtener estadísticas de memoria
    pub async fn get_stats(&self) -> Result<MemoryStats, sqlx::Error> {
        let total: i64 = sqlx::query("SELECT COUNT(*) as count FROM memory_items")
            .fetch_one(&self.pool)
            .await?
            .get("count");

        let observations: i64 = sqlx::query(
            "SELECT COUNT(*) as count FROM memory_items WHERE memory_type = 'Observation'",
        )
        .fetch_one(&self.pool)
        .await?
        .get("count");

        let decisions: i64 = sqlx::query(
            "SELECT COUNT(*) as count FROM memory_items WHERE memory_type = 'Decision'",
        )
        .fetch_one(&self.pool)
        .await?
        .get("count");

        let lessons: i64 =
            sqlx::query("SELECT COUNT(*) as count FROM memory_items WHERE memory_type = 'Lesson'")
                .fetch_one(&self.pool)
                .await?
                .get("count");

        Ok(MemoryStats {
            total_items: total as usize,
            observations: observations as usize,
            decisions: decisions as usize,
            lessons: lessons as usize,
        })
    }

    /// Trim memory si excede máximo
    async fn trim_if_needed(&self) -> Result<(), sqlx::Error> {
        let total: i64 = sqlx::query("SELECT COUNT(*) as count FROM memory_items")
            .fetch_one(&self.pool)
            .await?
            .get("count");

        if total as usize > self.max_items {
            let to_delete = total as usize - self.max_items;
            info!(
                "[AgentMemory] Triming {} items (total: {}, max: {})",
                to_delete, total, self.max_items
            );

            sqlx::query(
                r#"
                DELETE FROM memory_items
                WHERE id IN (
                    SELECT id FROM memory_items
                    ORDER BY timestamp ASC
                    LIMIT ?
                )
                "#,
            )
            .bind(to_delete as i64)
            .execute(&self.pool)
            .await?;
        }

        Ok(())
    }

    /// Limpiar toda la memoria (cuidado!)
    pub async fn clear_all(&self) -> Result<(), sqlx::Error> {
        warn!("[AgentMemory] Limpiando toda la memoria");
        sqlx::query("DELETE FROM memory_items")
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryStats {
    pub total_items: usize,
    pub observations: usize,
    pub decisions: usize,
    pub lessons: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_memory_creation() {
        let memory = AgentMemory::new(":memory:").await.unwrap();
        assert_eq!(memory.max_items, MAX_MEMORY_ITEMS);
    }

    #[tokio::test]
    async fn test_add_and_retrieve() {
        let memory = AgentMemory::new(":memory:").await.unwrap();

        let item = MemoryItem {
            id: uuid::Uuid::new_v4().to_string(),
            memory_type: MemoryType::Observation,
            content: "Test observation".to_string(),
            timestamp: Utc::now(),
            metadata: serde_json::json!({"test": true}),
            source: "test".to_string(),
        };

        memory.add(item.clone()).await.unwrap();

        let retrieved = memory
            .get_by_type(MemoryType::Observation, 10)
            .await
            .unwrap();
        assert_eq!(retrieved.len(), 1);
        assert_eq!(retrieved[0].content, "Test observation");
    }
}

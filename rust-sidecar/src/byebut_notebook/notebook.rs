//! Notebook Management System
//!
//! Manages ByeBut Notebook instances with multiple sources and artifacts.

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use uuid::Uuid;

/// A ByeBut Notebook containing sources and generated artifacts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notebook {
    pub id: Uuid,
    pub title: String,
    pub sources: Vec<Source>,
    pub artifacts: Vec<Artifact>,
    pub metadata: NotebookMetadata,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Metadata about a notebook
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotebookMetadata {
    pub description: Option<String>,
    pub tags: Vec<String>,
    pub language: String,
    pub author: Option<String>,
}

/// A source document added to a notebook
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "source_type")]
pub enum Source {
    Pdf {
        path: String,
        content: String,
        page_count: u32,
    },
    Docx {
        path: String,
        content: String,
    },
    Web {
        url: String,
        content: String,
        title: Option<String>,
    },
    Audio {
        path: String,
        transcript: Option<String>,
        duration_seconds: Option<u32>,
    },
    Video {
        path: String,
        transcript: Option<String>,
        duration_seconds: Option<u32>,
    },
    Text {
        content: String,
        title: Option<String>,
    },
}

/// Generated artifacts from notebook sources
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "artifact_type")]
pub enum Artifact {
    MindMap { id: Uuid, created_at: DateTime<Utc> },
    AudioOverview { id: Uuid, created_at: DateTime<Utc> },
    VideoOverview { id: Uuid, created_at: DateTime<Utc> },
    FlashcardDeck { id: Uuid, created_at: DateTime<Utc> },
    Infographic { id: Uuid, created_at: DateTime<Utc> },
    SlideDeck { id: Uuid, created_at: DateTime<Utc> },
    Report { id: Uuid, created_at: DateTime<Utc> },
}

/// Types of artifacts that can be generated
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ArtifactType {
    MindMap,
    AudioOverview,
    VideoOverview,
    FlashcardDeck,
    Infographic,
    SlideDeck,
    Report,
}

/// Manager for notebook operations
pub struct NotebookManager {
    pool: SqlitePool,
}

impl NotebookManager {
    /// Create a new NotebookManager with SQLite database
    /// The database file will be created at the specified path
    pub async fn new(db_path: &str) -> Result<Self> {
        // Acepta path plano ("data/notebooks.db") o URL sqlx ("sqlite:...").
        let fs_path = db_path.strip_prefix("sqlite:").unwrap_or(db_path);
        // Ensure parent directory exists
        if let Some(parent) = Path::new(fs_path).parent() {
            std::fs::create_dir_all(parent)?;
        }

        // sqlx no crea el archivo por defecto — mismo patrón que bybotbot/memory.rs.
        use sqlx::sqlite::SqliteConnectOptions;
        use std::str::FromStr;
        let connect_options = SqliteConnectOptions::from_str(db_path)
            .unwrap_or_else(|_| SqliteConnectOptions::new().filename(db_path))
            .create_if_missing(true);
        let pool = SqlitePool::connect_with(connect_options).await?;

        // Run schema migration
        let schema = include_str!("../../seeds/notebook_schema.sql");
        sqlx::query(schema).execute(&pool).await?;

        Ok(Self { pool })
    }

    /// Create a new notebook
    pub async fn create(&self, title: &str) -> Result<Notebook> {
        let id = Uuid::new_v4();
        let now = Utc::now();

        sqlx::query(
            "INSERT INTO notebooks (id, title, description, tags, language, author, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
        )
        .bind(id.to_string())
        .bind(title)
        .bind(Option::<String>::None)
        .bind(serde_json::to_string(&Vec::<String>::new())?)
        .bind("ES")
        .bind(Option::<String>::None)
        .bind(now)
        .bind(now)
        .execute(&self.pool)
        .await?;

        Ok(Notebook {
            id,
            title: title.to_string(),
            sources: vec![],
            artifacts: vec![],
            metadata: NotebookMetadata {
                description: None,
                tags: vec![],
                language: "ES".to_string(),
                author: None,
            },
            created_at: now,
            updated_at: now,
        })
    }

    /// Add a source to a notebook
    pub async fn add_source(&self, notebook_id: Uuid, source: Source) -> Result<()> {
        let source_id = Uuid::new_v4();
        let now = Utc::now();

        let (source_type, path, url, content, title, page_count, duration_seconds, transcript) =
            match &source {
                Source::Pdf {
                    path,
                    content,
                    page_count,
                } => (
                    "pdf",
                    Some(path.as_str()),
                    None,
                    content.as_str(),
                    None,
                    Some(*page_count as i64),
                    None,
                    None,
                ),
                Source::Docx { path, content } => (
                    "docx",
                    Some(path.as_str()),
                    None,
                    content.as_str(),
                    None,
                    None,
                    None,
                    None,
                ),
                Source::Web {
                    url,
                    content,
                    title,
                } => (
                    "web",
                    None,
                    Some(url.as_str()),
                    content.as_str(),
                    title.as_deref(),
                    None,
                    None,
                    None,
                ),
                Source::Audio {
                    path,
                    transcript,
                    duration_seconds,
                } => (
                    "audio",
                    Some(path.as_str()),
                    None,
                    "",
                    None,
                    None,
                    duration_seconds.map(|d| d as i64),
                    transcript.as_deref(),
                ),
                Source::Video {
                    path,
                    transcript,
                    duration_seconds,
                } => (
                    "video",
                    Some(path.as_str()),
                    None,
                    "",
                    None,
                    None,
                    duration_seconds.map(|d| d as i64),
                    transcript.as_deref(),
                ),
                Source::Text { content, title } => (
                    "text",
                    None,
                    None,
                    content.as_str(),
                    title.as_deref(),
                    None,
                    None,
                    None,
                ),
            };

        sqlx::query(
            "INSERT INTO sources (id, notebook_id, source_type, path, url, content, title, page_count, duration_seconds, transcript, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)"
        )
        .bind(source_id.to_string())
        .bind(notebook_id.to_string())
        .bind(source_type)
        .bind(path)
        .bind(url)
        .bind(content)
        .bind(title)
        .bind(page_count)
        .bind(duration_seconds)
        .bind(transcript)
        .bind(now)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Load all sources of a notebook (inverse of `add_source`).
    pub async fn get_sources(&self, notebook_id: Uuid) -> Result<Vec<Source>> {
        let rows = sqlx::query(
            "SELECT source_type, path, url, content, title, page_count, duration_seconds, transcript
             FROM sources WHERE notebook_id = ?1 ORDER BY created_at ASC",
        )
        .bind(notebook_id.to_string())
        .fetch_all(&self.pool)
        .await?;

        let mut sources = Vec::with_capacity(rows.len());
        for row in rows {
            let source_type: String = row.try_get("source_type")?;
            let path: Option<String> = row.try_get("path")?;
            let url: Option<String> = row.try_get("url")?;
            let content: String = row.try_get("content").unwrap_or_default();
            let title: Option<String> = row.try_get("title")?;
            let page_count: Option<i64> = row.try_get("page_count")?;
            let duration_seconds: Option<i64> = row.try_get("duration_seconds")?;
            let transcript: Option<String> = row.try_get("transcript")?;

            let source = match source_type.as_str() {
                "pdf" => Source::Pdf {
                    path: path.unwrap_or_default(),
                    content,
                    page_count: page_count.unwrap_or(0) as u32,
                },
                "docx" => Source::Docx {
                    path: path.unwrap_or_default(),
                    content,
                },
                "web" => Source::Web {
                    url: url.unwrap_or_default(),
                    content,
                    title,
                },
                "audio" => Source::Audio {
                    path: path.unwrap_or_default(),
                    transcript,
                    duration_seconds: duration_seconds.map(|d| d as u32),
                },
                "video" => Source::Video {
                    path: path.unwrap_or_default(),
                    transcript,
                    duration_seconds: duration_seconds.map(|d| d as u32),
                },
                _ => Source::Text { content, title },
            };
            sources.push(source);
        }
        Ok(sources)
    }

    /// Generate an artifact from notebook sources
    pub async fn generate_artifact(
        &self,
        notebook_id: Uuid,
        artifact_type: ArtifactType,
    ) -> Result<Artifact> {
        let artifact_id = Uuid::new_v4();
        let now = Utc::now();

        // Insert artifact into database
        let artifact_type_str = match artifact_type {
            ArtifactType::MindMap => "mind_map",
            ArtifactType::AudioOverview => "audio_overview",
            ArtifactType::VideoOverview => "video_overview",
            ArtifactType::FlashcardDeck => "flashcard_deck",
            ArtifactType::Infographic => "infographic",
            ArtifactType::SlideDeck => "slide_deck",
            ArtifactType::Report => "report",
        };

        sqlx::query(
            "INSERT INTO artifacts (id, notebook_id, artifact_type, created_at)
             VALUES (?1, ?2, ?3, ?4)",
        )
        .bind(artifact_id.to_string())
        .bind(notebook_id.to_string())
        .bind(artifact_type_str)
        .bind(now)
        .execute(&self.pool)
        .await?;

        // Return artifact based on type
        let artifact = match artifact_type {
            ArtifactType::MindMap => Artifact::MindMap {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::AudioOverview => Artifact::AudioOverview {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::VideoOverview => Artifact::VideoOverview {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::FlashcardDeck => Artifact::FlashcardDeck {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::Infographic => Artifact::Infographic {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::SlideDeck => Artifact::SlideDeck {
                id: artifact_id,
                created_at: now,
            },
            ArtifactType::Report => Artifact::Report {
                id: artifact_id,
                created_at: now,
            },
        };

        Ok(artifact)
    }

    /// List all notebooks
    pub async fn list(&self) -> Result<Vec<Notebook>> {
        let rows = sqlx::query("SELECT id, title, description, tags, language, author, created_at, updated_at FROM notebooks ORDER BY created_at DESC")
            .fetch_all(&self.pool)
            .await?;

        let mut notebooks = Vec::new();
        for row in rows {
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            notebooks.push(Notebook {
                id: Uuid::parse_str(&row.get::<String, _>("id"))?,
                title: row.get("title"),
                sources: vec![],   // Sources loaded separately for performance
                artifacts: vec![], // Artifacts loaded separately for performance
                metadata: NotebookMetadata {
                    description: row.get("description"),
                    tags,
                    language: row.get("language"),
                    author: row.get("author"),
                },
                created_at: row.get("created_at"),
                updated_at: row.get("updated_at"),
            });
        }

        Ok(notebooks)
    }

    /// Get a specific notebook by ID
    pub async fn get(&self, id: Uuid) -> Result<Option<Notebook>> {
        let row = sqlx::query("SELECT id, title, description, tags, language, author, created_at, updated_at FROM notebooks WHERE id = ?1")
            .bind(id.to_string())
            .fetch_optional(&self.pool)
            .await?;

        if let Some(row) = row {
            let tags_json: String = row.get("tags");
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();

            Ok(Some(Notebook {
                id: Uuid::parse_str(&row.get::<String, _>("id"))?,
                title: row.get("title"),
                sources: vec![],   // Sources loaded separately for performance
                artifacts: vec![], // Artifacts loaded separately for performance
                metadata: NotebookMetadata {
                    description: row.get("description"),
                    tags,
                    language: row.get("language"),
                    author: row.get("author"),
                },
                created_at: row.get("created_at"),
                updated_at: row.get("updated_at"),
            }))
        } else {
            Ok(None)
        }
    }

    /// Update notebook metadata
    pub async fn update_metadata(
        &self,
        notebook_id: Uuid,
        metadata: NotebookMetadata,
    ) -> Result<()> {
        let tags_json = serde_json::to_string(&metadata.tags)?;

        sqlx::query(
            "UPDATE notebooks SET description = ?1, tags = ?2, language = ?3, author = ?4, updated_at = ?5 WHERE id = ?6"
        )
        .bind(&metadata.description)
        .bind(&tags_json)
        .bind(&metadata.language)
        .bind(&metadata.author)
        .bind(Utc::now())
        .bind(notebook_id.to_string())
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Delete a notebook
    pub async fn delete(&self, notebook_id: Uuid) -> Result<()> {
        sqlx::query("DELETE FROM notebooks WHERE id = ?1")
            .bind(notebook_id.to_string())
            .execute(&self.pool)
            .await?;

        Ok(())
    }
}

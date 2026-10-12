//! Flashcards & Quizzes Generation
//!
//! Generates interactive study aids with progress tracking.

use crate::ml::{TopicExtractionConfig, TopicModeler};
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use uuid::Uuid;

/// A deck of flashcards
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlashcardDeck {
    pub id: Uuid,
    pub cards: Vec<Flashcard>,
    pub difficulty: Difficulty,
    pub progress: FlashcardProgress,
}

/// Difficulty level
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
}

/// A single flashcard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Flashcard {
    pub id: Uuid,
    pub front: String,
    pub back: String,
    pub explanation: Option<String>,
    pub category: String,
    pub mastery_level: f64,
}

/// Progress tracking for flashcards
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlashcardProgress {
    pub total_cards: usize,
    pub mastered: usize,
    pub missed: usize,
    pub last_studied: DateTime<Utc>,
}

/// Configuration for flashcard generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FlashcardConfig {
    pub difficulty: Difficulty,
    pub prompt: Option<String>,
}

/// Result of studying a card
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum StudyResult {
    GotIt,
    MissedIt,
}

/// Generator for flashcards
pub struct FlashcardGenerator {
    pool: SqlitePool,
}

impl FlashcardGenerator {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    /// Generate flashcard deck from sources using topic modeling
    pub async fn generate(
        &self,
        sources: Vec<super::Source>,
        config: FlashcardConfig,
    ) -> Result<FlashcardDeck> {
        // Extract text from sources
        let combined_text: String = sources
            .iter()
            .map(|source| match source {
                super::Source::Pdf { content, .. } => content.clone(),
                super::Source::Docx { content, .. } => content.clone(),
                super::Source::Web { content, .. } => content.clone(),
                super::Source::Audio { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Video { transcript, .. } => transcript.clone().unwrap_or_default(),
                super::Source::Text { content, .. } => content.clone(),
            })
            .collect::<Vec<_>>()
            .join("\n\n");

        // Extract topics using ML module
        let topic_modeler = TopicModeler::new();
        let topic_config = TopicExtractionConfig::default();
        let topics = topic_modeler
            .extract_topics(&combined_text, topic_config)
            .await?;

        // Generate flashcards from topics
        let cards: Vec<Flashcard> = topics
            .iter()
            .map(|topic| {
                let keywords_str = topic.keywords.join(", ");
                Flashcard {
                    id: Uuid::new_v4(),
                    front: format!("What are the key concepts related to {}?", topic.label),
                    back: format!("Key concepts: {}", keywords_str),
                    explanation: Some(format!("Importance: {:.2}", topic.importance)),
                    category: topic.category.clone(),
                    mastery_level: 0.0,
                }
            })
            .collect();

        let deck_id = Uuid::new_v4();
        let total_cards = topics.len();

        // Initialize progress in database
        sqlx::query(
            "INSERT INTO flashcard_progress (deck_id, total_cards, mastered, missed, last_studied)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )
        .bind(deck_id.to_string())
        .bind(total_cards as i32)
        .bind(0)
        .bind(0)
        .bind(Utc::now())
        .execute(&self.pool)
        .await?;

        Ok(FlashcardDeck {
            id: deck_id,
            cards,
            difficulty: config.difficulty,
            progress: FlashcardProgress {
                total_cards,
                mastered: 0,
                missed: 0,
                last_studied: Utc::now(),
            },
        })
    }

    /// Update progress for a card with database persistence
    pub async fn update_progress(
        &self,
        deck_id: Uuid,
        _card_id: Uuid,
        result: StudyResult,
    ) -> Result<()> {
        let now = Utc::now();

        // Check if progress record exists
        let existing = sqlx::query_as::<_, (i32, i32, i32)>(
            "SELECT total_cards, mastered, missed FROM flashcard_progress WHERE deck_id = ?1",
        )
        .bind(deck_id.to_string())
        .fetch_optional(&self.pool)
        .await?;

        match existing {
            Some((_total_cards, mastered, missed)) => {
                let (new_mastered, new_missed) = match result {
                    StudyResult::GotIt => (mastered + 1, missed),
                    StudyResult::MissedIt => (mastered, missed + 1),
                };

                sqlx::query(
                    "UPDATE flashcard_progress SET mastered = ?1, missed = ?2, last_studied = ?3 WHERE deck_id = ?4"
                )
                .bind(new_mastered)
                .bind(new_missed)
                .bind(now)
                .bind(deck_id.to_string())
                .execute(&self.pool)
                .await?;
            }
            None => {
                let (mastered, missed) = match result {
                    StudyResult::GotIt => (1, 0),
                    StudyResult::MissedIt => (0, 1),
                };

                sqlx::query(
                    "INSERT INTO flashcard_progress (deck_id, total_cards, mastered, missed, last_studied)
                     VALUES (?1, ?2, ?3, ?4, ?5)"
                )
                .bind(deck_id.to_string())
                .bind(0) // total_cards will be updated when deck is generated
                .bind(mastered)
                .bind(missed)
                .bind(now)
                .execute(&self.pool)
                .await?;
            }
        }

        Ok(())
    }

    /// Export deck as CSV
    pub async fn export_csv(&self, deck: &FlashcardDeck) -> Result<String> {
        let mut csv = String::from("Front,Back,Explanation,Category,Mastery\n");

        for card in &deck.cards {
            let front = card.front.replace(',', "\\,");
            let back = card.back.replace(',', "\\,");
            let explanation = card
                .explanation
                .as_ref()
                .map(|e| e.replace(',', "\\,"))
                .unwrap_or_default();
            let category = card.category.replace(',', "\\,");

            csv.push_str(&format!(
                "{},{},{},{},{}\n",
                front, back, explanation, category, card.mastery_level
            ));
        }

        Ok(csv)
    }
}

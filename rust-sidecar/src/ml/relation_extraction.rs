//! Relation Extraction Module
//!
//! Extracts relationships between concepts for mind map generation.
//! Aligns with AssociationType from long_term_memory.

use anyhow::Result;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Type of relation between concepts
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RelationType {
    /// Part of (A is part of B)
    PartOf,
    /// Related to (A is related to B)
    Related,
    /// Causes (A causes B)
    Causes,
    /// Influences (A influences B)
    Influences,
    /// Contradicts (A contradicts B)
    Contradicts,
    /// Supports (A supports B)
    Supports,
    /// Similar to (A is similar to B)
    Similar,
}

/// A relation between two concepts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relation {
    pub from: Uuid,
    pub to: Uuid,
    pub relation_type: RelationType,
    pub strength: f64,
    pub context: String,
}

/// Configuration for relation extraction
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationExtractionConfig {
    pub min_confidence: f64,
    pub max_relations_per_topic: usize,
}

impl Default for RelationExtractionConfig {
    fn default() -> Self {
        Self {
            min_confidence: 0.5,
            max_relations_per_topic: 5,
        }
    }
}

/// Relation extractor
pub struct RelationExtractor;

impl RelationExtractor {
    pub fn new() -> Self {
        Self
    }

    /// Extract relations from text using co-occurrence analysis
    pub async fn extract_relations(
        &self,
        text: &str,
        topics: Vec<super::topic_modeling::Topic>,
        config: RelationExtractionConfig,
    ) -> Result<Vec<Relation>> {
        let mut relations = Vec::new();
        let text_lower = text.to_lowercase();

        // Generate UUIDs for each topic
        let topic_uuids: Vec<Uuid> = topics.iter().map(|_| Uuid::new_v4()).collect();

        // Analyze co-occurrence of topic keywords in text
        for (i, topic_a) in topics.iter().enumerate() {
            for (j, topic_b) in topics.iter().enumerate() {
                if i >= j {
                    continue; // Avoid duplicates and self-relations
                }

                // Check if keywords from both topics appear near each other
                let co_occurrence_count =
                    count_co_occurrences(&text_lower, &topic_a.keywords, &topic_b.keywords);

                if co_occurrence_count > 0 {
                    let strength = (co_occurrence_count as f64 / text.len() as f64) * 100.0;

                    if strength >= config.min_confidence {
                        let relation_type =
                            infer_relation_type(&text_lower, &topic_a.keywords, &topic_b.keywords);

                        relations.push(Relation {
                            from: topic_uuids[i],
                            to: topic_uuids[j],
                            relation_type,
                            strength,
                            context: format!("Co-occurrence: {} times", co_occurrence_count),
                        });
                    }
                }
            }
        }

        // Limit relations per topic
        relations.sort_by(|a, b| {
            b.strength
                .partial_cmp(&a.strength)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        relations.truncate(config.max_relations_per_topic * topics.len());

        Ok(relations)
    }
}

impl Default for RelationExtractor {
    fn default() -> Self {
        Self::new()
    }
}

/// Count co-occurrences of keywords from two topics
fn count_co_occurrences(text: &str, keywords_a: &[String], keywords_b: &[String]) -> usize {
    let mut count = 0;
    let sentences: Vec<&str> = text.split(&['.', '!', '?'][..]).collect();

    for sentence in sentences {
        let sentence_lower = sentence.to_lowercase();
        let has_a = keywords_a.iter().any(|kw| sentence_lower.contains(kw));
        let has_b = keywords_b.iter().any(|kw| sentence_lower.contains(kw));

        if has_a && has_b {
            count += 1;
        }
    }

    count
}

/// Infer relation type based on textual patterns
fn infer_relation_type(text: &str, _keywords_a: &[String], _keywords_b: &[String]) -> RelationType {
    let text_lower = text.to_lowercase();

    // Check for causal patterns
    let causal_patterns = ["causes", "leads to", "results in", "because", "therefore"];
    if causal_patterns.iter().any(|p| text_lower.contains(p)) {
        return RelationType::Causes;
    }

    // Check for support patterns
    let support_patterns = ["supports", "enables", "helps", "allows"];
    if support_patterns.iter().any(|p| text_lower.contains(p)) {
        return RelationType::Supports;
    }

    // Check for contrast patterns
    let contrast_patterns = ["however", "but", "although", "unlike", "versus"];
    if contrast_patterns.iter().any(|p| text_lower.contains(p)) {
        return RelationType::Contradicts;
    }

    // Check for part-of patterns
    let part_of_patterns = ["part of", "component of", "element of", "section of"];
    if part_of_patterns.iter().any(|p| text_lower.contains(p)) {
        return RelationType::PartOf;
    }

    // Default to related
    RelationType::Related
}

// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Project Knowledge Base - Autonomous documentation awareness system
//!
//! This module implements:
//! - Automatic scanning and indexing of all project documentation
//! - Knowledge graph construction (docs ↔ code ↔ architecture)
//! - Context-aware retrieval for autonomous decision making
//! - Document type classification and priority scoring
//! - Integration with agent systems for informed code evolution
//!
//! The Knowledge Base ensures the autonomous agent:
//! 1. Knows ALL project documentation before making decisions
//! 2. Validates code changes against documented constraints
//! 3. Consults architecture/privacacy/roadmap docs when relevant
//! 4. Never violates LocalFirst or privacy principles

use crate::error::Result;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;
use walkdir::WalkDir;

// ============================================================================
// DATA STRUCTURES
// ============================================================================

/// Document classification types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum DocCategory {
    Architecture,
    Privacy,
    Business,
    Roadmap,
    Legal,
    Pitch,
    RustSidecar,
    Api,
    Guide,
    Other,
}

impl std::fmt::Display for DocCategory {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DocCategory::Architecture => write!(f, "Architecture"),
            DocCategory::Privacy => write!(f, "Privacy"),
            DocCategory::Business => write!(f, "Business"),
            DocCategory::Roadmap => write!(f, "Roadmap"),
            DocCategory::Legal => write!(f, "Legal"),
            DocCategory::Pitch => write!(f, "Pitch"),
            DocCategory::RustSidecar => write!(f, "RustSidecar"),
            DocCategory::Api => write!(f, "Api"),
            DocCategory::Guide => write!(f, "Guide"),
            DocCategory::Other => write!(f, "Other"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocEntry {
    pub id: String,
    pub path: String,
    pub filename: String,
    pub category: DocCategory,
    pub title: String,
    pub summary: String,
    pub content: String,
    pub topics: Vec<String>,
    pub relevant_modules: Vec<String>,
    pub last_modified: String,
    pub priority: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeLink {
    pub doc_id: String,
    pub module_path: String,
    pub relevance: f64,
    pub relationship: LinkRelationship,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LinkRelationship {
    Implements,
    Documents,
    Constrains,
    References,
    Describes,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocQuery {
    pub keywords: Vec<String>,
    pub categories: Option<Vec<DocCategory>>,
    pub modules: Option<Vec<String>>,
    pub max_results: usize,
    pub min_priority: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocSearchResult {
    pub doc: DocEntry,
    pub relevance_score: f64,
    pub matching_topics: Vec<String>,
    pub matched_keywords: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KnowledgeBaseStatus {
    pub total_documents: usize,
    pub categories: HashMap<String, usize>,
    pub total_topics: usize,
    pub knowledge_links: usize,
    pub last_scan: String,
    pub scan_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionContext {
    pub topic: String,
    pub relevant_docs: Vec<DocEntry>,
    pub relevant_links: Vec<KnowledgeLink>,
    pub architectural_constraints: Vec<String>,
    pub privacy_requirements: Vec<String>,
    pub business_rules: Vec<String>,
}

impl DecisionContext {
    pub fn has_violations(&self) -> bool {
        !self.architectural_constraints.is_empty() || !self.privacy_requirements.is_empty()
    }

    pub fn summary(&self) -> String {
        let mut parts = vec![format!("Context: {}", self.topic)];
        if !self.architectural_constraints.is_empty() {
            parts.push(format!(
                "Constraints: {}",
                self.architectural_constraints.join(", ")
            ));
        }
        if !self.privacy_requirements.is_empty() {
            parts.push(format!("Privacy: {}", self.privacy_requirements.join(", ")));
        }
        if !self.business_rules.is_empty() {
            parts.push(format!("Rules: {}", self.business_rules.join(", ")));
        }
        parts.push(format!("Docs consulted: {}", self.relevant_docs.len()));
        parts.join("\n")
    }
}

// ============================================================================
// MAIN KNOWLEDGE BASE ENGINE
// ============================================================================

pub struct ProjectKnowledgeBase {
    documents: Vec<DocEntry>,
    links: Vec<KnowledgeLink>,
    topic_index: HashMap<String, Vec<usize>>,
    module_index: HashMap<String, Vec<usize>>,
    project_root: PathBuf,
    cache: Arc<RwLock<HashMap<String, Vec<DocSearchResult>>>>,
}

impl Default for ProjectKnowledgeBase {
    fn default() -> Self {
        Self::new()
    }
}

impl ProjectKnowledgeBase {
    pub fn new() -> Self {
        let project_root = Self::detect_project_root().unwrap_or_else(|| PathBuf::from("."));
        Self {
            documents: Vec::new(),
            links: Vec::new(),
            topic_index: HashMap::new(),
            module_index: HashMap::new(),
            project_root,
            cache: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    fn detect_project_root() -> Option<PathBuf> {
        let mut current = std::env::current_dir().ok()?;
        loop {
            if current.join("Cargo.toml").exists() || current.join(".git").exists() {
                return Some(current);
            }
            if current
                .file_name()
                .map(|n| n == "rust-sidecar")
                .unwrap_or(false)
            {
                if let Some(parent) = current.parent() {
                    return Some(parent.to_path_buf());
                }
            }
            if !current.pop() {
                break;
            }
        }
        std::env::current_dir().ok()
    }

    pub async fn scan_project(&mut self) -> Result<KnowledgeBaseStatus> {
        let start = std::time::Instant::now();
        self.documents.clear();
        self.links.clear();
        self.topic_index.clear();
        self.module_index.clear();

        let mut categories_count: HashMap<String, usize> = HashMap::new();
        let mut total_topics = 0;

        // Scan markdown files in project root
        let md_files = self.find_markdown_files(&self.project_root)?;

        for file_path in md_files {
            if let Ok(entry) = self.process_document(&file_path).await {
                categories_count.insert(
                    entry.category.to_string(),
                    categories_count
                        .get(&entry.category.to_string())
                        .unwrap_or(&0)
                        + 1,
                );
                total_topics += entry.topics.len();

                let doc_index = self.documents.len();
                self.documents.push(entry.clone());

                // Update topic index
                for topic in &entry.topics {
                    self.topic_index
                        .entry(topic.clone())
                        .or_default()
                        .push(doc_index);
                }

                // Update module index
                for module in &entry.relevant_modules {
                    self.module_index
                        .entry(module.clone())
                        .or_default()
                        .push(doc_index);
                }
            }
        }

        // Generate knowledge links
        self.generate_knowledge_links();

        let duration = start.elapsed();

        Ok(KnowledgeBaseStatus {
            total_documents: self.documents.len(),
            categories: categories_count,
            total_topics,
            knowledge_links: self.links.len(),
            last_scan: chrono::Utc::now().to_rfc3339(),
            scan_duration_ms: duration.as_millis() as u64,
        })
    }

    /// Find all markdown files in project
    fn find_markdown_files(&self, root: &Path) -> Result<Vec<PathBuf>> {
        let mut md_files = Vec::new();

        for entry in WalkDir::new(root)
            .max_depth(3)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            if path.extension().map(|ext| ext == "md").unwrap_or(false) {
                // Skip node_modules and target directories
                let path_str = path.to_string_lossy();
                if !path_str.contains("node_modules") && !path_str.contains("target") {
                    md_files.push(path.to_path_buf());
                }
            }
        }

        Ok(md_files)
    }

    /// Process a single document
    async fn process_document(&self, file_path: &Path) -> Result<DocEntry> {
        let content = fs::read_to_string(file_path)?;
        let filename = file_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("unknown")
            .to_string();

        let relative_path = file_path
            .strip_prefix(&self.project_root)
            .unwrap_or(file_path)
            .to_string_lossy()
            .to_string();

        let category = self.classify_document(&filename, &content);
        let (title, summary) = self.extract_title_and_summary(&content);
        let topics = self.extract_topics(&content);
        let relevant_modules = self.extract_relevant_modules(&content);
        let priority = self.calculate_priority(&category, &topics);

        let metadata = fs::metadata(file_path)?;
        let last_modified = chrono::DateTime::<chrono::Utc>::from(
            metadata.modified().unwrap_or(std::time::SystemTime::now()),
        )
        .to_rfc3339();

        Ok(DocEntry {
            id: format!("doc-{}", uuid::Uuid::new_v4()),
            path: relative_path,
            filename,
            category,
            title,
            summary,
            content,
            topics,
            relevant_modules,
            last_modified,
            priority,
        })
    }

    /// Classify document type
    fn classify_document(&self, filename: &str, content: &str) -> DocCategory {
        let content_lower = content.to_lowercase();
        let filename_lower = filename.to_lowercase();

        if filename_lower.contains("architecture") || content_lower.contains("arquitectura") {
            DocCategory::Architecture
        } else if filename_lower.contains("privacy")
            || filename_lower.contains("privacidad")
            || content_lower.contains("gdpr")
        {
            DocCategory::Privacy
        } else if filename_lower.contains("business")
            || filename_lower.contains("negocio")
            || content_lower.contains("monetización")
        {
            DocCategory::Business
        } else if filename_lower.contains("roadmap")
            || filename_lower.contains("hoja de ruta")
            || filename_lower.contains("plan")
        {
            DocCategory::Roadmap
        } else if filename_lower.contains("legal")
            || filename_lower.contains("terminos")
            || filename_lower.contains("condiciones")
        {
            DocCategory::Legal
        } else if filename_lower.contains("pitch") || filename_lower.contains("demo") {
            DocCategory::Pitch
        } else if filename_lower.contains("rust") || filename_lower.contains("sidecar") {
            DocCategory::RustSidecar
        } else if filename_lower.contains("api") || content_lower.contains("endpoint") {
            DocCategory::Api
        } else if filename_lower.contains("guide")
            || filename_lower.contains("tutorial")
            || filename_lower.contains("setup")
        {
            DocCategory::Guide
        } else {
            DocCategory::Other
        }
    }

    /// Extract title and summary from document
    fn extract_title_and_summary(&self, content: &str) -> (String, String) {
        let lines: Vec<&str> = content.lines().collect();

        // First heading as title
        let title = lines
            .iter()
            .find(|line| line.starts_with('#'))
            .map(|line| line.trim_start_matches('#').trim())
            .unwrap_or("Untitled")
            .to_string();

        // First paragraph as summary
        let summary = lines
            .iter()
            .skip_while(|line| line.starts_with('#') || line.trim().is_empty())
            .take_while(|line| !line.starts_with('#') && !line.trim().is_empty())
            .map(|line| line.trim())
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(200)
            .collect::<String>();

        (title, summary)
    }

    /// Extract topics from document
    fn extract_topics(&self, content: &str) -> Vec<String> {
        let mut topics = Vec::new();

        // Common technical terms in ByeBut
        let topic_keywords = vec![
            "curfew",
            "habit",
            "xp",
            "co2",
            "policy",
            "auth",
            "relay",
            "localfirst",
            "encryption",
            "websocket",
            "database",
            "supabase",
            "rust",
            "typescript",
            "react",
            "testing",
            "deployment",
            "security",
            "performance",
            "monitoring",
            "logging",
        ];

        let content_lower = content.to_lowercase();
        for keyword in topic_keywords {
            if content_lower.contains(keyword) {
                topics.push(keyword.to_string());
            }
        }

        topics
    }

    /// Extract relevant modules from document
    fn extract_relevant_modules(&self, content: &str) -> Vec<String> {
        let mut modules = Vec::new();

        // Rust module patterns
        let rust_patterns = vec![
            "curfew_engine",
            "habit_tracker",
            "xp_calculator",
            "co2_tracker",
            "policy_validator",
            "blind_relay",
            "autonomous",
            "extraordinary",
        ];

        let content_lower = content.to_lowercase();
        for pattern in rust_patterns {
            if content_lower.contains(pattern) {
                modules.push(format!("src/modules/{}", pattern));
            }
        }

        modules
    }

    /// Calculate document priority
    fn calculate_priority(&self, category: &DocCategory, topics: &[String]) -> f64 {
        let base_priority = match category {
            DocCategory::Architecture => 0.9,
            DocCategory::Privacy => 0.95,
            DocCategory::Roadmap => 0.85,
            DocCategory::Business => 0.8,
            DocCategory::RustSidecar => 0.9,
            DocCategory::Api => 0.75,
            DocCategory::Guide => 0.7,
            _ => 0.6,
        };

        // Boost priority for documents with many topics
        let topic_boost = (topics.len() as f64 * 0.02).min(0.1);

        (base_priority + topic_boost).min(1.0)
    }

    /// Generate knowledge graph links
    fn generate_knowledge_links(&mut self) {
        // Simple linking based on shared topics
        for (i, doc_i) in self.documents.iter().enumerate() {
            for (j, doc_j) in self.documents.iter().enumerate() {
                if i >= j {
                    continue;
                }

                // Check for shared topics
                let shared_topics: Vec<_> = doc_i
                    .topics
                    .iter()
                    .filter(|t| doc_j.topics.contains(t))
                    .collect();

                if !shared_topics.is_empty() {
                    let relevance = shared_topics.len() as f64 / doc_i.topics.len().max(1) as f64;

                    self.links.push(KnowledgeLink {
                        doc_id: doc_i.id.clone(),
                        module_path: doc_j.path.clone(),
                        relevance,
                        relationship: LinkRelationship::References,
                    });
                }

                // Check for module relationships
                for module in &doc_i.relevant_modules {
                    if doc_j.path.contains(module) || doc_j.filename.contains(module) {
                        self.links.push(KnowledgeLink {
                            doc_id: doc_i.id.clone(),
                            module_path: module.clone(),
                            relevance: 0.8,
                            relationship: LinkRelationship::Documents,
                        });
                    }
                }
            }
        }
    }

    /// Query knowledge base
    pub async fn query(&self, query: DocQuery) -> Result<Vec<DocSearchResult>> {
        let cache_key = format!("{:?}-{:?}", query.keywords, query.categories);

        // Check cache first
        {
            let cache_read = self.cache.read().await;
            if let Some(cached) = cache_read.get(&cache_key) {
                return Ok(cached.clone());
            }
        }

        let mut results = Vec::new();

        for doc in self.documents.iter() {
            // Check category filter
            if let Some(ref categories) = query.categories {
                if !categories.contains(&doc.category) {
                    continue;
                }
            }

            // Check module filter
            if let Some(ref modules) = query.modules {
                if !modules.iter().any(|m| doc.relevant_modules.contains(m)) {
                    continue;
                }
            }

            // Check priority filter
            if doc.priority < query.min_priority {
                continue;
            }

            // Calculate relevance score
            let mut relevance_score = 0.0;
            let mut matching_topics = Vec::new();
            let mut matched_keywords = Vec::new();

            for keyword in &query.keywords {
                let keyword_lower = keyword.to_lowercase();

                // Check in title
                if doc.title.to_lowercase().contains(&keyword_lower) {
                    relevance_score += 0.3;
                    matched_keywords.push(keyword.clone());
                }

                // Check in summary
                if doc.summary.to_lowercase().contains(&keyword_lower) {
                    relevance_score += 0.2;
                    if !matched_keywords.contains(keyword) {
                        matched_keywords.push(keyword.clone());
                    }
                }

                // Check in topics
                for topic in &doc.topics {
                    if topic.to_lowercase().contains(&keyword_lower) {
                        relevance_score += 0.25;
                        if !matching_topics.contains(topic) {
                            matching_topics.push(topic.clone());
                        }
                    }
                }

                // Check in content (weighted less)
                if doc.content.to_lowercase().contains(&keyword_lower) {
                    relevance_score += 0.1;
                }
            }

            // Boost by document priority
            relevance_score *= doc.priority;

            if relevance_score > 0.1 {
                results.push(DocSearchResult {
                    doc: doc.clone(),
                    relevance_score,
                    matching_topics,
                    matched_keywords,
                });
            }
        }

        // Sort by relevance and limit results
        results.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        results.truncate(query.max_results);

        // Cache results
        let mut cache_write = self.cache.write().await;
        cache_write.insert(cache_key, results.clone());

        Ok(results)
    }

    /// Get decision context for a topic
    pub async fn get_decision_context(&self, topic: &str) -> Result<DecisionContext> {
        let query = DocQuery {
            keywords: vec![topic.to_string()],
            categories: None,
            modules: None,
            max_results: 10,
            min_priority: 0.5,
        };

        let search_results = self.query(query).await?;

        let relevant_docs = search_results
            .into_iter()
            .map(|r| r.doc)
            .collect::<Vec<DocEntry>>();

        let relevant_links = self
            .links
            .iter()
            .filter(|link| link.doc_id.contains(topic) || link.module_path.contains(topic))
            .cloned()
            .collect::<Vec<KnowledgeLink>>();

        let architectural_constraints = relevant_docs
            .iter()
            .filter(|doc| doc.category == DocCategory::Architecture)
            .map(|doc| doc.summary.clone())
            .collect::<Vec<String>>();

        let privacy_requirements = relevant_docs
            .iter()
            .filter(|doc| doc.category == DocCategory::Privacy)
            .map(|doc| doc.summary.clone())
            .collect::<Vec<String>>();

        let business_rules = relevant_docs
            .iter()
            .filter(|doc| doc.category == DocCategory::Business)
            .map(|doc| doc.summary.clone())
            .collect::<Vec<String>>();

        Ok(DecisionContext {
            topic: topic.to_string(),
            relevant_docs,
            relevant_links,
            architectural_constraints,
            privacy_requirements,
            business_rules,
        })
    }

    /// Get knowledge base status
    pub fn get_status(&self) -> KnowledgeBaseStatus {
        let mut categories_count: HashMap<String, usize> = HashMap::new();
        for doc in &self.documents {
            *categories_count
                .entry(doc.category.to_string())
                .or_insert(0) += 1;
        }

        KnowledgeBaseStatus {
            total_documents: self.documents.len(),
            categories: categories_count,
            total_topics: self.topic_index.len(),
            knowledge_links: self.links.len(),
            last_scan: chrono::Utc::now().to_rfc3339(),
            scan_duration_ms: 0,
        }
    }
}

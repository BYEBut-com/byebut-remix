//! Natural Language Processor - Query understanding for code search
//!
//! This module implements:
//! - Natural language query parsing and understanding
//! - Intent extraction (find implementation, trace flow, etc.)
//! - Entity recognition (function names, file paths, etc.)
//! - Query transformation to structured search
//! - Multi-language support (Spanish, English)
//! - Fallback to keyword search when NL understanding fails

use crate::autonomous_legacy::autonomous::deep_search_engine::{QueryIntent, StructuredQuery, CodeNodeType, RelationshipType, TemporalConstraint};
use crate::autonomous_legacy::autonomous::code_parser::ProgrammingLanguage;
use crate::error::{Result, SidecarError};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use regex::Regex;

/// Natural language processor configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NLProcessorConfig {
    pub primary_language: Language,
    pub enable_fuzzy_matching: bool,
    pub enable_synonym_expansion: bool,
    pub max_query_length: usize,
}

impl Default for NLProcessorConfig {
    fn default() -> Self {
        Self {
            primary_language: Language::Spanish,
            enable_fuzzy_matching: true,
            enable_synonym_expansion: true,
            max_query_length: 500,
        }
    }
}

/// Supported languages for NL processing
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum Language {
    Spanish,
    English,
    AutoDetect,
}

/// Natural language processor
pub struct NaturalLanguageProcessor {
    config: NLProcessorConfig,
    intent_patterns: HashMap<Language, Vec<IntentPattern>>,
    entity_patterns: HashMap<Language, Vec<EntityPattern>>,
}

/// Intent pattern for matching user queries
#[derive(Debug, Clone)]
struct IntentPattern {
    pattern: Regex,
    intent: QueryIntent,
    confidence: f32,
}

/// Entity pattern for extracting specific information
#[derive(Debug, Clone)]
struct EntityPattern {
    pattern: Regex,
    entity_type: EntityType,
}

/// Entity type extracted from query
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum EntityType {
    FunctionName,
    ClassName,
    FileName,
    FilePath,
    VariableName,
    TableName,
    Endpoint,
    Contract,
    Language,
    Date,
    Number,
}

/// Parsed query result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParsedQuery {
    pub original_query: String,
    pub detected_language: Language,
    pub intent: QueryIntent,
    pub entities: Vec<ExtractedEntity>,
    pub confidence: f32,
    pub structured_query: StructuredQuery,
}

/// Extracted entity from query
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedEntity {
    pub entity_type: EntityType,
    pub value: String,
    pub start_position: usize,
    pub end_position: usize,
    pub confidence: f32,
}

impl NaturalLanguageProcessor {
    /// Create new natural language processor
    pub fn new(config: NLProcessorConfig) -> Self {
        let mut processor = Self {
            config: config.clone(),
            intent_patterns: HashMap::new(),
            entity_patterns: HashMap::new(),
        };
        
        processor.initialize_patterns();
        processor
    }

    /// Initialize intent and entity patterns
    fn initialize_patterns(&mut self) {
        // Spanish intent patterns
        let spanish_intents = vec![
            // Find implementation
            IntentPattern {
                pattern: Regex::new(r"(?i)(dónde|donde|ubicación|ubicar|encontrar|implementación|código|función)").unwrap(),
                intent: QueryIntent::FindImplementation,
                confidence: 0.9,
            },
            // Trace data flow
            IntentPattern {
                pattern: Regex::new(r"(?i)(flujo|flow|trazar|trace|recorrido|camino|ruta|ejecución)").unwrap(),
                intent: QueryIntent::TraceDataFlow,
                confidence: 0.85,
            },
            // Find dependencies
            IntentPattern {
                pattern: Regex::new(r"(?i)(dependencia|dependency|import|require|usa|usar|utiliza)").unwrap(),
                intent: QueryIntent::FindDependencies,
                confidence: 0.8,
            },
            // Locate contract
            IntentPattern {
                pattern: Regex::new(r"(?i)(contrato|contract|validación|verificar|cumplimiento|invariante)").unwrap(),
                intent: QueryIntent::LocateContract,
                confidence: 0.85,
            },
            // Historical analysis
            IntentPattern {
                pattern: Regex::new(r"(?i)(histórico|historial|antes|anterior|previo|versión|cambio|evolución)").unwrap(),
                intent: QueryIntent::HistoricalAnalysis,
                confidence: 0.8,
            },
        ];
        
        self.intent_patterns.insert(Language::Spanish, spanish_intents);
        
        // English intent patterns
        let english_intents = vec![
            IntentPattern {
                pattern: Regex::new(r"(?i)(where|find|locate|implementation|code|function)").unwrap(),
                intent: QueryIntent::FindImplementation,
                confidence: 0.9,
            },
            IntentPattern {
                pattern: Regex::new(r"(?i)(flow|trace|path|execution|call stack)").unwrap(),
                intent: QueryIntent::TraceDataFlow,
                confidence: 0.85,
            },
            IntentPattern {
                pattern: Regex::new(r"(?i)(dependency|import|require|uses|utilize)").unwrap(),
                intent: QueryIntent::FindDependencies,
                confidence: 0.8,
            },
            IntentPattern {
                pattern: Regex::new(r"(?i)(contract|validation|verify|compliance|invariant)").unwrap(),
                intent: QueryIntent::LocateContract,
                confidence: 0.85,
            },
            IntentPattern {
                pattern: Regex::new(r"(?i)(historical|history|before|previous|version|change|evolution)").unwrap(),
                intent: QueryIntent::HistoricalAnalysis,
                confidence: 0.8,
            },
        ];
        
        self.intent_patterns.insert(Language::English, english_intents);
        
        // Spanish entity patterns
        let spanish_entities = vec![
            EntityPattern {
                pattern: Regex::new(r"(?i)(función|fn|def|function)\s+(\w+)").unwrap(),
                entity_type: EntityType::FunctionName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(clase|class|struct)\s+(\w+)").unwrap(),
                entity_type: EntityType::ClassName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(archivo|file)\s+([/\w\.]+)").unwrap(),
                entity_type: EntityType::FileName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(tabla|table)\s+(\w+)").unwrap(),
                entity_type: EntityType::TableName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(endpoint|ruta|route)\s+([/\w]+)").unwrap(),
                entity_type: EntityType::Endpoint,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(rust|typescript|javascript|python|sql)").unwrap(),
                entity_type: EntityType::Language,
            },
        ];
        
        self.entity_patterns.insert(Language::Spanish, spanish_entities);
        
        // English entity patterns
        let english_entities = vec![
            EntityPattern {
                pattern: Regex::new(r"(?i)(function|fn|def)\s+(\w+)").unwrap(),
                entity_type: EntityType::FunctionName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(class|struct)\s+(\w+)").unwrap(),
                entity_type: EntityType::ClassName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(file)\s+([/\w\.]+)").unwrap(),
                entity_type: EntityType::FileName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(table)\s+(\w+)").unwrap(),
                entity_type: EntityType::TableName,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(endpoint|route)\s+([/\w]+)").unwrap(),
                entity_type: EntityType::Endpoint,
            },
            EntityPattern {
                pattern: Regex::new(r"(?i)(rust|typescript|javascript|python|sql)").unwrap(),
                entity_type: EntityType::Language,
            },
        ];
        
        self.entity_patterns.insert(Language::English, english_entities);
    }

    /// Process natural language query
    pub fn process_query(&self, query: &str) -> Result<ParsedQuery> {
        // Validate query length
        if query.len() > self.config.max_query_length {
            return Err(SidecarError::validation(format!(
                "Query too long: {} characters (max: {})",
                query.len(),
                self.config.max_query_length
            )));
        }

        // Detect language
        let detected_language = self.detect_language(query);
        
        // Extract intent
        let intent = self.extract_intent(query, &detected_language)?;
        
        // Extract entities
        let entities = self.extract_entities(query, &detected_language)?;
        
        // Build structured query
        let structured_query = self.build_structured_query(query, &intent, &entities, &detected_language)?;
        
        // Calculate confidence
        let confidence = self.calculate_confidence(&intent, &entities);
        
        Ok(ParsedQuery {
            original_query: query.to_string(),
            detected_language,
            intent,
            entities,
            confidence,
            structured_query,
        })
    }

    /// Detect language of query
    fn detect_language(&self, query: &str) -> Language {
        if self.config.primary_language != Language::AutoDetect {
            return self.config.primary_language.clone();
        }
        
        // Simple language detection based on common words
        let spanish_indicators = ["dónde", "donde", "cómo", "como", "cuál", "cual", "para", "con", "sin"];
        let english_indicators = ["where", "how", "which", "for", "with", "without"];
        
        let query_lower = query.to_lowercase();
        let spanish_count = spanish_indicators.iter().filter(|&word| query_lower.contains(word)).count();
        let english_count = english_indicators.iter().filter(|&word| query_lower.contains(word)).count();
        
        if spanish_count > english_count {
            Language::Spanish
        } else if english_count > spanish_count {
            Language::English
        } else {
            Language::Spanish // Default to Spanish
        }
    }

    /// Extract intent from query
    fn extract_intent(&self, query: &str, language: &Language) -> Result<QueryIntent> {
        let patterns = self.intent_patterns.get(language)
            .ok_or_else(|| SidecarError::validation("Language not supported"))?;
        
        let mut best_intent = QueryIntent::Unknown;
        let mut best_confidence = 0.0;
        
        for pattern in patterns {
            if pattern.pattern.is_match(query) {
                if pattern.confidence > best_confidence {
                    best_confidence = pattern.confidence;
                    best_intent = pattern.intent.clone();
                }
            }
        }
        
        Ok(best_intent)
    }

    /// Extract entities from query
    fn extract_entities(&self, query: &str, language: &Language) -> Result<Vec<ExtractedEntity>> {
        let patterns = self.entity_patterns.get(language)
            .ok_or_else(|| SidecarError::validation("Language not supported"))?;
        
        let mut entities = Vec::new();
        
        for pattern in patterns {
            for captures in pattern.pattern.captures_iter(query) {
                if let Some(entity_match) = captures.get(2) {
                    let entity = ExtractedEntity {
                        entity_type: pattern.entity_type.clone(),
                        value: entity_match.as_str().to_string(),
                        start_position: entity_match.start(),
                        end_position: entity_match.end(),
                        confidence: 0.8,
                    };
                    entities.push(entity);
                }
            }
        }
        
        Ok(entities)
    }

    /// Build structured query from parsed information
    fn build_structured_query(
        &self,
        query: &str,
        intent: &QueryIntent,
        entities: &[ExtractedEntity],
        _language: &Language,
    ) -> Result<StructuredQuery> {
        // Extract search terms (words not captured as entities)
        let search_terms = self.extract_search_terms(query, entities);
        
        // Determine node types based on intent and entities
        let node_types = self.determine_node_types(intent, entities);
        
        // Determine languages from entities
        let languages = self.determine_languages(entities);
        
        // Determine relationship types based on intent
        let relationship_types = self.determine_relationship_types(intent);
        
        // Extract file patterns from entities
        let file_patterns = self.extract_file_patterns(entities);
        
        // Extract temporal constraints
        let temporal_constraint = self.extract_temporal_constraint(entities);
        
        Ok(StructuredQuery {
            search_terms,
            node_types,
            languages,
            relationship_types,
            file_patterns,
            temporal_constraint,
        })
    }

    /// Extract search terms from query
    fn extract_search_terms(&self, query: &str, entities: &[ExtractedEntity]) -> Vec<String> {
        let mut search_terms = Vec::new();
        
        // Simple tokenization, filtering out entities
        let words: Vec<&str> = query.split_whitespace().collect();
        
        for word in words {
            let word_lower = word.to_lowercase();
            
            // Skip if this word is part of an entity
            let is_part_of_entity = entities.iter().any(|entity| {
                word_lower.contains(&entity.value.to_lowercase()) ||
                entity.value.to_lowercase().contains(&word_lower)
            });
            
            if !is_part_of_entity && word.len() > 2 {
                search_terms.push(word_lower);
            }
        }
        
        search_terms
    }

    /// Determine node types based on intent and entities
    fn determine_node_types(&self, intent: &QueryIntent, entities: &[ExtractedEntity]) -> Vec<CodeNodeType> {
        let mut node_types = Vec::new();
        
        // Add node types based on entities
        for entity in entities {
            match entity.entity_type {
                EntityType::FunctionName => {
                    if !node_types.contains(&CodeNodeType::Function) {
                        node_types.push(CodeNodeType::Function);
                    }
                }
                EntityType::ClassName => {
                    if !node_types.contains(&CodeNodeType::Class) {
                        node_types.push(CodeNodeType::Class);
                    }
                }
                EntityType::FileName => {
                    if !node_types.contains(&CodeNodeType::Module) {
                        node_types.push(CodeNodeType::Module);
                    }
                }
                _ => {}
            }
        }
        
        // Add node types based on intent
        match intent {
            QueryIntent::FindImplementation => {
                if node_types.is_empty() {
                    node_types.push(CodeNodeType::Function);
                    node_types.push(CodeNodeType::Class);
                }
            }
            QueryIntent::TraceDataFlow => {
                node_types.push(CodeNodeType::Function);
            }
            QueryIntent::FindDependencies => {
                node_types.push(CodeNodeType::Module);
            }
            _ => {}
        }
        
        node_types
    }

    /// Determine languages from entities
    fn determine_languages(&self, entities: &[ExtractedEntity]) -> Vec<ProgrammingLanguage> {
        let mut languages = Vec::new();
        
        for entity in entities {
            if entity.entity_type == EntityType::Language {
                match entity.value.to_lowercase().as_str() {
                    "rust" => languages.push(ProgrammingLanguage::Rust),
                    "typescript" | "ts" => languages.push(ProgrammingLanguage::TypeScript),
                    "javascript" | "js" => languages.push(ProgrammingLanguage::JavaScript),
                    "python" | "py" => languages.push(ProgrammingLanguage::Python),
                    "sql" => languages.push(ProgrammingLanguage::Unknown), // SQL not in enum
                    _ => {}
                }
            }
        }
        
        languages
    }

    /// Determine relationship types based on intent
    fn determine_relationship_types(&self, intent: &QueryIntent) -> Vec<RelationshipType> {
        match intent {
            QueryIntent::FindDependencies => vec![RelationshipType::Imports, RelationshipType::Uses],
            QueryIntent::TraceDataFlow => vec![RelationshipType::Calls],
            _ => vec![],
        }
    }

    /// Extract file patterns from entities
    fn extract_file_patterns(&self, entities: &[ExtractedEntity]) -> Vec<String> {
        entities
            .iter()
            .filter(|entity| entity.entity_type == EntityType::FileName || entity.entity_type == EntityType::FilePath)
            .map(|entity| entity.value.clone())
            .collect()
    }

    /// Extract temporal constraint from entities
    fn extract_temporal_constraint(&self, entities: &[ExtractedEntity]) -> Option<TemporalConstraint> {
        // Look for date entities
        for entity in entities {
            if entity.entity_type == EntityType::Date {
                // Try to parse the date
                if let Ok(date) = chrono::DateTime::parse_from_rfc3339(&entity.value) {
                    return Some(TemporalConstraint {
                        as_of_date: Some(date.with_timezone(&Utc)),
                        since_date: None,
                        until_date: None,
                    });
                }
            }
        }
        
        None
    }

    /// Calculate confidence score
    fn calculate_confidence(&self, intent: &QueryIntent, entities: &[ExtractedEntity]) -> f32 {
        let mut confidence = 0.5; // Base confidence
        
        // Increase confidence if intent is clear
        if *intent != QueryIntent::Unknown {
            confidence += 0.2;
        }
        
        // Increase confidence based on number of entities
        confidence += (entities.len() as f32) * 0.1;
        
        // Cap at 1.0
        if confidence > 1.0 {
            confidence = 1.0;
        }
        
        confidence
    }

    /// Expand query with synonyms (if enabled)
    pub fn expand_query(&self, query: &str) -> Vec<String> {
        if !self.config.enable_synonym_expansion {
            return vec![query.to_string()];
        }
        
        let mut expanded_queries = vec![query.to_string()];
        
        // Simple synonym expansion for common terms
        let synonyms = vec![
            ("función", vec!["fn", "function", "def", "método", "method"]),
            ("buscar", vec!["find", "search", "locate", "encontrar"]),
            ("validar", vec!["verify", "check", "validate", "verificar"]),
            ("implementación", vec!["implementation", "code", "código"]),
        ];
        
        for (term, synonyms_list) in synonyms {
            if query.to_lowercase().contains(term) {
                for synonym in synonyms_list {
                    let expanded = query.to_lowercase().replace(term, synonym);
                    expanded_queries.push(expanded);
                }
            }
        }
        
        expanded_queries
    }
}

impl Default for NaturalLanguageProcessor {
    fn default() -> Self {
        Self::new(NLProcessorConfig::default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_nl_processor_creation() {
        let processor = NaturalLanguageProcessor::new(NLProcessorConfig::default());
        assert_eq!(processor.config.primary_language, Language::Spanish);
    }

    #[test]
    fn test_language_detection() {
        let processor = NaturalLanguageProcessor::new(NLProcessorConfig {
            primary_language: Language::AutoDetect,
            ..Default::default()
        });
        
        let spanish_query = "dónde se valida el device JWT";
        let language = processor.detect_language(spanish_query);
        assert_eq!(language, Language::Spanish);
        
        let english_query = "where is the device JWT validated";
        let language = processor.detect_language(english_query);
        assert_eq!(language, Language::English);
    }

    #[test]
    fn test_intent_extraction() {
        let processor = NaturalLanguageProcessor::new(NLProcessorConfig::default());
        
        let intent = processor.extract_intent("dónde se valida el device JWT", &Language::Spanish).unwrap();
        assert_eq!(intent, QueryIntent::FindImplementation);
        
        let intent_flow = processor.extract_intent("trazar flujo de datos", &Language::Spanish).unwrap();
        assert_eq!(intent_flow, QueryIntent::TraceDataFlow);
    }

    #[test]
    fn test_query_processing() {
        let processor = NaturalLanguageProcessor::new(NLProcessorConfig::default());
        
        let parsed = processor.process_query("dónde se valida el device JWT").unwrap();
        assert_eq!(parsed.detected_language, Language::Spanish);
        assert_eq!(parsed.intent, QueryIntent::FindImplementation);
        assert!(parsed.confidence > 0.5);
    }

    #[test]
    fn test_query_expansion() {
        let processor = NaturalLanguageProcessor::new(NLProcessorConfig::default());
        
        let expanded = processor.expand_query("buscar función de validación");
        assert!(expanded.len() > 1);
        assert!(expanded.contains(&"buscar función de validación".to_string()));
    }
}
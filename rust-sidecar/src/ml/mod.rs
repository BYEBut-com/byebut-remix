//! ML Module - Machine Learning Utilities for ByeBut Notebook
//!
//! This module provides ML capabilities for:
//! - Topic modeling (TF-IDF, clustering)
//! - Text summarization (BART, T5)
//! - Relation extraction (for mind maps)
//! - Text-to-Speech (TTS)
//!
//! All processing is done locally using Candle ML for zero egress.

pub mod topic_modeling;
pub mod summarization;
pub mod relation_extraction;
pub mod tts;

pub use topic_modeling::{TopicModeler, Topic, TopicExtractionConfig};
pub use summarization::{TextSummarizer, SummarizationConfig};
pub use relation_extraction::{RelationExtractor, Relation, RelationExtractionConfig, RelationType};
pub use tts::{TextToSpeechEngine, TTSEngine, TTSConfig};

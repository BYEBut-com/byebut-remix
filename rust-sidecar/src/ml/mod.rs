//! ML Module - Machine Learning Utilities for ByeBut Notebook
//!
//! This module provides ML capabilities for:
//! - Topic modeling (TF-IDF, clustering)
//! - Text summarization (BART, T5)
//! - Relation extraction (for mind maps)
//! - Text-to-Speech (TTS)
//!
//! All processing is done locally using Candle ML for zero egress.

pub mod relation_extraction;
pub mod summarization;
pub mod topic_modeling;
pub mod tts;

pub use relation_extraction::{
    Relation, RelationExtractionConfig, RelationExtractor, RelationType,
};
pub use summarization::{SummarizationConfig, TextSummarizer};
pub use topic_modeling::{Topic, TopicExtractionConfig, TopicModeler};
pub use tts::{TTSConfig, TTSEngine, TextToSpeechEngine};

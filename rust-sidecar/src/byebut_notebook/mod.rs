//! ByeBut Notebook Engine - Local-First Research Assistant
//!
//! This module implements a Gemini Notebook-like system with 100% local processing:
//! - Notebook management with multiple sources
//! - Mind map generation
//! - Audio/video overviews
//! - Flashcards & quizzes
//! - Infographics & slide decks
//! - Reports generation
//! - Chat with sources (RAG)
//!
//! All processing is done locally using Candle ML, ensuring zero data egress
//! and 100% COPPA/GDPR-K compliance.

pub mod notebook;
pub mod sources;
pub mod mind_map;
pub mod audio_overview;
pub mod video_overview;
pub mod flashcards;
pub mod infographics;
pub mod slide_deck;
pub mod reports;
pub mod chat;
pub mod citations;

pub use notebook::{Notebook, NotebookManager, Source, Artifact, ArtifactType};
pub use sources::{SourceParser, ParsedContent};
pub use mind_map::{MindMap, MindMapNode, MindMapEdge, MindMapGenerator};
pub use audio_overview::{AudioOverview, AudioOverviewGenerator, AudioFormat, AudioConfig};
pub use video_overview::{VideoOverview, VideoOverviewGenerator, VideoFormat, VideoConfig};
pub use flashcards::{FlashcardDeck, Flashcard, FlashcardGenerator, FlashcardProgress};
pub use infographics::{Infographic, InfographicGenerator, InfographicConfig};
pub use slide_deck::{SlideDeck, Slide, SlideDeckGenerator, SlideDeckConfig};
pub use reports::{Report, ReportGenerator, ReportType, ReportConfig};
pub use chat::{ChatSession, ChatEngine, ChatMessage, ChatRole};
pub use citations::{CitationExtractor, Citation, CitationType};

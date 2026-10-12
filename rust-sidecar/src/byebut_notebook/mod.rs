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

pub mod audio_overview;
pub mod chat;
pub mod citations;
pub mod flashcards;
pub mod infographics;
pub mod mind_map;
pub mod notebook;
pub mod reports;
pub mod slide_deck;
pub mod sources;
pub mod video_overview;

pub use audio_overview::{AudioConfig, AudioFormat, AudioOverview, AudioOverviewGenerator};
pub use chat::{ChatEngine, ChatMessage, ChatRole, ChatSession};
pub use citations::{Citation, CitationExtractor, CitationType};
pub use flashcards::{Flashcard, FlashcardDeck, FlashcardGenerator, FlashcardProgress};
pub use infographics::{Infographic, InfographicConfig, InfographicGenerator};
pub use mind_map::{MindMap, MindMapEdge, MindMapGenerator, MindMapNode};
pub use notebook::{Artifact, ArtifactType, Notebook, NotebookManager, Source};
pub use reports::{Report, ReportConfig, ReportGenerator, ReportType};
pub use slide_deck::{Slide, SlideDeck, SlideDeckConfig, SlideDeckGenerator};
pub use sources::{ParsedContent, SourceParser};
pub use video_overview::{VideoConfig, VideoFormat, VideoOverview, VideoOverviewGenerator};

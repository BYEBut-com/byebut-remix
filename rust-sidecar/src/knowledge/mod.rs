//! Unified Knowledge System
//!
//! This module integrates all knowledge sources for autonomous agents:
//! - Project documentation (existing ProjectKnowledgeBase)
//! - Source code analysis (CodeKnowledgeBase)
//! - Git history and decisions (HistoryKnowledgeBase)
//! - Runtime learning and experiences (RuntimeMemory)
//! - Memory index and search (MemoryIndex)

pub mod code_knowledge_base;
pub mod history_knowledge_base;
pub mod memory_index;
pub mod runtime_memory;
pub mod unified_knowledge_base;

// NOTE (2026-11-11): part1.rs, final_part1.rs, runtime_new.rs and
// temp_runtime_memory.rs exist on disk but are TRUNCATED patch drafts of
// runtime_memory.rs (unclosed delimiters) — intentionally not declared.

pub use code_knowledge_base::CodeKnowledgeBase;
pub use history_knowledge_base::HistoryKnowledgeBase;
pub use memory_index::{
    IndexStatistics, IndexedItem, MemoryIndex, MemoryIndexConfig, SearchQuery, SearchResult,
};
pub use runtime_memory::RuntimeMemory;
pub use unified_knowledge_base::UnifiedKnowledgeBase;

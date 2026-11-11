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

pub use code_knowledge_base::CodeKnowledgeBase;
pub use history_knowledge_base::HistoryKnowledgeBase;
pub use memory_index::{
    IndexStatistics, IndexedItem, MemoryIndex, MemoryIndexConfig, SearchQuery, SearchResult,
};
pub use runtime_memory::RuntimeMemory;
pub use unified_knowledge_base::UnifiedKnowledgeBase;

//! Unified Knowledge System
//!
//! This module integrates all knowledge sources for autonomous agents:
//! - Project documentation (existing ProjectKnowledgeBase)
//! - Source code analysis (CodeKnowledgeBase)
//! - Git history and decisions (HistoryKnowledgeBase)
//! - Runtime learning and experiences (RuntimeMemory)
//! - Memory index and search (MemoryIndex)

pub mod unified_knowledge_base;
pub mod code_knowledge_base;
pub mod history_knowledge_base;
pub mod runtime_memory;
pub mod memory_index;

pub use unified_knowledge_base::UnifiedKnowledgeBase;
pub use code_knowledge_base::CodeKnowledgeBase;
pub use history_knowledge_base::HistoryKnowledgeBase;
pub use runtime_memory::RuntimeMemory;
pub use memory_index::{MemoryIndex, SearchQuery, SearchResult, IndexedItem, MemoryIndexConfig, IndexStatistics};

//! Web Search Bridge - Mock Implementation
//!
//! Simulates web search for investigation engine.
//! Can be replaced with real API (Brave Search, SerpAPI, etc)

pub mod bridge;

pub use bridge::{SearchResult, WebSearchBridge};

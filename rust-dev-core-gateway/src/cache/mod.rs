// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Response Cache Module

pub mod prefetch;

use dashmap::DashMap;

#[derive(Debug, Clone)]
pub struct CachedResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
    pub created_at: std::time::Instant,
}

pub struct ResponseCache {
    entries: DashMap<String, CachedResponse>,
}

impl ResponseCache {
    pub fn new() -> Self {
        Self {
            entries: DashMap::new(),
        }
    }

    pub fn get(&self, key: &str) -> Option<CachedResponse> {
        self.entries.get(key).map(|r| r.clone())
    }

    pub fn set(&self, key: String, response: CachedResponse) {
        self.entries.insert(key, response);
    }

    pub fn clear(&self) {
        self.entries.clear();
    }
}

impl Default for ResponseCache {
    fn default() -> Self {
        Self::new()
    }
}

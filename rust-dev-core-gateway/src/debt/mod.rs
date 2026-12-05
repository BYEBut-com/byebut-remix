// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Debt Watcher Module

pub mod live_index;

use live_index::LiveDebtIndex;
use rust_shared_modules::diana::{DianaEngine, ScannerConfig};
use std::sync::Arc;

pub struct DebtWatcher {
    diana: Arc<DianaEngine>,
    index: Arc<LiveDebtIndex>,
}

impl DebtWatcher {
    pub fn new() -> Self {
        let config = ScannerConfig::default();
        Self {
            diana: Arc::new(DianaEngine::new(config)),
            index: Arc::new(LiveDebtIndex::new()),
        }
    }

    pub fn diana(&self) -> Arc<DianaEngine> {
        self.diana.clone()
    }

    pub fn index(&self) -> Arc<LiveDebtIndex> {
        self.index.clone()
    }
}

impl Default for DebtWatcher {
    fn default() -> Self {
        Self::new()
    }
}

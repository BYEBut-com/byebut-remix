// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Debt Watcher Live Index

use serde::{Deserialize, Serialize};
use std::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DebtIndexSummary {
    pub total_debt_items: usize,
    pub critical_count: usize,
    pub high_count: usize,
    pub tech_debt_ratio: f64,
}

#[derive(Default)]
pub struct LiveDebtIndex {
    summary: RwLock<DebtIndexSummary>,
}

impl LiveDebtIndex {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn get_summary(&self) -> DebtIndexSummary {
        self.summary
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .clone()
    }

    pub fn update(&self, summary: DebtIndexSummary) {
        let mut w = self
            .summary
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        *w = summary;
    }
}

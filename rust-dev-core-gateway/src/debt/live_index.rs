// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Debt Watcher Live Index

use rust_shared_modules::diana::{DianaReport, PrioritizedDebt};
use serde::{Deserialize, Serialize};
use std::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DebtIndexSummary {
    pub total_debt_items: usize,
    pub critical_count: usize,
    pub high_count: usize,
    pub tech_debt_ratio: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtTopItem {
    pub file_path: String,
    pub line_number: usize,
    pub debt_type: String,
    pub message: String,
    pub domain_name: String,
    pub priority_rank: usize,
    pub roi_ratio: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebtIndexSnapshot {
    pub summary: DebtIndexSummary,
    pub top_priorities: Vec<DebtTopItem>,
    pub total_scanned_items: usize,
    pub overall_debt_score: f64,
    pub total_remediation_hours: f64,
    pub scanned_at: Option<String>,
}

#[derive(Default)]
pub struct LiveDebtIndex {
    summary: RwLock<DebtIndexSummary>,
    snapshot: RwLock<Option<DebtIndexSnapshot>>,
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

    pub fn get_snapshot(&self) -> Option<DebtIndexSnapshot> {
        self.snapshot
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .clone()
    }

    /// Store the latest DIANA report: summary counters + top priorities (top 15).
    pub fn update_report(&self, report: &DianaReport) {
        let top_priorities: Vec<DebtTopItem> = report
            .top_priorities
            .iter()
            .take(15)
            .map(|p: &PrioritizedDebt| DebtTopItem {
                file_path: p.classified.item.file_path.clone(),
                line_number: p.classified.item.line_number,
                debt_type: p.classified.item.debt_type.as_str().to_string(),
                message: p.classified.item.message.clone(),
                domain_name: p.domain_name.clone(),
                priority_rank: p.priority_rank,
                roi_ratio: p.roi_ratio,
            })
            .collect();

        let scanned = report.total_scanned_items.max(1) as f64;
        let summary = DebtIndexSummary {
            total_debt_items: report.summary.total_items,
            critical_count: report.summary.critical_count,
            high_count: report.summary.high_count,
            tech_debt_ratio: report.summary.total_items as f64 / scanned,
        };

        let snapshot = DebtIndexSnapshot {
            summary: summary.clone(),
            top_priorities,
            total_scanned_items: report.total_scanned_items,
            overall_debt_score: report.summary.overall_debt_score,
            total_remediation_hours: report.summary.total_remediation_hours,
            scanned_at: Some(report.timestamp.to_rfc3339()),
        };

        *self
            .summary
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production") =
            summary;
        *self
            .snapshot
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production") =
            Some(snapshot);
    }
}

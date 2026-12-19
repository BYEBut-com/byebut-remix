//! Audit log — registro inmutable de decisiones del motor de crecimiento.
//!
//! Cada dispatch/select/qr-mint deja una entrada con el motivo exacto:
//! qué variante ganó, con qué score, qué reglas se evaluaron. La
//! persistencia es responsabilidad del caller (Express →
//! `growth_audit_log`); acá solo vive el tipo y el builder.

use chrono::{DateTime, Utc};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AuditEntry {
    pub ts: DateTime<Utc>,
    /// Tipo de decisión: `select`, `dispatch`, `qr_mint`, `rule_reject`,
    /// `holdout_assign`, `bandit_update`.
    pub decision: String,
    pub campaign_id: Option<String>,
    pub variant_id: Option<String>,
    /// Motivo legible + scores relevantes (jsonb en DB).
    pub payload: serde_json::Value,
}

pub struct AuditLog {
    entries: Vec<AuditEntry>,
}

impl AuditLog {
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
        }
    }

    pub fn record(
        &mut self,
        decision: &str,
        campaign_id: Option<&str>,
        variant_id: Option<&str>,
        payload: serde_json::Value,
    ) {
        self.entries.push(AuditEntry {
            ts: Utc::now(),
            decision: decision.to_string(),
            campaign_id: campaign_id.map(str::to_string),
            variant_id: variant_id.map(str::to_string),
            payload,
        });
    }

    pub fn entries(&self) -> &[AuditEntry] {
        &self.entries
    }

    pub fn drain(&mut self) -> Vec<AuditEntry> {
        std::mem::take(&mut self.entries)
    }
}

impl Default for AuditLog {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registra_y_drena() {
        let mut log = AuditLog::new();
        log.record("select", Some("c1"), Some("v1"), serde_json::json!({"theta": 0.7}));
        assert_eq!(log.entries().len(), 1);
        let drained = log.drain();
        assert_eq!(drained.len(), 1);
        assert_eq!(drained[0].decision, "select");
        assert!(log.entries().is_empty());
    }
}

//! Shared contracts for governed autonomous capabilities.
//!
//! This module keeps policy, approvals, resource budgets, evidence, innovation,
//! and technical-debt scoring consistent across tools without executing them.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum PolicyDecision {
    Allow,
    RequiresApproval,
    Deny,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionContext {
    pub account_id: String,
    pub project_id: String,
    pub workspace_id: String,
    pub run_id: String,
    pub actor_id: String,
    pub capability: String,
    pub operation: String,
    pub target: String,
    pub policy_version: String,
    pub destructive: bool,
    pub sensitive: bool,
}

impl ActionContext {
    pub fn action_hash(&self) -> String {
        canonical_action_hash(self)
    }
}

pub fn canonical_action_hash(action: &ActionContext) -> String {
    let canonical = [
        action.account_id.as_str(),
        action.project_id.as_str(),
        action.workspace_id.as_str(),
        action.run_id.as_str(),
        action.actor_id.as_str(),
        action.capability.as_str(),
        action.operation.as_str(),
        action.target.as_str(),
        action.policy_version.as_str(),
        &action.destructive.to_string(),
        &action.sensitive.to_string(),
    ]
    .join("\n");
    let mut hasher = Sha256::new();
    hasher.update(canonical.as_bytes());
    format!("sha256:{}", hex::encode(hasher.finalize()))
}

pub fn evaluate_policy(action: &ActionContext, kill_switch_armed: bool) -> PolicyDecision {
    if !kill_switch_armed || action.account_id.trim().is_empty() || action.run_id.trim().is_empty()
    {
        return PolicyDecision::Deny;
    }
    if action.destructive || action.sensitive {
        return PolicyDecision::RequiresApproval;
    }
    PolicyDecision::Allow
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApprovalGrant {
    pub action_hash: String,
    pub approver_id: String,
    pub expires_at: DateTime<Utc>,
    pub single_use: bool,
}

#[derive(Clone, Default)]
pub struct ApprovalLedger {
    grants: Arc<Mutex<HashMap<String, ApprovalGrant>>>,
}

impl ApprovalLedger {
    pub fn grant(&self, grant: ApprovalGrant) -> Result<(), String> {
        if grant.action_hash.trim().is_empty() || grant.approver_id.trim().is_empty() {
            return Err("Approval hash and approver are required".to_string());
        }
        if grant.expires_at <= Utc::now() {
            return Err("Approval must expire in the future".to_string());
        }
        self.grants
            .lock()
            .map_err(|_| "Approval ledger is unavailable".to_string())?
            .insert(grant.action_hash.clone(), grant);
        Ok(())
    }

    pub fn consume(&self, action_hash: &str) -> Result<ApprovalGrant, String> {
        let mut grants = self
            .grants
            .lock()
            .map_err(|_| "Approval ledger is unavailable".to_string())?;
        let grant = grants
            .remove(action_hash)
            .ok_or_else(|| "Approval is missing or already consumed".to_string())?;
        if grant.expires_at <= Utc::now() {
            return Err("Approval has expired".to_string());
        }
        Ok(grant)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceBudget {
    pub timeout_ms: u64,
    pub max_output_bytes: usize,
    pub max_memory_mb: usize,
    pub allow_network: bool,
}

pub fn validate_budget(budget: &ResourceBudget) -> Result<(), String> {
    if !(1..=3_600_000).contains(&budget.timeout_ms) {
        return Err("timeout_ms must be between 1 and 3600000".to_string());
    }
    if budget.max_output_bytes == 0 || budget.max_output_bytes > 100 * 1024 * 1024 {
        return Err("max_output_bytes is outside the permitted range".to_string());
    }
    if budget.max_memory_mb == 0 || budget.max_memory_mb > 16 * 1024 {
        return Err("max_memory_mb is outside the permitted range".to_string());
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceRecord {
    pub id: String,
    pub action_hash: String,
    pub summary: String,
    pub verified: bool,
    pub previous_hash: Option<String>,
    pub record_hash: String,
    pub recorded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EvidenceLedger {
    records: Vec<EvidenceRecord>,
}

impl EvidenceLedger {
    pub fn append(
        &mut self,
        action_hash: String,
        summary: String,
        verified: bool,
    ) -> EvidenceRecord {
        let previous_hash = self.records.last().map(|record| record.record_hash.clone());
        let id = format!("cap-evidence-{}", self.records.len() + 1);
        let recorded_at = Utc::now();
        let material =
            format!("{id}\n{action_hash}\n{summary}\n{verified}\n{previous_hash:?}\n{recorded_at}");
        let mut hasher = Sha256::new();
        hasher.update(material.as_bytes());
        let record = EvidenceRecord {
            id,
            action_hash,
            summary,
            verified,
            previous_hash,
            record_hash: format!("sha256:{}", hex::encode(hasher.finalize())),
            recorded_at,
        };
        self.records.push(record.clone());
        record
    }

    pub fn verify_chain(&self) -> bool {
        self.records
            .windows(2)
            .all(|pair| pair[1].previous_hash.as_ref() == Some(&pair[0].record_hash))
    }

    pub fn records(&self) -> &[EvidenceRecord] {
        &self.records
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InnovationProposal {
    pub description: String,
    pub success_probability: f64,
    pub benefit: f64,
    pub failure_impact: f64,
    pub cost: f64,
    pub reversible: bool,
}

pub fn innovation_score(proposal: &InnovationProposal) -> Result<f64, String> {
    for value in [
        proposal.success_probability,
        proposal.benefit,
        proposal.failure_impact,
        proposal.cost,
    ] {
        if !value.is_finite() || value < 0.0 {
            return Err("Innovation values must be finite and non-negative".to_string());
        }
    }
    if proposal.success_probability > 1.0 {
        return Err("success_probability must be between 0 and 1".to_string());
    }
    let score = proposal.success_probability * proposal.benefit
        - (1.0 - proposal.success_probability) * proposal.failure_impact
        - proposal.cost;
    Ok(if proposal.reversible {
        score
    } else {
        score - proposal.failure_impact
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalDebtItem {
    pub id: String,
    pub impact: f64,
    pub likelihood: f64,
    pub remediation_cost: f64,
    pub blocks_release: bool,
}

pub fn debt_priority(item: &TechnicalDebtItem) -> Result<f64, String> {
    if [item.impact, item.likelihood, item.remediation_cost]
        .iter()
        .any(|value| !value.is_finite() || *value < 0.0)
    {
        return Err("Debt values must be finite and non-negative".to_string());
    }
    Ok(
        (item.impact * item.likelihood) / (1.0 + item.remediation_cost)
            + if item.blocks_release { 10.0 } else { 0.0 },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn action() -> ActionContext {
        ActionContext {
            account_id: "account".into(),
            project_id: "project".into(),
            workspace_id: "workspace".into(),
            run_id: "run".into(),
            actor_id: "operator".into(),
            capability: "filesystem".into(),
            operation: "write".into(),
            target: "src/lib.rs".into(),
            policy_version: "v1".into(),
            destructive: false,
            sensitive: false,
        }
    }

    #[test]
    fn policy_and_hash_are_deterministic() {
        let action = action();
        assert_eq!(evaluate_policy(&action, true), PolicyDecision::Allow);
        assert_eq!(action.action_hash(), action.action_hash());
        let mut sensitive = action.clone();
        sensitive.sensitive = true;
        assert_eq!(
            evaluate_policy(&sensitive, true),
            PolicyDecision::RequiresApproval
        );
        assert_eq!(evaluate_policy(&action, false), PolicyDecision::Deny);
    }

    #[test]
    fn approvals_are_single_use() {
        let ledger = ApprovalLedger::default();
        ledger
            .grant(ApprovalGrant {
                action_hash: "hash".into(),
                approver_id: "operator".into(),
                expires_at: Utc::now() + chrono::Duration::minutes(5),
                single_use: true,
            })
            .unwrap();
        assert!(ledger.consume("hash").is_ok());
        assert!(ledger.consume("hash").is_err());
    }

    #[test]
    fn budgets_reject_unbounded_execution() {
        assert!(validate_budget(&ResourceBudget {
            timeout_ms: 30_000,
            max_output_bytes: 1024,
            max_memory_mb: 256,
            allow_network: false
        })
        .is_ok());
        assert!(validate_budget(&ResourceBudget {
            timeout_ms: 0,
            max_output_bytes: 1024,
            max_memory_mb: 256,
            allow_network: false
        })
        .is_err());
    }

    #[test]
    fn evidence_ledger_is_chained() {
        let mut ledger = EvidenceLedger::default();
        ledger.append("a".into(), "first".into(), true);
        ledger.append("b".into(), "second".into(), true);
        assert!(ledger.verify_chain());
        assert_eq!(ledger.records().len(), 2);
    }

    #[test]
    fn innovation_and_debt_are_ranked() {
        let score = innovation_score(&InnovationProposal {
            description: "native staging".into(),
            success_probability: 0.8,
            benefit: 10.0,
            failure_impact: 2.0,
            cost: 1.0,
            reversible: true,
        })
        .unwrap();
        let debt = debt_priority(&TechnicalDebtItem {
            id: "tests".into(),
            impact: 8.0,
            likelihood: 0.5,
            remediation_cost: 2.0,
            blocks_release: true,
        })
        .unwrap();
        assert!(score > 0.0);
        assert!(debt > 10.0);
    }
}

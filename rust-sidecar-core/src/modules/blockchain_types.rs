/// Blockchain L1 Types for ByeBut Chain
/// Minimal MVP with Proof-of-Impact consensus

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Block {
    pub height: u64,
    pub timestamp: u64,
    pub transactions: Vec<Transaction>,
    pub validator: String,
    pub signatures: Vec<Signature>,
    pub impact_metrics: ImpactMetrics,
    pub parent_hash: String,
    pub block_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Transaction {
    pub tx_id: String,
    pub from: String,
    pub to: String,
    pub amount_bye: f64,
    pub timestamp: u64,
    pub tx_type: TransactionType,
    pub data: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TransactionType {
    Transfer,
    Stake,
    Unstake,
    Validator,
    SmartContract,
    ImpactCredits,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Signature {
    pub signer: String,
    pub signature: String,
    pub timestamp: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactMetrics {
    pub co2_reduced_kg: f64,
    pub users_onboarded: u32,
    pub revenue_usd: f64,
    pub energy_saved_kwh: f64,
    pub custom_metrics: HashMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChainState {
    pub height: u64,
    pub total_validators: u32,
    pub consensus_mechanism: String,
    pub total_co2_reduced_kg: f64,
    pub total_users_onboarded: u32,
    pub total_revenue_usd: f64,
    pub avg_block_time_ms: u64,
    pub total_transactions: u64,
    pub difficulty: f64,
    pub latest_block_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProofOfImpactMetrics {
    pub validator_address: String,
    pub co2_contribution_kg: f64,
    pub user_growth_contribution: u32,
    pub revenue_contribution_usd: f64,
    pub impact_score: f64,
    pub stake_amount_bye: f64,
    pub blocks_validated: u64,
}

impl Default for ImpactMetrics {
    fn default() -> Self {
        Self {
            co2_reduced_kg: 0.0,
            users_onboarded: 0,
            revenue_usd: 0.0,
            energy_saved_kwh: 0.0,
            custom_metrics: HashMap::new(),
        }
    }
}

impl Default for ChainState {
    fn default() -> Self {
        Self {
            height: 0,
            total_validators: 0,
            consensus_mechanism: "Proof-of-Impact".to_string(),
            total_co2_reduced_kg: 0.0,
            total_users_onboarded: 0,
            total_revenue_usd: 0.0,
            avg_block_time_ms: 0,
            total_transactions: 0,
            difficulty: 1.0,
            latest_block_hash: String::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_block_creation() {
        let impact = ImpactMetrics {
            co2_reduced_kg: 100.0,
            users_onboarded: 50,
            revenue_usd: 5000.0,
            energy_saved_kwh: 200.0,
            custom_metrics: HashMap::new(),
        };

        let block = Block {
            height: 1,
            timestamp: 1700000000,
            transactions: vec![],
            validator: "validator_1".to_string(),
            signatures: vec![],
            impact_metrics: impact.clone(),
            parent_hash: "0000".to_string(),
            block_hash: "1111".to_string(),
        };

        assert_eq!(block.height, 1);
        assert_eq!(block.impact_metrics.co2_reduced_kg, 100.0);
    }

    #[test]
    fn test_transaction_creation() {
        let tx = Transaction {
            tx_id: "tx_001".to_string(),
            from: "user_a".to_string(),
            to: "user_b".to_string(),
            amount_bye: 50.0,
            timestamp: 1700000000,
            tx_type: TransactionType::Transfer,
            data: None,
        };

        assert_eq!(tx.tx_type, TransactionType::Transfer);
        assert_eq!(tx.amount_bye, 50.0);
    }
}

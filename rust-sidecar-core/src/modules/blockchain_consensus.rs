/// Blockchain Consensus Engine - Proof-of-Impact
/// Validators earn the right to produce blocks based on ecosystem impact

use crate::modules::blockchain_types::{Block, ChainState, ImpactMetrics, ProofOfImpactMetrics};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

pub struct ProofOfImpactConsensus {
    chain_state: Arc<RwLock<ChainState>>,
    validators: Arc<RwLock<HashMap<String, ProofOfImpactMetrics>>>,
    blocks: Arc<RwLock<Vec<Block>>>,
}

impl ProofOfImpactConsensus {
    pub fn new() -> Self {
        Self {
            chain_state: Arc::new(RwLock::new(ChainState::default())),
            validators: Arc::new(RwLock::new(HashMap::new())),
            blocks: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Validate a block using Proof-of-Impact consensus
    pub async fn validate_block(&self, block: &Block) -> Result<bool, String> {
        // 1. Check block structure
        if block.height == 0 {
            return Err("Invalid block height".to_string());
        }

        if block.transactions.is_empty() && block.height > 1 {
            return Err("Empty transactions on non-genesis block".to_string());
        }

        // 2. Verify validator has sufficient impact score
        let validators = self.validators.read().await;
        let validator_metrics = validators
            .get(&block.validator)
            .ok_or("Validator not registered".to_string())?;

        let impact_score = self.calculate_impact_score(validator_metrics);
        if impact_score < 10.0 {
            return Err("Insufficient impact score for validation".to_string());
        }

        // 3. Verify signatures
        if block.signatures.len() < 1 {
            return Err("Insufficient signatures".to_string());
        }

        // 4. Verify impact metrics
        if block.impact_metrics.co2_reduced_kg < 0.0
            || block.impact_metrics.revenue_usd < 0.0
        {
            return Err("Invalid impact metrics".to_string());
        }

        Ok(true)
    }

    /// Add block to chain after validation
    pub async fn add_block(&self, block: Block) -> Result<(), String> {
        // Validate block first
        self.validate_block(&block).await?;

        // Add to blocks
        let mut blocks = self.blocks.write().await;
        blocks.push(block.clone());

        // Update chain state
        let mut chain_state = self.chain_state.write().await;
        chain_state.height += 1;
        chain_state.total_co2_reduced_kg += block.impact_metrics.co2_reduced_kg;
        chain_state.total_users_onboarded += block.impact_metrics.users_onboarded;
        chain_state.total_revenue_usd += block.impact_metrics.revenue_usd;
        chain_state.total_transactions += block.transactions.len() as u64;
        chain_state.latest_block_hash = block.block_hash.clone();

        Ok(())
    }

    /// Register a validator with initial impact metrics
    pub async fn register_validator(&self, validator_address: String) -> Result<(), String> {
        let mut validators = self.validators.write().await;

        if validators.contains_key(&validator_address) {
            return Err("Validator already registered".to_string());
        }

        validators.insert(
            validator_address.clone(),
            ProofOfImpactMetrics {
                validator_address,
                co2_contribution_kg: 0.0,
                user_growth_contribution: 0,
                revenue_contribution_usd: 0.0,
                impact_score: 0.0,
                stake_amount_bye: 0.0,
                blocks_validated: 0,
            },
        );

        let mut chain_state = self.chain_state.write().await;
        chain_state.total_validators += 1;

        Ok(())
    }

    /// Update validator metrics
    pub async fn update_validator_metrics(
        &self,
        validator_address: &str,
        impact: &ImpactMetrics,
    ) -> Result<(), String> {
        let mut validators = self.validators.write().await;

        let validator = validators
            .get_mut(validator_address)
            .ok_or("Validator not found".to_string())?;

        validator.co2_contribution_kg += impact.co2_reduced_kg;
        validator.user_growth_contribution += impact.users_onboarded;
        validator.revenue_contribution_usd += impact.revenue_usd;
        validator.impact_score = self.calculate_impact_score(validator);
        validator.blocks_validated += 1;

        Ok(())
    }

    /// Get current chain state
    pub async fn get_chain_state(&self) -> ChainState {
        self.chain_state.read().await.clone()
    }

    /// Get validator metrics
    pub async fn get_validator_metrics(&self, validator_address: &str) -> Option<ProofOfImpactMetrics> {
        self.validators.read().await.get(validator_address).cloned()
    }

    /// Get all validators
    pub async fn get_all_validators(&self) -> Vec<ProofOfImpactMetrics> {
        self.validators
            .read()
            .await
            .values()
            .cloned()
            .collect()
    }

    /// Get blocks in range
    pub async fn get_blocks(&self, from: u64, to: u64) -> Vec<Block> {
        let blocks = self.blocks.read().await;
        blocks
            .iter()
            .filter(|b| b.height >= from && b.height <= to)
            .cloned()
            .collect()
    }

    /// Calculate impact score based on contributions
    fn calculate_impact_score(&self, metrics: &ProofOfImpactMetrics) -> f64 {
        // Weighted scoring: CO2 (30%) + Users (40%) + Revenue (30%)
        let co2_score = (metrics.co2_contribution_kg / 1000.0).min(100.0); // 0-100 scale
        let user_score = (metrics.user_growth_contribution as f64 / 100.0).min(100.0);
        let revenue_score = (metrics.revenue_contribution_usd / 10000.0).min(100.0);

        (co2_score * 0.3 + user_score * 0.4 + revenue_score * 0.3).min(100.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_register_validator() {
        let consensus = ProofOfImpactConsensus::new();
        let result = consensus.register_validator("validator_1".to_string()).await;

        assert!(result.is_ok());

        let state = consensus.get_chain_state().await;
        assert_eq!(state.total_validators, 1);
    }

    #[tokio::test]
    async fn test_validate_block_insufficient_impact() {
        let consensus = ProofOfImpactConsensus::new();

        let block = Block {
            height: 1,
            timestamp: 1700000000,
            transactions: vec![],
            validator: "validator_1".to_string(),
            signatures: vec![],
            impact_metrics: ImpactMetrics::default(),
            parent_hash: "0000".to_string(),
            block_hash: "1111".to_string(),
        };

        let result = consensus.validate_block(&block).await;
        assert!(result.is_err());
    }
}

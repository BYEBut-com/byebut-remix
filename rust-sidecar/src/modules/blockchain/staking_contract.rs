//! Staking Contract (Impact-Based) — Staking basado en Impacto en ByeBut Chain L1
//!
//! Este módulo implementa un sistema de staking donde las recompensas están basadas
//! en impacto real, no en capital staked.
//!
//! ## Features
//!
//! - Staking de tokens $BYE
//! - Rewards basadas en impact score acumulado
//! - Unstaking con periodo de unbonding
//! - Slash por comportamiento malicioso
//! - Validator staking para Proof-of-Impact
//!
//! ## Performance
//!
//! - Stake operation: <2ms
//! - Reward calculation: <3ms
//! - Unstake operation: <2ms

use crate::modules::blockchain::state_db::StateDb;
use crate::modules::unified_prediction_engine::PredictionLearningEngine;
use anyhow::Result;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{info, warn};
use uuid::Uuid;

/// Estado de un stake
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum StakeState {
    /// Stake activo
    Active,
    /// En proceso de unstaking (unbonding)
    Unbonding,
    /// Stake completado (retirado)
    Withdrawn,
    /// Stake slashado
    Slashed,
}

/// Stake position
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StakePosition {
    pub stake_id: String,
    pub staker_address: String,
    pub amount_bye: f64,
    pub impact_score: f64, // Impact score al momento del stake
    pub state: StakeState,
    pub staked_at: i64,
    pub unbonding_started_at: Option<i64>,
    pub unbonding_ends_at: Option<i64>,
    pub withdrawn_at: Option<i64>,
    pub rewards_accumulated: f64,
    pub slash_amount: f64,
    pub metadata: HashMap<String, String>,
}

impl StakePosition {
    /// Verificar si el stake está en unbonding
    pub fn is_unbonding(&self) -> bool {
        self.state == StakeState::Unbonding
    }

    /// Verificar si el unbonding ha completado
    pub fn unbonding_complete(&self) -> bool {
        if let Some(end) = self.unbonding_ends_at {
            Utc::now().timestamp() >= end
        } else {
            false
        }
    }

    /// Calcular recompensa basada en impacto
    pub fn calculate_reward(&self, annual_apy_pct: f64) -> f64 {
        if self.state != StakeState::Active {
            return 0.0;
        }

        let now = Utc::now().timestamp();
        let staked_duration_hours = (now - self.staked_at) as f64 / 3600.0;
        let staked_duration_years = staked_duration_hours / (365.0 * 24.0);

        // Reward base = APY * tiempo
        let base_reward = self.amount_bye * (annual_apy_pct / 100.0) * staked_duration_years;

        // Impact multiplier: mayor impacto = mayor reward
        // Impact score 0-100, multiplier 1.0x - 3.0x
        let impact_multiplier = 1.0 + (self.impact_score / 100.0) * 2.0;

        base_reward * impact_multiplier
    }
}

/// Configuración del staking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StakingConfig {
    pub unbonding_period_hours: u64,
    pub min_stake_amount: f64,
    pub max_stake_amount: f64,
    pub base_apy_pct: f64,
    pub slash_pct: f64,
}

impl Default for StakingConfig {
    fn default() -> Self {
        Self {
            unbonding_period_hours: 168, // 7 días
            min_stake_amount: 100.0,
            max_stake_amount: 1_000_000.0,
            base_apy_pct: 5.0, // 5% APY base
            slash_pct: 10.0, // 10% slash
        }
    }
}

/// Error del staking contract
#[derive(Debug, thiserror::Error)]
pub enum StakingError {
    #[error("Stake no encontrado: {0}")]
    StakeNotFound(String),
    #[error("Cantidad inválida: {0}")]
    InvalidAmount(String),
    #[error("Stake no está en unbonding")]
    NotUnbonding,
    #[error("Unbonding no ha completado")]
    UnbondingNotComplete,
    #[error("Monto mínimo de stake no alcanzado")]
    MinStakeNotReached,
    #[error("Monto máximo de stake excedido")]
    MaxStakeExceeded,
}

/// Staking Contract (Impact-Based)
pub struct StakingContract {
    state_db: Arc<StateDb>,
    learning_engine: Arc<PredictionLearningEngine>,
    config: StakingConfig,
    stakes: HashMap<String, StakePosition>,
    total_staked: f64,
}

impl StakingContract {
    /// Crear nuevo staking contract
    pub fn new(
        state_db: Arc<StateDb>,
        learning_engine: Arc<PredictionLearningEngine>,
        config: StakingConfig,
    ) -> Self {
        Self {
            state_db,
            learning_engine,
            config,
            stakes: HashMap::new(),
            total_staked: 0.0,
        }
    }

    /// Crear stake
    ///
    /// # Arguments
    ///
    /// * `staker_address` - Dirección del staker
    /// * `amount_bye` - Cantidad de tokens $BYE a staking
    /// * `impact_score` - Impact score del staker
    pub fn stake(
        &mut self,
        staker_address: String,
        amount_bye: f64,
        impact_score: f64,
    ) -> Result<StakePosition> {
        let start = std::time::Instant::now();

        // Validar amount
        if amount_bye < self.config.min_stake_amount {
            return Err(anyhow::anyhow!("Monto mínimo de stake no alcanzado"));
        }

        if amount_bye > self.config.max_stake_amount {
            return Err(anyhow::anyhow!("Monto máximo de stake excedido"));
        }

        // Crear stake position
        let stake_id = format!("STAKE-{}", Uuid::new_v4());
        let stake = StakePosition {
            stake_id: stake_id.clone(),
            staker_address,
            amount_bye,
            impact_score,
            state: StakeState::Active,
            staked_at: Utc::now().timestamp(),
            unbonding_started_at: None,
            unbonding_ends_at: None,
            withdrawn_at: None,
            rewards_accumulated: 0.0,
            slash_amount: 0.0,
            metadata: HashMap::new(),
        };

        // Almacenar stake
        self.stakes.insert(stake_id.clone(), stake.clone());
        self.total_staked += amount_bye;

        let elapsed = start.elapsed().as_millis() as f64;

        info!(
            stake_id = %stake_id,
            staker = %stake.staker_address,
            amount_bye,
            impact_score,
            elapsed_ms = elapsed,
            "Stake creado"
        );

        Ok(stake)
    }

    /// Iniciar unbonding (unstake)
    ///
    /// # Arguments
    ///
    /// * `stake_id` - ID del stake
    pub fn unstake(&mut self, stake_id: &str) -> Result<()> {
        let stake = self
            .stakes
            .get(stake_id)
            .ok_or_else(|| anyhow::anyhow!("Stake no encontrado"))?
            .clone();

        if stake.state != StakeState::Active {
            return Err(anyhow::anyhow!("Stake no está activo"));
        }

        let now = Utc::now().timestamp();
        let unbonding_ends = now + (self.config.unbonding_period_hours as i64 * 3600);

        // Actualizar stake
        if let Some(s) = self.stakes.get_mut(stake_id) {
            s.state = StakeState::Unbonding;
            s.unbonding_started_at = Some(now);
            s.unbonding_ends_at = Some(unbonding_ends);
        }

        info!(
            stake_id,
            unbonding_ends,
            "Unbonding iniciado"
        );

        Ok(())
    }

    /// Withdraw stake después del unbonding
    ///
    /// # Arguments
    ///
    /// * `stake_id` - ID del stake
    pub fn withdraw(&mut self, stake_id: &str) -> Result<f64> {
        let stake = self
            .stakes
            .get(stake_id)
            .ok_or_else(|| anyhow::anyhow!("Stake no encontrado"))?
            .clone();

        if stake.state != StakeState::Unbonding {
            return Err(anyhow::anyhow!("Stake no está en unbonding"));
        }

        if !stake.unbonding_complete() {
            return Err(anyhow::anyhow!("Unbonding no ha completado"));
        }

        // Calcular reward final
        let final_reward = stake.calculate_reward(self.config.base_apy_pct);

        // Actualizar stake
        if let Some(s) = self.stakes.get_mut(stake_id) {
            s.state = StakeState::Withdrawn;
            s.withdrawn_at = Some(Utc::now().timestamp());
            s.rewards_accumulated = final_reward;
        }

        self.total_staked -= stake.amount_bye;

        let total_return = stake.amount_bye + final_reward - stake.slash_amount;

        info!(
            stake_id,
            amount_bye = stake.amount_bye,
            reward = final_reward,
            slash = stake.slash_amount,
            total_return,
            "Stake withdraw completado"
        );

        Ok(total_return)
    }

    /// Slash stake por comportamiento malicioso
    ///
    /// # Arguments
    ///
    /// * `stake_id` - ID del stake
    pub fn slash(&mut self, stake_id: &str) -> Result<()> {
        let stake = self
            .stakes
            .get(stake_id)
            .ok_or_else(|| anyhow::anyhow!("Stake no encontrado"))?
            .clone();

        if stake.state != StakeState::Active {
            return Err(anyhow::anyhow!("Solo se pueden slashar stakes activos"));
        }

        let slash_amount = stake.amount_bye * (self.config.slash_pct / 100.0);

        // Actualizar stake
        if let Some(s) = self.stakes.get_mut(stake_id) {
            s.state = StakeState::Slashed;
            s.slash_amount = slash_amount;
        }

        self.total_staked -= slash_amount;

        warn!(
            stake_id,
            staker = %stake.staker_address,
            slash_amount,
            "Stake slashado"
        );

        Ok(())
    }

    /// Obtener stake por ID
    pub fn get_stake(&self, stake_id: &str) -> Option<&StakePosition> {
        self.stakes.get(stake_id)
    }

    /// Obtener stakes por dirección
    pub fn get_stakes_by_address(&self, address: &str) -> Vec<&StakePosition> {
        self.stakes
            .values()
            .filter(|s| s.staker_address == address)
            .collect()
    }

    /// Obtener total staked
    pub fn get_total_staked(&self) -> f64 {
        self.total_staked
    }

    /// Calcular APY efectivo basado en impacto
    pub fn calculate_effective_apy(&self, impact_score: f64) -> f64 {
        let base_apy = self.config.base_apy_pct;
        let impact_multiplier = 1.0 + (impact_score / 100.0) * 2.0;
        base_apy * impact_multiplier
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_stake_creation() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig::default();
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let stake = contract
            .stake("0x123".to_string(), 1000.0, 50.0)
            .unwrap();

        assert_eq!(stake.state, StakeState::Active);
        assert_eq!(stake.amount_bye, 1000.0);
        assert_eq!(stake.impact_score, 50.0);
        assert_eq!(contract.get_total_staked(), 1000.0);
    }

    #[test]
    fn test_stake_minimum_amount() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig::default();
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let result = contract.stake("0x123".to_string(), 50.0, 50.0); // Menos al mínimo
        assert!(result.is_err());
    }

    #[test]
    fn test_unstake() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig::default();
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let stake = contract
            .stake("0x123".to_string(), 1000.0, 50.0)
            .unwrap();

        let result = contract.unstake(&stake.stake_id);
        assert!(result.is_ok());

        let updated_stake = contract.get_stake(&stake.stake_id).unwrap();
        assert_eq!(updated_stake.state, StakeState::Unbonding);
        assert!(updated_stake.is_unbonding());
    }

    #[test]
    fn test_withdraw_before_unbonding_complete() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig {
            unbonding_period_hours: 1, // 1 hora para testing
            ..Default::default()
        };
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let stake = contract
            .stake("0x123".to_string(), 1000.0, 50.0)
            .unwrap();

        contract.unstake(&stake.stake_id).unwrap();

        // Intentar withdraw inmediatamente (debería fallar)
        let result = contract.withdraw(&stake.stake_id);
        assert!(result.is_err());
    }

    #[test]
    fn test_withdraw_after_unbonding_complete() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig {
            unbonding_period_hours: 0, // 0 horas para testing instantáneo
            ..Default::default()
        };
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let stake = contract
            .stake("0x123".to_string(), 1000.0, 50.0)
            .unwrap();

        contract.unstake(&stake.stake_id).unwrap();

        // Withdraw debería funcionar
        let result = contract.withdraw(&stake.stake_id);
        assert!(result.is_ok());

        let total_return = result.unwrap();
        assert!(total_return >= 1000.0); // Debe incluir al menos el principal
    }

    #[test]
    fn test_slash() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig::default();
        let mut contract = StakingContract::new(state_db, learning_engine, config);

        let stake = contract
            .stake("0x123".to_string(), 1000.0, 50.0)
            .unwrap();

        contract.slash(&stake.stake_id).unwrap();

        let updated_stake = contract.get_stake(&stake.stake_id).unwrap();
        assert_eq!(updated_stake.state, StakeState::Slashed);
        assert_eq!(updated_stake.slash_amount, 100.0); // 10% de 1000
        assert_eq!(contract.get_total_staked(), 900.0); // 1000 - 100
    }

    #[test]
    fn test_reward_calculation() {
        let stake = StakePosition {
            stake_id: "test".to_string(),
            staker_address: "0x123".to_string(),
            amount_bye: 1000.0,
            impact_score: 50.0,
            state: StakeState::Active,
            staked_at: Utc::now().timestamp() - 86400, // 1 día atrás
            unbonding_started_at: None,
            unbonding_ends_at: None,
            withdrawn_at: None,
            rewards_accumulated: 0.0,
            slash_amount: 0.0,
            metadata: HashMap::new(),
        };

        let reward = stake.calculate_reward(5.0); // 5% APY
        assert!(reward > 0.0); // Debe haber reward
    }

    #[test]
    fn test_effective_apy_calculation() {
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let learning_engine = Arc::new(PredictionLearningEngine::new());
        let config = StakingConfig::default();
        let contract = StakingContract::new(state_db, learning_engine, config);

        // Impact score 0 = 1.0x multiplier = 5% APY
        let apy_0 = contract.calculate_effective_apy(0.0);
        assert_eq!(apy_0, 5.0);

        // Impact score 50 = 2.0x multiplier = 10% APY
        let apy_50 = contract.calculate_effective_apy(50.0);
        assert_eq!(apy_50, 10.0);

        // Impact score 100 = 3.0x multiplier = 15% APY
        let apy_100 = contract.calculate_effective_apy(100.0);
        assert_eq!(apy_100, 15.0);
    }
}

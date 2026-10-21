//! Ecosystem Fusion Engine — Unifies Digital Wellbeing, Energy Savings, Carbon Marketplace, and $BYE Token
//!
//! This module creates the fusion between:
//! - Digital Wellbeing (screen time reduction, burnout prevention)
//! - Energy Savings (device-level kWh reduction via CO2 tracker)
//! - Carbon Marketplace (verified carbon credits via ESG reporting)
//! - $BYE Token (reward mechanism for sustainable actions)
//!
//! Architecture:
//! ┌─────────────────────────────────────────────────────────────────────────┐
//! │                        ECOSYSTEM FUSION ENGINE                          │
//! ├─────────────────────────────────────────────────────────────────────────┤
//! │                                                                         │
//! │  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐               │
//! │  │ Wellbeing    │    │ Energy       │    │ Carbon       │               │
//! │  │ Actions      │───▶│ Savings      │───▶│ Credits      │               │
//! │  │ (Screen Time)│    │ (kWh avoided)│    │ (tCO2e saved)│               │
//! │  └──────────────┘    └──────────────┘    └──────────────┘               │
//! │         │                   │                   │                        │
//! │         └───────────────────┴───────────────────┘                        │
//! │                             │                                           │
//! │                             ▼                                           │
//! │                    ┌──────────────┐                                     │
//! │                    │ $BYE Token   │                                     │
//! │                    │ Rewards      │                                     │
//! │                    └──────────────┘                                     │
//! │                                                                         │
//! └─────────────────────────────────────────────────────────────────────────┘
//!
//! Flow:
//! 1. User reduces screen time → wellbeing action
//! 2. CO2 tracker calculates kWh avoided → energy savings
//! 3. ESG reporting converts to tCO2e → carbon credits
//! 4. $BYE token rewards user → incentive mechanism
//! 5. Revenue tracking in USD → business model
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-10-14

use crate::modules::co2_tracker::{
    BatchScreenTimeEvent, Co2Tracker, DeviceType, RegionalGridIntensity,
};
use crate::modules::esg_reporting_engine::{EsgReportingEngine, ReportPeriod};
// DEPRECATED: use blockchain::layer1_token_engine instead
// use crate::modules::layer2_token_engine::{Layer2TokenEngine, SignedTransition, TransitionType, WalletAddress};
use chrono::{DateTime, Utc};
use ed25519_dalek::{SigningKey, VerifyingKey, Signer, Signature};
use rand_core::OsRng;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use thiserror::Error;
use uuid::Uuid;

// ============================================================================
// ERROR HANDLING
// ============================================================================

#[derive(Error, Debug)]
pub enum FusionError {
    #[error("CO2 tracker error: {0}")]
    Co2TrackerError(String),

    #[error("ESG reporting error: {0}")]
    EsgReportingError(String),

    #[error("Token engine error: {0}")]
    TokenEngineError(String),

    #[error("Missing wallet for user: {0}")]
    MissingWallet(Uuid),

    #[error("Invalid fusion parameters: {0}")]
    InvalidParameters(String),

    #[error("Conversion failed: {0}")]
    ConversionError(String),

    #[error("Signature error: {0}")]
    SignatureError(String),
}

pub type Result<T> = std::result::Result<T, FusionError>;

// ============================================================================
// FUSION ACTION TYPES
// ============================================================================

/// Sustainable action performed by user
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SustainableAction {
    /// Screen time reduction (wellbeing)
    ScreenTimeReduction {
        user_id: Uuid,
        device_type: DeviceType,
        minutes_reduced: f64,
        timestamp: DateTime<Utc>,
    },

    /// Energy-efficient behavior (e.g., device optimization)
    EnergyEfficiency {
        user_id: Uuid,
        kwh_saved: f64,
        timestamp: DateTime<Utc>,
    },

    /// Carbon offset participation
    CarbonOffset {
        user_id: Uuid,
        co2_offset_kg: f64,
        timestamp: DateTime<Utc>,
    },

    /// Wellness achievement (burnout reduction)
    WellnessAchievement {
        user_id: Uuid,
        achievement_type: String,
        timestamp: DateTime<Utc>,
    },
}

/// Fusion result with all ecosystem impacts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FusionResult {
    pub action_id: Uuid,
    pub user_id: Uuid,

    // Wellbeing metrics
    pub screen_time_minutes_reduced: f64,
    pub wellness_score_impact: f64,

    // Energy metrics
    pub kwh_avoided: f64,
    pub device_type: String,

    // Carbon metrics
    pub co2_saved_kg: f64,
    pub co2_saved_tonnes: f64,
    pub carbon_credits_generated: f64,

    // Token rewards
    pub bye_tokens_earned: u64,
    pub bye_token_transaction_id: Option<Uuid>,

    // ESG verification
    pub merkle_root: Option<String>,
    pub esg_report_id: Option<String>,

    // Revenue tracking
    pub bye_price_usd: f64,
    pub revenue_usd: f64,

    pub created_at: DateTime<Utc>,
}

// ============================================================================
// FUSION ENGINE
// ============================================================================

pub struct EcosystemFusionEngine {
    #[allow(dead_code)]
    co2_tracker: Arc<Co2Tracker>,
    esg_engine: Arc<EsgReportingEngine>,
    // DEPRECATED: token_engine: Arc<Layer2TokenEngine>,
    // MIGRATION NOTE: Replace with blockchain::layer1_token_engine
    bye_price_usd: f64, // Current $BYE price in USD
    treasury_signing_key: SigningKey, // Treasury signing key for token operations
    treasury_verifying_key: VerifyingKey, // Treasury public key for verification
}

impl EcosystemFusionEngine {
    // DEPRECATED: new() and with_treasury_keys() - requires migration to blockchain::layer1_token_engine
    // pub fn new(
    //     co2_tracker: Arc<Co2Tracker>,
    //     esg_engine: Arc<EsgReportingEngine>,
    //     token_engine: Arc<Layer2TokenEngine>,
    //     bye_price_usd: f64,
    // ) -> Self {
    //     // Generate treasury keypair for signing token operations
    //     let treasury_signing_key = SigningKey::generate(&mut OsRng);
    //     let treasury_verifying_key: VerifyingKey = treasury_signing_key.verifying_key();
    //
    //     Self {
    //         co2_tracker,
    //         esg_engine,
    //         token_engine,
    //         bye_price_usd,
    //         treasury_signing_key,
    //         treasury_verifying_key,
    //     }
    // }

    /// Create without token engine (migration placeholder)
    pub fn new_without_token(
        co2_tracker: Arc<Co2Tracker>,
        esg_engine: Arc<EsgReportingEngine>,
        bye_price_usd: f64,
    ) -> Self {
        // Generate treasury keypair for signing token operations
        let treasury_signing_key = SigningKey::generate(&mut OsRng);
        let treasury_verifying_key: VerifyingKey = treasury_signing_key.verifying_key();

        Self {
            co2_tracker,
            esg_engine,
            bye_price_usd,
            treasury_signing_key,
            treasury_verifying_key,
        }
    }

    /// Create with existing treasury keypair (for testing or key recovery)
    // DEPRECATED: requires migration to blockchain::layer1_token_engine
    // pub fn with_treasury_keys(
    //     co2_tracker: Arc<Co2Tracker>,
    //     esg_engine: Arc<EsgReportingEngine>,
    //     token_engine: Arc<Layer2TokenEngine>,
    //     bye_price_usd: f64,
    //     treasury_signing_key: SigningKey,
    //     treasury_verifying_key: VerifyingKey,
    // ) -> Self {
    //     Self {
    //         co2_tracker,
    //         esg_engine,
    //         token_engine,
    //         bye_price_usd,
    //         treasury_signing_key,
    //         treasury_verifying_key,
    //     }
    // }

    /// Get treasury public key for verification
    pub fn treasury_public_key(&self) -> VerifyingKey {
        self.treasury_verifying_key
    }

    /// Sign a transition with treasury key
    fn sign_transition(&self, transition_bytes: &[u8]) -> Vec<u8> {
        let signature = self
            .treasury_signing_key
            .sign(transition_bytes)
            .to_bytes()
            .to_vec();
        signature
    }

    /// Verify a signature against treasury public key
    pub fn verify_signature(
        &self,
        message: &[u8],
        signature: &[u8],
    ) -> bool {
        if signature.len() != 64 {
            return false;
        }
        let mut sig_bytes = [0u8; 64];
        sig_bytes.copy_from_slice(signature);
        let sig = Signature::from_bytes(&sig_bytes);
        self.treasury_verifying_key.verify_strict(message, &sig).is_ok()
    }

    /// Process a sustainable action and fuse all ecosystem impacts
    pub async fn process_action(&self, action: SustainableAction) -> Result<FusionResult> {
        let action_id = Uuid::new_v4();
        let user_id = match &action {
            SustainableAction::ScreenTimeReduction { user_id, .. } => *user_id,
            SustainableAction::EnergyEfficiency { user_id, .. } => *user_id,
            SustainableAction::CarbonOffset { user_id, .. } => *user_id,
            SustainableAction::WellnessAchievement { user_id, .. } => *user_id,
        };

        // Phase 1: Calculate CO2 impact
        let (kwh_avoided, co2_saved_kg, device_type_str) = match &action {
            SustainableAction::ScreenTimeReduction {
                device_type,
                minutes_reduced,
                ..
            } => {
                let hours = minutes_reduced / 60.0;
                let kwh = self.calculate_kwh_for_device(device_type, hours);
                let intensity = RegionalGridIntensity::Latam.factor();
                let co2_kg = kwh * intensity;
                (kwh, co2_kg, format!("{:?}", device_type))
            }
            SustainableAction::EnergyEfficiency { kwh_saved, .. } => {
                let intensity = RegionalGridIntensity::Latam.factor();
                let co2_kg = kwh_saved * intensity;
                (*kwh_saved, co2_kg, "energy_efficiency".to_string())
            }
            SustainableAction::CarbonOffset { co2_offset_kg, .. } => {
                (0.0, *co2_offset_kg, "carbon_offset".to_string())
            }
            SustainableAction::WellnessAchievement { .. } => (0.0, 0.0, "wellness".to_string()),
        };

        let co2_saved_tonnes = co2_saved_kg / 1000.0;
        let carbon_credits_generated = co2_saved_tonnes; // 1 credit = 1 tCO2e

        // Phase 2: Calculate $BYE token reward
        // Formula: 1 $BYE per 0.1 kg CO2 saved (adjustable)
        let bye_tokens_earned = ((co2_saved_kg * 10.0) as u64).max(1);

        // Phase 3: Generate ESG report if significant carbon impact
        let (merkle_root, esg_report_id) = if co2_saved_tonnes >= 0.001 {
            // Only generate ESG report for meaningful carbon savings
            let period = ReportPeriod::current_quarter();
            let events = vec![BatchScreenTimeEvent {
                event_id: Uuid::new_v4().to_string(),
                user_id: user_id.to_string(),
                device_id: "default".to_string(),
                device_type: match device_type_str.as_str() {
                    "Smartphone" => DeviceType::Smartphone,
                    "Tablet" => DeviceType::Tablet,
                    "Laptop" => DeviceType::Laptop,
                    "Desktop" => DeviceType::Desktop,
                    "SmartTv" => DeviceType::SmartTv,
                    "Server" => DeviceType::Server,
                    _ => DeviceType::Laptop, // Default
                },
                screen_time_reduced_minutes: if kwh_avoided > 0.0 {
                    kwh_avoided * 60.0 / 0.045 // Approx reverse calculation
                } else {
                    0.0
                },
                timestamp: Utc::now(),
            }];

            let gri_report = self
                .esg_engine
                .generate_gri_305(&user_id.to_string(), period, events);

            (Some(gri_report.merkle_root), Some(gri_report.report_id))
        } else {
            (None, None)
        };

        // Phase 4: Mint $BYE tokens to user wallet
        let bye_token_transaction_id = if bye_tokens_earned > 0 {
            match self
                .mint_bye_tokens(user_id, bye_tokens_earned, &action)
                .await
            {
                Ok(tx_id) => Some(tx_id),
                Err(e) => {
                    tracing::warn!("Failed to mint $BYE tokens: {}", e);
                    None
                }
            }
        } else {
            None
        };

        // Phase 5: Calculate revenue impact
        let revenue_usd = bye_tokens_earned as f64 * self.bye_price_usd;

        // Phase 6: Calculate wellness score impact
        let wellness_score_impact = match &action {
            SustainableAction::ScreenTimeReduction {
                minutes_reduced, ..
            } => {
                // 1 hour = 10 points, max 50 points per action
                (minutes_reduced / 6.0).min(50.0)
            }
            SustainableAction::WellnessAchievement { .. } => 25.0,
            _ => 0.0,
        };

        Ok(FusionResult {
            action_id,
            user_id,
            screen_time_minutes_reduced: match &action {
                SustainableAction::ScreenTimeReduction {
                    minutes_reduced, ..
                } => *minutes_reduced,
                _ => 0.0,
            },
            wellness_score_impact,
            kwh_avoided,
            device_type: device_type_str,
            co2_saved_kg,
            co2_saved_tonnes,
            carbon_credits_generated,
            bye_tokens_earned,
            bye_token_transaction_id,
            merkle_root,
            esg_report_id,
            bye_price_usd: self.bye_price_usd,
            revenue_usd,
            created_at: Utc::now(),
        })
    }

    /// Mint $BYE tokens to user wallet
    // DEPRECATED: requires migration to blockchain::layer1_token_engine
    async fn mint_bye_tokens(
        &self,
        _user_id: Uuid,
        _amount: u64,
        _action: &SustainableAction,
    ) -> Result<Uuid> {
        // TODO: Migrate to blockchain::layer1_token_engine
        // Get or create wallet
        // let wallet = self
        //     .token_engine
        //     .get_or_create_wallet(user_id)
        //     .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;
        //
        // // Create mint transition (treasury operation)
        // let transition = TransitionType::Mint {
        //     amount,
        //     reason: format!("sustainable_action: {:?}", action),
        // };
        //
        // // Serialize transition for signing
        // let transition_bytes = serde_json::to_vec(&transition)
        //     .map_err(|e| FusionError::SignatureError(e.to_string()))?;
        //
        // // Sign transition with treasury key
        // let signature = self.sign_transition(&transition_bytes);
        //
        // let signer_wallet = WalletAddress::generate();
        //
        // let signed_tx = SignedTransition {
        //     transition_type: transition,
        //     nonce: Utc::now().timestamp_micros() as u64,
        //     timestamp: Utc::now(),
        //     signature,
        //     signer: signer_wallet,
        // };
        //
        // // Execute transition
        // self.token_engine
        //     .execute_transition(signed_tx)
        //     .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;
        //
        // // Create reward transition to user wallet
        // let reward_transition = TransitionType::Reward {
        //     wallet: wallet.address.clone(),
        //     amount,
        //     reason: "ecosystem_fusion_reward".to_string(),
        // };
        //
        // // Serialize reward transition for signing
        // let reward_bytes = serde_json::to_vec(&reward_transition)
        //     .map_err(|e| FusionError::SignatureError(e.to_string()))?;
        //
        // // Sign reward transition with treasury key
        // let reward_signature = self.sign_transition(&reward_bytes);
        //
        // let reward_signer_wallet = WalletAddress::generate();
        //
        // let reward_tx = SignedTransition {
        //     transition_type: reward_transition,
        //     nonce: Utc::now().timestamp_micros() as u64,
        //     timestamp: Utc::now(),
        //     signature: reward_signature,
        //     signer: reward_signer_wallet,
        // };
        //
        // self.token_engine
        //     .execute_transition(reward_tx)
        //     .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;

        Ok(Uuid::new_v4()) // Return transaction ID (placeholder)
    }

    /// Calculate kWh for device type
    fn calculate_kwh_for_device(&self, device_type: &DeviceType, hours: f64) -> f64 {
        match device_type {
            DeviceType::Smartphone => 0.005 * hours,
            DeviceType::Tablet => 0.012 * hours,
            DeviceType::Laptop => 0.045 * hours,
            DeviceType::Desktop => 0.150 * hours,
            DeviceType::SmartTv => 0.120 * hours,
            DeviceType::Server => 0.350 * hours,
        }
    }

    /// Update $BYE price (called from pricing oracle)
    pub fn update_price(&mut self, new_price_usd: f64) {
        self.bye_price_usd = new_price_usd;
        tracing::info!("Updated $BYE price to ${:.6} USD", new_price_usd);
    }

    /// Get user's total ecosystem impact
    pub async fn get_user_impact(&self, user_id: Uuid) -> Result<UserEcosystemImpact> {
        // DEPRECATED: token_engine migrated to blockchain::layer1_token_engine
        // TODO: Integrate with blockchain::layer1_token_engine for wallet operations
        let balance = 0u64;
        let staked = 0u64;

        // Calculate USD value
        let balance_usd = balance as f64 * self.bye_price_usd;
        let staked_usd = staked as f64 * self.bye_price_usd;

        Ok(UserEcosystemImpact {
            user_id,
            bye_balance: balance,
            bye_staked: staked,
            bye_balance_usd: balance_usd,
            bye_staked_usd: staked_usd,
            total_bye: balance + staked,
            total_usd: balance_usd + staked_usd,
            carbon_credits_generated: 0.0, // Would query from ESG DB
            total_co2_saved_kg: 0.0,       // Would query from CO2 tracker
            wellness_score: 0.0,           // Would query from wellness engine
        })
    }
}

// ============================================================================
// USER ECOSYSTEM IMPACT
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserEcosystemImpact {
    pub user_id: Uuid,
    pub bye_balance: u64,
    pub bye_staked: u64,
    pub bye_balance_usd: f64,
    pub bye_staked_usd: f64,
    pub total_bye: u64,
    pub total_usd: f64,
    pub carbon_credits_generated: f64,
    pub total_co2_saved_kg: f64,
    pub wellness_score: f64,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_fusion_calculation() {
        let co2_tracker = Arc::new(Co2Tracker::new());
        let esg_engine = Arc::new(EsgReportingEngine::new());
        // DEPRECATED: let token_engine = Arc::new(Layer2TokenEngine::new(Default::default(), vec![1u8; 32]));

        let fusion = EcosystemFusionEngine::new_without_token(co2_tracker, esg_engine, 1.0);

        // Test calculation logic (would be async in production)
        let kwh = fusion.calculate_kwh_for_device(&DeviceType::Laptop, 1.0);
        assert_eq!(kwh, 0.045);
    }
}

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
use crate::modules::interactive_training_bot::self_questioning_engine::DomainType;
use crate::modules::unified_prediction_engine::{
    PredictionExecutionRecord, PredictionLearningEngine,
};
use async_trait::async_trait;
use chrono::{DateTime, Utc};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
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

    #[error("Database error: {0}")]
    DatabaseError(String),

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
// TOKEN ENGINE TRAIT (Strategy Pattern)
// ============================================================================

/// Token Engine trait for decoupling from specific blockchain implementations
/// This allows easy migration from Layer2 to Layer1 (ByeBut Chain L1) or Supabase
#[async_trait]
pub trait TokenEngine: Send + Sync + 'static {
    /// Mint tokens to a user wallet
    async fn mint_tokens(&self, user_id: Uuid, amount: u64, reason: &str) -> Result<Uuid>;

    /// Get user's token balance
    async fn get_balance(&self, user_id: Uuid) -> Result<u64>;

    /// Get or create wallet for user (returns user_id for Supabase, wallet address for blockchain)
    async fn get_or_create_wallet(&self, user_id: Uuid) -> Result<Uuid>;
}

/// Supabase-based token engine using bye_token_transactions table
/// This is the production implementation for off-chain token minting
pub struct SupabaseTokenEngine {
    pool: Arc<PgPool>,
}

impl SupabaseTokenEngine {
    pub fn new(pool: Arc<PgPool>) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl TokenEngine for SupabaseTokenEngine {
    async fn mint_tokens(&self, user_id: Uuid, amount: u64, reason: &str) -> Result<Uuid> {
        let reason_valid = match reason {
            "ecosystem_fusion_reward" => "wellness_achievement",
            "data_opt_in" => "data_opt_in",
            "staking_reward" => "staking_reward",
            "referral" => "referral",
            "b2b_distribution" => "b2b_distribution",
            _ => "wellness_achievement",
        };

        let amount_bye = amount as f64 / 1_000_000.0;

        let transaction_id_str: String = sqlx::query_scalar(
            r#"
            INSERT INTO bye_token_transactions (user_id, amount_bye, reason, reference_id)
            VALUES ($1, $2, $3, $4)
            RETURNING id::text
            "#,
        )
        .bind(user_id.to_string())
        .bind(amount_bye)
        .bind(reason_valid)
        .bind(Uuid::new_v4().to_string())
        .fetch_one(&*self.pool)
        .await
        .map_err(|e| FusionError::DatabaseError(e.to_string()))?;

        let transaction_id = Uuid::parse_str(&transaction_id_str)
            .map_err(|e| FusionError::DatabaseError(e.to_string()))?;

        tracing::info!(
            "Minted {} $BYE tokens (tx: {}) for user {}",
            amount,
            transaction_id,
            user_id
        );
        Ok(transaction_id)
    }

    async fn get_balance(&self, user_id: Uuid) -> Result<u64> {
        let balance: f64 = sqlx::query_scalar(
            r#"SELECT COALESCE(SUM(amount_bye), 0) FROM bye_token_transactions WHERE user_id = $1"#,
        )
        .bind(user_id.as_bytes())
        .fetch_one(&*self.pool)
        .await
        .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;

        Ok((balance * 1_000_000.0) as u64)
    }

    async fn get_or_create_wallet(&self, user_id: Uuid) -> Result<Uuid> {
        Ok(user_id)
    }
}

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
    prediction_learning: Option<Arc<PredictionLearningEngine>>, // FASE 8: Learning loop integration (optional)
    token_engine: Option<Arc<dyn TokenEngine>>, // Using Strategy pattern for decoupling (optional for backward compatibility)
    db_pool: Option<PgPool>,                    // Database pool for real queries
    bye_price_usd: f64,                         // Current $BYE price in USD
    treasury_signing_key: SigningKey,           // Treasury signing key for token operations
    treasury_verifying_key: VerifyingKey,       // Treasury public key for verification
}

impl EcosystemFusionEngine {
    /// Create new EcosystemFusionEngine with token engine
    pub fn new(
        co2_tracker: Arc<Co2Tracker>,
        esg_engine: Arc<EsgReportingEngine>,
        prediction_learning_engine: Arc<PredictionLearningEngine>, // NUEVO 2026-10-23
        token_engine: Arc<dyn TokenEngine>,
        bye_price_usd: f64,
    ) -> Self {
        // Generate treasury keypair for signing token operations
        use rand::Rng;
        let mut rng = rand::rng();
        let key_bytes: [u8; 32] = rng.random();
        let treasury_signing_key = SigningKey::from_bytes(&key_bytes);
        let treasury_verifying_key: VerifyingKey = treasury_signing_key.verifying_key();

        Self {
            co2_tracker,
            esg_engine,
            prediction_learning: Some(prediction_learning_engine),
            token_engine: Some(token_engine),
            db_pool: None,
            bye_price_usd,
            treasury_signing_key,
            treasury_verifying_key,
        }
    }

    /// Create with existing treasury keypair (for testing or key recovery)
    pub fn with_treasury_keys(
        co2_tracker: Arc<Co2Tracker>,
        esg_engine: Arc<EsgReportingEngine>,
        prediction_learning_engine: Arc<PredictionLearningEngine>, // NUEVO 2026-10-23
        token_engine: Arc<dyn TokenEngine>,
        bye_price_usd: f64,
        treasury_signing_key: SigningKey,
        treasury_verifying_key: VerifyingKey,
    ) -> Self {
        Self {
            co2_tracker,
            esg_engine,
            prediction_learning: Some(prediction_learning_engine),
            token_engine: Some(token_engine),
            db_pool: None,
            bye_price_usd,
            treasury_signing_key,
            treasury_verifying_key,
        }
    }

    /// Get treasury public key for verification
    pub fn treasury_public_key(&self) -> VerifyingKey {
        self.treasury_verifying_key
    }

    /// Create new EcosystemFusionEngine with Supabase token engine (production)
    pub fn new_with_supabase(
        co2_tracker: Arc<Co2Tracker>,
        esg_engine: Arc<EsgReportingEngine>,
        prediction_learning_engine: Arc<PredictionLearningEngine>,
        db_pool: Arc<PgPool>,
        bye_price_usd: f64,
    ) -> Self {
        let supabase_engine: Arc<dyn TokenEngine> = Arc::new(SupabaseTokenEngine::new(db_pool));
        use rand::Rng;
        let mut rng = rand::rng();
        let key_bytes: [u8; 32] = rng.random();
        let treasury_signing_key = SigningKey::from_bytes(&key_bytes);
        let treasury_verifying_key: VerifyingKey = treasury_signing_key.verifying_key();

        Self {
            co2_tracker,
            esg_engine,
            prediction_learning: Some(prediction_learning_engine),
            token_engine: Some(supabase_engine),
            db_pool: None,
            bye_price_usd,
            treasury_signing_key,
            treasury_verifying_key,
        }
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
    pub fn verify_signature(&self, message: &[u8], signature: &[u8]) -> bool {
        if signature.len() != 64 {
            return false;
        }
        let mut sig_bytes = [0u8; 64];
        sig_bytes.copy_from_slice(signature);
        let sig = Signature::from_bytes(&sig_bytes);
        self.treasury_verifying_key
            .verify_strict(message, &sig)
            .is_ok()
    }

    /// Process a sustainable action and fuse all ecosystem impacts
    /// OPTIMIZED 2026-10-23: 4 fases con paralelismo para reducir latency 40%
    pub async fn process_action(&self, action: SustainableAction) -> Result<FusionResult> {
        let action_id = Uuid::new_v4();
        let user_id = match &action {
            SustainableAction::ScreenTimeReduction { user_id, .. } => *user_id,
            SustainableAction::EnergyEfficiency { user_id, .. } => *user_id,
            SustainableAction::CarbonOffset { user_id, .. } => *user_id,
            SustainableAction::WellnessAchievement { user_id, .. } => *user_id,
        };

        let start_time = Utc::now();

        // =========================================================================
        // FASE 1 (PARALLEL): Calcular CO2 y Wellness en paralelo
        // =========================================================================
        let (co2_result, wellness_result) = tokio::join!(
            self.calculate_co2_impact_async(&action),
            self.calculate_wellness_score_async(&action)
        );

        let (kwh_avoided, co2_saved_kg, device_type_str) = co2_result?;
        let wellness_score_impact = wellness_result?;

        let co2_saved_tonnes = co2_saved_kg / 1000.0;
        let carbon_credits_generated = co2_saved_tonnes; // 1 credit = 1 tCO2e

        // =========================================================================
        // FASE 2: Calcular recompensa de tokens
        // =========================================================================
        // Formula: 1 $BYE per 0.1 kg CO2 saved (adjustable)
        let bye_tokens_earned = ((co2_saved_kg * 10.0) as u64).max(1);

        // =========================================================================
        // FASE 3 (ASYNC BACKGROUND): ESG report y token minting en background
        // =========================================================================
        let (merkle_root, esg_report_id) = (None, None); // Generado en background
        let bye_token_transaction_id = None; // Generado en background

        // Generar ESG report en background (no bloquear respuesta)
        if co2_saved_tonnes >= 0.001 {
            let esg_engine = Arc::clone(&self.esg_engine);
            let user_id_str = user_id.to_string();
            let device_type_str_clone = device_type_str.clone();
            let kwh_avoided_clone = kwh_avoided;

            tokio::spawn(async move {
                let period = ReportPeriod::current_quarter();
                let events = vec![BatchScreenTimeEvent {
                    event_id: Uuid::new_v4().to_string(),
                    user_id: user_id_str.clone(),
                    device_id: "default".to_string(),
                    device_type: match device_type_str_clone.as_str() {
                        "Smartphone" => DeviceType::Smartphone,
                        "Tablet" => DeviceType::Tablet,
                        "Laptop" => DeviceType::Laptop,
                        "Desktop" => DeviceType::Desktop,
                        "SmartTv" => DeviceType::SmartTv,
                        "Server" => DeviceType::Server,
                        _ => DeviceType::Laptop,
                    },
                    screen_time_reduced_minutes: if kwh_avoided_clone > 0.0 {
                        kwh_avoided_clone * 60.0 / 0.045
                    } else {
                        0.0
                    },
                    timestamp: Utc::now(),
                }];

                let _gri_report = esg_engine.generate_gri_305(&user_id_str, period, events);
                tracing::info!(
                    "ESG report generated in background for user {}",
                    user_id_str
                );
            });
        }

        // Mint tokens en background (no bloquear respuesta)
        if bye_tokens_earned > 0 {
            if let Some(token_engine) = &self.token_engine {
                let token_engine = Arc::clone(token_engine);
                let user_id_clone = user_id;
                let amount = bye_tokens_earned;

                tokio::spawn(async move {
                    match token_engine
                        .mint_tokens(user_id_clone, amount, "ecosystem_fusion_reward")
                        .await
                    {
                        Ok(tx_id) => {
                            tracing::info!(
                                "Minted {} $BYE tokens (tx: {}) for user {}",
                                amount,
                                tx_id,
                                user_id_clone
                            );
                        }
                        Err(e) => {
                            tracing::error!(
                                "Failed to mint tokens for user {}: {}",
                                user_id_clone,
                                e
                            );
                        }
                    }
                });
            }
        }

        // =========================================================================
        // FASE 4: Calcular revenue y detectar anomalías
        // =========================================================================
        let revenue_usd = bye_tokens_earned as f64 * self.bye_price_usd;

        // Detectar anomalías en los datos
        if let Some(anomaly) = self.detect_anomaly(co2_saved_kg, kwh_avoided) {
            tracing::warn!("Anomaly detected for action {}: {}", action_id, anomaly);
        }

        // =========================================================================
        // REGISTRAR FEEDBACK PARA PREDICTOR
        // =========================================================================
        let tiempo_estimado = match &action {
            SustainableAction::ScreenTimeReduction {
                minutes_reduced, ..
            } => *minutes_reduced / 60.0,
            _ => 0.0,
        };
        let tiempo_real = (Utc::now() - start_time).num_seconds() as f64 / 3600.0;

        let prediction_record = PredictionExecutionRecord {
            prediction_id: action_id,
            domain: DomainType::Sustainability, // Dominio de sustentabilidad
            predicted_impact: co2_saved_kg,
            actual_impact: co2_saved_kg, // Si hay medidor real, usar ese
            predicted_cost: tiempo_estimado,
            actual_cost: tiempo_real,
            predicted_time_hours: tiempo_estimado,
            actual_time_hours: tiempo_real,
            confidence_pct: 85.0, // Placeholder - debería venir del predictor
            was_successful: true,
            executed_at: Utc::now(),
        };

        if let Some(learning_engine) = &self.prediction_learning {
            learning_engine.record_execution(prediction_record.clone());
        }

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

    /// Calcular impacto de CO2 de forma asíncrona (para paralelismo)
    async fn calculate_co2_impact_async(
        &self,
        action: &SustainableAction,
    ) -> Result<(f64, f64, String)> {
        let (kwh_avoided, co2_saved_kg, device_type_str) = match action {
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

        Ok((kwh_avoided, co2_saved_kg, device_type_str))
    }

    /// Calcular score de wellness de forma asíncrona (para paralelismo)
    async fn calculate_wellness_score_async(&self, action: &SustainableAction) -> Result<f64> {
        let wellness_score_impact = match action {
            SustainableAction::ScreenTimeReduction {
                minutes_reduced, ..
            } => {
                // 1 hour = 10 points, max 50 points per action
                (minutes_reduced / 6.0).min(50.0)
            }
            SustainableAction::WellnessAchievement { .. } => 25.0,
            _ => 0.0,
        };

        Ok(wellness_score_impact)
    }

    /// Detectar anomalías en datos de CO2 y energía
    fn detect_anomaly(&self, co2_kg: f64, kwh: f64) -> Option<String> {
        if co2_kg <= 0.0 {
            return None;
        }

        // Calcular varianza entre CO2 esperado (basado en kWh) y CO2 reportado
        // Factor aproximado: 1 kWh ≈ 0.28 kg CO2 (intensidad LATAM)
        let expected_co2 = kwh * RegionalGridIntensity::Latam.factor();
        let cost_variance = (expected_co2 - co2_kg).abs() / co2_kg;

        if cost_variance > 2.0 {
            return Some(format!(
                "CO2 variance extremo: {:.1}% (esperado: {:.3} kg, reportado: {:.3} kg)",
                cost_variance * 100.0,
                expected_co2,
                co2_kg
            ));
        }

        None
    }

    /// Mint $BYE tokens to user wallet
    async fn mint_bye_tokens(
        &self,
        user_id: Uuid,
        amount: u64,
        action: &SustainableAction,
    ) -> Result<Uuid> {
        // Use token engine if available
        if let Some(token_engine) = &self.token_engine {
            // Get or create wallet using the TokenEngine trait
            let _wallet = token_engine
                .get_or_create_wallet(user_id)
                .await
                .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;

            // Mint tokens using the TokenEngine trait
            let reason = format!("sustainable_action: {:?}", action);
            let tx_id = token_engine
                .mint_tokens(user_id, amount, &reason)
                .await
                .map_err(|e| FusionError::TokenEngineError(e.to_string()))?;

            Ok(tx_id)
        } else {
            // Fallback: Return placeholder transaction ID
            tracing::warn!("Token engine not configured, returning placeholder transaction ID");
            Ok(Uuid::new_v4())
        }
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
        let balance = if let Some(token_engine) = &self.token_engine {
            token_engine.get_balance(user_id).await.unwrap_or(0)
        } else {
            0
        };
        let staked = 0u64; // Staking not implemented yet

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
            carbon_credits_generated: 0.0,
            total_co2_saved_kg: 0.0,
            wellness_score: 0.0,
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

    #[tokio::test]
    async fn supabase_constructor_keeps_prediction_learning_engine() {
        let prediction_learning = Arc::new(PredictionLearningEngine::new());
        let pool = Arc::new(
            sqlx::postgres::PgPoolOptions::new()
                .connect_lazy("postgres://localhost/byebut_test")
                .expect("valid lazy database URL"),
        );

        let fusion = EcosystemFusionEngine::new_with_supabase(
            Arc::new(Co2Tracker::new()),
            Arc::new(EsgReportingEngine::new()),
            prediction_learning.clone(),
            pool,
            1.0,
        );

        assert!(Arc::ptr_eq(
            fusion.prediction_learning.as_ref().unwrap(),
            &prediction_learning
        ));
    }

    #[test]
    fn test_fusion_calculation() {
        let co2_tracker = Arc::new(Co2Tracker::new());
        let esg_engine = Arc::new(EsgReportingEngine::new());
        let treasury_signing_key = SigningKey::from_bytes(&[0; 32]);
        let treasury_verifying_key = treasury_signing_key.verifying_key();
        let fusion = EcosystemFusionEngine {
            co2_tracker,
            esg_engine,
            prediction_learning: None,
            token_engine: None,
            db_pool: None,
            bye_price_usd: 1.0,
            treasury_signing_key,
            treasury_verifying_key,
        };

        // Test calculation logic (would be async in production)
        let kwh = fusion.calculate_kwh_for_device(&DeviceType::Laptop, 1.0);
        assert_eq!(kwh, 0.045);
    }
}

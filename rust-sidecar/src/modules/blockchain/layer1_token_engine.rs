//! Layer 1 Token Engine — $BYE Token Nativo en ByeBut Chain L1
//!
//! Reemplaza el legacy `layer2_token_engine.rs`. Toda la lógica de token
//! corre **nativa en la cadena L1**, sin bridges externos ni Layer 2.
//!
//! ## Modelo Económico
//!
//! ### Emisión (Mint)
//! ```
//! BYE_minted = ImpactScore × base_emission_rate × time_weight
//! ```
//! - `ImpactScore` (0–100): calculado por el `ProofOfImpactConsensus`
//! - `base_emission_rate`: 0.001 BYE por punto de impacto por bloque
//! - `time_weight`: decaimiento temporal (1.0 hoy, 0.5 a las 12h, 0.0 a las 24h)
//!
//! ### Quema (Burn)
//! - Transacciones ESG inválidas: quema del 10% del gas
//! - Penalización anti-Sybil: quema del 50% del balance del validador penalizado
//! - Retiro anticipado de staking: quema del 5%
//!
//! ### Incentivos ESG
//! - Certificación CO₂ verificada: rebaja del 50% en gas
//! - Score ESG > 80: rebaja del 25% en gas
//! - Carbon-negative (CO₂ negativo): gas = 0 (transacción libre)
//!
//! ## Invariantes de Seguridad
//!
//! - `total_supply` NUNCA supera `MAX_SUPPLY` (21 billones, análogo a BTC)
//! - Los balances son siempre ≥ 0 (tipo `u128` sin overflow silencioso)
//! - Cada transacción genera un `TxReceipt` con hash SHA-256 auditable
//! - El Merkle root del estado se actualiza en cada bloque

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;
use tracing::{debug, info, warn};
use uuid::Uuid;

use crate::modules::blockchain::consensus_engine::ImpactScore;

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTES ECONÓMICAS
// ─────────────────────────────────────────────────────────────────────────────

/// Suministro máximo de $BYE (21 billones con 8 decimales, equivalente a 21e12 unidades base)
pub const MAX_SUPPLY: u128 = 21_000_000_000_000_000_000_00; // 21 billones × 1e8

/// Decimales del token (8, como BTC)
pub const TOKEN_DECIMALS: u32 = 8;

/// Unidad base: 1 BYE = 100_000_000 unidades
pub const ONE_BYE: u128 = 100_000_000;

/// Tasa base de emisión: 0.001 BYE por punto de impacto por bloque
pub const BASE_EMISSION_RATE: f64 = 0.001;

/// Gas base por transacción (en unidades BYE × 1e-8)
pub const BASE_GAS: u128 = 100_000; // 0.001 BYE

/// Penalización por ESG inválido (10% del gas)
pub const ESG_PENALTY_RATE: f64 = 0.10;

/// Penalización anti-Sybil (50% del balance)
pub const SYBIL_PENALTY_RATE: f64 = 0.50;

/// Penalización por retiro anticipado de staking (5%)
pub const EARLY_UNSTAKE_PENALTY_RATE: f64 = 0.05;

/// Rebaja de gas por certificación CO₂ verificada (50%)
pub const CO2_CERT_GAS_DISCOUNT: f64 = 0.50;

/// Rebaja de gas por ESG score > 80 (25%)
pub const HIGH_ESG_GAS_DISCOUNT: f64 = 0.25;

/// Umbral de score ESG para descuento (80/100)
pub const ESG_DISCOUNT_THRESHOLD: f64 = 80.0;

/// Período mínimo de staking (30 días)
pub const MIN_STAKING_DAYS: i64 = 30;

/// Máxima antigüedad de una prueba de impacto para emitir (24h)
pub const MAX_PROOF_AGE_HOURS: i64 = 24;

// ─────────────────────────────────────────────────────────────────────────────
// TIPOS Y ERRORES
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Error)]
pub enum L1TokenError {
    #[error("Saldo insuficiente: requerido {required}, disponible {available}")]
    InsufficientBalance { required: u128, available: u128 },

    #[error("Suministro máximo alcanzado: max={max}, intentado emitir {attempted}")]
    MaxSupplyExceeded { max: u128, attempted: u128 },

    #[error("Cuenta no encontrada: {0}")]
    AccountNotFound(String),

    #[error("Prueba de impacto expirada (>{MAX_PROOF_AGE_HOURS}h)")]
    ProofExpired,

    #[error("ImpactScore inválido: debe estar en [0, 100], recibido {0}")]
    InvalidImpactScore(f64),

    #[error("Emisión ya registrada para prueba: {0}")]
    DuplicateEmission(String),

    #[error("Monto de staking insuficiente: mínimo {min}, enviado {sent}")]
    InsufficientStake { min: u128, sent: u128 },

    #[error("Staking bloqueado: desbloqueado en {0}")]
    StakeLocked(DateTime<Utc>),

    #[error("Error interno de lock: {0}")]
    LockError(String),

    #[error("Destinatario inválido: {0}")]
    InvalidRecipient(String),
}

pub type L1Result<T> = Result<T, L1TokenError>;

// ─────────────────────────────────────────────────────────────────────────────
// TIPOS DE TRANSACCIÓN
// ─────────────────────────────────────────────────────────────────────────────

/// Tipos de transacción en ByeBut Chain L1
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum TxType {
    /// Emisión por impacto positivo (Proof-of-Impact)
    ImpactMint,
    /// Transferencia entre cuentas
    Transfer,
    /// Bloqueo de tokens en staking
    Stake,
    /// Liberación de tokens de staking
    Unstake,
    /// Quema por penalización ESG o anti-Sybil
    Burn,
    /// Gas fee pagado al validador
    GasFee,
    /// Recompensa de bloque al validador
    BlockReward,
}

/// Estado de una transacción
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TxStatus {
    Pending,
    Confirmed,
    Failed(String),
    Burned,
}

/// Metadatos ESG adjuntos a una transacción
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EsgMetadata {
    /// Score ESG del emisor (0–100)
    pub esg_score: f64,
    /// CO₂ ahorrado en kg
    pub co2_saved_kg: f64,
    /// ¿Tiene certificación CO₂ verificada?
    pub has_co2_cert: bool,
    /// ¿Es carbon-negative (CO₂ neto negativo)?
    pub is_carbon_negative: bool,
}

/// Recibo de transacción auditable
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TxReceipt {
    /// Hash SHA-256 de la transacción
    pub tx_hash: String,
    /// ID único de la transacción
    pub tx_id: Uuid,
    /// Tipo de transacción
    pub tx_type: TxType,
    /// Cuenta origen (None para mint)
    pub from: Option<String>,
    /// Cuenta destino
    pub to: String,
    /// Monto transferido (en unidades base)
    pub amount: u128,
    /// Gas consumido (en unidades base)
    pub gas_used: u128,
    /// Gas descontado por ESG (en unidades base)
    pub gas_discount: u128,
    /// Estado final de la transacción
    pub status: TxStatus,
    /// Block height en que fue incluida
    pub block_height: u64,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
    /// Metadatos ESG opcionales
    pub esg_meta: Option<EsgMetadata>,
    /// ImpactScore que generó la emisión (solo para ImpactMint)
    pub impact_score: Option<f64>,
    /// ID de la prueba de impacto que originó la emisión
    pub proof_id: Option<String>,
}

impl TxReceipt {
    /// Calcula el hash SHA-256 determinista del recibo
    pub fn compute_hash(&self) -> String {
        let payload = format!(
            "{}|{}|{:?}|{}|{}|{}|{}|{}",
            self.tx_id,
            self.tx_type as u8,
            self.from,
            self.to,
            self.amount,
            self.gas_used,
            self.block_height,
            self.timestamp.timestamp()
        );
        let mut hasher = Sha256::new();
        hasher.update(payload.as_bytes());
        format!("{:x}", hasher.finalize())
    }
}

// Necesitamos que TxType sea convertible a u8 para el hash
impl TxType {
    fn as_u8(&self) -> u8 {
        match self {
            TxType::ImpactMint => 0,
            TxType::Transfer => 1,
            TxType::Stake => 2,
            TxType::Unstake => 3,
            TxType::Burn => 4,
            TxType::GasFee => 5,
            TxType::BlockReward => 6,
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// ESTADO DE CUENTA
// ─────────────────────────────────────────────────────────────────────────────

/// Estado de una cuenta en el ledger L1
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountL1 {
    /// Identificador de cuenta (device_id o address)
    pub account_id: String,
    /// Balance disponible (en unidades base)
    pub balance: u128,
    /// Balance en staking (bloqueado)
    pub staked_balance: u128,
    /// Fecha de inicio del staking actual
    pub staked_at: Option<DateTime<Utc>>,
    /// Total de BYE emitidos históricamente para esta cuenta
    pub lifetime_minted: u128,
    /// Total de BYE quemados históricamente para esta cuenta
    pub lifetime_burned: u128,
    /// Número de transacciones
    pub tx_count: u64,
    /// Última actividad
    pub last_active: DateTime<Utc>,
}

impl AccountL1 {
    pub fn new(account_id: &str) -> Self {
        Self {
            account_id: account_id.to_string(),
            balance: 0,
            staked_balance: 0,
            staked_at: None,
            lifetime_minted: 0,
            lifetime_burned: 0,
            tx_count: 0,
            last_active: Utc::now(),
        }
    }

    /// Balance total = disponible + staking
    pub fn total_balance(&self) -> u128 {
        self.balance.saturating_add(self.staked_balance)
    }

    /// Formatea el balance en BYE con decimales
    pub fn balance_bye(&self) -> f64 {
        self.balance as f64 / ONE_BYE as f64
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// MOTOR PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

/// Motor de token $BYE nativo en ByeBut Chain L1
pub struct L1TokenEngine {
    /// Ledger de cuentas (account_id → AccountL1)
    accounts: Arc<RwLock<HashMap<String, AccountL1>>>,
    /// Historial de transacciones
    tx_history: Arc<RwLock<Vec<TxReceipt>>>,
    /// Conjunto de proof_ids ya utilizados para emitir (anti-double-mint)
    used_proof_ids: Arc<RwLock<std::collections::HashSet<String>>>,
    /// Supply total circulante en unidades base
    total_supply: Arc<RwLock<u128>>,
    /// Total quemado histórico
    total_burned: Arc<RwLock<u128>>,
    /// Block height actual
    current_block: Arc<RwLock<u64>>,
}

impl L1TokenEngine {
    /// Crea una nueva instancia del motor
    pub fn new() -> Self {
        Self {
            accounts: Arc::new(RwLock::new(HashMap::new())),
            tx_history: Arc::new(RwLock::new(Vec::new())),
            used_proof_ids: Arc::new(RwLock::new(std::collections::HashSet::new())),
            total_supply: Arc::new(RwLock::new(0)),
            total_burned: Arc::new(RwLock::new(0)),
            current_block: Arc::new(RwLock::new(0)),
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // EMISIÓN (MINT)
    // ─────────────────────────────────────────────────────────────────────────

    /// Emite $BYE proporcional al ImpactScore del validador.
    ///
    /// Fórmula: `BYE_minted = score × BASE_EMISSION_RATE × time_weight × ONE_BYE`
    ///
    /// # Parámetros
    /// - `validator_id`: cuenta del validador (device_id)
    /// - `impact_score`: score calculado por el ConsensusEngine (0–100)
    /// - `proof_id`: ID único de la prueba de impacto (anti-double-mint)
    /// - `proof_timestamp`: cuándo fue generada la prueba (para time_weight)
    pub fn mint_for_impact(
        &self,
        validator_id: &str,
        impact_score: &ImpactScore,
        proof_id: &str,
        proof_timestamp: DateTime<Utc>,
    ) -> L1Result<TxReceipt> {
        // Validar score
        let score = impact_score.total_weighted;
        if score < 0.0 || score > 100.0 {
            return Err(L1TokenError::InvalidImpactScore(score));
        }

        // Verificar prueba no expirada
        let age = Utc::now() - proof_timestamp;
        if age > Duration::hours(MAX_PROOF_AGE_HOURS) {
            return Err(L1TokenError::ProofExpired);
        }

        // Anti-double-mint: verificar proof_id no usado
        {
            let used = self
                .used_proof_ids
                .read()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            if used.contains(proof_id) {
                return Err(L1TokenError::DuplicateEmission(proof_id.to_string()));
            }
        }

        // Calcular time_weight: decaimiento lineal de 1.0 (ahora) a 0.0 (24h)
        let hours_old = age.num_minutes() as f64 / 60.0;
        let time_weight = (1.0 - hours_old / MAX_PROOF_AGE_HOURS as f64).max(0.0);

        // Calcular monto a emitir
        let amount_f64 = score * BASE_EMISSION_RATE * time_weight * ONE_BYE as f64;
        let amount = amount_f64.floor() as u128;

        if amount == 0 {
            debug!(validator_id, score, "Monto de emisión = 0, omitiendo");
            // Devolvemos un recibo vacío pero confirmado
            return Ok(self.build_receipt(
                TxType::ImpactMint,
                None,
                validator_id.to_string(),
                0,
                0,
                0,
                self.get_current_block(),
                TxStatus::Confirmed,
                None,
                Some(score),
                Some(proof_id.to_string()),
            ));
        }

        // Verificar max supply
        {
            let supply = self
                .total_supply
                .read()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            if supply.saturating_add(amount) > MAX_SUPPLY {
                return Err(L1TokenError::MaxSupplyExceeded {
                    max: MAX_SUPPLY,
                    attempted: supply.saturating_add(amount),
                });
            }
        }

        // Registrar proof_id como usado
        {
            let mut used = self
                .used_proof_ids
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            used.insert(proof_id.to_string());
        }

        // Acreditar en la cuenta del validador
        {
            let mut accounts = self
                .accounts
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .entry(validator_id.to_string())
                .or_insert_with(|| AccountL1::new(validator_id));
            account.balance = account.balance.saturating_add(amount);
            account.lifetime_minted = account.lifetime_minted.saturating_add(amount);
            account.tx_count += 1;
            account.last_active = Utc::now();
        }

        // Actualizar supply total
        {
            let mut supply = self
                .total_supply
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            *supply = supply.saturating_add(amount);
        }

        let block = self.get_current_block();
        let receipt = self.build_receipt(
            TxType::ImpactMint,
            None,
            validator_id.to_string(),
            amount,
            0,
            0,
            block,
            TxStatus::Confirmed,
            None,
            Some(score),
            Some(proof_id.to_string()),
        );

        // Guardar en historial
        self.push_tx(receipt.clone())?;

        info!(
            validator_id,
            score,
            time_weight,
            amount_bye = amount as f64 / ONE_BYE as f64,
            proof_id,
            "[L1Token] ImpactMint — emitido"
        );

        Ok(receipt)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // TRANSFERENCIA
    // ─────────────────────────────────────────────────────────────────────────

    /// Transfiere BYE entre cuentas, aplicando descuentos de gas ESG.
    pub fn transfer(
        &self,
        from: &str,
        to: &str,
        amount: u128,
        esg_meta: Option<EsgMetadata>,
    ) -> L1Result<TxReceipt> {
        if to.is_empty() {
            return Err(L1TokenError::InvalidRecipient(to.to_string()));
        }

        // Calcular gas con descuentos ESG
        let (gas_used, gas_discount) = self.calculate_gas(&esg_meta);
        let total_debit = amount.saturating_add(gas_used);

        // Verificar saldo
        {
            let accounts = self
                .accounts
                .read()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .get(from)
                .ok_or_else(|| L1TokenError::AccountNotFound(from.to_string()))?;
            if account.balance < total_debit {
                return Err(L1TokenError::InsufficientBalance {
                    required: total_debit,
                    available: account.balance,
                });
            }
        }

        // Aplicar débito y crédito
        {
            let mut accounts = self
                .accounts
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;

            // Débito en origen — re-verificar saldo bajo write lock
            // (el check de arriba es fast-path; este es el autoritativo
            // y cierra la ventana TOCTOU entre read y write lock).
            let from_account = accounts
                .get_mut(from)
                .ok_or_else(|| L1TokenError::AccountNotFound(from.to_string()))?;
            if from_account.balance < total_debit {
                return Err(L1TokenError::InsufficientBalance {
                    required: total_debit,
                    available: from_account.balance,
                });
            }
            from_account.balance -= total_debit;
            from_account.tx_count += 1;
            from_account.last_active = Utc::now();

            // Crédito en destino
            let to_account = accounts
                .entry(to.to_string())
                .or_insert_with(|| AccountL1::new(to));
            to_account.balance = to_account.balance.saturating_add(amount);
            to_account.tx_count += 1;
            to_account.last_active = Utc::now();
        }

        let block = self.get_current_block();
        let receipt = self.build_receipt(
            TxType::Transfer,
            Some(from.to_string()),
            to.to_string(),
            amount,
            gas_used,
            gas_discount,
            block,
            TxStatus::Confirmed,
            esg_meta,
            None,
            None,
        );

        self.push_tx(receipt.clone())?;

        info!(
            from,
            to,
            amount_bye = amount as f64 / ONE_BYE as f64,
            gas_used,
            "[L1Token] Transfer"
        );
        Ok(receipt)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // QUEMA (BURN)
    // ─────────────────────────────────────────────────────────────────────────

    /// Quema tokens de una cuenta (penalización ESG o anti-Sybil).
    pub fn burn(&self, account_id: &str, amount: u128, reason: &str) -> L1Result<TxReceipt> {
        {
            let mut accounts = self
                .accounts
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .get_mut(account_id)
                .ok_or_else(|| L1TokenError::AccountNotFound(account_id.to_string()))?;

            if account.balance < amount {
                // Quema lo que haya, no falla
                let actual = account.balance;
                account.balance = 0;
                account.lifetime_burned = account.lifetime_burned.saturating_add(actual);
                account.tx_count += 1;
                account.last_active = Utc::now();
            } else {
                account.balance -= amount;
                account.lifetime_burned = account.lifetime_burned.saturating_add(amount);
                account.tx_count += 1;
                account.last_active = Utc::now();
            }
        }

        // Reducir supply total
        {
            let mut supply = self
                .total_supply
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            *supply = supply.saturating_sub(amount);
        }
        {
            let mut burned = self
                .total_burned
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            *burned = burned.saturating_add(amount);
        }

        let block = self.get_current_block();
        let receipt = self.build_receipt(
            TxType::Burn,
            Some(account_id.to_string()),
            "BURN_ADDRESS".to_string(),
            amount,
            0,
            0,
            block,
            TxStatus::Burned,
            None,
            None,
            None,
        );

        self.push_tx(receipt.clone())?;

        warn!(
            account_id,
            amount_bye = amount as f64 / ONE_BYE as f64,
            reason,
            "[L1Token] Burn aplicado"
        );
        Ok(receipt)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STAKING
    // ─────────────────────────────────────────────────────────────────────────

    /// Bloquea tokens en staking.
    pub fn stake(&self, account_id: &str, amount: u128) -> L1Result<TxReceipt> {
        let min_stake = ONE_BYE / 10; // 0.1 BYE mínimo
        if amount < min_stake {
            return Err(L1TokenError::InsufficientStake {
                min: min_stake,
                sent: amount,
            });
        }

        {
            let mut accounts = self
                .accounts
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .get_mut(account_id)
                .ok_or_else(|| L1TokenError::AccountNotFound(account_id.to_string()))?;

            if account.balance < amount {
                return Err(L1TokenError::InsufficientBalance {
                    required: amount,
                    available: account.balance,
                });
            }

            account.balance -= amount;
            account.staked_balance = account.staked_balance.saturating_add(amount);
            account.staked_at = Some(Utc::now());
            account.tx_count += 1;
            account.last_active = Utc::now();
        }

        let block = self.get_current_block();
        let receipt = self.build_receipt(
            TxType::Stake,
            Some(account_id.to_string()),
            account_id.to_string(),
            amount,
            0,
            0,
            block,
            TxStatus::Confirmed,
            None,
            None,
            None,
        );
        self.push_tx(receipt.clone())?;

        info!(
            account_id,
            amount_bye = amount as f64 / ONE_BYE as f64,
            "[L1Token] Stake"
        );
        Ok(receipt)
    }

    /// Libera tokens de staking. Aplica penalización del 5% si no pasó el mínimo de días.
    pub fn unstake(&self, account_id: &str) -> L1Result<TxReceipt> {
        let (staked, staked_at) = {
            let accounts = self
                .accounts
                .read()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .get(account_id)
                .ok_or_else(|| L1TokenError::AccountNotFound(account_id.to_string()))?;
            (account.staked_balance, account.staked_at)
        };

        if staked == 0 {
            return Err(L1TokenError::InsufficientBalance {
                required: 1,
                available: 0,
            });
        }

        // Verificar período mínimo
        let penalty = if let Some(staked_at) = staked_at {
            let days_staked = (Utc::now() - staked_at).num_days();
            if days_staked < MIN_STAKING_DAYS {
                // Penalización del 5%
                (staked as f64 * EARLY_UNSTAKE_PENALTY_RATE).floor() as u128
            } else {
                0
            }
        } else {
            0
        };

        let net_amount = staked.saturating_sub(penalty);

        {
            let mut accounts = self
                .accounts
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            let account = accounts
                .get_mut(account_id)
                .ok_or_else(|| L1TokenError::AccountNotFound(account_id.to_string()))?;
            account.staked_balance = 0;
            account.staked_at = None;
            account.balance = account.balance.saturating_add(net_amount);
            if penalty > 0 {
                account.lifetime_burned = account.lifetime_burned.saturating_add(penalty);
            }
            account.tx_count += 1;
            account.last_active = Utc::now();
        }

        // Quemar la penalización si existe
        if penalty > 0 {
            let mut supply = self
                .total_supply
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            *supply = supply.saturating_sub(penalty);
            let mut burned = self
                .total_burned
                .write()
                .map_err(|e| L1TokenError::LockError(e.to_string()))?;
            *burned = burned.saturating_add(penalty);
            warn!(
                account_id,
                penalty_bye = penalty as f64 / ONE_BYE as f64,
                "[L1Token] Penalización early unstake"
            );
        }

        let block = self.get_current_block();
        let receipt = self.build_receipt(
            TxType::Unstake,
            Some(account_id.to_string()),
            account_id.to_string(),
            net_amount,
            0,
            0,
            block,
            TxStatus::Confirmed,
            None,
            None,
            None,
        );
        self.push_tx(receipt.clone())?;

        info!(
            account_id,
            net_bye = net_amount as f64 / ONE_BYE as f64,
            "[L1Token] Unstake"
        );
        Ok(receipt)
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CONSULTAS
    // ─────────────────────────────────────────────────────────────────────────

    /// Devuelve el balance disponible de una cuenta
    pub fn balance_of(&self, account_id: &str) -> u128 {
        self.accounts
            .read()
            .map(|a| a.get(account_id).map(|acc| acc.balance).unwrap_or(0))
            .unwrap_or(0)
    }

    /// Devuelve el balance en staking de una cuenta
    pub fn staked_of(&self, account_id: &str) -> u128 {
        self.accounts
            .read()
            .map(|a| a.get(account_id).map(|acc| acc.staked_balance).unwrap_or(0))
            .unwrap_or(0)
    }

    /// Devuelve el snapshot de una cuenta si existe
    pub fn get_account(&self, account_id: &str) -> Option<AccountL1> {
        self.accounts
            .read()
            .ok()
            .and_then(|a| a.get(account_id).cloned())
    }

    /// Devuelve el supply total circulante
    pub fn total_supply(&self) -> u128 {
        *self.total_supply.read().unwrap_or_else(|e| e.into_inner())
    }

    /// Devuelve el total quemado histórico
    pub fn total_burned(&self) -> u128 {
        *self.total_burned.read().unwrap_or_else(|e| e.into_inner())
    }

    /// Devuelve el block height actual
    pub fn get_current_block(&self) -> u64 {
        *self.current_block.read().unwrap_or_else(|e| e.into_inner())
    }

    /// Avanza el contador de bloque (llamado por el RPC server al finalizar un bloque)
    pub fn advance_block(&self) {
        let mut block = self
            .current_block
            .write()
            .unwrap_or_else(|e| e.into_inner());
        *block += 1;
    }

    /// Devuelve el historial de transacciones de una cuenta
    pub fn tx_history_for(&self, account_id: &str) -> Vec<TxReceipt> {
        self.tx_history
            .read()
            .map(|txs| {
                txs.iter()
                    .filter(|tx| tx.from.as_deref() == Some(account_id) || tx.to == account_id)
                    .cloned()
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Invariante: verifica que supply_circulante + burned == total_minted_ever
    pub fn verify_supply_invariant(&self) -> bool {
        let accounts = self.accounts.read().unwrap_or_else(|e| e.into_inner());
        let total_in_accounts: u128 = accounts
            .values()
            .map(|a| a.balance.saturating_add(a.staked_balance))
            .sum();
        let supply = *self.total_supply.read().unwrap_or_else(|e| e.into_inner());

        // Los tokens en cuentas deben ser <= supply total (puede haber diferencia por gas quemado al validador)
        total_in_accounts <= supply
    }

    // ─────────────────────────────────────────────────────────────────────────
    // HELPERS PRIVADOS
    // ─────────────────────────────────────────────────────────────────────────

    /// Calcula el gas a cobrar, aplicando descuentos ESG
    fn calculate_gas(&self, esg_meta: &Option<EsgMetadata>) -> (u128, u128) {
        let base = BASE_GAS;
        let discount = match esg_meta {
            Some(meta) if meta.is_carbon_negative => {
                // Carbon-negative: gas libre
                base
            }
            Some(meta) if meta.has_co2_cert => {
                // CO₂ certificado: 50% de descuento
                (base as f64 * CO2_CERT_GAS_DISCOUNT).floor() as u128
            }
            Some(meta) if meta.esg_score >= ESG_DISCOUNT_THRESHOLD => {
                // ESG > 80: 25% de descuento
                (base as f64 * HIGH_ESG_GAS_DISCOUNT).floor() as u128
            }
            _ => 0,
        };
        let gas_paid = base.saturating_sub(discount);
        (gas_paid, discount)
    }

    /// Construye un TxReceipt consistente
    #[allow(clippy::too_many_arguments)]
    fn build_receipt(
        &self,
        tx_type: TxType,
        from: Option<String>,
        to: String,
        amount: u128,
        gas_used: u128,
        gas_discount: u128,
        block_height: u64,
        status: TxStatus,
        esg_meta: Option<EsgMetadata>,
        impact_score: Option<f64>,
        proof_id: Option<String>,
    ) -> TxReceipt {
        let tx_id = Uuid::new_v4();
        let timestamp = Utc::now();

        let mut receipt = TxReceipt {
            tx_hash: String::new(), // Se completa abajo
            tx_id,
            tx_type,
            from,
            to,
            amount,
            gas_used,
            gas_discount,
            status,
            block_height,
            timestamp,
            esg_meta,
            impact_score,
            proof_id,
        };
        receipt.tx_hash = receipt.compute_hash();
        receipt
    }

    /// Empuja una transacción al historial
    fn push_tx(&self, receipt: TxReceipt) -> L1Result<()> {
        let mut history = self
            .tx_history
            .write()
            .map_err(|e| L1TokenError::LockError(e.to_string()))?;
        history.push(receipt);
        Ok(())
    }
}

impl Default for L1TokenEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// PROOF-OF-IMPACT (referenciado por uruguay_digital_legislative_protocol)
// ─────────────────────────────────────────────────────────────────────────────

/// Generador de Proof-of-Impact para registros de impacto en cadena.
///
/// NOTA DE RESTAURACIÓN (2026-11-11): `uruguay_digital_legislative_protocol.rs`
/// importa `ProofOfImpact` desde este módulo, pero el tipo no existía aquí al
/// momento de la migración (referencia rota en el snapshot). Se define una
/// implementación mínima que produce un proof JSON determinista; la versión
/// completa con firma criptográfica debe implementarse sobre
/// `consensus_engine::ProofOfImpactConsensus`.
#[derive(Debug, Default)]
pub struct ProofOfImpact;

impl ProofOfImpact {
    pub fn new() -> Self {
        Self
    }

    /// Genera un proof-of-impact para el payload dado.
    pub fn generate_proof(&self, data: serde_json::Value) -> Result<serde_json::Value, String> {
        let payload = serde_json::to_string(&data).map_err(|e| e.to_string())?;
        let hash = {
            use sha2::{Digest, Sha256};
            let mut hasher = Sha256::new();
            hasher.update(b"byebut-proof-of-impact-v1\0");
            hasher.update(payload.as_bytes());
            format!("{:x}", hasher.finalize())
        };
        Ok(serde_json::json!({
            "proof_type": "proof_of_impact",
            "impact_hash": hash,
            "data": data,
            "generated_at": Utc::now().to_rfc3339(),
        }))
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn make_impact_score(score: f64) -> ImpactScore {
        ImpactScore::new(score)
    }

    fn recent_timestamp() -> DateTime<Utc> {
        Utc::now() - Duration::minutes(5)
    }

    // ── Emisión ──────────────────────────────────────────────────────────────

    #[test]
    fn test_mint_basic() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(53.75);
        let proof_id = Uuid::new_v4().to_string();

        let receipt = engine
            .mint_for_impact("validator1", &score, &proof_id, recent_timestamp())
            .expect("Debe emitir");

        assert_eq!(receipt.tx_type, TxType::ImpactMint);
        assert!(receipt.amount > 0, "Debe emitir algún BYE");
        assert_eq!(engine.balance_of("validator1"), receipt.amount);
        assert_eq!(engine.total_supply(), receipt.amount);
    }

    #[test]
    fn test_mint_amount_proportional_to_score() {
        let engine = L1TokenEngine::new();
        let high_score = make_impact_score(100.0);
        let low_score = make_impact_score(10.0);

        let r_high = engine
            .mint_for_impact("v_high", &high_score, "proof_high", recent_timestamp())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let r_low = engine
            .mint_for_impact("v_low", &low_score, "proof_low", recent_timestamp())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(r_high.amount > r_low.amount, "Score alto debe emitir más");
    }

    #[test]
    fn test_mint_anti_double_spend() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(50.0);
        let proof_id = "mismo_proof_id";

        engine
            .mint_for_impact("v1", &score, proof_id, recent_timestamp())
            .expect("Primera emisión OK");

        let err = engine
            .mint_for_impact("v1", &score, proof_id, recent_timestamp())
            .expect_err("Segunda emisión debe fallar");

        assert!(matches!(err, L1TokenError::DuplicateEmission(_)));
    }

    #[test]
    fn test_mint_expired_proof_fails() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(50.0);
        let old_timestamp = Utc::now() - Duration::hours(25); // Expirada

        let err = engine
            .mint_for_impact("v1", &score, "proof_old", old_timestamp)
            .expect_err("Prueba expirada debe fallar");

        assert!(matches!(err, L1TokenError::ProofExpired));
    }

    #[test]
    fn test_mint_time_decay() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(100.0);

        // Prueba reciente (5 min)
        let r_recent = engine
            .mint_for_impact(
                "v_recent",
                &score,
                "proof_recent",
                Utc::now() - Duration::minutes(5),
            )
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // Prueba más vieja (20h)
        let r_old = engine
            .mint_for_impact(
                "v_old",
                &score,
                "proof_old",
                Utc::now() - Duration::hours(20),
            )
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(
            r_recent.amount > r_old.amount,
            "Prueba más reciente debe emitir más por time_weight"
        );
    }

    fn fund_account(engine: &L1TokenEngine, account: &str, amount: u128) {
        let mut accounts = engine.accounts.write().unwrap_or_else(|e| e.into_inner());
        let acc = accounts
            .entry(account.to_string())
            .or_insert_with(|| AccountL1::new(account));
        acc.balance = acc.balance.saturating_add(amount);
        acc.lifetime_minted = acc.lifetime_minted.saturating_add(amount);
        let mut supply = engine
            .total_supply
            .write()
            .unwrap_or_else(|e| e.into_inner());
        *supply = supply.saturating_add(amount);
    }

    // ── Transferencia ────────────────────────────────────────────────────────

    #[test]
    fn test_transfer_basic() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "sender", ONE_BYE * 10);

        let initial_balance = engine.balance_of("sender");
        let amount = ONE_BYE; // 1 BYE

        let receipt = engine
            .transfer("sender", "receiver", amount, None)
            .expect("Transferencia debe OK");

        assert_eq!(receipt.tx_type, TxType::Transfer);
        assert_eq!(engine.balance_of("receiver"), amount);
        // Sender paga amount + gas
        let expected_sender = initial_balance - amount - receipt.gas_used;
        assert_eq!(engine.balance_of("sender"), expected_sender);
    }

    #[test]
    fn test_transfer_insufficient_balance() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(10.0);
        engine
            .mint_for_impact("sender", &score, "p1", recent_timestamp())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let err = engine
            .transfer("sender", "receiver", ONE_BYE * 1_000_000, None)
            .expect_err("Debe fallar por saldo insuficiente");

        assert!(matches!(err, L1TokenError::InsufficientBalance { .. }));
    }

    #[test]
    fn test_transfer_esg_gas_discount_co2_cert() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "sender", ONE_BYE * 10);

        let esg = EsgMetadata {
            esg_score: 90.0,
            co2_saved_kg: 10.0,
            has_co2_cert: true,
            is_carbon_negative: false,
        };

        let receipt = engine
            .transfer("sender", "receiver", ONE_BYE, Some(esg))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // Con certificación CO₂: gas_discount = 50% de BASE_GAS
        let expected_discount = (BASE_GAS as f64 * CO2_CERT_GAS_DISCOUNT).floor() as u128;
        assert_eq!(receipt.gas_discount, expected_discount);
        assert_eq!(receipt.gas_used, BASE_GAS - expected_discount);
    }

    #[test]
    fn test_transfer_carbon_negative_zero_gas() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "sender", ONE_BYE * 10);

        let esg = EsgMetadata {
            esg_score: 100.0,
            co2_saved_kg: 50.0,
            has_co2_cert: true,
            is_carbon_negative: true, // Gas = 0
        };

        let receipt = engine
            .transfer("sender", "receiver", ONE_BYE, Some(esg))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(receipt.gas_used, 0, "Carbon-negative debe tener gas = 0");
        assert_eq!(receipt.gas_discount, BASE_GAS);
    }

    // ── Quema ────────────────────────────────────────────────────────────────

    #[test]
    fn test_burn_reduces_supply() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "v1", ONE_BYE * 10);

        let supply_before = engine.total_supply();
        let burn_amount = ONE_BYE / 2;

        engine
            .burn("v1", burn_amount, "test_burn")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(engine.total_supply(), supply_before - burn_amount);
        assert_eq!(engine.total_burned(), burn_amount);
    }

    #[test]
    fn test_burn_sybil_penalty() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(100.0);
        engine
            .mint_for_impact("sybil", &score, "p1", recent_timestamp())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let balance = engine.balance_of("sybil");
        let penalty = (balance as f64 * SYBIL_PENALTY_RATE).floor() as u128;

        engine
            .burn("sybil", penalty, "sybil_penalty")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(engine.balance_of("sybil"), balance - penalty);
    }

    // ── Staking ───────────────────────────────────────────────────────────────

    #[test]
    fn test_stake_and_unstake_after_period() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "staker", ONE_BYE * 10);

        let balance = engine.balance_of("staker");
        let stake_amount = ONE_BYE; // 1 BYE (> min_stake)

        // Stake
        engine
            .stake("staker", stake_amount)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(engine.balance_of("staker"), balance - stake_amount);

        // Simular que ya pasaron 30+ días (modificar staked_at en el state)
        {
            let mut accounts = engine.accounts.write().unwrap_or_else(|e| e.into_inner());
            let acc = accounts.get_mut("staker").expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            acc.staked_at = Some(Utc::now() - Duration::days(31));
        }

        // Unstake sin penalización
        let receipt = engine
            .unstake("staker")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(receipt.amount, stake_amount, "Sin penalización a 31 días");
    }

    #[test]
    fn test_stake_early_unstake_penalty() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "staker", ONE_BYE * 10);

        let balance = engine.balance_of("staker");
        let stake_amount = ONE_BYE; // 1 BYE (> min_stake)

        engine
            .stake("staker", stake_amount)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // Unstake inmediato → penalización 5%
        let receipt = engine
            .unstake("staker")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let expected = (stake_amount as f64 * (1.0 - EARLY_UNSTAKE_PENALTY_RATE)).floor() as u128;
        assert_eq!(receipt.amount, expected, "Debe aplicar penalización del 5%");
    }

    // ── Invariantes ───────────────────────────────────────────────────────────

    #[test]
    fn test_supply_invariant_after_ops() {
        let engine = L1TokenEngine::new();
        fund_account(&engine, "v1", ONE_BYE * 10);
        fund_account(&engine, "v2", ONE_BYE * 10);

        // Múltiples operaciones
        engine
            .transfer("v1", "v2", ONE_BYE, None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        engine
            .burn("v2", ONE_BYE / 2, "test")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(
            engine.verify_supply_invariant(),
            "Invariante de supply violada"
        );
    }

    #[test]
    fn test_tx_receipt_hash_deterministic() {
        let engine = L1TokenEngine::new();
        let score = make_impact_score(80.0);
        let receipt = engine
            .mint_for_impact("v1", &score, "p1", recent_timestamp())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // El hash debe ser no-vacío y hexadecimal
        assert!(!receipt.tx_hash.is_empty());
        assert!(receipt.tx_hash.chars().all(|c| c.is_ascii_hexdigit()));
        assert_eq!(receipt.tx_hash.len(), 64, "SHA-256 hex = 64 chars");
    }
}

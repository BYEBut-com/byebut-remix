//! Transaction types for ByeBut Chain
//!
//! Defines all transaction types including:
//! - Token transfers ($BYE)
//! - Impact recording (Proof-of-Impact)
//! - Carbon credit minting
//! - Smart contract calls

use crate::block::{Address, Hash};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fmt;

/// Impact type enum for sustainable actions
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ImpactType {
    /// Screen time reduction (digital wellbeing)
    ScreenTimeReduction,
    /// Energy savings (kWh avoided)
    EnergySavings,
    /// Carbon offset (CO2 reduced)
    CarbonOffset,
    /// Wellness improvement (mental health)
    WellnessImprovement,
    /// ESG compliance reporting
    ESGCompliance,
}

impl fmt::Display for ImpactType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ImpactType::ScreenTimeReduction => write!(f, "screen_time_reduction"),
            ImpactType::EnergySavings => write!(f, "energy_savings"),
            ImpactType::CarbonOffset => write!(f, "carbon_offset"),
            ImpactType::WellnessImprovement => write!(f, "wellness_improvement"),
            ImpactType::ESGCompliance => write!(f, "esg_compliance"),
        }
    }
}

/// ESG methodology standards
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Methodology {
    /// GRI (Global Reporting Initiative)
    GRI,
    /// SASB (Sustainability Accounting Standards Board)
    SASB,
    /// ISO 50001 (Energy Management)
    ISO50001,
    /// TCFD (Task Force on Climate-related Financial Disclosures)
    TCFD,
    /// ESRS (European Sustainability Reporting Standards)
    ESRS,
    /// Custom methodology
    Custom(String),
}

impl fmt::Display for Methodology {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Methodology::GRI => write!(f, "GRI"),
            Methodology::SASB => write!(f, "SASB"),
            Methodology::ISO50001 => write!(f, "ISO50001"),
            Methodology::TCFD => write!(f, "TCFD"),
            Methodology::ESRS => write!(f, "ESRS"),
            Methodology::Custom(name) => write!(f, "CUSTOM:{}", name),
        }
    }
}

/// Transaction types supported by ByeBut Chain
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum TransactionType {
    /// Transfer $BYE tokens
    Transfer {
        from: Address,
        to: Address,
        amount: u64,
    },

    /// Mint $BYE tokens (authorized only)
    Mint {
        to: Address,
        amount: u64,
        reason: String,
    },

    /// Burn $BYE tokens
    Burn {
        from: Address,
        amount: u64,
    },

    /// Stake impact points (validator)
    StakeImpact {
        validator: Address,
        impact_points: u64,
    },

    /// Unstake impact points
    UnstakeImpact {
        validator: Address,
        impact_points: u64,
    },

    /// Record impact (Proof-of-Impact transaction)
    RecordImpact {
        entity: Address,
        impact_type: ImpactType,
        amount: u64,
        proof: crate::block::ImpactProof,
    },

    /// Mint carbon credit
    MintCarbonCredit {
        project: Address,
        amount_tco2e: u64,
        methodology: Methodology,
    },

    /// Smart contract call
    ContractCall {
        contract: Address,
        input: Vec<u8>,
    },

    /// Deploy smart contract
    ContractDeploy {
        bytecode: Vec<u8>,
    },
}

/// Transaction structure
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Transaction {
    /// Transaction type
    pub tx_type: TransactionType,
    /// Nonce (for replay protection)
    pub nonce: u64,
    /// Transaction timestamp
    pub timestamp: DateTime<Utc>,
    /// Sender signature (Ed25519)
    pub signature: Vec<u8>,
}

impl Transaction {
    /// Create a new transaction
    pub fn new(tx_type: TransactionType, nonce: u64, signature: Vec<u8>) -> Self {
        Self {
            tx_type,
            nonce,
            timestamp: Utc::now(),
            signature,
        }
    }

    /// Calculate transaction hash
    pub fn hash(&self) -> Hash {
        let mut hasher = Sha256::new();
        let serialized = bincode::serialize(self).expect("Failed to serialize transaction");
        hasher.update(&serialized);
        hasher.finalize().into()
    }

    /// Get the sender address from the transaction type
    pub fn sender(&self) -> Option<Address> {
        match &self.tx_type {
            TransactionType::Transfer { from, .. } => Some(*from),
            TransactionType::Burn { from, .. } => Some(*from),
            TransactionType::StakeImpact { validator, .. } => Some(*validator),
            TransactionType::UnstakeImpact { validator, .. } => Some(*validator),
            TransactionType::RecordImpact { entity, .. } => Some(*entity),
            TransactionType::MintCarbonCredit { project, .. } => Some(*project),
            _ => None,
        }
    }

    /// Get the receiver address (if applicable)
    pub fn receiver(&self) -> Option<Address> {
        match &self.tx_type {
            TransactionType::Transfer { to, .. } => Some(*to),
            TransactionType::Mint { to, .. } => Some(*to),
            _ => None,
        }
    }
}

impl fmt::Display for Transaction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let tx_desc = match &self.tx_type {
            TransactionType::Transfer { from, to, amount } => {
                format!("Transfer {} $BYE from {} to {}", amount, hex::encode(from), hex::encode(to))
            }
            TransactionType::Mint { to, amount, reason } => {
                format!("Mint {} $BYE to {} (reason: {})", amount, hex::encode(to), reason)
            }
            TransactionType::Burn { from, amount } => {
                format!("Burn {} $BYE from {}", amount, hex::encode(from))
            }
            TransactionType::RecordImpact { entity, impact_type, amount, .. } => {
                format!(
                    "RecordImpact: {} {} by {}",
                    amount,
                    impact_type,
                    hex::encode(entity)
                )
            }
            _ => format!("Transaction type: {:?}", self.tx_type),
        };

        write!(
            f,
            "Transaction (nonce: {}, hash: {}, {})",
            self.nonce,
            hex::encode(self.hash()),
            tx_desc
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_transaction_hash() {
        let tx = Transaction::new(
            TransactionType::Transfer {
                from: [0u8; 32],
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );

        let hash = tx.hash();
        assert_ne!(hash, [0u8; 32]);
    }

    #[test]
    fn test_transaction_sender() {
        let from_addr = [2u8; 32];
        let tx = Transaction::new(
            TransactionType::Transfer {
                from: from_addr,
                to: [1u8; 32],
                amount: 1000,
            },
            0,
            vec![],
        );

        assert_eq!(tx.sender(), Some(from_addr));
    }
}

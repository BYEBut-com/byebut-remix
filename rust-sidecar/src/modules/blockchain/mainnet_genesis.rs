//! Mainnet Genesis Block - Configuración de Producción para ByeBut Chain L1
//!
//! Implementa el genesis block para mainnet con parámetros de producción:
//! - **Chain ID**: 8884 (ByeBut Chain L1 mainnet)
//! - **Token supply**: 1B $BYE tokens
//! - **Distribución inicial**: Team (10%), Treasury (40%), Community (30%), Ecosystem (20%)
//! - **Validadores iniciales**: 20 bootstrap validators
//! - **Timestamp real**: Timestamp de genesis
//!
//! ## Diferencias vs Testnet
//!
//! - Chain ID: 8884 (mainnet) vs 1 (testnet)
//! - Token supply: 1B tokens vs 100M tokens
//! - Validators: 20 bootstrap vs 21 testnet
//! - PoI score base: 50.0 vs 100.0 (mainnet requiere impacto real)
//! - Stake mínimo: 100,000 $BYE vs 1,000,000 $BYE
//!
//! ## Integration Points
//!
//! - `block.rs`: Crea el genesis Block structure
//! - `state_db.rs`: Persiste el estado de mainnet
//! - `consensus_engine.rs`: Inicializa el set de validadores de mainnet
//! - `validator_onboarding.rs`: Sistema de onboarding de validadores

use crate::modules::blockchain::{
    block::{Block, BlockBuilder},
    consensus_engine::{ImpactProof, ImpactType, ProofOfImpactConsensus, ProofStatus},
    merkle_patricia_trie::MerklePatriciaTrie,
    state_db::{AccountState, ContractStorage, StateDb},
};
use chrono::Utc;
use hex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::info;

// ============================================================================
// CONFIGURACIÓN MAINNET
// ============================================================================

/// Chain ID de ByeBut Chain L1 mainnet
pub const MAINNET_CHAIN_ID: u32 = 8884;

/// Supply total de $BYE tokens (1B tokens)
pub const MAINNET_TOTAL_SUPPLY: u64 = 1_000_000_000_000_000_000; // 1B * 10^18

/// Stake mínimo para validadores de mainnet (100,000 $BYE)
pub const MAINNET_MIN_VALIDATOR_STAKE: u64 = 100_000_000_000_000_000; // 100k * 10^18

/// PoI score base para validadores de mainnet (requiere impacto real)
pub const MAINNET_BASE_POI_SCORE: f64 = 50.0;

/// Configuración de genesis para mainnet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MainnetGenesisConfig {
    /// Chain ID (8884 para mainnet)
    pub chain_id: u32,
    /// Timestamp de genesis (timestamp real de lanzamiento)
    pub timestamp: u64,
    /// Validadores iniciales (bootstrap validators)
    pub validators: Vec<MainnetGenesisValidator>,
    /// Cuentas pre-fondeadas con distribución de tokens
    pub accounts: Vec<MainnetGenesisAccount>,
    /// Contratos del sistema desplegados en genesis
    pub contracts: Vec<MainnetGenesisContract>,
    /// Supply inicial de $BYE tokens
    pub initial_supply: u64,
    /// Configuración de tokenomics
    pub tokenomics: MainnetTokenomics,
}

/// Validador de genesis para mainnet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MainnetGenesisValidator {
    /// ID único del validador
    pub validator_id: String,
    /// Clave pública del validador
    pub public_key: String,
    /// Impact score inicial (mínimo 50.0 en mainnet)
    pub impact_score: f64,
    /// Stake de $BYE tokens (mínimo 100k $BYE)
    pub stake: u64,
    /// Región del validador (para distribución geográfica)
    pub region: String,
    /// URL del nodo del validador
    pub node_url: String,
}

/// Cuenta de genesis para mainnet con distribución de tokens
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MainnetGenesisAccount {
    /// Dirección de la cuenta
    pub address: String,
    /// Balance en wei (String para soportar valores grandes)
    pub balance: String,
    /// Nonce inicial
    pub nonce: u64,
    /// Tipo de cuenta (treasury, team, community, ecosystem)
    pub account_type: MainnetAccountType,
}

/// Tipo de cuenta de genesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MainnetAccountType {
    /// Treasury del protocolo (40% del supply)
    Treasury,
    /// Team y fundadores (10% del supply, vesting 4 años)
    Team,
    /// Community airdrop y rewards (30% del supply)
    Community,
    /// Ecosystem grants y partnerships (20% del supply)
    Ecosystem,
}

/// Contrato del sistema desplegado en genesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MainnetGenesisContract {
    /// Dirección del contrato
    pub address: String,
    /// Código WASM del contrato
    pub wasm_code: Vec<u8>,
    /// Storage inicial del contrato
    pub storage: HashMap<Vec<u8>, Vec<u8>>,
    /// Tipo de contrato
    pub contract_type: MainnetContractType,
}

/// Tipo de contrato del sistema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MainnetContractType {
    /// Carbon Marketplace
    CarbonMarketplace,
    /// Impact DAO
    ImpactDao,
    /// Staking Contract
    Staking,
    /// Bridge ETH
    BridgeEth,
    /// Bridge Polygon
    BridgePolygon,
    /// Bridge Solana
    BridgeSolana,
}

/// Configuración de tokenomics de mainnet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MainnetTokenomics {
    /// Porcentaje para Treasury (40%)
    pub treasury_percentage: f64,
    /// Porcentaje para Team (10%)
    pub team_percentage: f64,
    /// Porcentaje para Community (30%)
    pub community_percentage: f64,
    /// Porcentaje para Ecosystem (20%)
    pub ecosystem_percentage: f64,
    /// Vesting period para team (en segundos, 4 años)
    pub team_vesting_seconds: u64,
    /// Airdrop release schedule (en meses)
    pub airdrop_release_months: u32,
}

// ============================================================================
// MAINNET GENESIS BLOCK
// ============================================================================

/// Creador de genesis block para mainnet
pub struct MainnetGenesisBlock {
    config: MainnetGenesisConfig,
}

impl MainnetGenesisBlock {
    /// Crear genesis block con configuración por defecto de mainnet
    pub fn with_default_config() -> Self {
        // Timestamp de genesis (puede ser ajustado al lanzamiento real)
        let genesis_timestamp = Utc::now().timestamp() as u64;

        // Crear 20 bootstrap validators con distribución geográfica
        let validators = Self::create_bootstrap_validators();

        // Crear cuentas con distribución de tokens
        let accounts = Self::create_initial_accounts();

        // Crear contratos del sistema
        let contracts = Self::create_system_contracts();

        // Configuración de tokenomics
        let tokenomics = MainnetTokenomics {
            treasury_percentage: 0.40,
            team_percentage: 0.10,
            community_percentage: 0.30,
            ecosystem_percentage: 0.20,
            team_vesting_seconds: 4 * 365 * 24 * 60 * 60, // 4 años
            airdrop_release_months: 24,                   // 24 meses
        };

        let config = MainnetGenesisConfig {
            chain_id: MAINNET_CHAIN_ID,
            timestamp: genesis_timestamp,
            validators,
            accounts,
            contracts,
            initial_supply: MAINNET_TOTAL_SUPPLY,
            tokenomics,
        };

        Self { config }
    }

    /// Crear con configuración personalizada
    pub fn with_config(config: MainnetGenesisConfig) -> Self {
        Self { config }
    }

    /// Crear 20 bootstrap validators con distribución geográfica
    fn create_bootstrap_validators() -> Vec<MainnetGenesisValidator> {
        let regions = vec![
            "us-east",
            "us-west",
            "eu-central",
            "eu-west",
            "asia-east",
            "asia-southeast",
            "asia-south",
            "south-america",
            "africa",
            "oceania",
        ];

        let mut validators = Vec::new();
        for i in 0..20 {
            let region = regions[i % regions.len()].to_string();
            validators.push(MainnetGenesisValidator {
                validator_id: format!("mainnet_validator_{}", i),
                public_key: format!("0x{:064x}", i + 1000),
                impact_score: MAINNET_BASE_POI_SCORE + (i as f64 * 0.5), // 50.0 - 59.5
                stake: MAINNET_MIN_VALIDATOR_STAKE,
                region,
                node_url: format!("https://node{}.byebut.network", i),
            });
        }
        validators
    }

    /// Crear cuentas iniciales con distribución de tokens
    fn create_initial_accounts() -> Vec<MainnetGenesisAccount> {
        let mut accounts = Vec::new();

        // Treasury account (40% = 400M tokens)
        accounts.push(MainnetGenesisAccount {
            address: "0x0000000000000000000000000000000000000001".to_string(),
            balance: "400000000000000000000000000".to_string(), // 400M tokens
            nonce: 0,
            account_type: MainnetAccountType::Treasury,
        });

        // Team account (10% = 100M tokens, con vesting)
        accounts.push(MainnetGenesisAccount {
            address: "0x0000000000000000000000000000000000000002".to_string(),
            balance: "100000000000000000000000000".to_string(), // 100M tokens
            nonce: 0,
            account_type: MainnetAccountType::Team,
        });

        // Community airdrop account (30% = 300M tokens)
        accounts.push(MainnetGenesisAccount {
            address: "0x0000000000000000000000000000000000000003".to_string(),
            balance: "300000000000000000000000000".to_string(), // 300M tokens
            nonce: 0,
            account_type: MainnetAccountType::Community,
        });

        // Ecosystem grants account (20% = 200M tokens)
        accounts.push(MainnetGenesisAccount {
            address: "0x0000000000000000000000000000000000000004".to_string(),
            balance: "200000000000000000000000000".to_string(), // 200M tokens
            nonce: 0,
            account_type: MainnetAccountType::Ecosystem,
        });

        accounts
    }

    /// Crear contratos del sistema
    fn create_system_contracts() -> Vec<MainnetGenesisContract> {
        // Por ahora retornamos vacío, los contratos se desplegarán post-genesis
        // con contract_deployment.rs
        vec![]
    }

    /// Generar el genesis block con MPT state root
    pub fn generate(&self) -> Result<Block, MainnetGenesisError> {
        // Crear MPT trie para estado inicial
        let mut trie = MerklePatriciaTrie::new();

        // Insertar cuentas iniciales en el trie
        for account in &self.config.accounts {
            let key = account.address.as_bytes();
            let value = serde_json::to_vec(account)
                .map_err(|e| MainnetGenesisError::SerializationError(e.to_string()))?;
            trie.insert(key, value)
                .map_err(|e| MainnetGenesisError::BlockError(e.to_string()))?;
        }

        // Obtener state root
        let state_root = trie.root();

        // Crear block con builder
        let block = BlockBuilder::new(0, [0u8; 32], 0)
            .set_timestamp(self.config.timestamp)
            .set_state_root(state_root)
            .build()?;

        info!(
            chain_id = self.config.chain_id,
            block_hash = hex::encode(&block.header.hash()),
            state_root = %hex::encode(&state_root),
            validator_count = self.config.validators.len(),
            total_supply = self.config.initial_supply,
            "Mainnet genesis block generado"
        );

        Ok(block)
    }

    /// Desplegar estado de genesis en base de datos con MPT commit
    pub fn deploy_to_db(&self, db: &StateDb, block: &Block) -> Result<(), MainnetGenesisError> {
        // Crear MPT trie para estado inicial
        let mut trie = MerklePatriciaTrie::new();

        // Insertar cuentas iniciales en el trie
        for account in &self.config.accounts {
            let key = account.address.as_bytes();
            let value = serde_json::to_vec(account)
                .map_err(|e| MainnetGenesisError::SerializationError(e.to_string()))?;
            trie.insert(key, value)
                .map_err(|e| MainnetGenesisError::BlockError(e.to_string()))?;
        }

        // Commit block atómicamente con verificación MPT
        db.commit_block_atomic(block, &trie)
            .map_err(|e| MainnetGenesisError::DatabaseError(e.to_string()))?;

        // Almacenar cuentas pre-fondeadas
        for account in &self.config.accounts {
            let account_state = AccountState {
                address: account.address.clone(),
                balance: account.balance.clone(),
                nonce: account.nonce,
                contract_code: None,
            };

            db.store_account(account_state)
                .map_err(|e| MainnetGenesisError::DatabaseError(e.to_string()))?;
        }

        // Almacenar contratos del sistema
        for contract in &self.config.contracts {
            let account_state = AccountState {
                address: contract.address.clone(),
                balance: "0".to_string(),
                nonce: 0,
                contract_code: Some(contract.wasm_code.clone()),
            };

            db.store_account(account_state)
                .map_err(|e| MainnetGenesisError::DatabaseError(e.to_string()))?;

            // Almacenar storage del contrato
            for (key, value) in &contract.storage {
                db.store_contract_storage(ContractStorage {
                    contract_address: contract.address.clone(),
                    key: key.clone(),
                    value: value.clone(),
                })
                .map_err(|e| MainnetGenesisError::DatabaseError(e.to_string()))?;
            }
        }

        info!(
            accounts_count = self.config.accounts.len(),
            contracts_count = self.config.contracts.len(),
            "Estado de mainnet desplegado en base de datos con MPT commit"
        );

        Ok(())
    }

    /// Inicializar consensus engine con validadores de mainnet
    pub async fn initialize_consensus(
        &self,
        consensus: &ProofOfImpactConsensus,
    ) -> Result<(), MainnetGenesisError> {
        for validator in &self.config.validators {
            // Crear impact proof para validador de genesis
            let mut impact_data = HashMap::new();
            impact_data.insert(ImpactType::Carbon, validator.impact_score * 0.30);
            impact_data.insert(ImpactType::Esg, validator.impact_score * 0.25);
            impact_data.insert(ImpactType::Energy, validator.impact_score * 0.20);
            impact_data.insert(ImpactType::Wellness, validator.impact_score * 0.15);
            impact_data.insert(ImpactType::ScreenTime, validator.impact_score * 0.10);

            let proof = ImpactProof {
                proof_id: format!("mainnet-genesis-proof-{}", validator.validator_id),
                validator_id: validator.validator_id.clone(),
                owner_id: format!("owner-{}", validator.validator_id),
                device_ids: vec![format!("device-{}", validator.validator_id)],
                impact_data,
                timestamp: Utc::now(),
                signature: "mainnet-genesis-signature".to_string(),
                proof_hash: "mainnet-genesis-hash".to_string(),
                status: ProofStatus::Valid,
            };

            consensus
                .register_validator(proof)
                .await
                .map_err(|e| MainnetGenesisError::ConsensusError(e.to_string()))?;
        }

        info!(
            validator_count = self.config.validators.len(),
            "Consensus inicializado con validadores de mainnet"
        );

        Ok(())
    }

    /// Obtener hash esperado de genesis para validación
    pub fn expected_hash(&self) -> String {
        let block = self.generate().unwrap();
        hex::encode(&block.header.hash())
    }

    /// Verificar que el genesis block es válido
    pub fn verify_genesis(&self, block: &Block) -> Result<bool, MainnetGenesisError> {
        let expected_hash = self.expected_hash();
        let actual_hash = hex::encode(&block.header.hash());

        if expected_hash != actual_hash {
            return Ok(false);
        }

        if block.header.block_number != 0 {
            return Ok(false);
        }

        if block.header.timestamp != self.config.timestamp {
            return Ok(false);
        }

        Ok(true)
    }

    /// Obtener configuración de genesis
    pub fn config(&self) -> &MainnetGenesisConfig {
        &self.config
    }
}

// ============================================================================
// ERROR DE MAINNET GENESIS
// ============================================================================

/// Error de genesis de mainnet
#[derive(Debug, thiserror::Error)]
pub enum MainnetGenesisError {
    #[error("Error de bloque: {0}")]
    BlockError(String),

    #[error("Error de base de datos: {0}")]
    DatabaseError(String),

    #[error("Error de serialización: {0}")]
    SerializationError(String),

    #[error("Error de consenso: {0}")]
    ConsensusError(String),

    #[error("Configuración inválida: {0}")]
    InvalidConfig(String),
}

// Implementaciones From para propagación de errores
impl From<crate::modules::blockchain::state_db::StateDbError> for MainnetGenesisError {
    fn from(err: crate::modules::blockchain::state_db::StateDbError) -> Self {
        MainnetGenesisError::DatabaseError(err.to_string())
    }
}

impl From<crate::modules::blockchain::block::BlockError> for MainnetGenesisError {
    fn from(err: crate::modules::blockchain::block::BlockError) -> Self {
        MainnetGenesisError::BlockError(err.to_string())
    }
}

impl From<anyhow::Error> for MainnetGenesisError {
    fn from(err: anyhow::Error) -> Self {
        MainnetGenesisError::BlockError(err.to_string())
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mainnet_chain_id() {
        let genesis = MainnetGenesisBlock::with_default_config();
        assert_eq!(genesis.config.chain_id, MAINNET_CHAIN_ID);
        assert_eq!(genesis.config.chain_id, 8884);
    }

    #[test]
    fn test_mainnet_total_supply() {
        let genesis = MainnetGenesisBlock::with_default_config();
        assert_eq!(genesis.config.initial_supply, MAINNET_TOTAL_SUPPLY);
        assert_eq!(genesis.config.initial_supply, 1_000_000_000_000_000_000);
    }

    #[test]
    fn test_mainnet_bootstrap_validators() {
        let genesis = MainnetGenesisBlock::with_default_config();
        assert_eq!(genesis.config.validators.len(), 20);

        // Verificar que todos los validadores tienen stake mínimo
        for validator in &genesis.config.validators {
            assert!(validator.stake >= MAINNET_MIN_VALIDATOR_STAKE);
            assert!(validator.impact_score >= MAINNET_BASE_POI_SCORE);
        }
    }

    #[test]
    fn test_mainnet_token_distribution() {
        let genesis = MainnetGenesisBlock::with_default_config();
        assert_eq!(genesis.config.accounts.len(), 4);

        // Verificar distribución de tokenomics
        assert_eq!(genesis.config.tokenomics.treasury_percentage, 0.40);
        assert_eq!(genesis.config.tokenomics.team_percentage, 0.10);
        assert_eq!(genesis.config.tokenomics.community_percentage, 0.30);
        assert_eq!(genesis.config.tokenomics.ecosystem_percentage, 0.20);
    }

    #[test]
    fn test_mainnet_genesis_block_generation() {
        let genesis = MainnetGenesisBlock::with_default_config();
        let block = genesis.generate().unwrap();
        assert_eq!(block.header.block_number, 0);
        assert!(block.header.timestamp > 0); // Timestamp real
    }

    #[test]
    fn test_mainnet_genesis_hash() {
        let genesis = MainnetGenesisBlock::with_default_config();
        let hash = genesis.expected_hash();
        assert!(!hash.is_empty());
        assert_eq!(hash.len(), 64); // SHA-256 hash en hex
    }

    #[test]
    fn test_mainnet_genesis_verification() {
        let genesis = MainnetGenesisBlock::with_default_config();
        let block = genesis.generate().unwrap();
        let is_valid = genesis.verify_genesis(&block).unwrap();
        assert!(is_valid);
    }

    #[test]
    fn test_mainnet_genesis_db_deployment() {
        let genesis = MainnetGenesisBlock::with_default_config();
        let block = genesis.generate().unwrap();
        let db = StateDb::new(":memory:").unwrap();

        let result = genesis.deploy_to_db(&db, &block);
        assert!(result.is_ok());

        let retrieved = db.get_block_by_number(0).unwrap();
        assert!(retrieved.is_some());
    }

    #[test]
    fn test_mainnet_regional_distribution() {
        let genesis = MainnetGenesisBlock::with_default_config();
        let regions: Vec<&str> = genesis
            .config
            .validators
            .iter()
            .map(|v| v.region.as_str())
            .collect();

        // Verificar que hay al menos 3 regiones diferentes
        let unique_regions: std::collections::HashSet<_> = regions.into_iter().collect();
        assert!(unique_regions.len() >= 3);
    }
}

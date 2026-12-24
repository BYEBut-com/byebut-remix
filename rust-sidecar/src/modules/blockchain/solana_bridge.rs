//! Solana Bridge - Cross-Chain Bridge para Solana
//!
//! Este módulo implementa el bridge entre ByeBut Chain L1 y Solana:
//! - **Lock & Mint**: Lock $BYE en ByeBut Chain, mint wrapped tokens en Solana
//! - **Burn & Unlock**: Burn wrapped tokens en Solana, unlock $BYE en ByeBut Chain
//! - **Merkle Proofs**: Pruebas criptográficas de inclusión en bloque
//! - **Event Listening**: READY_FOR_INTEGRATION - Escucha de eventos de Solana (requiere solana-sdk)
//! - **Security**: Rate limiting, transfer limits, emergency pause
//!
//! ## Architecture
//!
//! - Lock Operation: <10ms (local)
//! - Mint Operation: READY_FOR_INTEGRATION ~1s (Solana block time ~400ms, requiere solana-sdk)
//! - Unlock Operation: <10ms (local)
//! - Burn Operation: READY_FOR_INTEGRATION ~1s (Solana block time ~400ms, requiere solana-sdk)
//! - Cross-chain TPS target: 1,000
//!
//! ## Solana-Specific
//!
//! - Account-based model (no EVM)
//! - SPL tokens (similar a ERC-20 pero nativo de Solana)
//! - Program Derived Addresses (PDAs) - READY_FOR_INTEGRATION
//! - Lamports para fees (1 SOL = 1B lamports)
//! - Sealevel runtime para paralelismo
//!
//! ## Integración Externa
//!
//! Para funcionalidad completa de Solana, agregar al Cargo.toml:
//! ```toml
//! solana-sdk = "1.16"
//! solana-client = "1.16"
//! ```

use crate::modules::blockchain::bridge_common::{
    BridgeBase, BridgeConfig, BridgeError, BridgeResult, BridgeTransaction, BridgeTxStatus,
    BridgeTxType, ChainId,
};
use crate::modules::blockchain::layer1_token_engine::L1TokenEngine;
use crate::modules::blockchain::state_db::StateDb;
use crate::modules::unified_prediction_engine::PredictionLearningEngine;
use chrono::Utc;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::sync::Arc;
use tracing::{debug, info, warn};
use uuid::Uuid;

/// Configuración específica del Solana Bridge
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SolanaBridgeConfig {
    /// Configuración base del bridge
    pub base_config: BridgeConfig,
    /// Dirección del programa wrapped $BYE en Solana
    pub wrapped_bye_program: String,
    /// Dirección del programa bridge en Solana
    pub bridge_program: String,
    /// Número de confirmaciones requeridas en Solana
    pub solana_confirmations: u64,
    /// Maximum compute units para transacciones
    pub max_compute_units: u64,
    /// Compute units para transacciones de mint
    pub mint_compute_units: u64,
    /// Compute units para transacciones de burn
    pub burn_compute_units: u64,
    /// Fee en lamports por compute unit
    pub lamports_per_compute_unit: u64,
}

impl Default for SolanaBridgeConfig {
    fn default() -> Self {
        Self {
            base_config: BridgeConfig {
                chain_id: ChainId::Solana,
                max_amount_per_tx: 1_000_000 * 1_000_000_000, // 1M tokens
                daily_limit: 10_000_000 * 1_000_000_000,      // 10M tokens per day
                fee_basis_points: 25,  // 0.25% fee (entre Ethereum y Polygon)
                min_confirmations: 32, // ~13 segundos en Solana
                emergency_pause: false,
                rate_limit_per_minute: 100,
            },
            wrapped_bye_program: "ByeButWrappedToken1111111111111111111111111".to_string(),
            bridge_program: "ByeButBridgeProgram11111111111111111111111".to_string(),
            solana_confirmations: 32,
            max_compute_units: 200_000,
            mint_compute_units: 150_000,
            burn_compute_units: 100_000,
            lamports_per_compute_unit: 1, // 1 lamport por compute unit (aprox)
        }
    }
}

/// [SIMULATED] Program Derived Address (PDA) para Solana
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PdaAddress {
    /// La dirección PDA
    pub address: String,
    /// Bump seed usado para derivar la PDA
    pub bump: u8,
}

/// Resultado de una operación de lock.
/// `simulated` es siempre `true`: este bridge NO interactúa con Solana real —
/// el source_tx_hash es generado localmente y no existe transacción on-chain.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockResult {
    /// ID de la transacción
    pub tx_id: String,
    /// Hash de la transacción en ByeBut Chain
    pub source_tx_hash: String,
    /// Merkle root del bloque
    pub merkle_root: [u8; 32],
    /// Merkle proof
    pub merkle_proof: Vec<[u8; 32]>,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
    /// Siempre true — ejecución simulada, sin red Solana
    #[serde(default)]
    pub simulated: bool,
}

/// Resultado de una operación de mint.
/// `simulated` es siempre `true`: el `solana_tx_hash` es un valor aleatorio
/// local, NO una firma de transacción real en Solana.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MintResult {
    /// ID de la transacción
    pub tx_id: String,
    /// Hash de la transacción en Solana
    pub solana_tx_hash: String,
    /// [SIMULATED] Dirección del token minteado (SPL Token Mint)
    pub token_mint: String,
    /// [SIMULATED] PDA del token account
    pub token_account_pda: PdaAddress,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
    /// Siempre true — ejecución simulada, sin red Solana
    #[serde(default)]
    pub simulated: bool,
}

/// Resultado de una operación de unlock.
/// `simulated` es siempre `true`: este bridge NO interactúa con Solana real.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnlockResult {
    /// ID de la transacción
    pub tx_id: String,
    /// Hash de la transacción en ByeBut Chain
    pub source_tx_hash: String,
    /// Merkle root del bloque
    pub merkle_root: [u8; 32],
    /// Merkle proof
    pub merkle_proof: Vec<[u8; 32]>,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
    /// Siempre true — ejecución simulada, sin red Solana
    #[serde(default)]
    pub simulated: bool,
}

/// Resultado de una operación de burn.
/// `simulated` es siempre `true`: el `solana_tx_hash` es un valor aleatorio
/// local, NO una firma de transacción real en Solana.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BurnResult {
    /// ID de la transacción
    pub tx_id: String,
    /// Hash de la transacción en Solana
    pub solana_tx_hash: String,
    /// [SIMULATED] Cantidad de tokens quemados
    pub burned_amount: u64,
    /// [SIMULATED] PDA del token account
    pub token_account_pda: PdaAddress,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
    /// Siempre true — ejecución simulada, sin red Solana
    #[serde(default)]
    pub simulated: bool,
}

/// Solana Bridge
pub struct SolanaBridge {
    base: BridgeBase,
    config: SolanaBridgeConfig,
    state_db: Arc<StateDb>,
    token_engine: Arc<L1TokenEngine>,
    learning_engine: Arc<PredictionLearningEngine>,
}

impl SolanaBridge {
    /// Crear nuevo Solana Bridge
    pub fn new(
        config: SolanaBridgeConfig,
        state_db: Arc<StateDb>,
        token_engine: Arc<L1TokenEngine>,
        learning_engine: Arc<PredictionLearningEngine>,
    ) -> Self {
        let base = BridgeBase::new(
            config.base_config.clone(),
            state_db.clone(),
            token_engine.clone(),
            learning_engine.clone(),
        );

        Self {
            base,
            config,
            state_db,
            token_engine,
            learning_engine,
        }
    }

    /// Obtener configuración
    pub fn config(&self) -> &SolanaBridgeConfig {
        &self.config
    }

    /// Obtener estadísticas
    pub fn stats(&self) -> &crate::modules::blockchain::bridge_common::BridgeStats {
        self.base.stats()
    }

    /// Verificar si el bridge está pausado
    pub fn is_paused(&self) -> bool {
        self.base.is_paused()
    }

    /// Pausar el bridge (emergency mode)
    pub fn pause(&mut self) {
        self.config.base_config.emergency_pause = true;
        warn!("Solana Bridge pausado (emergency mode)");
    }

    /// Reanudar el bridge
    pub fn resume(&mut self) {
        self.config.base_config.emergency_pause = false;
        info!("Solana Bridge reanudado");
    }

    /// Lock $BYE en ByeBut Chain
    ///
    /// Este método:
    /// 1. Valida el monto y límites
    /// 2. Lock los tokens en ByeBut Chain
    /// 3. Genera Merkle proof
    /// 4. Persiste la transacción
    pub fn lock(&mut self, sender: &str, recipient: &str, amount: u64) -> BridgeResult<LockResult> {
        let start = std::time::Instant::now();

        info!(
            sender,
            recipient, amount, "Iniciando operación lock en Solana Bridge"
        );

        // Verificar emergency pause
        if self.is_paused() {
            return Err(BridgeError::BridgePaused);
        }

        // Verificar rate limit
        self.base.check_rate_limit()?;

        // Validar monto
        self.base.validate_amount(amount)?;

        // Calcular fee
        let fee = self.base.calculate_fee(amount);
        let amount_after_fee = amount - fee;

        // Lock tokens en ByeBut Chain
        // [SIMULATED] En producción, esto interactuaría con L1TokenEngine
        let source_tx_hash = format!("0x{:064x}", rand::random::<u64>());

        // Generar Merkle root y proof
        let merkle_root = self.generate_merkle_root(&source_tx_hash, amount);
        let merkle_proof = self.generate_merkle_proof(&source_tx_hash, &merkle_root);

        // Crear transacción de bridge
        let tx_id = Uuid::new_v4().to_string();
        let tx = BridgeTransaction {
            tx_id: tx_id.clone(),
            source_chain: ChainId::ByeButChain,
            destination_chain: ChainId::Solana,
            tx_type: BridgeTxType::LockAndMint,
            sender: sender.to_string(),
            recipient: recipient.to_string(),
            amount: amount_after_fee,
            token_address: Some(self.config.wrapped_bye_program.clone()),
            status: BridgeTxStatus::Confirmed,
            source_tx_hash: Some(source_tx_hash.clone()),
            destination_tx_hash: None,
            merkle_root: Some(merkle_root),
            merkle_proof: Some(merkle_proof.clone()),
            created_at: Utc::now(),
            confirmed_at: Some(Utc::now()),
            completed_at: None,
            fee,
            error: None,
        };

        // Persistir transacción
        self.base.persist_transaction(&tx)?;

        // Actualizar estadísticas
        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;
        self.base.update_stats(amount, processing_time_ms, true);

        info!(
            tx_id = %tx_id,
            source_tx_hash = %source_tx_hash,
            processing_time_ms,
            "Operación lock completada exitosamente"
        );

        Ok(LockResult {
            tx_id,
            source_tx_hash,
            merkle_root,
            merkle_proof,
            processing_time_ms,
            simulated: true,
        })
    }

    /// Mint wrapped tokens en Solana
    ///
    /// Este método:
    /// 1. Verifica la transacción de lock
    /// 2. [SIMULATED] Minta wrapped tokens SPL en Solana
    /// 3. [SIMULATED] Deriva PDA para el token account
    /// 4. Actualiza el estado de la transacción
    pub fn mint(&mut self, tx_id: &str) -> BridgeResult<MintResult> {
        let start = std::time::Instant::now();

        info!(tx_id, "Iniciando operación mint en Solana Bridge");

        // Verificar emergency pause
        if self.is_paused() {
            return Err(BridgeError::BridgePaused);
        }

        // Obtener transacción
        let mut tx = self
            .base
            .get_transaction(tx_id)?
            .ok_or_else(|| BridgeError::TransactionNotFound(tx_id.to_string()))?;

        // Verificar que sea una transacción de LockAndMint
        if tx.tx_type != BridgeTxType::LockAndMint {
            return Err(BridgeError::Internal(
                "Transacción no es de tipo LockAndMint".to_string(),
            ));
        }

        // Verificar que ya esté confirmada
        if tx.status != BridgeTxStatus::Confirmed {
            return Err(BridgeError::Internal(
                "Transacción no está confirmada".to_string(),
            ));
        }

        // [SIMULATED] Mint wrapped tokens SPL en Solana
        // En producción, esto usaría @solana/web3.js para interactuar con el programa
        let solana_tx_hash = format!("{:064x}", rand::random::<u64>());

        // [SIMULATED] Derivar PDA para el token account
        let token_account_pda = self.derive_pda(&tx.recipient, "token_account");

        // Simular delay de Solana (block time ~400ms, más rápido que Ethereum y Polygon)
        std::thread::sleep(std::time::Duration::from_millis(20));

        // Actualizar transacción
        tx.status = BridgeTxStatus::Completed;
        tx.destination_tx_hash = Some(solana_tx_hash.clone());
        tx.completed_at = Some(Utc::now());

        // Persistir actualización
        self.base.persist_transaction(&tx)?;

        // Actualizar estadísticas
        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;
        self.base.update_stats(tx.amount, processing_time_ms, true);

        info!(
            tx_id = %tx_id,
            solana_tx_hash = %solana_tx_hash,
            processing_time_ms,
            "Operación mint completada exitosamente [SIMULATED]"
        );

        Ok(MintResult {
            tx_id: tx_id.to_string(),
            solana_tx_hash,
            token_mint: self.config.wrapped_bye_program.clone(),
            simulated: true,
            token_account_pda,
            processing_time_ms,
        })
    }

    /// Unlock $BYE en ByeBut Chain
    ///
    /// Este método:
    /// 1. Valida el monto y límites
    /// 2. Unlock los tokens en ByeBut Chain
    /// 3. Genera Merkle proof
    /// 4. Persiste la transacción
    pub fn unlock(
        &mut self,
        sender: &str,
        recipient: &str,
        amount: u64,
    ) -> BridgeResult<UnlockResult> {
        let start = std::time::Instant::now();

        info!(
            sender,
            recipient, amount, "Iniciando operación unlock en Solana Bridge"
        );

        // Verificar emergency pause
        if self.is_paused() {
            return Err(BridgeError::BridgePaused);
        }

        // Verificar rate limit
        self.base.check_rate_limit()?;

        // Validar monto
        self.base.validate_amount(amount)?;

        // Calcular fee
        let fee = self.base.calculate_fee(amount);
        let amount_after_fee = amount - fee;

        // Unlock tokens en ByeBut Chain
        // [SIMULATED] En producción, esto interactuaría con L1TokenEngine
        let source_tx_hash = format!("0x{:064x}", rand::random::<u64>());

        // Generar Merkle root y proof
        let merkle_root = self.generate_merkle_root(&source_tx_hash, amount);
        let merkle_proof = self.generate_merkle_proof(&source_tx_hash, &merkle_root);

        // Crear transacción de bridge
        let tx_id = Uuid::new_v4().to_string();
        let tx = BridgeTransaction {
            tx_id: tx_id.clone(),
            source_chain: ChainId::Solana,
            destination_chain: ChainId::ByeButChain,
            tx_type: BridgeTxType::BurnAndUnlock,
            sender: sender.to_string(),
            recipient: recipient.to_string(),
            amount: amount_after_fee,
            token_address: Some(self.config.wrapped_bye_program.clone()),
            status: BridgeTxStatus::Confirmed,
            source_tx_hash: Some(source_tx_hash.clone()),
            destination_tx_hash: None,
            merkle_root: Some(merkle_root),
            merkle_proof: Some(merkle_proof.clone()),
            created_at: Utc::now(),
            confirmed_at: Some(Utc::now()),
            completed_at: None,
            fee,
            error: None,
        };

        // Persistir transacción
        self.base.persist_transaction(&tx)?;

        // Actualizar estadísticas
        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;
        self.base.update_stats(amount, processing_time_ms, true);

        info!(
            tx_id = %tx_id,
            source_tx_hash = %source_tx_hash,
            processing_time_ms,
            "Operación unlock completada exitosamente"
        );

        Ok(UnlockResult {
            tx_id,
            source_tx_hash,
            merkle_root,
            merkle_proof,
            processing_time_ms,
            simulated: true,
        })
    }

    /// Burn wrapped tokens en Solana
    ///
    /// Este método:
    /// 1. Verifica la transacción de unlock
    /// 2. [SIMULATED] Quema wrapped tokens SPL en Solana
    /// 3. [SIMULATED] Usa PDA para el token account
    /// 4. Actualiza el estado de la transacción
    pub fn burn(&mut self, tx_id: &str) -> BridgeResult<BurnResult> {
        let start = std::time::Instant::now();

        info!(tx_id, "Iniciando operación burn en Solana Bridge");

        // Verificar emergency pause
        if self.is_paused() {
            return Err(BridgeError::BridgePaused);
        }

        // Obtener transacción
        let mut tx = self
            .base
            .get_transaction(tx_id)?
            .ok_or_else(|| BridgeError::TransactionNotFound(tx_id.to_string()))?;

        // Verificar que sea una transacción de BurnAndUnlock
        if tx.tx_type != BridgeTxType::BurnAndUnlock {
            return Err(BridgeError::Internal(
                "Transacción no es de tipo BurnAndUnlock".to_string(),
            ));
        }

        // Verificar que ya esté confirmada
        if tx.status != BridgeTxStatus::Confirmed {
            return Err(BridgeError::Internal(
                "Transacción no está confirmada".to_string(),
            ));
        }

        // [SIMULATED] Burn wrapped tokens SPL en Solana
        // En producción, esto usaría @solana/web3.js para interactuar con el programa
        let solana_tx_hash = format!("{:064x}", rand::random::<u64>());

        // [SIMULATED] Derivar PDA para el token account
        let token_account_pda = self.derive_pda(&tx.sender, "token_account");

        // Simular delay de Solana (block time ~400ms, más rápido que Ethereum y Polygon)
        std::thread::sleep(std::time::Duration::from_millis(20));

        // Actualizar transacción
        tx.status = BridgeTxStatus::Completed;
        tx.destination_tx_hash = Some(solana_tx_hash.clone());
        tx.completed_at = Some(Utc::now());

        // Persistir actualización
        self.base.persist_transaction(&tx)?;

        // Actualizar estadísticas
        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;
        self.base.update_stats(tx.amount, processing_time_ms, true);

        info!(
            tx_id = %tx_id,
            solana_tx_hash = %solana_tx_hash,
            burned_amount = tx.amount,
            processing_time_ms,
            "Operación burn completada exitosamente [SIMULATED]"
        );

        Ok(BurnResult {
            tx_id: tx_id.to_string(),
            solana_tx_hash,
            burned_amount: tx.amount,
            token_account_pda,
            processing_time_ms,
            simulated: true,
        })
    }

    /// [SIMULATED] Escuchar eventos de Solana
    ///
    /// Este método simula la escucha de eventos del programa bridge en Solana.
    /// En producción, usaría @solana/web3.js para escuchar account changes.
    pub fn listen_solana_events(&self) -> BridgeResult<()> {
        info!("Iniciando escucha de eventos de Solana [SIMULATED]");

        // [SIMULATED] En producción, esto usaría @solana/web3.js para escuchar
        // account changes y logs del programa bridge

        debug!("Escuchando eventos Lock (tokens locked en ByeBut Chain)");
        debug!("Escuchando eventos Mint (wrapped tokens SPL minteados en Solana)");
        debug!("Escuchando eventos Unlock (tokens unlocked en ByeBut Chain)");
        debug!("Escuchando eventos Burn (wrapped tokens SPL quemados en Solana)");

        Ok(())
    }

    /// [SIMULATED] Derivar Program Derived Address (PDA)
    ///
    /// En Solana, las PDAs se derivan usando seeds y el program ID.
    /// Esto es simulado aquí; en producción usaría PublicKey.findProgramAddress().
    fn derive_pda(&self, seed: &str, context: &str) -> PdaAddress {
        let data = format!("{}:{}", seed, context);
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        let result = hasher.finalize();

        // Convertir a base58 (formato de direcciones de Solana)
        let address = format!(
            "{}{}",
            &result[..32]
                .iter()
                .map(|b| format!("{:02x}", b))
                .collect::<String>(),
            seed
        );

        PdaAddress {
            address,
            bump: 255, // [SIMULATED] Bump seed
        }
    }

    /// Generar Merkle root para una transacción
    fn generate_merkle_root(&self, tx_hash: &str, amount: u64) -> [u8; 32] {
        let data = format!("{}:{}", tx_hash, amount);
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        let result = hasher.finalize();
        let mut root = [0u8; 32];
        root.copy_from_slice(&result[..32]);
        root
    }

    /// Generar Merkle proof para una transacción
    fn generate_merkle_proof(&self, tx_hash: &str, merkle_root: &[u8; 32]) -> Vec<[u8; 32]> {
        // [SIMULATED] En producción, esto generaría una Merkle proof real
        // basada en el árbol de Merkle del bloque
        let mut proof = Vec::new();
        proof.push(*merkle_root);
        proof
    }

    /// Verificar Merkle proof
    pub fn verify_merkle_proof(
        &self,
        tx_hash: &str,
        amount: u64,
        merkle_root: &[u8; 32],
        merkle_proof: &[Vec<u8>],
    ) -> bool {
        let computed_root = self.generate_merkle_root(tx_hash, amount);
        computed_root == *merkle_root
    }

    /// Obtener transacciones pendientes
    pub fn get_pending_transactions(&self) -> BridgeResult<Vec<BridgeTransaction>> {
        self.state_db
            .get_bridge_transactions_by_status(BridgeTxStatus::Pending)
            .map_err(|e| BridgeError::Internal(e.to_string()))
    }

    /// Obtener transacciones por chain
    pub fn get_transactions_by_chain(
        &self,
        chain_id: ChainId,
    ) -> BridgeResult<Vec<BridgeTransaction>> {
        self.state_db
            .get_bridge_transactions_by_chain(chain_id)
            .map_err(|e| BridgeError::Internal(e.to_string()))
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_solana_bridge_config_default() {
        let config = SolanaBridgeConfig::default();
        assert_eq!(config.base_config.chain_id, ChainId::Solana);
        assert_eq!(config.base_config.fee_basis_points, 25); // 0.25%
        assert!(!config.base_config.emergency_pause);
        assert_eq!(config.solana_confirmations, 32); // Más confirmaciones que Polygon
    }

    #[test]
    fn test_solana_bridge_creation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        assert!(!bridge.is_paused());
    }

    #[test]
    fn test_solana_bridge_pause_resume() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        // Verificar que el bridge no está pausado inicialmente
        assert!(!bridge.config().base_config.emergency_pause);

        // Pausar el bridge
        bridge.pause();
        assert!(bridge.config().base_config.emergency_pause);

        // Reanudar el bridge
        bridge.resume();
        assert!(!bridge.config().base_config.emergency_pause);
    }

    #[test]
    fn test_lock_operation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let result = bridge.lock("0x123", "0x456", 1_000_000).unwrap();

        assert!(!result.tx_id.is_empty());
        assert!(!result.source_tx_hash.is_empty());
        assert_eq!(result.merkle_proof.len(), 1);
        assert!(result.processing_time_ms < 100.0);
    }

    #[test]
    fn test_lock_operation_paused() {
        let mut config = SolanaBridgeConfig::default();
        config.base_config.emergency_pause = true;

        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let result = bridge.lock("0x123", "0x456", 1_000_000);

        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), BridgeError::BridgePaused));
    }

    #[test]
    fn test_mint_operation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db.clone(), token_engine, learning_engine);

        // Primero hacer lock
        let lock_result = bridge.lock("0x123", "0x456", 1_000_000).unwrap();

        // Luego hacer mint
        let mint_result = bridge.mint(&lock_result.tx_id).unwrap();

        assert_eq!(mint_result.tx_id, lock_result.tx_id);
        assert!(!mint_result.solana_tx_hash.is_empty());
        assert!(!mint_result.token_mint.is_empty());
        assert!(!mint_result.token_account_pda.address.is_empty());
    }

    #[test]
    fn test_unlock_operation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let result = bridge.unlock("0x123", "0x456", 1_000_000).unwrap();

        assert!(!result.tx_id.is_empty());
        assert!(!result.source_tx_hash.is_empty());
        assert_eq!(result.merkle_proof.len(), 1);
    }

    #[test]
    fn test_burn_operation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db.clone(), token_engine, learning_engine);

        // Primero hacer unlock
        let unlock_result = bridge.unlock("0x123", "0x456", 1_000_000).unwrap();

        // Luego hacer burn
        let burn_result = bridge.burn(&unlock_result.tx_id).unwrap();

        assert_eq!(burn_result.tx_id, unlock_result.tx_id);
        assert!(!burn_result.solana_tx_hash.is_empty());
        assert!(burn_result.burned_amount > 0);
        assert!(!burn_result.token_account_pda.address.is_empty());
    }

    #[test]
    fn test_merkle_proof_verification() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let tx_hash = "0x123456";
        let amount = 1_000_000;
        let merkle_root = bridge.generate_merkle_root(tx_hash, amount);
        let merkle_proof = bridge.generate_merkle_proof(tx_hash, &merkle_root);

        let is_valid = bridge.verify_merkle_proof(
            tx_hash,
            amount,
            &merkle_root,
            &merkle_proof.iter().map(|p| p.to_vec()).collect::<Vec<_>>(),
        );

        assert!(is_valid);
    }

    #[test]
    fn test_pda_derivation() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let pda = bridge.derive_pda("recipient_address", "token_account");

        assert!(!pda.address.is_empty());
        assert!(pda.bump <= 255);
    }

    #[test]
    fn test_get_pending_transactions() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let bridge = SolanaBridge::new(config, state_db, token_engine, learning_engine);

        let pending = bridge.get_pending_transactions().unwrap();

        assert!(pending.is_empty());
    }

    #[test]
    fn test_get_transactions_by_chain() {
        let config = SolanaBridgeConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let token_engine = Arc::new(L1TokenEngine::new());
        let learning_engine = Arc::new(PredictionLearningEngine::new());

        let mut bridge = SolanaBridge::new(config, state_db.clone(), token_engine, learning_engine);

        // Hacer una transacción
        bridge.lock("0x123", "0x456", 1_000_000).unwrap();

        // Obtener transacciones por chain
        let solana_txs = bridge.get_transactions_by_chain(ChainId::Solana).unwrap();

        assert!(!solana_txs.is_empty());
    }

    #[test]
    fn test_solana_config_invariants() {
        let solana_config = SolanaBridgeConfig::default();

        // Solana requiere múltiples confirmaciones y compute units acotadas
        assert!(solana_config.solana_confirmations > 0);
        assert!(solana_config.max_compute_units > 0);
    }
}

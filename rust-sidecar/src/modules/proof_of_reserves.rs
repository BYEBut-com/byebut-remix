//! Proof of Reserves - Merkle Tree para auditoría de custodia de $BYE
//!
//! Este módulo implementa un sistema de Proof of Reserves (PoR) usando Merkle Tree
//! para permitir que los usuarios verifiquen que sus balances están incluidos
//! en el total de $BYE en custodia.
//!
//! Características:
//! - Merkle Tree estándar para verificación de inclusión
//! - Merkle Sum Tree (opcional) para incluir montos en el árbol
//! - Segregación cold/hot storage (95% cold, 5% hot)
//! - Generación de Merkle proofs por usuario
//! - Verificación de proofs
//!
//! Nota: Los balances son simulados/mocked para demostración.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Errores del módulo Proof of Reserves
#[derive(Debug, thiserror::Error)]
pub enum ProofOfReservesError {
    #[error("Usuario no encontrado: {0}")]
    UsuarioNoEncontrado(String),

    #[error("Balance inválido: {0}")]
    BalanceInvalido(String),

    #[error("Error al calcular hash: {0}")]
    ErrorHash(String),

    #[error("Proof inválido: {0}")]
    ProofInvalido(String),

    #[error("Lista de balances vacía")]
    ListaVacia,
}

/// Resultado de tipo para el módulo
pub type Result<T> = std::result::Result<T, ProofOfReservesError>;

/// Balance de un usuario
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserBalance {
    pub user_id: String,
    pub balance: u64, // Balance en $BYE (unidad base: wei)
    pub updated_at: i64, // Timestamp Unix
}

/// Distribución Cold/Hot storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColdHotDistribution {
    pub cold_balance: u64,
    pub hot_balance: u64,
    pub cold_percentage: f64,
    pub hot_percentage: f64,
    pub total: u64,
}

/// Estado del sistema Proof of Reserves
#[derive(Debug, Clone)]
pub struct ProofOfReservesState {
    /// Balances por usuario (mock/simulado)
    pub balances: HashMap<String, UserBalance>,
    /// Merkle root actual
    pub merkle_root: String,
    /// Timestamp de la última actualización
    pub last_updated: i64,
    /// Distribución cold/hot
    pub distribution: ColdHotDistribution,
}

/// Nodo del Merkle Tree
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MerkleNode {
    pub hash: String,
    pub left: Option<Box<MerkleNode>>,
    pub right: Option<Box<MerkleNode>>,
}

/// Merkle Proof para un usuario
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MerkleProof {
    pub user_id: String,
    pub balance: u64,
    pub proof: Vec<String>, // Hashes de los hermanos en el camino a la root
    pub index: usize, // Índice del usuario en la lista original
    pub merkle_root: String,
}

/// Proof of Reserves Engine
pub struct ProofOfReservesEngine {
    state: Arc<RwLock<ProofOfReservesState>>,
}

impl ProofOfReservesEngine {
    /// Crea una nueva instancia del engine con datos simulados
    pub fn new() -> Self {
        let state = Self::initialize_mock_state();
        Self {
            state: Arc::new(RwLock::new(state)),
        }
    }

    /// Inicializa el estado con datos simulados
    fn initialize_mock_state() -> ProofOfReservesState {
        // Crear balances simulados para 10 usuarios
        let mut balances = HashMap::new();
        let now = chrono::Utc::now().timestamp();

        // Simular balances en $BYE (1 $BYE = 10^18 wei)
        let mock_balances = vec![
            ("user_001", 1_000_000_000_000_000_000u64), // 1000 $BYE
            ("user_002", 500_000_000_000_000_000u64),   // 500 $BYE
            ("user_003", 2_500_000_000_000_000_000u64), // 2500 $BYE
            ("user_004", 100_000_000_000_000_000u64),   // 100 $BYE
            ("user_005", 750_000_000_000_000_000u64),   // 750 $BYE
            ("user_006", 3_000_000_000_000_000_000u64), // 3000 $BYE
            ("user_007", 150_000_000_000_000_000u64),   // 150 $BYE
            ("user_008", 2_000_000_000_000_000_000u64), // 2000 $BYE
            ("user_009", 50_000_000_000_000_000u64),    // 50 $BYE
            ("user_010", 1_500_000_000_000_000_000u64), // 1500 $BYE
        ];

        for (user_id, balance) in mock_balances {
            balances.insert(
                user_id.to_string(),
                UserBalance {
                    user_id: user_id.to_string(),
                    balance,
                    updated_at: now,
                },
            );
        }

        // Calcular total
        let total: u64 = balances.values().map(|b| b.balance).sum();

        // Distribución cold/hot (95% cold, 5% hot según best practices)
        let cold_balance = (total as f64 * 0.95) as u64;
        let hot_balance = total - cold_balance;

        let distribution = ColdHotDistribution {
            cold_balance,
            hot_balance,
            cold_percentage: 95.0,
            hot_percentage: 5.0,
            total,
        };

        // Construir Merkle tree desde los balances
        let balance_list: Vec<UserBalance> = balances.values().cloned().collect();
        let merkle_root = Self::build_merkle_root(&balance_list).unwrap_or_else(|_| {
            "0".to_string() // Fallback si falla la construcción
        });

        ProofOfReservesState {
            balances,
            merkle_root,
            last_updated: now,
            distribution,
        }
    }

    /// Calcula el hash SHA-256 de un dato
    fn hash_data(data: &str) -> Result<String> {
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        let result = hasher.finalize();
        Ok(hex::encode(result))
    }

    /// Construye el Merkle root desde una lista de balances
    fn build_merkle_root(balances: &[UserBalance]) -> Result<String> {
        if balances.is_empty() {
            return Err(ProofOfReservesError::ListaVacia);
        }

        // Crear hojas del árbol (hash de cada balance)
        let mut hashes: Vec<String> = balances
            .iter()
            .map(|b| {
                let data = format!("{}:{}", b.user_id, b.balance);
                Self::hash_data(&data)
            })
            .collect::<Result<Vec<_>>>()?;

        // Si hay un número impar de hashes, duplicar el último
        if hashes.len() % 2 != 0 {
            hashes.push(hashes.last().unwrap().clone());
        }

        // Construir el árbol nivel por nivel
        while hashes.len() > 1 {
            let mut next_level = Vec::new();

            for chunk in hashes.chunks(2) {
                if chunk.len() == 2 {
                    let combined = format!("{}{}", chunk[0], chunk[1]);
                    let hash = Self::hash_data(&combined)?;
                    next_level.push(hash);
                } else {
                    // Caso raro: número impar en nivel intermedio
                    next_level.push(chunk[0].clone());
                }
            }

            hashes = next_level;

            // Si hay un número impar de hashes, duplicar el último
            if hashes.len() % 2 != 0 {
                hashes.push(hashes.last().unwrap().clone());
            }
        }

        Ok(hashes[0].clone())
    }

    /// Genera un Merkle proof para un usuario específico
    pub fn generate_proof(&self, user_id: &str) -> Result<MerkleProof> {
        let state = self.state.read().map_err(|e| {
            ProofOfReservesError::ErrorHash(format!("Error al leer estado: {}", e))
        })?;

        let balance = state
            .balances
            .get(user_id)
            .ok_or_else(|| ProofOfReservesError::UsuarioNoEncontrado(user_id.to_string()))?;

        // Obtener lista ordenada de balances
        let mut balance_list: Vec<UserBalance> = state.balances.values().cloned().collect();
        balance_list.sort_by(|a, b| a.user_id.cmp(&b.user_id));

        // Encontrar índice del usuario
        let index = balance_list
            .iter()
            .position(|b| b.user_id == user_id)
            .ok_or_else(|| ProofOfReservesError::UsuarioNoEncontrado(user_id.to_string()))?;

        // Generar proof
        let proof = Self::generate_merkle_proof(&balance_list, index)?;

        Ok(MerkleProof {
            user_id: user_id.to_string(),
            balance: balance.balance,
            proof,
            index,
            merkle_root: state.merkle_root.clone(),
        })
    }

    /// Genera el Merkle proof para un índice específico
    fn generate_merkle_proof(balances: &[UserBalance], index: usize) -> Result<Vec<String>> {
        if balances.is_empty() {
            return Err(ProofOfReservesError::ListaVacia);
        }

        // Crear hojas del árbol
        let mut hashes: Vec<String> = balances
            .iter()
            .map(|b| {
                let data = format!("{}:{}", b.user_id, b.balance);
                Self::hash_data(&data)
            })
            .collect::<Result<Vec<_>>>()?;

        // Si hay un número impar de hashes, duplicar el último
        if hashes.len() % 2 != 0 {
            hashes.push(hashes.last().unwrap().clone());
        }

        let mut proof = Vec::new();
        let mut current_index = index;

        // Construir el árbol y capturar los hashes hermanos
        while hashes.len() > 1 {
            let sibling_index = if current_index % 2 == 0 {
                current_index + 1
            } else {
                current_index - 1
            };

            if sibling_index < hashes.len() {
                proof.push(hashes[sibling_index].clone());
            }

            let mut next_level = Vec::new();

            for chunk in hashes.chunks(2) {
                if chunk.len() == 2 {
                    let combined = format!("{}{}", chunk[0], chunk[1]);
                    let hash = Self::hash_data(&combined)?;
                    next_level.push(hash);
                } else {
                    next_level.push(chunk[0].clone());
                }
            }

            hashes = next_level;
            current_index = current_index / 2;

            // Si hay un número impar de hashes, duplicar el último
            if hashes.len() % 2 != 0 {
                hashes.push(hashes.last().unwrap().clone());
            }
        }

        Ok(proof)
    }

    /// Verifica un Merkle proof
    pub fn verify_proof(&self, proof: &MerkleProof) -> Result<bool> {
        // Crear hash del leaf del usuario
        let leaf_data = format!("{}:{}", proof.user_id, proof.balance);
        let mut current_hash = Self::hash_data(&leaf_data)?;

        // Reconstruir el camino hacia la root usando el proof
        for sibling_hash in &proof.proof {
            let combined = format!("{}{}", current_hash, sibling_hash);
            current_hash = Self::hash_data(&combined)?;
        }

        // Verificar que el hash calculado coincide con la root
        Ok(current_hash == proof.merkle_root)
    }

    /// Obtiene el Merkle root actual
    pub fn get_merkle_root(&self) -> String {
        let state = self.state.read().unwrap();
        state.merkle_root.clone()
    }

    /// Obtiene el total de $BYE en custodia
    pub fn get_total_balance(&self) -> u64 {
        let state = self.state.read().unwrap();
        state.distribution.total
    }

    /// Obtiene la distribución cold/hot
    pub fn get_cold_hot_distribution(&self) -> ColdHotDistribution {
        let state = self.state.read().unwrap();
        state.distribution.clone()
    }

    /// Actualiza el balance de un usuario (mock/simulado)
    pub fn update_balance(&self, user_id: &str, new_balance: u64) -> Result<()> {
        let mut state = self.state.write().map_err(|e| {
            ProofOfReservesError::ErrorHash(format!("Error al escribir estado: {}", e))
        })?;

        if !state.balances.contains_key(user_id) {
            return Err(ProofOfReservesError::UsuarioNoEncontrado(user_id.to_string()));
        }

        let now = chrono::Utc::now().timestamp();
        state.balances.insert(
            user_id.to_string(),
            UserBalance {
                user_id: user_id.to_string(),
                balance: new_balance,
                updated_at: now,
            },
        );

        // Recalcular total y distribución
        let total: u64 = state.balances.values().map(|b| b.balance).sum();
        let cold_balance = (total as f64 * 0.95) as u64;
        let hot_balance = total - cold_balance;

        state.distribution = ColdHotDistribution {
            cold_balance,
            hot_balance,
            cold_percentage: 95.0,
            hot_percentage: 5.0,
            total,
        };

        // Reconstruir Merkle tree
        let balance_list: Vec<UserBalance> = state.balances.values().cloned().collect();
        state.merkle_root = Self::build_merkle_root(&balance_list)?;
        state.last_updated = now;

        Ok(())
    }

    /// Reconstruye el Merkle tree desde los balances actuales
    pub fn rebuild_merkle_tree(&self) -> Result<()> {
        let mut state = self.state.write().map_err(|e| {
            ProofOfReservesError::ErrorHash(format!("Error al escribir estado: {}", e))
        })?;

        let balance_list: Vec<UserBalance> = state.balances.values().cloned().collect();
        state.merkle_root = Self::build_merkle_root(&balance_list)?;
        state.last_updated = chrono::Utc::now().timestamp();

        Ok(())
    }

    /// Obtiene todos los balances (para auditoría interna)
    pub fn get_all_balances(&self) -> Vec<UserBalance> {
        let state = self.state.read().unwrap();
        state.balances.values().cloned().collect()
    }
}

impl Default for ProofOfReservesEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hash_data() {
        let hash = ProofOfReservesEngine::hash_data("test").unwrap();
        assert_eq!(hash.len(), 64); // SHA-256 en hex es 64 caracteres
    }

    #[test]
    fn test_build_merkle_root() {
        let balances = vec![
            UserBalance {
                user_id: "user1".to_string(),
                balance: 100,
                updated_at: 0,
            },
            UserBalance {
                user_id: "user2".to_string(),
                balance: 200,
                updated_at: 0,
            },
        ];

        let root = ProofOfReservesEngine::build_merkle_root(&balances).unwrap();
        assert_eq!(root.len(), 64);
    }

    #[test]
    fn test_generate_and_verify_proof() {
        let engine = ProofOfReservesEngine::new();
        let proof = engine.generate_proof("user_001").unwrap();

        assert!(!proof.proof.is_empty());
        assert_eq!(proof.user_id, "user_001");

        let verified = engine.verify_proof(&proof).unwrap();
        assert!(verified);
    }

    #[test]
    fn test_update_balance() {
        let engine = ProofOfReservesEngine::new();
        let old_root = engine.get_merkle_root();

        engine.update_balance("user_001", 2_000_000_000_000_000_000).unwrap();

        let new_root = engine.get_merkle_root();
        assert_ne!(old_root, new_root);
    }

    #[test]
    fn test_cold_hot_distribution() {
        let engine = ProofOfReservesEngine::new();
        let dist = engine.get_cold_hot_distribution();

        assert_eq!(dist.cold_percentage, 95.0);
        assert_eq!(dist.hot_percentage, 5.0);
        assert_eq!(dist.total, dist.cold_balance + dist.hot_balance);
    }
}

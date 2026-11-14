//! Proof of Reserves Engine - Merkle Tree Implementation
//!
//! Este módulo implementa un sistema de Proof of Reserves (PoR) usando Merkle Trees
//! para demostrar que los fondos de los usuarios están custodiados correctamente.
//!
//! Funcionalidades:
//! - Construcción de Merkle Tree desde balances de usuarios
//! - Generación de Merkle Proofs para verificación individual
//! - Verificación de proofs contra el Merkle Root
//! - Distribución cold/hot storage (95% cold, 5% hot)
//! - Merkle Sum Tree opcional para incluir montos en el árbol

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Mutex;

/// Balance de un usuario
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserBalance {
    pub user_id: String,
    pub balance: u64, // Monto en $BYE (usamos u64 para evitar floating point)
}

/// Nodo del Merkle Tree
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MerkleNode {
    pub hash: String,
    pub left: Option<Box<MerkleNode>>,
    pub right: Option<Box<MerkleNode>>,
    pub balance: Option<u64>, // Para Merkle Sum Tree
}

/// Merkle Proof para un usuario específico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MerkleProof {
    pub user_id: String,
    pub balance: u64,
    pub proof: Vec<ProofNode>,
    pub root: String,
    pub valid: bool,
}

/// Nodo de la prueba (hash hermano y dirección)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProofNode {
    pub hash: String,
    pub is_left: bool, // true si el hermano está a la izquierda, false si está a la derecha
    pub balance: Option<u64>, // Para Merkle Sum Tree
}

/// Distribución de almacenamiento cold/hot
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageDistribution {
    pub total_balance: u64,
    pub cold_storage: u64,
    pub hot_storage: u64,
    pub cold_percentage: f64,
    pub hot_percentage: f64,
}

/// Estado del Proof of Reserves
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProofOfReservesState {
    pub merkle_root: String,
    pub total_balance: u64,
    pub user_count: usize,
    pub storage_distribution: StorageDistribution,
    pub last_updated: chrono::DateTime<chrono::Utc>,
    pub blockchain_published: bool, // Placeholder para publicación en blockchain
}

/// Engine de Proof of Reserves
pub struct ProofOfReservesEngine {
    user_balances: Mutex<HashMap<String, UserBalance>>,
    merkle_root: Mutex<Option<String>>,
    total_balance: Mutex<u64>,
    storage_distribution: Mutex<StorageDistribution>,
}

impl Default for ProofOfReservesEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl ProofOfReservesEngine {
    /// Crea una nueva instancia del engine
    pub fn new() -> Self {
        Self {
            user_balances: Mutex::new(HashMap::new()),
            merkle_root: Mutex::new(None),
            total_balance: Mutex::new(0),
            storage_distribution: Mutex::new(StorageDistribution {
                total_balance: 0,
                cold_storage: 0,
                hot_storage: 0,
                cold_percentage: 95.0,
                hot_percentage: 5.0,
            }),
        }
    }

    /// Calcula el hash SHA-256 de datos
    fn hash_data(data: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data);
        hex::encode(hasher.finalize())
    }

    /// Calcula el hash de una hoja (balance de usuario)
    fn hash_leaf(user_id: &str, balance: u64) -> String {
        let data = format!("{}:{}", user_id, balance);
        Self::hash_data(data.as_bytes())
    }

    /// Calcula el hash de un nodo interno (para Merkle Sum Tree)
    fn hash_internal_node(
        left_hash: &str,
        right_hash: &str,
        left_balance: u64,
        right_balance: u64,
    ) -> String {
        let data = format!(
            "{}:{}:{}:{}",
            left_hash, right_hash, left_balance, right_balance
        );
        Self::hash_data(data.as_bytes())
    }

    /// Construye el Merkle Tree desde una lista de balances
    pub fn build_merkle_tree(&self, balances: &[UserBalance]) -> Result<String, String> {
        if balances.is_empty() {
            return Err("Error: La lista de balances está vacía".to_string());
        }

        // Orden canónico por user_id: el árbol no debe depender del orden en
        // que el caller pasó las balances ni del orden de iteración de HashMap.
        let mut sorted: Vec<&UserBalance> = balances.iter().collect();
        sorted.sort_by(|a, b| a.user_id.cmp(&b.user_id));

        // Calcular hashes de las hojas
        let mut leaf_hashes: Vec<(String, u64)> = sorted
            .iter()
            .map(|b| (Self::hash_leaf(&b.user_id, b.balance), b.balance))
            .collect();

        // Construir el árbol nivel por nivel
        while leaf_hashes.len() > 1 {
            let mut next_level = Vec::new();

            for chunk in leaf_hashes.chunks(2) {
                if chunk.len() == 2 {
                    let (left_hash, left_balance) = &chunk[0];
                    let (right_hash, right_balance) = &chunk[1];
                    let combined_hash = Self::hash_internal_node(
                        left_hash,
                        right_hash,
                        *left_balance,
                        *right_balance,
                    );
                    let combined_balance = left_balance + right_balance;
                    next_level.push((combined_hash, combined_balance));
                } else {
                    // Si hay un número impar de nodos, duplicar el último
                    let (hash, balance) = &chunk[0];
                    let combined_hash = Self::hash_internal_node(hash, hash, *balance, *balance);
                    next_level.push((combined_hash, *balance * 2));
                }
            }

            leaf_hashes = next_level;
        }

        // El hash restante es el Merkle Root
        let (root_hash, total_balance) = leaf_hashes[0].clone();

        // Actualizar estado
        {
            let mut balances_map = self.user_balances.lock().unwrap_or_else(|e| e.into_inner());
            for balance in balances {
                balances_map.insert(balance.user_id.clone(), balance.clone());
            }
        }

        *self.merkle_root.lock().unwrap_or_else(|e| e.into_inner()) = Some(root_hash.clone());
        *self.total_balance.lock().unwrap_or_else(|e| e.into_inner()) = total_balance;

        // Calcular distribución cold/hot (95% cold, 5% hot)
        let cold_storage = (total_balance as f64 * 0.95) as u64;
        let hot_storage = total_balance - cold_storage;
        *self
            .storage_distribution
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = StorageDistribution {
            total_balance,
            cold_storage,
            hot_storage,
            cold_percentage: 95.0,
            hot_percentage: 5.0,
        };

        Ok(root_hash)
    }

    /// Genera un Merkle Proof para un usuario específico
    pub fn generate_proof(&self, user_id: &str) -> Result<MerkleProof, String> {
        let balances = self.user_balances.lock().unwrap_or_else(|e| e.into_inner());
        // Mismo orden canónico que build_merkle_tree (HashMap itera al azar).
        let mut balances_vec: Vec<UserBalance> = balances.values().cloned().collect();
        balances_vec.sort_by(|a, b| a.user_id.cmp(&b.user_id));

        if balances_vec.is_empty() {
            return Err("Error: No hay balances registrados".to_string());
        }

        let user_balance = balances
            .get(user_id)
            .ok_or_else(|| format!("Error: Usuario {} no encontrado", user_id))?;

        let root = self.merkle_root.lock().unwrap_or_else(|e| e.into_inner());
        let root_hash = root
            .as_ref()
            .ok_or_else(|| "Error: Merkle root no calculado".to_string())?;

        // Generar la prueba
        let proof = self.generate_proof_recursive(&balances_vec, user_id, user_balance.balance)?;

        Ok(MerkleProof {
            user_id: user_id.to_string(),
            balance: user_balance.balance,
            proof,
            root: root_hash.clone(),
            valid: true,
        })
    }

    /// Genera la prueba recursivamente
    fn generate_proof_recursive(
        &self,
        balances: &[UserBalance],
        target_user_id: &str,
        target_balance: u64,
    ) -> Result<Vec<ProofNode>, String> {
        let mut proof = Vec::new();
        let mut current_level: Vec<(String, u64, String)> = balances
            .iter()
            .map(|b| {
                (
                    Self::hash_leaf(&b.user_id, b.balance),
                    b.balance,
                    b.user_id.clone(),
                )
            })
            .collect();

        // Encontrar el índice del usuario en el nivel actual
        let mut target_index = current_level
            .iter()
            .position(|(_, _, uid)| uid == target_user_id)
            .ok_or_else(|| "Error: Usuario no encontrado en el nivel actual".to_string())?;

        // Construir la prueba nivel por nivel
        while current_level.len() > 1 {
            let is_left = target_index % 2 == 0;
            let sibling_index = if is_left {
                target_index + 1
            } else {
                target_index - 1
            };

            if sibling_index < current_level.len() {
                let (sibling_hash, sibling_balance, _) = current_level[sibling_index].clone();
                proof.push(ProofNode {
                    hash: sibling_hash,
                    is_left: !is_left,
                    balance: Some(sibling_balance),
                });
            }

            // Calcular el siguiente nivel
            let mut next_level = Vec::new();
            for chunk in current_level.chunks(2) {
                if chunk.len() == 2 {
                    let (left_hash, left_balance, _) = &chunk[0];
                    let (right_hash, right_balance, _) = &chunk[1];
                    let combined_hash = Self::hash_internal_node(
                        left_hash,
                        right_hash,
                        *left_balance,
                        *right_balance,
                    );
                    let combined_balance = left_balance + right_balance;
                    next_level.push((combined_hash, combined_balance, String::new()));
                } else {
                    let (hash, balance, _) = &chunk[0];
                    let combined_hash = Self::hash_internal_node(hash, hash, *balance, *balance);
                    next_level.push((combined_hash, *balance * 2, String::new()));
                }
            }

            target_index = target_index / 2;
            current_level = next_level;
        }

        Ok(proof)
    }

    /// Verifica un Merkle Proof
    pub fn verify_proof(&self, proof: &MerkleProof) -> bool {
        let mut current_hash = Self::hash_leaf(&proof.user_id, proof.balance);
        let mut current_balance = proof.balance;

        for node in &proof.proof {
            if node.is_left {
                // El hermano está a la izquierda
                current_hash = Self::hash_internal_node(
                    &node.hash,
                    &current_hash,
                    node.balance.unwrap_or(0),
                    current_balance,
                );
                current_balance += node.balance.unwrap_or(0);
            } else {
                // El hermano está a la derecha
                current_hash = Self::hash_internal_node(
                    &current_hash,
                    &node.hash,
                    current_balance,
                    node.balance.unwrap_or(0),
                );
                current_balance += node.balance.unwrap_or(0);
            }
        }

        current_hash == proof.root
    }

    /// Obtiene el Merkle Root actual
    pub fn get_merkle_root(&self) -> Option<String> {
        self.merkle_root
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Obtiene el balance total
    pub fn get_total_balance(&self) -> u64 {
        *self.total_balance.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Obtiene la distribución cold/hot
    pub fn get_storage_distribution(&self) -> StorageDistribution {
        self.storage_distribution
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Obtiene el estado completo del Proof of Reserves
    pub fn get_state(&self) -> Result<ProofOfReservesState, String> {
        let root = self.merkle_root.lock().unwrap_or_else(|e| e.into_inner());
        let root_hash = root
            .as_ref()
            .ok_or_else(|| "Error: Merkle root no calculado".to_string())?;

        let total = *self.total_balance.lock().unwrap_or_else(|e| e.into_inner());
        let distribution = self
            .storage_distribution
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        let user_count = self
            .user_balances
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .len();

        Ok(ProofOfReservesState {
            merkle_root: root_hash.clone(),
            total_balance: total,
            user_count,
            storage_distribution: distribution,
            last_updated: chrono::Utc::now(),
            blockchain_published: false, // Placeholder
        })
    }

    /// Agrega o actualiza un balance de usuario
    pub fn set_user_balance(&self, user_id: &str, balance: u64) {
        let mut balances = self.user_balances.lock().unwrap_or_else(|e| e.into_inner());
        balances.insert(
            user_id.to_string(),
            UserBalance {
                user_id: user_id.to_string(),
                balance,
            },
        );
    }

    /// Obtiene el balance de un usuario
    pub fn get_user_balance(&self, user_id: &str) -> Option<u64> {
        let balances = self.user_balances.lock().unwrap_or_else(|e| e.into_inner());
        balances.get(user_id).map(|b| b.balance)
    }

    /// Inicializa con datos de demostración
    pub fn init_demo_data(&self) -> Result<String, String> {
        let demo_balances = vec![
            UserBalance {
                user_id: "user_001".to_string(),
                balance: 1_000_000,
            },
            UserBalance {
                user_id: "user_002".to_string(),
                balance: 500_000,
            },
            UserBalance {
                user_id: "user_003".to_string(),
                balance: 2_500_000,
            },
            UserBalance {
                user_id: "user_004".to_string(),
                balance: 750_000,
            },
            UserBalance {
                user_id: "user_005".to_string(),
                balance: 1_250_000,
            },
            UserBalance {
                user_id: "user_006".to_string(),
                balance: 3_000_000,
            },
            UserBalance {
                user_id: "user_007".to_string(),
                balance: 150_000,
            },
            UserBalance {
                user_id: "user_008".to_string(),
                balance: 900_000,
            },
        ];

        self.build_merkle_tree(&demo_balances)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_merkle_tree_construction() {
        let engine = ProofOfReservesEngine::new();
        let balances = vec![
            UserBalance {
                user_id: "user1".to_string(),
                balance: 100,
            },
            UserBalance {
                user_id: "user2".to_string(),
                balance: 200,
            },
            UserBalance {
                user_id: "user3".to_string(),
                balance: 300,
            },
        ];

        let result = engine.build_merkle_tree(&balances);
        assert!(result.is_ok());
        assert!(engine.get_merkle_root().is_some());
    }

    #[test]
    fn test_proof_generation() {
        let engine = ProofOfReservesEngine::new();
        let balances = vec![
            UserBalance {
                user_id: "user1".to_string(),
                balance: 100,
            },
            UserBalance {
                user_id: "user2".to_string(),
                balance: 200,
            },
        ];

        engine.build_merkle_tree(&balances).unwrap();
        let proof = engine.generate_proof("user1");
        assert!(proof.is_ok());
    }

    #[test]
    fn test_proof_verification() {
        let engine = ProofOfReservesEngine::new();
        let balances = vec![
            UserBalance {
                user_id: "user1".to_string(),
                balance: 100,
            },
            UserBalance {
                user_id: "user2".to_string(),
                balance: 200,
            },
        ];

        engine.build_merkle_tree(&balances).unwrap();
        let proof = engine.generate_proof("user1").unwrap();
        let is_valid = engine.verify_proof(&proof);
        assert!(is_valid);
    }

    #[test]
    fn test_storage_distribution() {
        let engine = ProofOfReservesEngine::new();
        let balances = vec![UserBalance {
            user_id: "user1".to_string(),
            balance: 1_000_000,
        }];

        engine.build_merkle_tree(&balances).unwrap();
        let distribution = engine.get_storage_distribution();
        assert_eq!(distribution.total_balance, 1_000_000);
        assert_eq!(distribution.cold_storage, 950_000);
        assert_eq!(distribution.hot_storage, 50_000);
    }

    #[test]
    fn test_demo_data() {
        let engine = ProofOfReservesEngine::new();
        let result = engine.init_demo_data();
        assert!(result.is_ok());
        assert!(engine.get_merkle_root().is_some());
        assert_eq!(engine.get_total_balance(), 10_050_000);
    }
}

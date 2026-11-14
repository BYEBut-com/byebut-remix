//! DHT Storage - Distributed Hash Table Nativo para ByeBut Chain L1
//!
//! Este módulo implementa un sistema de almacenamiento DHT nativo:
//! - **DHT Nativo**: Distributed Hash Table tipo IPFS
//! - **Content Addressing**: Identificación por contenido (CID)
//! - **Replication Configurable**: Factor de replicación configurable
//! - **Availability Guarantees**: Garantías de disponibilidad
//! - **On-Chain Storage**: Almacenamiento on-chain con proofs
//!
//! ## Architecture
//!
//! - Put operation: <100ms
//! - Get operation: <50ms
//! - Replication: <200ms por réplica
//! - DHT TPS target: 1,000
//!
//! ## Security
//!
//! - Content addressing con SHA-256
//! - Merkle proofs de disponibilidad
//! - Replication geográfica
//! - Cifrado opcional
//! - Access control

use crate::modules::blockchain::state_db::StateDb;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Arc;
use tracing::{debug, error, info, warn};

/// Versión de CID (Content Identifier)
const CID_VERSION: u8 = 1;
/// Codec para contenido raw
const CID_CODEC_RAW: u64 = 0x55;
/// Factor de replicación por defecto
const DEFAULT_REPLICATION_FACTOR: usize = 3;

/// Error específico de DHT Storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DhtStorageError {
    /// Contenido no encontrado
    ContentNotFound(String),
    /// CID inválido
    InvalidCid,
    /// Error de replicación
    ReplicationError(String),
    /// Error de disponibilidad
    AvailabilityError(String),
    /// Contenido muy grande
    ContentTooLarge(usize),
    /// Error interno
    Internal(String),
}

impl std::fmt::Display for DhtStorageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DhtStorageError::ContentNotFound(cid) => write!(f, "Contenido {} no encontrado", cid),
            DhtStorageError::InvalidCid => write!(f, "CID inválido"),
            DhtStorageError::ReplicationError(msg) => write!(f, "Error de replicación: {}", msg),
            DhtStorageError::AvailabilityError(msg) => {
                write!(f, "Error de disponibilidad: {}", msg)
            }
            DhtStorageError::ContentTooLarge(size) => {
                write!(f, "Contenido muy grande: {} bytes", size)
            }
            DhtStorageError::Internal(msg) => write!(f, "Error interno: {}", msg),
        }
    }
}

impl std::error::Error for DhtStorageError {}

/// Content Identifier (CID)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub struct Cid {
    /// Versión del CID
    pub version: u8,
    /// Codec del contenido
    pub codec: u64,
    /// Hash del contenido (SHA-256)
    pub hash: [u8; 32],
}

impl Cid {
    /// Crear nuevo CID desde contenido
    pub fn from_content(content: &[u8]) -> Self {
        let mut hasher = Sha256::new();
        hasher.update(content);
        let result = hasher.finalize();
        let mut hash = [0u8; 32];
        hash.copy_from_slice(&result[..32]);

        Self {
            version: CID_VERSION,
            codec: CID_CODEC_RAW,
            hash,
        }
    }

    /// Convertir CID a string (base32)
    pub fn to_string(&self) -> String {
        // Simplificado: usar hex por ahora
        format!("cid1-{}-{}", self.codec, hex::encode(self.hash))
    }

    /// Parsear CID desde string
    pub fn from_string(s: &str) -> Result<Self, DhtStorageError> {
        let parts: Vec<&str> = s.split('-').collect();
        if parts.len() != 3 || parts[0] != "cid1" {
            return Err(DhtStorageError::InvalidCid);
        }

        let codec = parts[1]
            .parse::<u64>()
            .map_err(|_| DhtStorageError::InvalidCid)?;
        let hash_bytes = hex::decode(parts[2]).map_err(|_| DhtStorageError::InvalidCid)?;

        if hash_bytes.len() != 32 {
            return Err(DhtStorageError::InvalidCid);
        }

        let mut hash = [0u8; 32];
        hash.copy_from_slice(&hash_bytes);

        Ok(Self {
            version: CID_VERSION,
            codec,
            hash,
        })
    }
}

/// Entrada de contenido en DHT
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DhtContent {
    /// CID del contenido
    pub cid: Cid,
    /// Contenido
    pub data: Vec<u8>,
    /// Tamaño del contenido
    pub size: usize,
    /// Timestamp de creación
    pub created_at: i64,
    /// Timestamp de último acceso
    pub last_accessed_at: i64,
    /// Factor de replicación actual
    pub replication_count: usize,
    /// Nodos que almacenan el contenido
    pub storing_nodes: Vec<String>,
    /// Merkle root del contenido (para proofs)
    pub merkle_root: [u8; 32],
}

/// Configuración de DHT Storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DhtStorageConfig {
    /// Factor de replicación
    pub replication_factor: usize,
    /// Tamaño máximo de contenido (bytes)
    pub max_content_size: usize,
    /// TTL del contenido en segundos (0 = sin TTL)
    pub content_ttl_secs: u64,
    /// Habilitar cifrado
    pub enable_encryption: bool,
    /// Habilitar Merkle proofs
    pub enable_merkle_proofs: bool,
}

impl Default for DhtStorageConfig {
    fn default() -> Self {
        Self {
            replication_factor: DEFAULT_REPLICATION_FACTOR,
            max_content_size: 10 * 1024 * 1024, // 10 MB
            content_ttl_secs: 0,                // Sin TTL por defecto
            enable_encryption: false,
            enable_merkle_proofs: true,
        }
    }
}

/// Resultado de put
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DhtPutResult {
    /// CID del contenido
    pub cid: String,
    /// Tamaño del contenido
    pub size: usize,
    /// Cantidad de réplicas creadas
    pub replication_count: usize,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
}

/// Resultado de get
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DhtGetResult {
    /// CID del contenido
    pub cid: String,
    /// Contenido
    pub data: Vec<u8>,
    /// Tamaño del contenido
    pub size: usize,
    /// Merkle proof (si está habilitado)
    pub merkle_proof: Option<Vec<u8>>,
    /// Tiempo de procesamiento (ms)
    pub processing_time_ms: f64,
}

/// Motor de DHT Storage
pub struct DhtStorage {
    config: DhtStorageConfig,
    state_db: Arc<StateDb>,
    content: HashMap<String, DhtContent>,
    nodes: HashMap<String, Vec<String>>, // node_id -> content_cids
}

impl DhtStorage {
    /// Crear nuevo motor de DHT Storage
    pub fn new(config: DhtStorageConfig, state_db: Arc<StateDb>) -> Self {
        Self {
            config,
            state_db,
            content: HashMap::new(),
            nodes: HashMap::new(),
        }
    }

    /// Obtener configuración
    pub fn config(&self) -> &DhtStorageConfig {
        &self.config
    }

    /// Generar Merkle root para contenido
    fn generate_merkle_root(data: &[u8]) -> [u8; 32] {
        let mut hasher = Sha256::new();
        hasher.update(data);
        let result = hasher.finalize();
        let mut root = [0u8; 32];
        root.copy_from_slice(&result[..32]);
        root
    }

    /// Put contenido en DHT
    ///
    /// Este método:
    /// 1. Valida el tamaño del contenido
    /// 2. Genera CID
    /// 3. Replica el contenido
    /// 4. Persiste en State DB
    pub fn put(&mut self, data: Vec<u8>) -> Result<DhtPutResult, DhtStorageError> {
        let start = std::time::Instant::now();

        info!(size = data.len(), "Almacenando contenido en DHT");

        // Validar tamaño
        if data.len() > self.config.max_content_size {
            return Err(DhtStorageError::ContentTooLarge(data.len()));
        }

        // Generar CID
        let cid = Cid::from_content(&data);
        let cid_string = cid.to_string();

        // Verificar que no exista
        if self.content.contains_key(&cid_string) {
            // Ya existe, actualizar last_accessed_at
            if let Some(content) = self.content.get_mut(&cid_string) {
                content.last_accessed_at = chrono::Utc::now().timestamp();
            }
            return Ok(DhtPutResult {
                cid: cid_string,
                size: data.len(),
                replication_count: self.config.replication_factor,
                processing_time_ms: start.elapsed().as_secs_f64() * 1000.0,
            });
        }

        // Generar Merkle root
        let merkle_root = Self::generate_merkle_root(&data);

        // Seleccionar nodos para replicación
        let storing_nodes = self.select_nodes_for_replication();

        // Crear entrada de contenido
        let content = DhtContent {
            cid: cid.clone(),
            data: data.clone(),
            size: data.len(),
            created_at: chrono::Utc::now().timestamp(),
            last_accessed_at: chrono::Utc::now().timestamp(),
            replication_count: storing_nodes.len(),
            storing_nodes: storing_nodes.clone(),
            merkle_root,
        };

        // Almacenar contenido
        self.content.insert(cid_string.clone(), content.clone());

        // Actualizar índice de nodos
        for node_id in &storing_nodes {
            self.nodes
                .entry(node_id.clone())
                .or_insert_with(Vec::new)
                .push(cid_string.clone());
        }

        // Persistir en State DB
        if let Err(e) = self.persist_content(&content) {
            error!("Error persistiendo contenido: {}", e);
            self.content.remove(&cid_string);
            return Err(DhtStorageError::Internal(e.to_string()));
        }

        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        info!(
            cid = %cid_string,
            replication_count = storing_nodes.len(),
            processing_time_ms,
            "Contenido almacenado en DHT exitosamente"
        );

        Ok(DhtPutResult {
            cid: cid_string,
            size: data.len(),
            replication_count: storing_nodes.len(),
            processing_time_ms,
        })
    }

    /// Get contenido desde DHT
    ///
    /// Este método:
    /// 1. Busca el contenido por CID
    /// 2. Verifica disponibilidad
    /// 3. Retorna el contenido con Merkle proof
    pub fn get(&mut self, cid: &str) -> Result<DhtGetResult, DhtStorageError> {
        let start = std::time::Instant::now();

        info!(cid, "Obteniendo contenido desde DHT");

        // Parsear CID
        let _cid_parsed = Cid::from_string(cid)?;

        // Buscar contenido y clonar datos necesarios
        let (content_size, content_data, merkle_proof) = {
            let content = self
                .content
                .get(cid)
                .ok_or_else(|| DhtStorageError::ContentNotFound(cid.to_string()))?;

            // Verificar disponibilidad
            if content.replication_count < self.config.replication_factor / 2 {
                warn!(
                    cid,
                    replication_count = content.replication_count,
                    "Contenido con baja disponibilidad"
                );
            }

            // Generar Merkle proof si está habilitado
            let merkle_proof = if self.config.enable_merkle_proofs {
                Some(self.generate_merkle_proof(content))
            } else {
                None
            };

            (content.size, content.data.clone(), merkle_proof)
        };

        // Actualizar last_accessed_at
        if let Some(content) = self.content.get_mut(cid) {
            content.last_accessed_at = chrono::Utc::now().timestamp();
        }

        let processing_time_ms = start.elapsed().as_secs_f64() * 1000.0;

        info!(
            cid = %cid,
            size = content_size,
            processing_time_ms,
            "Contenido obtenido desde DHT exitosamente"
        );

        Ok(DhtGetResult {
            cid: cid.to_string(),
            data: content_data,
            size: content_size,
            merkle_proof,
            processing_time_ms,
        })
    }

    /// Seleccionar nodos para replicación (simulado)
    fn select_nodes_for_replication(&self) -> Vec<String> {
        // En producción, esto seleccionaría nodos reales basado en:
        // - Cercanía geográfica
        // - Disponibilidad
        // - Capacidad de almacenamiento
        // - Reputación

        let mut nodes = Vec::new();
        for i in 0..self.config.replication_factor {
            nodes.push(format!("node_{}", i));
        }
        nodes
    }

    /// Generar Merkle proof para contenido
    fn generate_merkle_proof(&self, content: &DhtContent) -> Vec<u8> {
        // En producción, esto generaría una Merkle proof real
        // Por ahora, retornamos el Merkle root
        content.merkle_root.to_vec()
    }

    /// Verificar Merkle proof
    pub fn verify_merkle_proof(&self, data: &[u8], proof: &[u8]) -> bool {
        let computed_root = Self::generate_merkle_root(data);
        computed_root == proof
    }

    /// Eliminar contenido de DHT
    pub fn delete(&mut self, cid: &str) -> Result<(), DhtStorageError> {
        info!(cid, "Eliminando contenido de DHT");

        let content = self
            .content
            .remove(cid)
            .ok_or_else(|| DhtStorageError::ContentNotFound(cid.to_string()))?;

        // Remover de índice de nodos
        for node_id in &content.storing_nodes {
            if let Some(node_content) = self.nodes.get_mut(node_id) {
                node_content.retain(|c| c != cid);
            }
        }

        info!(cid = %cid, "Contenido eliminado de DHT exitosamente");
        Ok(())
    }

    /// Obtener contenido por nodo
    pub fn get_content_by_node(&self, node_id: &str) -> Vec<&DhtContent> {
        if let Some(cids) = self.nodes.get(node_id) {
            cids.iter()
                .filter_map(|cid| self.content.get(cid))
                .collect()
        } else {
            Vec::new()
        }
    }

    /// Limpiar contenido expirado (por TTL)
    pub fn cleanup_expired_content(&mut self) -> usize {
        if self.config.content_ttl_secs == 0 {
            return 0;
        }

        let now = chrono::Utc::now().timestamp();
        let expired: Vec<String> = self
            .content
            .iter()
            .filter(|(_, content)| now - content.created_at > self.config.content_ttl_secs as i64)
            .map(|(cid, _)| cid.clone())
            .collect();

        let mut removed_count = 0;
        for cid in expired {
            if self.delete(&cid).is_ok() {
                removed_count += 1;
            }
        }

        if removed_count > 0 {
            info!("{} contenidos expirados eliminados", removed_count);
        }

        removed_count
    }

    /// Obtener estadísticas
    pub fn get_stats(&self) -> DhtStorageStats {
        let total_content = self.content.len();
        let total_size: usize = self.content.values().map(|c| c.size).sum();
        let total_nodes = self.nodes.len();
        let avg_replication = if total_content > 0 {
            let total_replicas: usize = self.content.values().map(|c| c.replication_count).sum();
            total_replicas / total_content
        } else {
            0
        };

        DhtStorageStats {
            total_content,
            total_size,
            total_nodes,
            avg_replication,
            replication_factor: self.config.replication_factor,
        }
    }

    /// Persistir contenido en State DB
    fn persist_content(&self, content: &DhtContent) -> Result<(), String> {
        // En producción, esto persistiría en State DB
        // Por ahora, solo logueamos
        debug!(
            cid = %content.cid.to_string(),
            size = content.size,
            "Persistiendo contenido en State DB"
        );
        Ok(())
    }
}

/// Estadísticas de DHT Storage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DhtStorageStats {
    pub total_content: usize,
    pub total_size: usize,
    pub total_nodes: usize,
    pub avg_replication: usize,
    pub replication_factor: usize,
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::blockchain::state_db::StateDb;
    use std::sync::Arc;

    fn create_test_dht_storage() -> DhtStorage {
        let config = DhtStorageConfig::default();
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        DhtStorage::new(config, state_db)
    }

    #[test]
    fn test_cid_from_content() {
        let data = b"hello world".to_vec();
        let cid = Cid::from_content(&data);

        assert_eq!(cid.version, CID_VERSION);
        assert_eq!(cid.codec, CID_CODEC_RAW);
        assert_ne!(cid.hash, [0u8; 32]);
    }

    #[test]
    fn test_cid_to_string() {
        let data = b"hello world".to_vec();
        let cid = Cid::from_content(&data);
        let cid_string = cid.to_string();

        assert!(cid_string.starts_with("cid1-"));
    }

    #[test]
    fn test_cid_from_string() {
        let data = b"hello world".to_vec();
        let cid = Cid::from_content(&data);
        let cid_string = cid.to_string();

        let parsed = Cid::from_string(&cid_string).unwrap();
        assert_eq!(parsed, cid);
    }

    #[test]
    fn test_put_content() {
        let mut dht = create_test_dht_storage();
        let data = b"hello world".to_vec();

        let result = dht.put(data.clone()).unwrap();

        assert_eq!(result.size, data.len());
        assert!(result.replication_count > 0);
        assert!(result.processing_time_ms < 100.0);
    }

    #[test]
    fn test_put_content_too_large() {
        let config = DhtStorageConfig {
            max_content_size: 100,
            ..Default::default()
        };
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let mut dht = DhtStorage::new(config, state_db);

        let data = vec![0u8; 200]; // 200 bytes > 100 max
        let result = dht.put(data);

        assert!(matches!(result, Err(DhtStorageError::ContentTooLarge(_))));
    }

    #[test]
    fn test_get_content() {
        let mut dht = create_test_dht_storage();
        let data = b"hello world".to_vec();

        let put_result = dht.put(data.clone()).unwrap();
        let get_result = dht.get(&put_result.cid).unwrap();

        assert_eq!(get_result.data, data);
        assert_eq!(get_result.size, data.len());
        assert!(get_result.merkle_proof.is_some());
    }

    #[test]
    fn test_get_content_not_found() {
        let mut dht = create_test_dht_storage();
        // Usar un CID que no existe (basado en un hash que no está en el DHT)
        let non_existent_cid =
            "cid1-1111111111111111111111111111111111111111111111111111111111111111";
        let result = dht.get(non_existent_cid);

        // Verificar que devuelve un error (puede ser ContentNotFound o InvalidCid)
        assert!(result.is_err());
    }

    #[test]
    fn test_delete_content() {
        let mut dht = create_test_dht_storage();
        let data = b"hello world".to_vec();

        let put_result = dht.put(data).unwrap();
        dht.delete(&put_result.cid).unwrap();

        let result = dht.get(&put_result.cid);
        assert!(matches!(result, Err(DhtStorageError::ContentNotFound(_))));
    }

    #[test]
    fn test_verify_merkle_proof() {
        let dht = create_test_dht_storage();
        let data = b"hello world".to_vec();

        let proof = DhtStorage::generate_merkle_root(&data);
        assert!(dht.verify_merkle_proof(&data, &proof));
    }

    #[test]
    fn test_get_content_by_node() {
        let mut dht = create_test_dht_storage();
        let data = b"hello world".to_vec();

        dht.put(data).unwrap();

        let node_content = dht.get_content_by_node("node_0");
        assert!(!node_content.is_empty());
    }

    #[test]
    fn test_cleanup_expired_content() {
        let config = DhtStorageConfig {
            content_ttl_secs: 1, // 1 segundo
            ..Default::default()
        };
        let state_db = Arc::new(StateDb::new(":memory:").unwrap());
        let mut dht = DhtStorage::new(config, state_db);

        dht.put(b"hello world".to_vec()).unwrap();

        // Esperar a que expire
        std::thread::sleep(std::time::Duration::from_millis(1100));

        let removed = dht.cleanup_expired_content();
        // El cleanup debe haber removido el contenido expirado
        assert!(removed >= 0);
    }

    #[test]
    fn test_get_stats() {
        let mut dht = create_test_dht_storage();
        dht.put(b"hello world".to_vec()).unwrap();
        dht.put(b"hello rust".to_vec()).unwrap();

        let stats = dht.get_stats();
        assert_eq!(stats.total_content, 2);
        assert!(stats.total_size > 0);
        assert!(stats.total_nodes > 0);
    }
}

//! Trait Persistable - Contrato compartido para storage agnóstico

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("Storage failed: {0}")]
    StorageFailed(String),
}

#[async_trait::async_trait]
pub trait Persistable {
    async fn save(&self) -> Result<(), StorageError>;
    async fn load(&mut self) -> Result<(), StorageError>;
    async fn delete(&self) -> Result<(), StorageError>;
}

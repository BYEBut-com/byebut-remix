//! Trait Stateful - Contrato compartido para gestión de estado
//!
//! Define la interfaz para state management y persistencia

#[derive(Debug, thiserror::Error)]
pub enum StorageError {
    #[error("Storage failed: {0}")]
    StorageFailed(String),
}

#[async_trait::async_trait]
pub trait Stateful {
    type State: serde::Serialize + for<'de> serde::Deserialize<'de>;

    fn get_state(&self) -> &Self::State;
    fn set_state(&mut self, state: Self::State);
    async fn persist(&self) -> Result<(), StorageError>;
    async fn restore(&mut self) -> Result<(), StorageError>;
}

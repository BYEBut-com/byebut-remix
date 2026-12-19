//! Learning Queue - Sistema de cola para procesamiento batch eficiente
//!
//! Este módulo implementa una cola de aprendizaje para procesamiento batch
//! de requests de aprendizaje, optimizando costos y eficiencia (Fase 3).

use crate::agent_interface::agent_http_client::SharedAgentHttpClient;
use crate::modules::neural_learning_types::{LearningError, LearningRequest, LearningResponse};
use crate::modules::task_health_monitor::TaskHealthMonitor;
use std::collections::VecDeque;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

/// Configuración de la cola
#[derive(Debug, Clone)]
pub struct LearningQueueConfig {
    pub batch_size: usize,
    pub batch_interval: Duration,
    pub max_queue_size: usize,
}

impl Default for LearningQueueConfig {
    fn default() -> Self {
        Self {
            batch_size: 50,
            batch_interval: Duration::from_secs(600), // 10 minutos
            max_queue_size: 1000,
        }
    }
}

/// Cola de aprendizaje
pub struct LearningQueue {
    queue: Arc<RwLock<VecDeque<LearningRequest>>>,
    batch_processor: Arc<BatchProcessor>,
    config: LearningQueueConfig,
    is_processing: Arc<RwLock<bool>>,
    health_monitor: Option<Arc<TaskHealthMonitor>>,
}

impl LearningQueue {
    /// Crear una nueva cola de aprendizaje
    pub fn new(http_client: SharedAgentHttpClient, config: LearningQueueConfig) -> Self {
        let batch_processor = Arc::new(BatchProcessor::new(http_client));

        Self {
            queue: Arc::new(RwLock::new(VecDeque::new())),
            batch_processor,
            config,
            is_processing: Arc::new(RwLock::new(false)),
            health_monitor: None,
        }
    }

    /// Adjuntar un TaskHealthMonitor para reportar heartbeat/timeout de
    /// cada batch procesado (wave-2 wiring).
    pub fn with_health_monitor(mut self, monitor: Arc<TaskHealthMonitor>) -> Self {
        self.health_monitor = Some(monitor);
        self
    }

    /// Crear cola con configuración por defecto
    pub fn default_queue(http_client: SharedAgentHttpClient) -> Self {
        Self::new(http_client, LearningQueueConfig::default())
    }

    /// Enqueue una request
    pub async fn enqueue(&self, request: LearningRequest) -> Result<(), LearningError> {
        let mut queue = self.queue.write().await;

        // Verificar tamaño máximo
        if queue.len() >= self.config.max_queue_size {
            warn!(
                "[LearningQueue] Queue is full ({}), dropping oldest request",
                self.config.max_queue_size
            );
            queue.pop_front();
        }

        queue.push_back(request);

        debug!(
            "[LearningQueue] Enqueued request, queue size: {}",
            queue.len()
        );

        Ok(())
    }

    /// Iniciar procesamiento automático en background
    pub async fn start_processing(&self) {
        info!("[LearningQueue] Starting batch processing");

        let queue_clone = self.queue.clone();
        let processor_clone = self.batch_processor.clone();
        let config_clone = self.config.clone();
        let is_processing_clone = self.is_processing.clone();
        let health_monitor_clone = self.health_monitor.clone();
        let batch_timeout_secs = config_clone.batch_interval.as_secs().saturating_add(120);

        tokio::spawn(async move {
            let mut interval = tokio::time::interval(config_clone.batch_interval);

            loop {
                tokio::select! {
                    _ = interval.tick() => {}
                    _ = crate::background::shutdown_notified() => break,
                }
                if crate::background::shutdown_requested() {
                    break;
                }

                // Verificar si ya se está procesando
                {
                    let processing = is_processing_clone.read().await;
                    if *processing {
                        debug!("[LearningQueue] Already processing, skipping this interval");
                        continue;
                    }
                }

                // Marcar como procesando
                {
                    let mut processing = is_processing_clone.write().await;
                    *processing = true;
                }

                // Recolectar batch
                let batch = Self::collect_batch(&queue_clone, config_clone.batch_size).await;

                if !batch.is_empty() {
                    info!(
                        "[LearningQueue] Processing batch of {} requests",
                        batch.len()
                    );

                    // TaskHealthMonitor: cada batch es una task observable
                    // (heartbeat + timeout + status terminal).
                    let batch_task_id = format!(
                        "lq-batch-{}",
                        std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .map(|d| d.as_millis())
                            .unwrap_or(0)
                    );
                    if let Some(monitor) = &health_monitor_clone {
                        monitor
                            .register_task(batch_task_id.clone(), batch_timeout_secs)
                            .await;
                        let _ = monitor.heartbeat(&batch_task_id).await;
                    }

                    match processor_clone.process_batch(batch).await {
                        Ok(responses) => {
                            info!(
                                "[LearningQueue] Batch processed successfully, {} responses",
                                responses.len()
                            );
                            if let Some(monitor) = &health_monitor_clone {
                                monitor.mark_completed(&batch_task_id).await;
                            }
                        }
                        Err(e) => {
                            warn!("[LearningQueue] Batch processing failed: {}", e);
                            if let Some(monitor) = &health_monitor_clone {
                                monitor.mark_failed(&batch_task_id, e.to_string()).await;
                            }
                        }
                    }
                }

                // Marcar como no procesando
                {
                    let mut processing = is_processing_clone.write().await;
                    *processing = false;
                }
            }
        });
    }

    /// Recolectar un batch de la cola
    async fn collect_batch(
        queue: &Arc<RwLock<VecDeque<LearningRequest>>>,
        batch_size: usize,
    ) -> Vec<LearningRequest> {
        let mut queue_guard = queue.write().await;
        let len = queue_guard.len();
        let batch: Vec<_> = queue_guard.drain(..batch_size.min(len)).collect();

        batch
    }

    /// Procesar un batch manualmente (forzado)
    pub async fn process_now(&self) -> Result<Vec<LearningResponse>, LearningError> {
        let batch = Self::collect_batch(&self.queue, self.config.batch_size).await;

        if batch.is_empty() {
            return Ok(Vec::new());
        }

        info!(
            "[LearningQueue] Processing manual batch of {} requests",
            batch.len()
        );

        self.batch_processor.process_batch(batch).await
    }

    /// Obtener tamaño actual de la cola
    pub async fn queue_size(&self) -> usize {
        self.queue.read().await.len()
    }

    /// Limpiar la cola
    pub async fn clear(&self) {
        let mut queue = self.queue.write().await;
        queue.clear();
        info!("[LearningQueue] Queue cleared");
    }
}

/// Procesador de batch
pub struct BatchProcessor {
    http_client: SharedAgentHttpClient,
}

impl BatchProcessor {
    /// Crear un nuevo procesador de batch
    pub fn new(http_client: SharedAgentHttpClient) -> Self {
        Self { http_client }
    }

    /// Procesar un batch de requests
    pub async fn process_batch(
        &self,
        batch: Vec<LearningRequest>,
    ) -> Result<Vec<LearningResponse>, LearningError> {
        if batch.is_empty() {
            return Ok(Vec::new());
        }

        info!(
            "[BatchProcessor] Processing batch of {} requests",
            batch.len()
        );

        // Fase 3: Procesar secuencialmente
        // Fase 5: Procesar en paralelo con rate limiting

        let mut responses = Vec::new();

        for request in batch {
            match self.http_client.learn(request).await {
                Ok(response) => {
                    responses.push(response);
                }
                Err(e) => {
                    warn!("[BatchProcessor] Failed to process request: {}", e);
                    // Continuar con el resto del batch
                }
            }
        }

        info!(
            "[BatchProcessor] Batch completed: {}/{} successful",
            responses.len(),
            responses.len()
        );

        Ok(responses)
    }
}

// ============================================================================
// GLOBAL SINGLETON (wave-2 wiring)
// ============================================================================

use once_cell::sync::OnceCell;

static GLOBAL_LEARNING_QUEUE: OnceCell<Arc<LearningQueue>> = OnceCell::new();

/// Inicializar la LearningQueue global y arrancar el loop de batch
/// processing. Llamar una sola vez desde `main.rs`.
pub async fn init_global_learning_queue(
    http_client: SharedAgentHttpClient,
    health_monitor: Option<Arc<TaskHealthMonitor>>,
) -> Arc<LearningQueue> {
    if let Some(queue) = GLOBAL_LEARNING_QUEUE.get() {
        return Arc::clone(queue);
    }
    let mut queue = LearningQueue::default_queue(http_client);
    if let Some(monitor) = health_monitor {
        queue = queue.with_health_monitor(monitor);
    }
    let queue = Arc::new(queue);
    queue.start_processing().await;
    let _ = GLOBAL_LEARNING_QUEUE.set(Arc::clone(&queue));
    queue
}

/// Obtener la LearningQueue global si fue inicializada (fail-open: los
/// productores como `/api/v1/learning/metrics` la usan si existe).
pub fn global_learning_queue() -> Option<Arc<LearningQueue>> {
    GLOBAL_LEARNING_QUEUE.get().map(Arc::clone)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent_interface::agent_http_client::AgentHttpClient;

    #[tokio::test]
    async fn test_queue_creation() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let queue = LearningQueue::default_queue(http_client);
        assert_eq!(queue.queue_size().await, 0);
    }

    #[tokio::test]
    async fn test_enqueue() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let queue = LearningQueue::default_queue(http_client);

        let request = crate::modules::neural_learning_types::LearningRequest::new(
            crate::modules::neural_learning_types::LearningDomain::TechnicalKnowledge,
            "Test".to_string(),
        );

        queue.enqueue(request).await.unwrap();
        assert_eq!(queue.queue_size().await, 1);
    }

    #[tokio::test]
    async fn test_batch_collection() {
        let http_client = Arc::new(AgentHttpClient::default_client());
        let queue = LearningQueue::default_queue(http_client);

        for i in 0..10 {
            let request = crate::modules::neural_learning_types::LearningRequest::new(
                crate::modules::neural_learning_types::LearningDomain::TechnicalKnowledge,
                format!("Test {}", i),
            );
            queue.enqueue(request).await.unwrap();
        }

        let batch = LearningQueue::collect_batch(&queue.queue, 5).await;
        assert_eq!(batch.len(), 5);
        assert_eq!(queue.queue_size().await, 5);
    }
}

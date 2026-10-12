//! PHASE 3: ASYNC I/O OPTIMIZATION
//!
//! Target: Eliminate blocking I/O, batch writes, use tokio buffers
//! Expected Gain: +2-3% throughput improvement
//!
//! Focus areas:
//! 1. persistence.rs - Replace blocking file I/O with tokio::fs
//! 2. http_client.rs - Add timeouts and connection pooling
//! 3. Implement batched writes (reduce flush calls)
//! 4. Add timeout guards to all I/O operations

use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Metrics for async I/O performance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AsyncIOMetrics {
    /// Number of I/O operations performed
    pub io_operations: u64,
    /// Total I/O time (milliseconds)
    pub total_io_ms: u64,
    /// Average I/O latency
    pub avg_io_latency_ms: f64,
    /// Max I/O latency
    pub max_io_latency_ms: u64,
    /// Number of batched operations
    pub batched_operations: u64,
    /// Bytes written through buffered writer
    pub bytes_written: u64,
    /// Number of flush operations (should be low due to batching)
    pub flush_operations: u64,
    /// Measured at
    pub measured_at: String,
}

impl Default for AsyncIOMetrics {
    fn default() -> Self {
        Self::new()
    }
}

impl AsyncIOMetrics {
    pub fn new() -> Self {
        Self {
            io_operations: 0,
            total_io_ms: 0,
            avg_io_latency_ms: 0.0,
            max_io_latency_ms: 0,
            batched_operations: 0,
            bytes_written: 0,
            flush_operations: 0,
            measured_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    pub fn summary(&self) -> String {
        format!(
            "IO Ops: {}, Avg Latency: {:.2}ms, Batched: {}, Flushes: {}",
            self.io_operations,
            self.avg_io_latency_ms,
            self.batched_operations,
            self.flush_operations
        )
    }

    pub fn throughput_mbps(&self) -> f64 {
        if self.total_io_ms == 0 {
            return 0.0;
        }
        (self.bytes_written as f64 / 1_000_000.0) / (self.total_io_ms as f64 / 1000.0)
    }
}

/// Async I/O operation tracker
pub struct IOOperationTracker {
    name: String,
    start_time: std::time::Instant,
}

impl IOOperationTracker {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.to_string(),
            start_time: std::time::Instant::now(),
        }
    }

    pub fn elapsed_ms(&self) -> u64 {
        self.start_time.elapsed().as_millis() as u64
    }

    pub fn name(&self) -> &str {
        &self.name
    }
}

/// Buffer writer for batched I/O operations
pub struct BatchedWriteBuffer {
    buffer: Vec<u8>,
    max_size: usize,
    operations_queued: u64,
}

impl BatchedWriteBuffer {
    /// Create new batched write buffer with max size
    pub fn new(max_size: usize) -> Self {
        Self {
            buffer: Vec::with_capacity(max_size),
            max_size,
            operations_queued: 0,
        }
    }

    /// Queue data for writing
    pub fn queue_write(&mut self, data: &[u8]) -> bool {
        if self.buffer.len() + data.len() > self.max_size {
            return false; // Buffer full, need to flush
        }
        self.buffer.extend_from_slice(data);
        self.operations_queued += 1;
        true
    }

    /// Get buffered data (ready to flush)
    pub fn get_buffer(&self) -> &[u8] {
        &self.buffer
    }

    /// Clear buffer after flush
    pub fn clear(&mut self) {
        self.buffer.clear();
        self.operations_queued = 0;
    }

    /// Check if buffer should be flushed
    pub fn should_flush(&self) -> bool {
        self.buffer.len() > self.max_size / 2 || self.operations_queued > 100
    }

    /// Get current buffer size
    pub fn size(&self) -> usize {
        self.buffer.len()
    }
}

/// PHASE 3 OPTIMIZATION RECOMMENDATIONS
///
/// Current blocking I/O patterns:
///
/// 1. **persistence.rs - File operations**
///    ```rust
///    // BEFORE (blocking)
///    let content = std::fs::read_to_string("file.json")?;
///    
///    // AFTER (async)
///    let content = tokio::fs::read_to_string("file.json").await?;
///    ```
///
/// 2. **http_client.rs - Timeouts**
///    ```rust
///    // BEFORE (no timeout)
///    let response = client.get(url).send().await?;
///    
///    // AFTER (with timeout)
///    let response = tokio::time::timeout(
///        Duration::from_secs(5),
///        client.get(url).send()
///    ).await??;
///    ```
///
/// 3. **Batched writes**
///    ```rust
///    let mut writer = BatchedWriteBuffer::new(65536);
///    for item in items {
///        if !writer.queue_write(item.as_bytes()) {
///            file.write_all(writer.get_buffer()).await?;
///            writer.clear();
///            writer.queue_write(item.as_bytes());
///        }
///    }
///    if writer.size() > 0 {
///        file.write_all(writer.get_buffer()).await?;
///    }
///    ```
///
/// 4. **Connection pooling**
///    ```rust
///    let client = reqwest::Client::builder()
///        .pool_max_idle_per_host(10)
///        .timeout(Duration::from_secs(5))
///        .build()?;
///    ```
///
/// IMPLEMENTATION CHECKLIST:
///
/// [ ] Convert all std::fs::* to tokio::fs::*
/// [ ] Add timeout guards (5s default)
/// [ ] Implement BatchedWriteBuffer in persistence layer
/// [ ] Create reqwest::Client with connection pooling
/// [ ] Measure I/O latency before/after
/// [ ] Document timeout policies
/// [ ] Add metrics collection to I/O hot paths
///
/// Timeout configuration for different I/O operations
pub struct IOTimeoutConfig {
    pub file_read: Duration,
    pub file_write: Duration,
    pub http_request: Duration,
    pub db_query: Duration,
}

impl Default for IOTimeoutConfig {
    fn default() -> Self {
        Self {
            file_read: Duration::from_secs(5),
            file_write: Duration::from_secs(5),
            http_request: Duration::from_secs(10),
            db_query: Duration::from_secs(30),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_async_io_metrics() {
        let metrics = AsyncIOMetrics::new();
        assert_eq!(metrics.io_operations, 0);
        assert_eq!(metrics.throughput_mbps(), 0.0);
    }

    #[test]
    fn test_batched_write_buffer() {
        let mut buffer = BatchedWriteBuffer::new(1024);

        let data = b"test data";
        assert!(buffer.queue_write(data));
        assert_eq!(buffer.size(), data.len());
        assert_eq!(buffer.operations_queued, 1);

        buffer.clear();
        assert_eq!(buffer.size(), 0);
        assert_eq!(buffer.operations_queued, 0);
    }

    #[test]
    fn test_buffer_flush_threshold() {
        let mut buffer = BatchedWriteBuffer::new(1024);

        // Fill buffer to 60%
        for _ in 0..100 {
            buffer.queue_write(b"x");
        }

        // Should not flush yet
        assert!(!buffer.should_flush());

        // Queue 50 more to exceed 100 operations
        for _ in 0..50 {
            buffer.queue_write(b"x");
        }

        // Should flush now (operations > 100)
        assert!(buffer.should_flush());
    }

    #[test]
    fn test_io_timeout_config() {
        let config = IOTimeoutConfig::default();
        assert_eq!(config.file_read.as_secs(), 5);
        assert_eq!(config.http_request.as_secs(), 10);
    }
}

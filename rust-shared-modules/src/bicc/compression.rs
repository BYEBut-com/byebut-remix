//! Compression engine backed by zstd.

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;
use tracing::{debug, trace};

/// Compression preset mapped to the supported zstd levels.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum CompressionLevel {
    Fast,
    Default,
    High,
    Ultra,
}

impl CompressionLevel {
    pub fn to_zstd_level(self) -> i32 {
        match self {
            Self::Fast => 3,
            Self::Default => 9,
            Self::High => 15,
            Self::Ultra => 19,
        }
    }

    pub fn from_level(level: i32) -> Self {
        match level {
            0..=3 => Self::Fast,
            4..=9 => Self::Default,
            10..=18 => Self::High,
            19..=21 => Self::Ultra,
            _ => Self::Default,
        }
    }
}

/// Cumulative successful compression and decompression measurements.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CompressionStats {
    pub total_input_bytes: u64,
    pub total_compressed_bytes: u64,
    pub total_decompressed_bytes: u64,
    pub compression_ratio: f64,
    pub compression_time_ms: u64,
    pub decompression_time_ms: u64,
}

impl Default for CompressionStats {
    fn default() -> Self {
        Self {
            total_input_bytes: 0,
            total_compressed_bytes: 0,
            total_decompressed_bytes: 0,
            compression_ratio: 1.0,
            compression_time_ms: 0,
            decompression_time_ms: 0,
        }
    }
}

#[derive(Default)]
struct CompressionCounters {
    input_bytes: AtomicU64,
    compressed_bytes: AtomicU64,
    decompressed_bytes: AtomicU64,
    compression_time_ms: AtomicU64,
    decompression_time_ms: AtomicU64,
}

/// Reusable, thread-safe zstd compression engine.
pub struct CompressionEngine {
    level: i32,
    stats: CompressionCounters,
}

impl CompressionEngine {
    /// Creates a compression engine using zstd's default level (9).
    pub fn new() -> Self {
        Self::with_level(9)
    }

    /// Creates an engine using a zstd level clamped to the supported 0-21 range.
    pub fn with_level(level: i32) -> Self {
        Self {
            level: level.clamp(0, 21),
            stats: CompressionCounters::default(),
        }
    }

    pub fn with_compression_level(level: CompressionLevel) -> Self {
        Self::with_level(level.to_zstd_level())
    }

    /// Compresses one independent zstd frame.
    pub fn compress(&self, data: &[u8]) -> Result<Vec<u8>> {
        let start = Instant::now();
        trace!(
            "Compressing {} bytes with zstd level {}",
            data.len(),
            self.level
        );

        let compressed = zstd::stream::encode_all(data, self.level)
            .context("Failed to compress data with zstd")?;

        self.record_compression(data.len(), compressed.len(), start.elapsed());
        debug!(
            "Compressed {} bytes to {} bytes (ratio: {:.2}x)",
            data.len(),
            compressed.len(),
            compression_ratio(data.len(), compressed.len())
        );
        Ok(compressed)
    }

    /// Decompresses one or more concatenated zstd frames.
    pub fn decompress(&self, compressed: &[u8]) -> Result<Vec<u8>> {
        let start = Instant::now();
        trace!("Decompressing {} bytes with zstd", compressed.len());

        let decompressed =
            zstd::stream::decode_all(compressed).context("Failed to decompress data with zstd")?;

        self.record_decompression(decompressed.len(), start.elapsed());
        debug!(
            "Decompressed {} bytes to {} bytes",
            compressed.len(),
            decompressed.len()
        );
        Ok(decompressed)
    }

    /// Compresses data using a caller-provided raw zstd dictionary.
    pub fn compress_with_dictionary(&self, data: &[u8], dictionary: &[u8]) -> Result<Vec<u8>> {
        let start = Instant::now();
        trace!(
            "Compressing {} bytes with a {} byte zstd dictionary",
            data.len(),
            dictionary.len()
        );

        let mut compressor = zstd::bulk::Compressor::with_dictionary(self.level, dictionary)
            .context("Failed to initialize zstd dictionary compressor")?;
        let compressed = compressor
            .compress(data)
            .context("Failed to compress data with zstd dictionary")?;

        self.record_compression(data.len(), compressed.len(), start.elapsed());
        Ok(compressed)
    }

    /// Decompresses data using the same raw zstd dictionary used to compress it.
    pub fn decompress_with_dictionary(
        &self,
        compressed: &[u8],
        dictionary: &[u8],
    ) -> Result<Vec<u8>> {
        let start = Instant::now();
        trace!(
            "Decompressing {} bytes with a {} byte zstd dictionary",
            compressed.len(),
            dictionary.len()
        );

        let mut decoder = zstd::stream::Decoder::with_dictionary(compressed, dictionary)
            .context("Failed to initialize zstd dictionary decompressor")?;
        let mut decompressed = Vec::new();
        decoder
            .read_to_end(&mut decompressed)
            .context("Failed to decompress data with zstd dictionary")?;

        self.record_decompression(decompressed.len(), start.elapsed());
        Ok(decompressed)
    }

    pub fn level(&self) -> i32 {
        self.level
    }

    pub fn stats(&self) -> CompressionStats {
        let total_input_bytes = self.stats.input_bytes.load(Ordering::Relaxed);
        let total_compressed_bytes = self.stats.compressed_bytes.load(Ordering::Relaxed);

        CompressionStats {
            total_input_bytes,
            total_compressed_bytes,
            total_decompressed_bytes: self.stats.decompressed_bytes.load(Ordering::Relaxed),
            compression_ratio: if total_compressed_bytes == 0 {
                1.0
            } else {
                total_input_bytes as f64 / total_compressed_bytes as f64
            },
            compression_time_ms: self.stats.compression_time_ms.load(Ordering::Relaxed),
            decompression_time_ms: self.stats.decompression_time_ms.load(Ordering::Relaxed),
        }
    }

    pub fn reset_stats(&self) {
        self.stats.input_bytes.store(0, Ordering::Relaxed);
        self.stats.compressed_bytes.store(0, Ordering::Relaxed);
        self.stats.decompressed_bytes.store(0, Ordering::Relaxed);
        self.stats.compression_time_ms.store(0, Ordering::Relaxed);
        self.stats.decompression_time_ms.store(0, Ordering::Relaxed);
    }

    fn record_compression(
        &self,
        input_bytes: usize,
        compressed_bytes: usize,
        elapsed: std::time::Duration,
    ) {
        self.stats
            .input_bytes
            .fetch_add(input_bytes as u64, Ordering::Relaxed);
        self.stats
            .compressed_bytes
            .fetch_add(compressed_bytes as u64, Ordering::Relaxed);
        self.stats.compression_time_ms.fetch_add(
            elapsed.as_millis().min(u64::MAX as u128) as u64,
            Ordering::Relaxed,
        );
    }

    fn record_decompression(&self, output_bytes: usize, elapsed: std::time::Duration) {
        self.stats
            .decompressed_bytes
            .fetch_add(output_bytes as u64, Ordering::Relaxed);
        self.stats.decompression_time_ms.fetch_add(
            elapsed.as_millis().min(u64::MAX as u128) as u64,
            Ordering::Relaxed,
        );
    }
}

fn compression_ratio(input_bytes: usize, compressed_bytes: usize) -> f64 {
    if compressed_bytes == 0 {
        1.0
    } else {
        input_bytes as f64 / compressed_bytes as f64
    }
}

impl Default for CompressionEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compresses_and_decompresses_data() {
        let engine = CompressionEngine::new();
        let data = b"Hello, World! This is a test string for compression.";

        let compressed = engine
            .compress(data)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(
            engine.decompress(&compressed).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            data
        );
    }

    #[test]
    fn supports_empty_input() {
        let engine = CompressionEngine::default();
        let compressed = engine
            .compress(&[])
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(
            engine.decompress(&compressed).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            b""
        );
        let stats = engine.stats();
        assert_eq!(stats.total_input_bytes, 0);
        assert_eq!(stats.total_compressed_bytes, compressed.len() as u64);
        assert_eq!(stats.compression_ratio, 0.0);
    }

    #[test]
    fn clamps_levels_to_the_documented_range() {
        assert_eq!(CompressionEngine::with_level(-1).level(), 0);
        assert_eq!(CompressionEngine::with_level(22).level(), 21);
        assert_eq!(CompressionLevel::Ultra.to_zstd_level(), 19);
        assert!(matches!(
            CompressionLevel::from_level(19),
            CompressionLevel::Ultra
        ));
    }

    #[test]
    fn records_successful_compression_and_decompression() {
        let engine = CompressionEngine::new();
        let data = vec![0_u8; 10_000];
        let compressed = engine
            .compress(&data)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let decompressed = engine
            .decompress(&compressed)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(decompressed, data);

        let stats = engine.stats();
        assert_eq!(stats.total_input_bytes, data.len() as u64);
        assert_eq!(stats.total_compressed_bytes, compressed.len() as u64);
        assert_eq!(stats.total_decompressed_bytes, data.len() as u64);
        assert!(stats.compression_ratio > 1.0);

        engine.reset_stats();
        assert_eq!(engine.stats(), CompressionStats::default());
    }

    #[test]
    fn reports_invalid_compressed_data() {
        let engine = CompressionEngine::new();
        assert!(engine.decompress(b"not a zstd frame").is_err());
        assert_eq!(engine.stats(), CompressionStats::default());
    }

    #[test]
    fn round_trips_with_a_dictionary() {
        let engine = CompressionEngine::new();
        let dictionary = b"common source code patterns and identifiers";
        let data = b"common source code patterns and identifiers; common source code patterns";

        let compressed = engine
            .compress_with_dictionary(data, dictionary)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(
            engine
                .decompress_with_dictionary(&compressed, dictionary)
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                ),
            data
        );
    }
}

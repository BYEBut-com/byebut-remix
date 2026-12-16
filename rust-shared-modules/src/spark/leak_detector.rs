//! SPARK Real-Time Memory Leak & Allocation Velocity Detector
//!
//! Monitoreo en tiempo real del uso de memoria, detección de fugas (memory leaks)
//! y cálculo de tasa de crecimiento del heap.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemorySample {
    pub timestamp: DateTime<Utc>,
    pub resident_bytes: u64,
    pub virtual_bytes: u64,
    pub allocation_rate_bytes_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LeakAssessment {
    pub is_leaking: bool,
    pub leak_confidence: f64,
    pub growth_rate_mb_per_min: f64,
    pub projected_oom_seconds: Option<f64>,
    pub sample_count: usize,
    pub recommendation: String,
}

pub struct LeakDetector {
    samples: VecDeque<MemorySample>,
    max_history: usize,
    consecutive_growth_threshold: usize,
}

impl LeakDetector {
    pub fn new(max_history: usize) -> Self {
        Self {
            samples: VecDeque::with_capacity(max_history),
            max_history: max_history.max(5),
            consecutive_growth_threshold: 4,
        }
    }

    /// Record a new memory observation
    pub fn record_sample(&mut self, resident_bytes: u64, virtual_bytes: u64) -> MemorySample {
        self.record_sample_at(resident_bytes, virtual_bytes, Utc::now())
    }

    /// Record a memory observation with explicit timestamp
    pub fn record_sample_at(
        &mut self,
        resident_bytes: u64,
        virtual_bytes: u64,
        timestamp: DateTime<Utc>,
    ) -> MemorySample {
        let alloc_rate = if let Some(last) = self.samples.back() {
            let elapsed_sec = (timestamp - last.timestamp).num_milliseconds() as f64 / 1000.0;
            if elapsed_sec > 0.0 {
                (resident_bytes as f64 - last.resident_bytes as f64) / elapsed_sec
            } else {
                0.0
            }
        } else {
            0.0
        };

        let sample = MemorySample {
            timestamp,
            resident_bytes,
            virtual_bytes,
            allocation_rate_bytes_sec: alloc_rate,
        };

        if self.samples.len() >= self.max_history {
            self.samples.pop_front();
        }
        self.samples.push_back(sample.clone());

        sample
    }

    /// Assess whether memory growth exhibits a sustained leak pattern
    pub fn assess_leak(&self, system_total_memory_bytes: u64) -> LeakAssessment {
        if self.samples.len() < 3 {
            return LeakAssessment {
                is_leaking: false,
                leak_confidence: 0.0,
                growth_rate_mb_per_min: 0.0,
                projected_oom_seconds: None,
                sample_count: self.samples.len(),
                recommendation: "Collecting telemetry baseline".to_string(),
            };
        }

        let first = self.samples.front().expect("self.samples.front() must succeed");
        let last = self.samples.back().expect("self.samples.back() must succeed");
        let measured_sec = (last.timestamp - first.timestamp).num_milliseconds() as f64 / 1000.0;
        let total_time_sec = if measured_sec > 0.0 {
            measured_sec
        } else {
            // Fallback for simulated samples executed in same millisecond
            (self.samples.len() as f64) * 1.0
        };

        let delta_bytes = last.resident_bytes as f64 - first.resident_bytes as f64;
        let bytes_per_sec = delta_bytes / total_time_sec;
        let mb_per_min = (bytes_per_sec * 60.0) / (1024.0 * 1024.0);

        // Count consecutive increases
        let mut consecutive_growth = 0;
        let mut prev = self.samples.front().expect("self.samples.front() must succeed").resident_bytes;
        for s in self.samples.iter().skip(1) {
            if s.resident_bytes > prev {
                consecutive_growth += 1;
            } else {
                consecutive_growth = 0;
            }
            prev = s.resident_bytes;
        }

        let is_leaking =
            consecutive_growth >= self.consecutive_growth_threshold && mb_per_min > 0.5;
        let leak_confidence = if is_leaking {
            (0.5 + (consecutive_growth as f64 * 0.1) + (mb_per_min * 0.05)).clamp(0.5, 0.98)
        } else {
            0.1
        };

        let projected_oom_seconds =
            if bytes_per_sec > 0.0 && system_total_memory_bytes > last.resident_bytes {
                let remaining_bytes = system_total_memory_bytes - last.resident_bytes;
                Some(remaining_bytes as f64 / bytes_per_sec)
            } else {
                None
            };

        let recommendation = if is_leaking
            && projected_oom_seconds.map(|s| s < 600.0).unwrap_or(false)
        {
            "CRITICAL: Fast memory runaway detected. Trigger circuit breaker or initiate graceful restart immediately.".to_string()
        } else if is_leaking {
            format!("WARNING: Sustained memory growth (+{:.2} MB/min). Inspect unclosed handles and cache eviction.", mb_per_min)
        } else {
            "Memory consumption profile remains stable within acceptable boundaries.".to_string()
        };

        LeakAssessment {
            is_leaking,
            leak_confidence,
            growth_rate_mb_per_min: mb_per_min,
            projected_oom_seconds,
            sample_count: self.samples.len(),
            recommendation,
        }
    }
}

impl Default for LeakDetector {
    fn default() -> Self {
        Self::new(60)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_sustained_memory_leak() {
        let mut detector = LeakDetector::new(20);
        let base = 100 * 1024 * 1024; // 100MB
        for i in 0..10 {
            // monotonic growth by 5MB each sample
            detector.record_sample(base + i * 5 * 1024 * 1024, base * 2);
        }

        let assessment = detector.assess_leak(500 * 1024 * 1024);
        assert!(assessment.is_leaking);
        assert!(assessment.leak_confidence >= 0.7);
    }
}

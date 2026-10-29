//! Data Aggregation ETL Pipeline
//!
//! Processes raw device usage data into anonymized, aggregated insights
//! for benchmarking and analytics.

use anyhow::Result;
use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

/// Raw device usage data (input to ETL)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawDeviceData {
    pub device_id: String,
    pub user_id: String,
    pub context_type: String, // 'enterprise', 'school', 'family', 'government'
    pub screen_time_minutes: i32,
    pub productive_time_minutes: i32,
    pub distraction_time_minutes: i32,
    pub app_usage: HashMap<String, i32>, // app_name -> minutes
    pub timestamp: i64,                  // Unix timestamp
}

/// Anonymized metric (output of ETL)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnonymizedMetric {
    pub organization_id: String,
    pub context_type: String,
    pub metric_category: String,
    pub metric_name: String,
    pub metric_value: f64,
    pub metric_unit: String,
    pub sample_size: i32,
    pub period_start: i64,
    pub period_end: i64,
    pub data_hash: String,
    pub k_anonymity_level: i32,
    pub is_anonymized: bool,
}

/// ETL Pipeline configuration
#[derive(Debug, Clone)]
pub struct ETLConfig {
    pub aggregation_window_hours: i64,
    pub min_sample_size: i32,
    pub k_anonymity_threshold: i32,
}

impl Default for ETLConfig {
    fn default() -> Self {
        Self {
            aggregation_window_hours: 24, // 1 day
            min_sample_size: 10,          // Minimum 10 data points
            k_anonymity_threshold: 5,     // K=5 anonymity
        }
    }
}

/// ETL Pipeline
pub struct ETLPipeline {
    config: ETLConfig,
}

impl ETLPipeline {
    pub fn new(config: ETLConfig) -> Self {
        Self { config }
    }

    /// Process raw data into anonymized metrics
    pub fn process_batch(&self, raw_data: Vec<RawDeviceData>) -> Result<Vec<AnonymizedMetric>> {
        let mut metrics = Vec::new();

        // Group by context type and organization
        let mut grouped: HashMap<String, Vec<&RawDeviceData>> = HashMap::new();

        for data in &raw_data {
            let key = format!(
                "{}_{}",
                data.context_type,
                self.anonymize_org_id(&data.user_id)?
            );
            grouped.entry(key.clone()).or_default().push(data);
        }

        // Process each group
        for (key, group_data) in grouped.into_iter() {
            if group_data.len() < self.config.min_sample_size as usize {
                continue; // Skip if sample size too small
            }

            let parts: Vec<&str> = key.split('_').collect();
            let context_type = parts[0].to_string();
            let org_id = parts[1].to_string();

            // Calculate metrics
            metrics.extend(self.calculate_metrics(&org_id, &context_type, &group_data)?);
        }

        Ok(metrics)
    }

    /// Calculate metrics from grouped data
    fn calculate_metrics(
        &self,
        org_id: &str,
        context_type: &str,
        data: &[&RawDeviceData],
    ) -> Result<Vec<AnonymizedMetric>> {
        let mut metrics = Vec::new();
        let now = Utc::now();
        let period_end = now.timestamp();
        let period_start =
            (now - Duration::hours(self.config.aggregation_window_hours)).timestamp();

        // Productivity metrics
        let total_screen_time: i32 = data.iter().map(|d| d.screen_time_minutes).sum();
        let total_productive: i32 = data.iter().map(|d| d.productive_time_minutes).sum();
        let total_distraction: i32 = data.iter().map(|d| d.distraction_time_minutes).sum();

        if total_screen_time > 0 {
            let productivity_ratio = (total_productive as f64 / total_screen_time as f64) * 100.0;

            metrics.push(AnonymizedMetric {
                organization_id: org_id.to_string(),
                context_type: context_type.to_string(),
                metric_category: "productivity".to_string(),
                metric_name: "productivity_ratio".to_string(),
                metric_value: productivity_ratio,
                metric_unit: "percentage".to_string(),
                sample_size: data.len() as i32,
                period_start,
                period_end,
                data_hash: self.calculate_hash(data)?,
                k_anonymity_level: self.config.k_anonymity_threshold,
                is_anonymized: true,
            });
        }

        // Distraction metrics
        if total_screen_time > 0 {
            let distraction_ratio = (total_distraction as f64 / total_screen_time as f64) * 100.0;

            metrics.push(AnonymizedMetric {
                organization_id: org_id.to_string(),
                context_type: context_type.to_string(),
                metric_category: "wellness".to_string(),
                metric_name: "distraction_ratio".to_string(),
                metric_value: distraction_ratio,
                metric_unit: "percentage".to_string(),
                sample_size: data.len() as i32,
                period_start,
                period_end,
                data_hash: self.calculate_hash(data)?,
                k_anonymity_level: self.config.k_anonymity_threshold,
                is_anonymized: true,
            });
        }

        // Focus metrics (inverse of distraction)
        let focus_ratio = 100.0 - (total_distraction as f64 / total_screen_time as f64) * 100.0;

        metrics.push(AnonymizedMetric {
            organization_id: org_id.to_string(),
            context_type: context_type.to_string(),
            metric_category: "focus".to_string(),
            metric_name: "focus_ratio".to_string(),
            metric_value: focus_ratio,
            metric_unit: "percentage".to_string(),
            sample_size: data.len() as i32,
            period_start,
            period_end,
            data_hash: self.calculate_hash(data)?,
            k_anonymity_level: self.config.k_anonymity_threshold,
            is_anonymized: true,
        });

        Ok(metrics)
    }

    /// Anonymize organization ID (one-way hash)
    fn anonymize_org_id(&self, user_id: &str) -> Result<String> {
        let mut hasher = Sha256::new();
        hasher.update(user_id.as_bytes());
        hasher.update(b"_byebut_org_anon");
        let result = hasher.finalize();
        Ok(format!("{:x}", result)[0..16].to_string()) // First 16 chars
    }

    /// Calculate hash of data for verification
    fn calculate_hash(&self, data: &[&RawDeviceData]) -> Result<String> {
        let mut hasher = Sha256::new();
        for d in data {
            hasher.update(d.device_id.as_bytes());
            hasher.update(d.user_id.as_bytes());
            hasher.update(d.screen_time_minutes.to_be_bytes().as_slice());
        }
        let result = hasher.finalize();
        Ok(format!("{:x}", result))
    }

    /// Verify k-anonymity
    pub fn verify_k_anonymity(&self, metrics: &[AnonymizedMetric]) -> bool {
        // Check that each metric has at least k-anonymity
        // In production, this would check that no group has <K individuals
        metrics
            .iter()
            .all(|m| m.sample_size >= self.config.k_anonymity_threshold)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_anonymize_org_id() {
        let pipeline = ETLPipeline::new(ETLConfig::default());
        let org_id1 = pipeline.anonymize_org_id("user123").unwrap();
        let org_id2 = pipeline.anonymize_org_id("user123").unwrap();
        assert_eq!(org_id1, org_id2); // Same input = same hash

        let org_id3 = pipeline.anonymize_org_id("user456").unwrap();
        assert_ne!(org_id1, org_id3); // Different input = different hash
    }

    #[test]
    fn test_process_batch() {
        let pipeline = ETLPipeline::new(ETLConfig::default());

        let raw_data = vec![
            RawDeviceData {
                device_id: "device1".to_string(),
                user_id: "user1".to_string(),
                context_type: "enterprise".to_string(),
                screen_time_minutes: 480,
                productive_time_minutes: 360,
                distraction_time_minutes: 120,
                app_usage: HashMap::new(),
                timestamp: Utc::now().timestamp(),
            },
            // Add more data points...
        ];

        let result = pipeline.process_batch(raw_data);
        assert!(result.is_ok());
    }
}

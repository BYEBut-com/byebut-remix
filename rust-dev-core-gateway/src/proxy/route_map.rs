// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Route Coverage Map & Aggregator

use super::RouteObservation;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RouteMetricSummary {
    pub total_calls: u64,
    pub avg_latency_ms: f64,
    pub p95_latency_ms: u64,
    pub error_count: u64,
    pub last_status: u16,
    pub is_orphan: bool,
}

#[derive(Debug, Default)]
pub struct RouteMap {
    observations: RwLock<HashMap<String, Vec<RouteObservation>>>,
}

impl RouteMap {
    pub fn new() -> Self {
        Self {
            observations: RwLock::new(HashMap::new()),
        }
    }

    pub fn record(&self, obs: RouteObservation) {
        let key = format!("{} {}", obs.method, obs.path);
        let mut map = self
            .observations
            .write()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let list = map.entry(key).or_default();
        if list.len() >= 100 {
            list.remove(0); // keep rolling window of last 100
        }
        list.push(obs);
    }

    pub fn get_summary(&self) -> HashMap<String, RouteMetricSummary> {
        let map = self
            .observations
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let mut summaries = HashMap::new();

        for (route, records) in map.iter() {
            if records.is_empty() {
                continue;
            }
            let total_calls = records.len() as u64;
            let total_latency: u64 = records.iter().map(|r| r.latency_ms).sum();
            let avg_latency = total_latency as f64 / total_calls as f64;

            let mut sorted_latencies: Vec<u64> = records.iter().map(|r| r.latency_ms).collect();
            sorted_latencies.sort_unstable();
            let p95_idx =
                ((sorted_latencies.len() as f64 * 0.95).ceil() as usize).saturating_sub(1);
            let p95 = sorted_latencies.get(p95_idx).copied().unwrap_or(0);

            let errors = records.iter().filter(|r| r.status_code >= 400).count() as u64;
            let last = records.last().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );

            summaries.insert(
                route.clone(),
                RouteMetricSummary {
                    total_calls,
                    avg_latency_ms: avg_latency,
                    p95_latency_ms: p95,
                    error_count: errors,
                    last_status: last.status_code,
                    is_orphan: last.status_code == 404 || last.status_code == 501,
                },
            );
        }

        summaries
    }

    pub fn get_orphan_routes(&self) -> Vec<String> {
        self.get_summary()
            .into_iter()
            .filter(|(_, summary)| summary.is_orphan)
            .map(|(route, _)| route)
            .collect()
    }
}

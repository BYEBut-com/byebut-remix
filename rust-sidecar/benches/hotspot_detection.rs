// Profiling Benchmark: Detect CPU/Memory hotspots in Rust Sidecar
//
// Run with: cargo bench --bench hotspot_detection --release
// Or with flamegraph: cargo flamegraph --bench hotspot_detection --release
//
// This benchmark simulates realistic workloads for the 5 Tier-1 modules

use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};
use std::time::Duration;

// Mock structures (since we can't easily import internal types)
// In real scenario, use actual byebut_sidecar types

#[derive(Clone, Debug)]
struct MockOpportunity {
    id: String,
    description: String,
    complexity: u32,
    impact: f64,
}

#[derive(Clone, Debug)]
struct MockScreenTimeEvent {
    device_id: String,
    duration_minutes: u32,
    timestamp: u64,
}

// Simulated PredictionEngine workload
fn predict_opportunities_workload(count: usize) {
    // Simulate HashMap operations + lock contention
    use std::collections::HashMap;
    use std::sync::{Arc, RwLock};

    let predictions = Arc::new(RwLock::new(HashMap::new()));

    for i in 0..count {
        // Simulate prediction generation
        let prediction_score = calculate_prediction_score(i as f64);

        // Lock and insert (potential hotspot)
        {
            let mut preds = predictions.write().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            );
            preds.insert(format!("pred_{}", i), prediction_score);
        }
    }

    // Simulate read phase
    for _ in 0..10 {
        let _preds = predictions
            .read()
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let _count = _preds.len();
    }
}

// Simulated Co2Tracker workload
fn carbon_tracking_workload(count: usize) {
    // Simulate batch processing + allocations
    let mut events: Vec<MockScreenTimeEvent> = Vec::with_capacity(count);

    for i in 0..count {
        events.push(MockScreenTimeEvent {
            device_id: format!("device_{}", i % 10),
            duration_minutes: (i % 480) as u32,
            timestamp: 1696000000 + i as u64,
        });
    }

    // Simulate carbon calculation (nested iteration)
    let mut total_co2 = 0.0;
    for event in &events {
        for factor in 1..=100 {
            total_co2 += calculate_carbon_impact(event.duration_minutes as f64, factor as f64);
        }
    }

    let _ = black_box(total_co2); // Prevent optimization
}

// Simulated MarketResearchEngine workload
fn market_analysis_workload(count: usize) {
    // Simulate large vector operations + string allocations
    let mut opportunities: Vec<MockOpportunity> = Vec::with_capacity(count);

    for i in 0..count {
        opportunities.push(MockOpportunity {
            id: format!("opp_{}", i),
            description: format!(
                "Market opportunity #{} with detailed analysis and potential impact",
                i
            ),
            complexity: (i % 5) as u32 + 1,
            impact: (i as f64) * 0.001,
        });
    }

    // Simulate filtering + mapping (common pattern)
    let filtered: Vec<_> = opportunities
        .iter()
        .filter(|opp| opp.complexity >= 2)
        .map(|opp| {
            format!(
                "{}: {} (impact: {}%)",
                opp.id,
                opp.description,
                (opp.impact * 100.0) as u32
            )
        })
        .collect();

    let _ = black_box(filtered);
}

// Simulated Async task spawning (SubagentOrchestrator)
fn async_task_workload(count: usize) {
    // Note: This is sync simulation; real workload is async
    // But helps identify spawn overhead

    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    let counter = Arc::new(AtomicUsize::new(0));

    // Simulate task spawning overhead
    for _ in 0..count {
        let c = counter.clone();

        // Simulate closure capture + work
        let _ = {
            let value = c.load(Ordering::Relaxed);
            value + 1
        };

        c.fetch_add(1, Ordering::Relaxed);
    }
}

// Simulated LLM streaming workload
fn llm_streaming_workload(iterations: usize) {
    // Simulate streaming chunks + vector operations
    let text = "This is a sample LLM response that will be streamed in chunks to the client. \
               It contains multiple sentences and various operations typical of language model output.";

    for _ in 0..iterations {
        let chars: Vec<char> = text.chars().collect();

        // Simulate chunking (10 chars per chunk)
        for chunk in chars.chunks(10) {
            let _content: String = chunk.iter().collect();
        }
    }
}

// Helper functions

fn calculate_prediction_score(index: f64) -> f64 {
    // Simulate complex calculation
    ((index * index) + (index * 3.14159)) % 100.0
}

fn calculate_carbon_impact(minutes: f64, factor: f64) -> f64 {
    // Simulate carbon calculation
    (minutes / 60.0) * 0.5 * factor
}

// Criterion benchmarks

fn criterion_benchmarks(c: &mut Criterion) {
    let mut group = c.benchmark_group("hotspot_detection");

    // Configure for longer runs to get stable measurements
    group.measurement_time(Duration::from_secs(10));
    group.sample_size(100);

    // PredictionEngine: Lock contention test
    group.bench_function("prediction_engine_1000_ops", |b| {
        b.iter(|| predict_opportunities_workload(black_box(1000)))
    });

    group.bench_function("prediction_engine_10000_ops", |b| {
        b.iter(|| predict_opportunities_workload(black_box(10000)))
    });

    // Co2Tracker: Allocation & iteration test
    group.bench_function("carbon_tracking_1000_events", |b| {
        b.iter(|| carbon_tracking_workload(black_box(1000)))
    });

    group.bench_function("carbon_tracking_5000_events", |b| {
        b.iter(|| carbon_tracking_workload(black_box(5000)))
    });

    // MarketResearchEngine: String allocation & filtering test
    group.bench_function("market_analysis_500_opportunities", |b| {
        b.iter(|| market_analysis_workload(black_box(500)))
    });

    group.bench_function("market_analysis_2000_opportunities", |b| {
        b.iter(|| market_analysis_workload(black_box(2000)))
    });

    // Async task overhead
    group.bench_function("async_task_spawn_1000", |b| {
        b.iter(|| async_task_workload(black_box(1000)))
    });

    group.bench_function("async_task_spawn_10000", |b| {
        b.iter(|| async_task_workload(black_box(10000)))
    });

    // LLM streaming
    group.bench_function("llm_streaming_1000_iterations", |b| {
        b.iter(|| llm_streaming_workload(black_box(1000)))
    });

    group.finish();
}

criterion_group!(benches, criterion_benchmarks);
criterion_main!(benches);

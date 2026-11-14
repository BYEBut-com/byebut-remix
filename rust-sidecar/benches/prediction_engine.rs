//! Performance benchmarks and validation for Prediction Engine module
//!
//! Validates prediction engine guarantees:
//! - Batch prediction generation
//! - Lock contention optimization
//! - Impact score calculation
//! - Priority score calculation

use byebut_sidecar::modules::imperial_intelligence_engine::{
    Complexity, ImpactEstimate, OptimizationCategory, OptimizationOpportunity,
};
use byebut_sidecar::modules::unified_prediction_engine::PredictionEngine;
use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};

fn bench_batch_prediction_generation(c: &mut Criterion) {
    let engine = PredictionEngine::new();

    for count in [10, 50, 100, 500].iter() {
        c.bench_with_input(
            BenchmarkId::new("batch_generation", count),
            count,
            |b, &count| {
                let opportunities = create_test_opportunities(count);
                b.iter(|| {
                    black_box(
                        engine
                            .generate_predictions_from_opportunities(black_box(
                                opportunities.clone(),
                            ))
                            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"),
                    );
                });
            },
        );
    }
}

fn bench_single_prediction_conversion(c: &mut Criterion) {
    let engine = PredictionEngine::new();
    let opportunity = create_test_opportunity("test_file.rs", OptimizationCategory::Performance);

    c.bench_function("single_prediction", |b| {
        b.iter(|| {
            black_box(
                engine
                    .opportunity_to_prediction(black_box(opportunity.clone()))
                    .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"),
            );
        });
    });
}

fn bench_priority_score_calculation(c: &mut Criterion) {
    let engine = PredictionEngine::new();

    let opportunities = vec![
        create_test_opportunity("middleware/auth.rs", OptimizationCategory::Security),
        create_test_opportunity("routes/api.rs", OptimizationCategory::Performance),
        create_test_opportunity("components/ui.tsx", OptimizationCategory::UserExperience),
    ];

    c.bench_with_input(
        BenchmarkId::new("priority_score", opportunities.len()),
        &opportunities,
        |b, opportunities| {
            b.iter(|| {
                for opp in opportunities {
                    let prediction = engine
                        .opportunity_to_prediction(black_box(opp.clone()))
                        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
                    black_box(prediction.priority_score);
                }
            });
        },
    );
}

fn bench_lock_contention(c: &mut Criterion) {
    let engine = PredictionEngine::new();

    for size in [10, 50, 100].iter() {
        c.bench_with_input(
            BenchmarkId::new("lock_contention", size),
            size,
            |b, &size| {
                let opportunities = create_test_opportunities(size);
                b.iter(|| {
                    // This tests the optimized batch write (single lock instead of N locks)
                    black_box(
                        engine
                            .generate_predictions_from_opportunities(black_box(
                                opportunities.clone(),
                            ))
                            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"),
                    );
                });
            },
        );
    }
}

fn create_test_opportunities(count: usize) -> Vec<OptimizationOpportunity> {
    let categories = vec![
        OptimizationCategory::Performance,
        OptimizationCategory::Security,
        OptimizationCategory::Cost,
        OptimizationCategory::Scalability,
    ];

    (0..count)
        .map(|i| {
            let category = categories[i % categories.len()].clone();
            create_test_opportunity(&format!("test_file_{}.rs", i), category)
        })
        .collect()
}

fn create_test_opportunity(
    file_path: &str,
    category: OptimizationCategory,
) -> OptimizationOpportunity {
    OptimizationOpportunity {
        id: uuid::Uuid::new_v4(),
        category,
        file_path: file_path.to_string(),
        description: format!("Test optimization in {}", file_path),
        impact_estimate: ImpactEstimate {
            performance_improvement_pct: Some(50.0),
            security_improvement_pct: Some(10.0),
            cost_savings_usd_per_month: Some(100.0),
            time_savings_per_developer_per_week_hours: Some(5.0),
            user_satisfaction_improvement_pct: Some(20.0),
        },
        implementation_complexity: Complexity::Moderate,
        estimated_time_minutes: 30,
        processed: false,
        execution_count: 0,
        frontend_specific: None,
    }
}

criterion_group!(
    benches,
    bench_batch_prediction_generation,
    bench_single_prediction_conversion,
    bench_priority_score_calculation,
    bench_lock_contention
);
criterion_main!(benches);

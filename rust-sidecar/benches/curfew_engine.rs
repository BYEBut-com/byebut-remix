//! Performance benchmarks for wellness_engine module
//!
//! These benchmarks measure critical performance characteristics

use byebut_sidecar::modules::wellness_engine::{CurfewRule, WellnessEngine};
use chrono::Utc;
use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};

fn bench_curfew_validation(c: &mut Criterion) {
    let engine = WellnessEngine::new();
    let rule = create_test_rule();
    engine
        .add_curfew_rule(rule.clone())
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    c.bench_function("curfew_validation", |b| {
        b.iter(|| {
            let _ = engine.check_curfew_violation(
                black_box("test-user-1"),
                black_box("device-1"),
                black_box(Utc::now()),
            );
        })
    });
}

fn bench_curfew_validation_multiple_configs(c: &mut Criterion) {
    let engine = WellnessEngine::new();
    let rules: Vec<CurfewRule> = (0..100)
        .map(|i| CurfewRule {
            id: format!("test-{}", i),
            user_id: format!("user-{}", i),
            device_id: format!("device-{}", i),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            days_of_week: vec![1, 2, 3, 4, 5],
            timezone: "UTC".to_string(),
            exceptions: vec![],
            anti_tampering_enabled: true,
            nudge_system_enabled: true,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        })
        .collect();

    for rule in &rules {
        engine
            .add_curfew_rule(rule.clone())
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    c.bench_function("curfew_validation_100_configs", |b| {
        b.iter(|| {
            for rule in &rules {
                let _ = black_box(engine.check_curfew_violation(
                    black_box(&rule.user_id),
                    black_box(&rule.device_id),
                    black_box(Utc::now()),
                ));
            }
        })
    });
}

fn bench_curfew_serialization(c: &mut Criterion) {
    let rule = create_test_rule();

    c.bench_function("curfew_serialization", |b| {
        b.iter(|| black_box(serde_json::to_string(black_box(&rule))))
    });
}

fn bench_curfew_deserialization(c: &mut Criterion) {
    let rule = create_test_rule();
    let json = serde_json::to_string(&rule)
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    c.bench_function("curfew_deserialization", |b| {
        b.iter(|| black_box(serde_json::from_str::<CurfewRule>(black_box(&json))))
    });
}

fn bench_curfew_validation_scaling(c: &mut Criterion) {
    let engine = WellnessEngine::new();
    let rule = create_test_rule();
    engine
        .add_curfew_rule(rule.clone())
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    let mut group = c.benchmark_group("curfew_scaling");

    for size in [1, 10, 100, 1000].iter() {
        group.bench_with_input(BenchmarkId::from_parameter(size), size, |b, &size| {
            b.iter(|| {
                for _ in 0..size {
                    let _ = black_box(engine.check_curfew_violation(
                        black_box("test-user-1"),
                        black_box("device-1"),
                        black_box(Utc::now()),
                    ));
                }
            })
        });
    }

    group.finish();
}

criterion_group!(
    benches,
    bench_curfew_validation,
    bench_curfew_validation_multiple_configs,
    bench_curfew_serialization,
    bench_curfew_deserialization,
    bench_curfew_validation_scaling
);
criterion_main!(benches);

fn create_test_rule() -> CurfewRule {
    CurfewRule {
        id: "test-curfew-1".to_string(),
        user_id: "test-user-1".to_string(),
        device_id: "device-1".to_string(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        days_of_week: vec![1, 2, 3, 4, 5],
        timezone: "UTC".to_string(),
        exceptions: vec![],
        anti_tampering_enabled: true,
        nudge_system_enabled: true,
        created_at: Utc::now(),
        updated_at: Utc::now(),
    }
}

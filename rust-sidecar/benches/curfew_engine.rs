//! Performance benchmarks for curfew_engine module
//! 
//! These benchmarks measure critical performance characteristics

use criterion::{black_box, criterion_group, criterion_main, Criterion, BenchmarkId};
use byebut_sidecar::modules::curfew_engine::{CurfewEngine, CurfewConfig};
use chrono::Utc;

fn bench_curfew_validation(c: &mut Criterion) {
    let engine = CurfewEngine::new();
    let config = create_test_config(true);
    
    c.bench_function("curfew_validation", |b| {
        b.iter(|| {
            let _ = engine.validate_curfew(black_box(&config), black_box(Utc::now()));
        })
    });
}

fn bench_curfew_validation_multiple_configs(c: &mut Criterion) {
    let engine = CurfewEngine::new();
    let configs: Vec<CurfewConfig> = (0..100)
        .map(|i| CurfewConfig {
            id: format!("test-{}", i),
            user_id: format!("user-{}", i),
            start_time: "21:00".to_string(),
            end_time: "07:00".to_string(),
            timezone: "UTC".to_string(),
            enabled: true,
            strict_mode: true,
            nudge_message: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        })
        .collect();
    
    c.bench_function("curfew_validation_100_configs", |b| {
        b.iter(|| {
            for config in &configs {
                let _ = black_box(engine.validate_curfew(black_box(config), black_box(Utc::now())));
            }
        })
    });
}

fn bench_tampering_check(c: &mut Criterion) {
    let engine = CurfewEngine::new();
    
    c.bench_function("tampering_check", |b| {
        b.iter(|| {
            let _ = engine.check_tampering(black_box("user1"), black_box(Utc::now()));
        })
    });
}

fn bench_curfew_serialization(c: &mut Criterion) {
    let config = create_test_config(true);
    
    c.bench_function("curfew_serialization", |b| {
        b.iter(|| {
            black_box(serde_json::to_string(black_box(&config)))
        })
    });
}

fn bench_curfew_deserialization(c: &mut Criterion) {
    let config = create_test_config(true);
    let json = serde_json::to_string(&config).unwrap();
    
    c.bench_function("curfew_deserialization", |b| {
        b.iter(|| {
            black_box(serde_json::from_str::<CurfewConfig>(black_box(&json)))
        })
    });
}

fn bench_curfew_validation_scaling(c: &mut Criterion) {
    let engine = CurfewEngine::new();
    let config = create_test_config(true);
    
    let mut group = c.benchmark_group("curfew_scaling");
    
    for size in [1, 10, 100, 1000].iter() {
        group.bench_with_input(BenchmarkId::from_parameter(size), size, |b, &size| {
            b.iter(|| {
                for _ in 0..size {
                    let _ = black_box(engine.validate_curfew(black_box(&config), black_box(Utc::now())));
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
    bench_tampering_check,
    bench_curfew_serialization,
    bench_curfew_deserialization,
    bench_curfew_validation_scaling
);
criterion_main!(benches);

fn create_test_config(enabled: bool) -> CurfewConfig {
    CurfewConfig {
        id: "test-curfew-1".to_string(),
        user_id: "test-user-1".to_string(),
        start_time: "21:00".to_string(),
        end_time: "07:00".to_string(),
        timezone: "UTC".to_string(),
        enabled,
        strict_mode: true,
        nudge_message: Some("Time to rest!".to_string()),
        created_at: Utc::now(),
        updated_at: Utc::now(),
    }
}

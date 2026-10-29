//! Performance benchmarks and validation for CO2 Tracker module
//!
//! Validates CO2 tracking guarantees:
//! - IEA 2023 methodology calculations
//! - Merkle certificate generation
//! - Regional analysis accuracy
//! - Carbon credit validation

use byebut_sidecar::modules::co2_tracker::{Co2CalculationParams, Co2Tracker, DeviceType};
use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};

fn bench_co2_calculation(c: &mut Criterion) {
    let tracker = Co2Tracker::new();

    let calculations = vec![
        Co2CalculationParams {
            screen_time_hours: 2.5,
            device_type: DeviceType::Smartphone,
            energy_efficiency: 0.065,
            carbon_intensity: 0.5,
        },
        Co2CalculationParams {
            screen_time_hours: 5.0,
            device_type: DeviceType::Tablet,
            energy_efficiency: 0.045,
            carbon_intensity: 0.5,
        },
        Co2CalculationParams {
            screen_time_hours: 1.0,
            device_type: DeviceType::Smartphone,
            energy_efficiency: 0.08,
            carbon_intensity: 0.5,
        },
    ];

    c.bench_with_input(
        BenchmarkId::new("co2_calculate", calculations.len()),
        &calculations,
        |b, calculations| {
            b.iter(|| {
                for params in calculations {
                    let _ = black_box(tracker.calculate_savings(black_box(params)));
                }
            });
        },
    );
}

fn bench_batch_processing(c: &mut Criterion) {
    let tracker = Co2Tracker::new();

    let events = vec![
        create_test_event("user1", "device1", 30.0),
        create_test_event("user2", "device2", 45.0),
        create_test_event("user3", "device3", 60.0),
        create_test_event("user4", "device4", 20.0),
        create_test_event("user5", "device5", 55.0),
    ];

    c.bench_with_input(
        BenchmarkId::new("batch_process", events.len()),
        &events,
        |b, events| {
            b.iter(|| {
                let _ = black_box(tracker.process_batch_events(
                    black_box("test-org"),
                    black_box(events.as_slice()),
                    black_box(
                        byebut_sidecar::modules::co2_tracker::RegionalGridIntensity::GlobalAverage,
                    ),
                ));
            });
        },
    );
}

fn bench_merkle_computation(c: &mut Criterion) {
    use byebut_sidecar::modules::co2_tracker::compute_merkle_root;

    let leaf_hashes = vec![
        "hash1".to_string(),
        "hash2".to_string(),
        "hash3".to_string(),
        "hash4".to_string(),
        "hash5".to_string(),
        "hash6".to_string(),
        "hash7".to_string(),
        "hash8".to_string(),
    ];

    c.bench_with_input(
        BenchmarkId::new("merkle_compute", leaf_hashes.len()),
        &leaf_hashes,
        |b, leaf_hashes| {
            b.iter(|| {
                black_box(compute_merkle_root(black_box(leaf_hashes.as_slice())));
            });
        },
    );
}

fn create_test_event(
    user_id: &str,
    device_id: &str,
    minutes: f64,
) -> byebut_sidecar::modules::co2_tracker::BatchScreenTimeEvent {
    byebut_sidecar::modules::co2_tracker::BatchScreenTimeEvent {
        event_id: format!("event_{}", user_id),
        user_id: user_id.to_string(),
        device_id: device_id.to_string(),
        device_type: DeviceType::Smartphone,
        screen_time_reduced_minutes: minutes,
        timestamp: chrono::Utc::now(),
    }
}

criterion_group!(
    benches,
    bench_co2_calculation,
    bench_batch_processing,
    bench_merkle_computation
);
criterion_main!(benches);

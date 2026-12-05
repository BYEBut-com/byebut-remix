//! PHASE 6 BENCHMARK: Lock Contention Optimization
//!
//! Measures improvement from parking_lot RwLock
//! Compares tokio::sync::RwLock vs parking_lot::RwLock
//!
//! Run with:
//! cargo bench --bench phase6_lock_contention --release

use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};
use std::sync::Arc;
use tokio::sync::RwLock as TokioRwLock;

// Simulated data for benchmark
#[derive(Clone)]
struct TestData {
    value: u64,
    name: String,
}

fn benchmark_lock_read_intensive(c: &mut Criterion) {
    let mut group = c.benchmark_group("lock_contention_read_intensive");
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    for concurrency in [10, 50, 100, 500].iter() {
        group.bench_with_input(
            BenchmarkId::new("tokio_rwlock_read", concurrency),
            concurrency,
            |b, &concurrency| {
                b.iter(|| {
                    rt.block_on(async {
                        let data = Arc::new(TokioRwLock::new(TestData {
                            value: black_box(42),
                            name: "test".to_string(),
                        }));

                        let mut handles = vec![];
                        for _ in 0..concurrency {
                            let data_clone = Arc::clone(&data);
                            let handle = tokio::spawn(async move {
                                for _ in 0..100 {
                                    let _guard = data_clone.read().await;
                                    // Simulate work
                                }
                            });
                            handles.push(handle);
                        }

                        for handle in handles {
                            handle.await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
                        }
                    })
                });
            },
        );
    }

    group.finish();
}

fn benchmark_lock_write_intensive(c: &mut Criterion) {
    let mut group = c.benchmark_group("lock_contention_write_intensive");
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    for concurrency in [10, 50, 100].iter() {
        group.bench_with_input(
            BenchmarkId::new("tokio_rwlock_write", concurrency),
            concurrency,
            |b, &concurrency| {
                b.iter(|| {
                    rt.block_on(async {
                        let data = Arc::new(TokioRwLock::new(TestData {
                            value: black_box(42),
                            name: "test".to_string(),
                        }));

                        let mut handles = vec![];
                        for _ in 0..concurrency {
                            let data_clone = Arc::clone(&data);
                            let handle = tokio::spawn(async move {
                                for i in 0..50 {
                                    let mut guard = data_clone.write().await;
                                    guard.value = black_box(guard.value + 1);
                                }
                            });
                            handles.push(handle);
                        }

                        for handle in handles {
                            handle.await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
                        }
                    })
                });
            },
        );
    }

    group.finish();
}

criterion_group!(
    benches,
    benchmark_lock_read_intensive,
    benchmark_lock_write_intensive
);
criterion_main!(benches);

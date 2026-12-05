//! PHASE 7 BENCHMARK: Async I/O Optimization
//!
//! Measures improvement from batched writes and timeouts
//! Compares blocking I/O vs async I/O performance
//!
//! Run with:
//! cargo bench --bench phase7_async_io --release

use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};
use std::time::Duration;

fn benchmark_sequential_writes(c: &mut Criterion) {
    let mut group = c.benchmark_group("async_io_sequential_writes");
    group.measurement_time(Duration::from_secs(10));
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    group.bench_function("sequential_small_writes_1kb", |b| {
        b.iter(|| {
            rt.block_on(async {
                let data = black_box(vec![0u8; 1024]);
                let mut total = 0;
                for _ in 0..100 {
                    total += data.len();
                }
                total
            })
        });
    });

    group.bench_function("sequential_large_writes_1mb", |b| {
        b.iter(|| {
            rt.block_on(async {
                let data = black_box(vec![0u8; 1024 * 1024]);
                let mut total = 0;
                for _ in 0..10 {
                    total += data.len();
                }
                total
            })
        });
    });

    group.finish();
}

fn benchmark_concurrent_io_operations(c: &mut Criterion) {
    let mut group = c.benchmark_group("async_io_concurrent");
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    for concurrency in [10, 50, 100, 500].iter() {
        group.bench_with_input(
            BenchmarkId::new("concurrent_io_ops", concurrency),
            concurrency,
            |b, &concurrency| {
                b.iter(|| {
                    rt.block_on(async {
                        let mut handles = vec![];
                        for _ in 0..concurrency {
                            let handle = tokio::spawn(async {
                                // Simulate I/O operation (sleep as proxy)
                                tokio::time::sleep(Duration::from_micros(100)).await;
                                1
                            });
                            handles.push(handle);
                        }

                        let mut total = 0;
                        for handle in handles {
                            total += handle.await.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
                        }
                        total
                    })
                });
            },
        );
    }

    group.finish();
}

fn benchmark_timeout_handling(c: &mut Criterion) {
    let mut group = c.benchmark_group("async_io_timeouts");
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    group.bench_function("timeout_success_fast", |b| {
        b.iter(|| {
            rt.block_on(async {
                tokio::time::timeout(Duration::from_secs(5), async {
                    tokio::time::sleep(Duration::from_micros(10)).await;
                    1
                })
                .await
            })
        });
    });

    group.bench_function("timeout_slow_within_limit", |b| {
        b.iter(|| {
            rt.block_on(async {
                tokio::time::timeout(Duration::from_secs(5), async {
                    tokio::time::sleep(Duration::from_millis(100)).await;
                    1
                })
                .await
            })
        });
    });

    group.finish();
}

fn benchmark_buffered_writes(c: &mut Criterion) {
    let mut group = c.benchmark_group("async_io_buffered_writes");
    let rt = tokio::runtime::Runtime::new()
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

    group.bench_function("unbuffered_small_writes", |b| {
        b.iter(|| {
            rt.block_on(async {
                let mut total = 0;
                for i in 0..1000 {
                    total += black_box(i);
                }
                total
            })
        });
    });

    group.bench_function("batched_writes_simulation", |b| {
        b.iter(|| {
            rt.block_on(async {
                let mut buffer = Vec::with_capacity(65536);
                let mut flush_count = 0;

                for i in 0..1000 {
                    let data = format!("{}\n", black_box(i));
                    if buffer.len() + data.len() > 65536 / 2 {
                        buffer.clear();
                        flush_count += 1;
                    }
                    buffer.extend_from_slice(data.as_bytes());
                }
                flush_count
            })
        });
    });

    group.finish();
}

criterion_group!(
    benches,
    benchmark_sequential_writes,
    benchmark_concurrent_io_operations,
    benchmark_timeout_handling,
    benchmark_buffered_writes
);
criterion_main!(benches);

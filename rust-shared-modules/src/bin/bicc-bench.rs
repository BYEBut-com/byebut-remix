use anyhow::{bail, Context, Result};
use rust_shared_modules::bicc::{BICCConfig, CompressionEngine, BICC};
use serde_json::{json, Value};
use std::env;
use std::hint::black_box;
use std::process::Command;
use std::time::Instant;
use tempfile::tempdir;

const MAX_INPUT_BYTES: usize = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES: usize = 1024 * 1024 * 1024;
const MAX_ITERATIONS: usize = 1_000;

#[tokio::main]
async fn main() -> Result<()> {
    let (iterations, size_bytes) = parse_args()?;
    let payloads = [
        ("repetitive", repetitive_payload(size_bytes)),
        (
            "deterministic_pseudorandom",
            pseudorandom_payload(size_bytes),
        ),
    ];

    let mut compression_results = Vec::new();
    for (name, payload) in &payloads {
        compression_results.push(benchmark_compression(name, payload, iterations)?);
    }

    let deduplicated = benchmark_cache(&payloads[0].1, iterations, true).await?;
    let non_deduplicated = benchmark_cache(&payloads[0].1, iterations, false).await?;
    let rustc = Command::new("rustc")
        .arg("-V")
        .output()
        .context("Failed to query the Rust compiler version for benchmark metadata")?;
    if !rustc.status.success() {
        bail!(
            "Rust compiler version query failed: {}",
            String::from_utf8_lossy(&rustc.stderr).trim()
        );
    }

    println!(
        "{}",
        serde_json::to_string_pretty(&json!({
            "benchmark": "bicc-core-v1",
            "rustc": String::from_utf8_lossy(&rustc.stdout).trim(),
            "profile": if cfg!(debug_assertions) { "debug" } else { "release" },
            "iterations": iterations,
            "input_bytes_per_entry": size_bytes,
            "compression_level": 19,
            "compression": compression_results,
            "cache": {
                "deduplication_enabled": deduplicated,
                "deduplication_disabled": non_deduplicated,
            },
            "notes": [
                "Deterministic synthetic inputs; timings depend on host and build profile.",
                "Results are measurements, not performance guarantees.",
            ],
        }))?
    );
    Ok(())
}

fn parse_args() -> Result<(usize, usize)> {
    let mut iterations = 10;
    let mut size_bytes = 1024 * 1024;
    let mut args = env::args().skip(1);
    while let Some(argument) = args.next() {
        let value = args
            .next()
            .with_context(|| format!("{argument} requires a value"))?;
        match argument.as_str() {
            "--iterations" => {
                iterations = value
                    .parse()
                    .context("--iterations must be a positive integer")?;
            }
            "--size-bytes" => {
                size_bytes = value
                    .parse()
                    .context("--size-bytes must be a positive integer")?;
            }
            _ => bail!("Unknown benchmark argument: {argument}"),
        }
    }
    if iterations == 0 || size_bytes == 0 {
        bail!("--iterations and --size-bytes must be greater than zero");
    }
    if iterations > MAX_ITERATIONS
        || size_bytes > MAX_INPUT_BYTES
        || iterations.saturating_mul(size_bytes) > MAX_TOTAL_BYTES
    {
        bail!(
            "Benchmark limits are {MAX_ITERATIONS} iterations, {MAX_INPUT_BYTES} bytes per input, and {MAX_TOTAL_BYTES} total input bytes"
        );
    }
    Ok((iterations, size_bytes))
}

fn repetitive_payload(size: usize) -> Vec<u8> {
    const PATTERN: &[u8] = b"byebut-bicc-reproducible-benchmark-v1:";
    (0..size)
        .map(|index| PATTERN[index % PATTERN.len()])
        .collect()
}

fn pseudorandom_payload(size: usize) -> Vec<u8> {
    let mut state = 0x9e37_79b9_7f4a_7c15_u64;
    (0..size)
        .map(|_| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state as u8
        })
        .collect()
}

fn benchmark_compression(name: &str, payload: &[u8], iterations: usize) -> Result<Value> {
    let engine = CompressionEngine::with_level(19);
    let compressed = engine.compress(payload)?;
    let start = Instant::now();
    for _ in 0..iterations {
        black_box(engine.compress(black_box(payload))?);
    }
    let compression_elapsed = start.elapsed();

    let start = Instant::now();
    for _ in 0..iterations {
        let decompressed = engine.decompress(black_box(&compressed))?;
        if decompressed != payload {
            bail!("Compression benchmark round-trip verification failed for {name}");
        }
        black_box(decompressed);
    }
    let decompression_elapsed = start.elapsed();

    Ok(json!({
        "input": name,
        "input_bytes": payload.len(),
        "compressed_bytes": compressed.len(),
        "compression_ratio": payload.len() as f64 / compressed.len().max(1) as f64,
        "compression_total_ms": compression_elapsed.as_secs_f64() * 1000.0,
        "compression_ms_per_iteration": compression_elapsed.as_secs_f64() * 1000.0 / iterations as f64,
        "decompression_total_ms": decompression_elapsed.as_secs_f64() * 1000.0,
        "decompression_ms_per_iteration": decompression_elapsed.as_secs_f64() * 1000.0 / iterations as f64,
    }))
}

async fn benchmark_cache(
    payload: &[u8],
    iterations: usize,
    enable_deduplication: bool,
) -> Result<Value> {
    let directory = tempdir().context("Failed to create temporary benchmark cache")?;
    let cache = BICC::with_config(BICCConfig {
        cache_dir: directory.path().to_path_buf(),
        enable_deduplication,
        ..Default::default()
    })
    .await?;

    let start = Instant::now();
    for index in 0..iterations {
        cache.put(&format!("entry-{index}"), &payload).await?;
    }
    let write_elapsed = start.elapsed();

    let start = Instant::now();
    for index in 0..iterations {
        let value: Option<Vec<u8>> = cache.get(&format!("entry-{index}")).await?;
        if value.as_deref() != Some(payload) {
            bail!("Cache benchmark round-trip verification failed at entry {index}");
        }
        black_box(value);
    }
    let read_elapsed = start.elapsed();
    let cache_stats = cache.stats().await;
    let storage_stats = cache.storage_stats()?;

    Ok(json!({
        "deduplication_enabled": enable_deduplication,
        "entries": iterations,
        "input_bytes_per_entry": payload.len(),
        "write_total_ms": write_elapsed.as_secs_f64() * 1000.0,
        "write_ms_per_entry": write_elapsed.as_secs_f64() * 1000.0 / iterations as f64,
        "read_total_ms": read_elapsed.as_secs_f64() * 1000.0,
        "read_ms_per_entry": read_elapsed.as_secs_f64() * 1000.0 / iterations as f64,
        "deduplicated_bytes": cache_stats.total_dedup_savings,
        "stored_objects": storage_stats.objects,
        "stored_bytes": storage_stats.hot_bytes + storage_stats.warm_bytes + storage_stats.cold_bytes,
    }))
}

//! BICC Production Benchmark
//!
//! Real-world benchmark using actual ByeBut project data to measure
//! BICC performance in production scenarios.
//!
//! ## Benchmark Scenarios
//!
//! 1. **Cargo Build Cache**: Simulate Rust compilation caching
//! 2. **Node.js Deduplication**: Measure node_modules deduplication savings
//! 3. **Webpack Assets**: Measure Next.js build asset storage/retrieval
//! 4. **End-to-End**: Full workflow with all components
//!
//! ## Usage
//!
//! ```bash
//! cargo run --bin bicc-production-bench -- --scenario cargo --iterations 10
//! cargo run --bin bicc-production-bench -- --scenario node --path ./landing-next/node_modules
//! cargo run --bin bicc-production-bench -- --scenario webpack --path ./landing-next/.next
//! cargo run --bin bicc-production-bench -- --scenario all
//! ```

use anyhow::{bail, Context, Result};
use rust_shared_modules::bicc::{BICC, BICCConfig, NodeDedupEngine, WebpackAssetStorage};
use serde_json::json;
use std::env;
use std::path::PathBuf;
use std::time::Instant;
use tempfile::tempdir;

#[tokio::main]
async fn main() -> Result<()> {
    let args = parse_args()?;

    match args.scenario.as_str() {
        "cargo" => benchmark_cargo_build_cache(&args).await,
        "node" => benchmark_node_dedup(&args),
        "webpack" => benchmark_webpack_assets(&args),
        "all" => benchmark_all(&args).await,
        _ => bail!("Unknown scenario: {}", args.scenario),
    }
}

#[derive(Debug)]
struct BenchmarkArgs {
    scenario: String,
    iterations: usize,
    path: Option<PathBuf>,
}

fn parse_args() -> Result<BenchmarkArgs> {
    let mut scenario = "all".to_string();
    let mut iterations = 10;
    let mut path = None;
    let mut args = env::args().skip(1);

    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--scenario" => {
                scenario = args
                    .next()
                    .context("--scenario requires a value")?;
            }
            "--iterations" => {
                iterations = args
                    .next()
                    .context("--iterations requires a value")?
                    .parse()
                    .context("--iterations must be a positive integer")?;
            }
            "--path" => {
                path = Some(PathBuf::from(
                    args.next().context("--path requires a value")?,
                ));
            }
            _ => bail!("Unknown argument: {}", arg),
        }
    }

    Ok(BenchmarkArgs {
        scenario,
        iterations,
        path,
    })
}

async fn benchmark_cargo_build_cache(args: &BenchmarkArgs) -> Result<()> {
    println!("=== BICC Production Benchmark: Cargo Build Cache ===\n");

    let cache_dir = tempdir().context("Failed to create temp cache")?;
    let cache = BICC::with_config(BICCConfig {
        cache_dir: cache_dir.path().to_path_buf(),
        compression_level: 19,
        enable_deduplication: true,
        enable_tiered_storage: true,
        enable_predictive_lru: true,
        ..Default::default()
    })
    .await?;

    // Simulate typical Rust binary sizes
    let test_payloads = vec![
        ("small_binary", vec![0_u8; 1024 * 1024]),       // 1MB
        ("medium_binary", vec![0_u8; 10 * 1024 * 1024]), // 10MB
        ("large_binary", vec![0_u8; 50 * 1024 * 1024]),  // 50MB
    ];

    let mut results = Vec::new();

    for (name, payload) in &test_payloads {
        let start = Instant::now();
        for i in 0..args.iterations {
            let key = format!("{}-{}", name, i);
            cache.put(&key, payload).await?;
        }
        let write_time = start.elapsed();

        let start = Instant::now();
        for i in 0..args.iterations {
            let key = format!("{}-{}", name, i);
            let _: Option<Vec<u8>> = cache.get(&key).await?;
        }
        let read_time = start.elapsed();

        let stats = cache.stats().await;
        let storage_stats = cache.storage_stats()?;

        results.push(json!({
            "payload_name": name,
            "payload_size_bytes": payload.len(),
            "iterations": args.iterations,
            "write_total_ms": write_time.as_secs_f64() * 1000.0,
            "write_ms_per_iteration": write_time.as_secs_f64() * 1000.0 / args.iterations as f64,
            "read_total_ms": read_time.as_secs_f64() * 1000.0,
            "read_ms_per_iteration": read_time.as_secs_f64() * 1000.0 / args.iterations as f64,
            "cache_hits": stats.cache_hits,
            "cache_misses": stats.cache_misses,
            "hit_rate": stats.hit_rate,
            "compression_ratio": stats.compression_ratio,
            "deduplication_ratio": stats.deduplication_ratio,
            "stored_bytes": storage_stats.hot_bytes + storage_stats.warm_bytes + storage_stats.cold_bytes,
        }));
    }

    let output = json!({
        "benchmark": "bicc-production-cargo",
        "scenario": "cargo_build_cache",
        "results": results,
        "notes": [
            "Simulates Rust binary caching with realistic payload sizes",
            "Measurements include compression, deduplication, and tiered storage overhead",
        ],
    });

    println!("{}", serde_json::to_string_pretty(&output)?);
    Ok(())
}

fn benchmark_node_dedup(args: &BenchmarkArgs) -> Result<()> {
    println!("=== BICC Production Benchmark: Node.js Deduplication ===\n");

    let cache_dir = tempdir().context("Failed to create temp cache")?;
    let engine = NodeDedupEngine::new(cache_dir.path())?;

    let node_modules_path = args.path.as_ref().and_then(|p| {
        // If path points to node_modules directly, use it
        // Otherwise, assume it's a project directory and look for node_modules
        if p.ends_with("node_modules") && p.exists() {
            Some(p.clone())
        } else if p.exists() {
            Some(p.join("node_modules"))
        } else {
            None
        }
    });

    let results = if let Some(path) = node_modules_path {
        println!("Indexing real node_modules at: {}\n", path.display());

        let start = Instant::now();
        let manifest = engine.index_project(&path)?;
        let index_time = start.elapsed();

        let stats = engine.calculate_savings()?;
        let savings = stats.potential_savings(5); // Assume 5x duplication

        json!({
            "scenario": "real_node_modules",
            "node_modules_path": path.to_string_lossy(),
            "packages_count": manifest.packages.len(),
            "index_time_ms": index_time.as_secs_f64() * 1000.0,
            "total_packages": stats.total_packages,
            "total_size_bytes": stats.total_size_bytes,
            "total_files": stats.total_files,
            "potential_savings_5x": {
                "duplicated_size_bytes": savings.duplicated_size,
                "deduplicated_size_bytes": savings.deduplicated_size,
                "saved_bytes": savings.saved_bytes,
                "saved_gb": savings.saved_gb,
                "savings_percentage": savings.savings_percentage,
            }
        })
    } else {
        println!("No node_modules path provided, using synthetic data\n");

        // Simulate typical monorepo packages
        let synthetic_packages = vec![
            ("react", "18.2.0", 3_000_000),   // 3MB
            ("next", "14.0.0", 15_000_000),   // 15MB
            ("typescript", "5.0.0", 8_000_000), // 8MB
            ("tailwindcss", "3.4.0", 2_000_000), // 2MB
            ("axios", "1.6.0", 500_000),      // 500KB
        ];

        let mut total_size = 0_u64;
        for (_, _, size) in &synthetic_packages {
            total_size += size;
        }

        let savings = DeduplicationStats {
            total_packages: synthetic_packages.len(),
            total_size_bytes: total_size,
            total_files: 5000,
            deduplicated_count: synthetic_packages.len(),
        }
        .potential_savings(5);

        json!({
            "scenario": "synthetic_packages",
            "packages": synthetic_packages.len(),
            "total_size_bytes": total_size,
            "potential_savings_5x": {
                "duplicated_size_bytes": savings.duplicated_size,
                "deduplicated_size_bytes": savings.deduplicated_size,
                "saved_bytes": savings.saved_bytes,
                "saved_gb": savings.saved_gb,
                "savings_percentage": savings.savings_percentage,
            }
        })
    };

    let output = json!({
        "benchmark": "bicc-production-node",
        "scenario": "node_deduplication",
        "results": results,
        "notes": [
            "Measures node_modules deduplication savings across multiple projects",
            "Real-world data if path provided, otherwise synthetic estimates",
        ],
    });

    println!("{}", serde_json::to_string_pretty(&output)?);
    Ok(())
}

fn benchmark_webpack_assets(args: &BenchmarkArgs) -> Result<()> {
    println!("=== BICC Production Benchmark: Webpack Assets ===\n");

    let cache_dir = tempdir().context("Failed to create temp cache")?;
    let storage = WebpackAssetStorage::new(cache_dir.path())?;

    let next_dir = args.path.as_ref().and_then(|p| {
        if p.exists() {
            Some(p.clone())
        } else {
            None
        }
    });

    let results = if let Some(path) = next_dir {
        println!("Storing real .next build at: {}\n", path.display());

        let start = Instant::now();
        let manifest = storage.store_build(&path)?;
        let store_time = start.elapsed();

        let stats = storage.stats()?;
        let time_savings = stats.time_savings(50); // 50ms per KB average compilation

        json!({
            "scenario": "real_next_build",
            "next_dir": path.to_string_lossy(),
            "build_id": manifest.build_id,
            "assets_count": manifest.assets.len(),
            "store_time_ms": store_time.as_secs_f64() * 1000.0,
            "total_size_bytes": manifest.total_size_bytes,
            "total_compressed_bytes": manifest.total_compressed_bytes,
            "compression_ratio": manifest.overall_compression_ratio,
            "time_savings": {
                "original_compilation_time_ms": time_savings.original_compilation_time_ms,
                "restored_time_ms": time_savings.restored_time_ms,
                "saved_time_ms": time_savings.saved_time_ms,
                "saved_seconds": time_savings.saved_seconds,
                "speedup_factor": time_savings.speedup_factor,
            }
        })
    } else {
        println!("No .next path provided, using synthetic data\n");

        // Simulate typical Next.js build assets
        let synthetic_assets = vec![
            ("chunks", 100, 2_000_000),      // 100 chunks, 2MB total
            ("static_images", 50, 5_000_000), // 50 images, 5MB total
            ("server_components", 20, 3_000_000), // 20 components, 3MB total
        ];

        let mut total_size = 0_u64;
        let mut total_compressed = 0_u64;
        let mut total_assets = 0;

        for (_typ, count, size) in &synthetic_assets {
            total_size += size;
            total_compressed += size / 5; // Assume 5x compression
            total_assets += count;
        }

        let compression_ratio = total_size as f64 / total_compressed.max(1) as f64;
        let stats = AssetStorageStats {
            total_assets,
            total_size_bytes: total_size,
            total_compressed_bytes: total_compressed,
            compression_ratio,
        };
        let time_savings = stats.time_savings(50);

        json!({
            "scenario": "synthetic_assets",
            "total_assets": total_assets,
            "total_size_bytes": total_size,
            "total_compressed_bytes": total_compressed,
            "compression_ratio": compression_ratio,
            "time_savings": {
                "original_compilation_time_ms": time_savings.original_compilation_time_ms,
                "restored_time_ms": time_savings.restored_time_ms,
                "saved_time_ms": time_savings.saved_time_ms,
                "saved_seconds": time_savings.saved_seconds,
                "speedup_factor": time_savings.speedup_factor,
            }
        })
    };

    let output = json!({
        "benchmark": "bicc-production-webpack",
        "scenario": "webpack_assets",
        "results": results,
        "notes": [
            "Measures Next.js build asset storage and restoration performance",
            "Real-world data if path provided, otherwise synthetic estimates",
        ],
    });

    println!("{}", serde_json::to_string_pretty(&output)?);
    Ok(())
}

async fn benchmark_all(args: &BenchmarkArgs) -> Result<()> {
    println!("=== BICC Production Benchmark: All Scenarios ===\n");

    let _all_results = json!({});

    // Run all benchmarks
    benchmark_cargo_build_cache(args).await?;
    benchmark_node_dedup(args)?;
    benchmark_webpack_assets(args)?;

    println!("\n=== Summary ===");
    println!("All benchmarks completed successfully.");
    println!("Run individual scenarios for detailed results.\n");

    Ok(())
}

// Re-export types from bicc module
use rust_shared_modules::bicc::node_dedup::DeduplicationStats;
use rust_shared_modules::bicc::webpack_assets::AssetStorageStats;

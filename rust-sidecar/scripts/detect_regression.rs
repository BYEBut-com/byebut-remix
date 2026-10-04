//! REGRESSION DETECTOR - Automated Performance Regression Detection
//!
//! Compares current profiling results against baseline
//! Fails if regression > threshold (default 5%)
//!
//! Usage:
//! cargo run --release --bin detect_regression -- baseline.json current.json

use std::env;
use std::fs;
use std::path::Path;

#[derive(serde::Serialize, serde::Deserialize, Debug)]
struct LatencyMetrics {
    p50_ms: f64,
    p95_ms: f64,
    p99_ms: f64,
    max_ms: f64,
}

#[derive(serde::Serialize, serde::Deserialize, Debug)]
struct ProfilingData {
    latency: LatencyMetrics,
    throughput: f64,
    memory_mb: f64,
}

#[derive(serde::Serialize, serde::Deserialize, Debug)]
struct RegressionReport {
    timestamp: String,
    baseline_file: String,
    current_file: String,
    regressions: Vec<Regression>,
    overall_status: String,
    recommendations: Vec<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Debug)]
struct Regression {
    metric: String,
    baseline: f64,
    current: f64,
    change_percent: f64,
    status: String,
}

const REGRESSION_THRESHOLD: f64 = 5.0; // 5% threshold

fn main() {
    let args: Vec<String> = env::args().collect();

    if args.len() < 3 {
        eprintln!("Usage: {} baseline.json current.json [threshold]", args[0]);
        eprintln!("Example: {} profiling_baseline.json profiling_current.json", args[0]);
        std::process::exit(1);
    }

    let baseline_path = &args[1];
    let current_path = &args[2];
    let threshold = args
        .get(3)
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(REGRESSION_THRESHOLD);

    println!("🔍 Regression Detection Report");
    println!("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    println!();

    // Load baseline
    let baseline = match load_profiling_data(baseline_path) {
        Ok(data) => {
            println!("✅ Baseline loaded: {}", baseline_path);
            data
        }
        Err(e) => {
            eprintln!("❌ Failed to load baseline: {}", e);
            std::process::exit(1);
        }
    };

    // Load current
    let current = match load_profiling_data(current_path) {
        Ok(data) => {
            println!("✅ Current loaded: {}", current_path);
            data
        }
        Err(e) => {
            eprintln!("❌ Failed to load current: {}", e);
            std::process::exit(1);
        }
    };

    println!();
    println!("📊 Comparing metrics (threshold: {}%)", threshold);
    println!();

    // Compare metrics
    let mut regressions = Vec::new();

    // p50 latency
    let p50_change = calculate_change(&baseline.latency.p50_ms, &current.latency.p50_ms);
    let p50_status = evaluate_regression(p50_change, threshold);
    regressions.push(Regression {
        metric: "p50 Latency".to_string(),
        baseline: baseline.latency.p50_ms,
        current: current.latency.p50_ms,
        change_percent: p50_change,
        status: p50_status.clone(),
    });
    print_metric(
        "p50 Latency",
        baseline.latency.p50_ms,
        current.latency.p50_ms,
        p50_change,
        &p50_status,
    );

    // p95 latency
    let p95_change = calculate_change(&baseline.latency.p95_ms, &current.latency.p95_ms);
    let p95_status = evaluate_regression(p95_change, threshold);
    regressions.push(Regression {
        metric: "p95 Latency".to_string(),
        baseline: baseline.latency.p95_ms,
        current: current.latency.p95_ms,
        change_percent: p95_change,
        status: p95_status.clone(),
    });
    print_metric(
        "p95 Latency",
        baseline.latency.p95_ms,
        current.latency.p95_ms,
        p95_change,
        &p95_status,
    );

    // p99 latency (most important)
    let p99_change = calculate_change(&baseline.latency.p99_ms, &current.latency.p99_ms);
    let p99_status = evaluate_regression(p99_change, threshold);
    regressions.push(Regression {
        metric: "p99 Latency".to_string(),
        baseline: baseline.latency.p99_ms,
        current: current.latency.p99_ms,
        change_percent: p99_change,
        status: p99_status.clone(),
    });
    print_metric(
        "p99 Latency",
        baseline.latency.p99_ms,
        current.latency.p99_ms,
        p99_change,
        &p99_status,
    );

    // Throughput
    let throughput_change = calculate_change(&baseline.throughput, &current.throughput);
    let throughput_status = evaluate_regression(-throughput_change, threshold); // Inverted (lower is worse)
    regressions.push(Regression {
        metric: "Throughput".to_string(),
        baseline: baseline.throughput,
        current: current.throughput,
        change_percent: throughput_change,
        status: throughput_status.clone(),
    });
    print_metric(
        "Throughput",
        baseline.throughput,
        current.throughput,
        throughput_change,
        &throughput_status,
    );

    // Memory
    let memory_change = calculate_change(&baseline.memory_mb, &current.memory_mb);
    let memory_status = evaluate_regression(memory_change, threshold);
    regressions.push(Regression {
        metric: "Memory".to_string(),
        baseline: baseline.memory_mb,
        current: current.memory_mb,
        change_percent: memory_change,
        status: memory_status.clone(),
    });
    print_metric(
        "Memory",
        baseline.memory_mb,
        current.memory_mb,
        memory_change,
        &memory_status,
    );

    println!();

    // Determine overall status
    let critical_regressions: Vec<_> = regressions
        .iter()
        .filter(|r| r.status == "REGRESSION")
        .collect();

    let overall_status = if critical_regressions.is_empty() {
        "PASS".to_string()
    } else {
        format!("FAIL ({} regressions)", critical_regressions.len())
    };

    println!("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    println!();

    if critical_regressions.is_empty() {
        println!("✅ STATUS: PASS - No regressions detected");
        println!();
        println!("Performance metrics:");
        println!("  • p99 Latency: {:.2}ms", current.latency.p99_ms);
        println!("  • Throughput: {:.2} ops/sec", current.throughput);
        println!("  • Memory: {:.2}MB", current.memory_mb);
    } else {
        println!("❌ STATUS: FAIL - {} regression(s) detected", critical_regressions.len());
        println!();
        for regression in &critical_regressions {
            println!(
                "  • {}: {:.2}% worse (baseline: {:.2} → current: {:.2})",
                regression.metric, regression.change_percent, regression.baseline, regression.current
            );
        }
    }

    println!();
    println!("Recommendations:");
    if critical_regressions.is_empty() {
        println!("  ✅ No action needed - performance stable");
    } else {
        if critical_regressions
            .iter()
            .any(|r| r.metric.contains("Latency"))
        {
            println!(
                "  ⚠️  Latency regression detected - review Phase 4+5 optimizations"
            );
        }
        if critical_regressions
            .iter()
            .any(|r| r.metric == "Memory")
        {
            println!("  ⚠️  Memory regression - check for memory leaks");
        }
        if critical_regressions
            .iter()
            .any(|r| r.metric == "Throughput")
        {
            println!("  ⚠️  Throughput regression - profile with flamegraph");
        }
    }

    println!();

    // Generate JSON report
    let report = RegressionReport {
        timestamp: chrono::Utc::now().to_rfc3339(),
        baseline_file: baseline_path.clone(),
        current_file: current_path.clone(),
        regressions,
        overall_status: overall_status.clone(),
        recommendations: vec![
            "Review Phase 4+5 optimizations if p99 > 500ms".to_string(),
            "Monitor memory growth if >10% increase".to_string(),
            "Check throughput if <5k ops/sec".to_string(),
        ],
    };

    if let Ok(json) = serde_json::to_string_pretty(&report) {
        if let Err(e) = fs::write("regression_report.json", json) {
            eprintln!("Warning: Could not write regression report: {}", e);
        }
    }

    // Exit code
    if critical_regressions.is_empty() {
        std::process::exit(0)
    } else {
        std::process::exit(1)
    }
}

fn load_profiling_data(path: &str) -> Result<ProfilingData, String> {
    let content = fs::read_to_string(path).map_err(|e| format!("Failed to read file: {}", e))?;

    // Try parsing as JSON
    if let Ok(data) = serde_json::from_str::<serde_json::Value>(&content) {
        // Extract from nested structure if needed
        let profiling = data
            .get("profiling")
            .ok_or("No 'profiling' field found")?;

        let latency = profiling.get("latency").ok_or("No 'latency' field")?;
        let p50 = latency
            .get("p50_ms")
            .and_then(|v| v.as_f64())
            .ok_or("No 'p50_ms' field")?;
        let p95 = latency
            .get("p95_ms")
            .and_then(|v| v.as_f64())
            .ok_or("No 'p95_ms' field")?;
        let p99 = latency
            .get("p99_ms")
            .and_then(|v| v.as_f64())
            .ok_or("No 'p99_ms' field")?;
        let max = latency
            .get("max_ms")
            .and_then(|v| v.as_f64())
            .ok_or("No 'max_ms' field")?;

        let throughput = profiling
            .get("throughput")
            .and_then(|t| t.get("operations_per_second"))
            .and_then(|v| v.as_f64())
            .ok_or("No throughput")?;

        let memory = profiling
            .get("memory")
            .and_then(|m| m.get("mean_mb"))
            .and_then(|v| v.as_f64())
            .ok_or("No memory")?;

        Ok(ProfilingData {
            latency: LatencyMetrics {
                p50_ms: p50,
                p95_ms: p95,
                p99_ms: p99,
                max_ms: max,
            },
            throughput,
            memory_mb: memory,
        })
    } else {
        Err("Failed to parse JSON".to_string())
    }
}

fn calculate_change(baseline: &f64, current: &f64) -> f64 {
    if baseline == 0.0 {
        0.0
    } else {
        ((current - baseline) / baseline) * 100.0
    }
}

fn evaluate_regression(change: f64, threshold: f64) -> String {
    if change > threshold {
        "REGRESSION".to_string()
    } else if change < -threshold {
        "IMPROVEMENT".to_string()
    } else {
        "OK".to_string()
    }
}

fn print_metric(name: &str, baseline: f64, current: f64, change: f64, status: &str) {
    let status_icon = match status.as_str() {
        "REGRESSION" => "❌",
        "IMPROVEMENT" => "✅",
        _ => "⚪",
    };

    println!(
        "{} {} - baseline: {:.2}, current: {:.2}, change: {:+.2}%",
        status_icon, name, baseline, current, change
    );
}

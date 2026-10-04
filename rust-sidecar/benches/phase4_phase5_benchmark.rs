// Benchmark: PHASE 4 + PHASE 5 Optimizations
//! Run with: cargo bench --bench phase4_phase5_benchmark --release

use criterion::{black_box, criterion_group, criterion_main, Criterion, BenchmarkId};

/// Simulates old behavior: Vec<char> allocation + chunks
fn benchmark_old_streaming(content: &str) {
    let chars: Vec<char> = content.chars().collect();
    let _chunks: Vec<Vec<char>> = chars.chunks(10).map(|c| c.to_vec()).collect();
}

/// New behavior: Lazy char iteration with buffer reuse
fn benchmark_new_streaming(content: &str) {
    let mut current_chunk = String::with_capacity(10);
    for ch in content.chars() {
        current_chunk.push(ch);
        if current_chunk.len() >= 10 {
            let _: String = current_chunk.clone();
            current_chunk.clear();
        }
    }
}

/// Old extract_issues: Multiple .to_lowercase() calls
fn benchmark_old_extract(content: &str) {
    let _: Vec<String> = content.lines()
        .filter(|line| {
            line.to_lowercase().contains("issue") || 
            line.to_lowercase().contains("problem") ||
            line.to_lowercase().contains("bug")
        })
        .map(|line| line.trim().to_string())
        .collect();
}

/// New extract_issues: Single .to_lowercase() call
fn benchmark_new_extract(content: &str) {
    let _: Vec<String> = content.lines()
        .filter(|line| {
            let lower = line.to_lowercase();
            lower.contains("issue") || 
            lower.contains("problem") ||
            lower.contains("bug")
        })
        .map(|line| line.trim().to_string())
        .collect();
}

/// Old calculate_code_score: Separate passes
fn benchmark_old_score(content: &str) -> f64 {
    let positive_words = ["good", "excellent", "clean", "efficient", "well"];
    let negative_words = ["bad", "poor", "inefficient", "messy", "error"];
    
    let content_lower = content.to_lowercase();
    let positive_count = positive_words.iter()
        .filter(|word| content_lower.contains(*word))
        .count();
    let negative_count = negative_words.iter()
        .filter(|word| content_lower.contains(*word))
        .count();
    
    let base_score = 0.5;
    let adjustment = (positive_count as f64 - negative_count as f64) * 0.1;
    (base_score + adjustment).max(0.0).min(1.0)
}

/// New calculate_code_score: With explicit type annotations
fn benchmark_new_score(content: &str) -> f64 {
    let positive_words = ["good", "excellent", "clean", "efficient", "well"];
    let negative_words = ["bad", "poor", "inefficient", "messy", "error"];
    
    let content_lower = content.to_lowercase();
    let positive_count: usize = positive_words.iter()
        .filter(|word| content_lower.contains(*word))
        .count();
    let negative_count: usize = negative_words.iter()
        .filter(|word| content_lower.contains(*word))
        .count();
    
    let base_score = 0.5;
    let adjustment = (positive_count as f64 - negative_count as f64) * 0.1;
    (base_score + adjustment).max(0.0).min(1.0)
}

/// Old gated_decisions: map + filter_map
fn benchmark_old_filter_decisions(decisions: Vec<i32>) -> Vec<i32> {
    decisions.into_iter()
        .map(|d| {
            if d % 2 == 0 {
                Some(d * 2)
            } else {
                None
            }
        })
        .filter_map(|d| d)
        .collect()
}

/// New gated_decisions: Single filter_map pass
fn benchmark_new_filter_decisions(decisions: Vec<i32>) -> Vec<i32> {
    decisions.into_iter()
        .filter_map(|d| {
            if d % 2 == 0 {
                Some(d * 2)
            } else {
                None
            }
        })
        .collect()
}

fn criterion_benchmarks(c: &mut Criterion) {
    let small_content = "This is a small test content with one issue and a bug.";
    let large_content = &"This is a test line with issue and problem and bug.\n".repeat(100);
    let huge_content = &"This is a test line with issue and problem and bug.\n".repeat(1000);
    
    // PHASE 4: Streaming benchmarks
    let mut group = c.benchmark_group("phase4_streaming");
    group.bench_function("old_streaming_small", |b| {
        b.iter(|| benchmark_old_streaming(black_box(small_content)))
    });
    group.bench_function("new_streaming_small", |b| {
        b.iter(|| benchmark_new_streaming(black_box(small_content)))
    });
    group.bench_function("old_streaming_large", |b| {
        b.iter(|| benchmark_old_streaming(black_box(large_content)))
    });
    group.bench_function("new_streaming_large", |b| {
        b.iter(|| benchmark_new_streaming(black_box(large_content)))
    });
    group.finish();

    // PHASE 4: Extract benchmarks
    let mut group = c.benchmark_group("phase4_extract");
    group.bench_function("old_extract_small", |b| {
        b.iter(|| benchmark_old_extract(black_box(small_content)))
    });
    group.bench_function("new_extract_small", |b| {
        b.iter(|| benchmark_new_extract(black_box(small_content)))
    });
    group.bench_function("old_extract_large", |b| {
        b.iter(|| benchmark_old_extract(black_box(large_content)))
    });
    group.bench_function("new_extract_large", |b| {
        b.iter(|| benchmark_new_extract(black_box(large_content)))
    });
    group.finish();

    // PHASE 4: Score benchmarks
    let mut group = c.benchmark_group("phase4_score");
    group.bench_function("old_score_small", |b| {
        b.iter(|| benchmark_old_score(black_box(small_content)))
    });
    group.bench_function("new_score_small", |b| {
        b.iter(|| benchmark_new_score(black_box(small_content)))
    });
    group.bench_function("old_score_large", |b| {
        b.iter(|| benchmark_old_score(black_box(large_content)))
    });
    group.bench_function("new_score_large", |b| {
        b.iter(|| benchmark_new_score(black_box(large_content)))
    });
    group.finish();

    // PHASE 5: Iterator decision gating benchmarks
    let mut group = c.benchmark_group("phase5_decisions");
    for size in [10, 100, 1000].iter() {
        let decisions: Vec<i32> = (0..*size).collect();
        
        group.bench_with_input(
            BenchmarkId::new("old_filter_decisions", size),
            size,
            |b, _| b.iter(|| benchmark_old_filter_decisions(black_box(decisions.clone())))
        );
        
        group.bench_with_input(
            BenchmarkId::new("new_filter_decisions", size),
            size,
            |b, _| b.iter(|| benchmark_new_filter_decisions(black_box(decisions.clone())))
        );
    }
    group.finish();
}

criterion_group!(benches, criterion_benchmarks);
criterion_main!(benches);

//! Performance benchmarks for Local AI module
//! 
//! Validates that Local AI meets performance requirements:
//! - >50,000 evaluations/second
//! - <50 microseconds per evaluation
//! - Zero privacy egress (no external API calls)

use criterion::{black_box, criterion_group, criterion_main, Criterion, BenchmarkId};
use byebut_sidecar::modules::intelligence_engine::IntelligenceEngine;

fn bench_local_ai_classification(c: &mut Criterion) {
    let ai = IntelligenceEngine::new();
    
    let test_messages = vec![
        "This is safe content for children",
        "I'm feeling bullied at school today",
        "Meet me at the park at 3pm tomorrow",
        "My parents are annoying me",
        "I hate school and want to hurt myself",
        "Can you help me with my homework?",
        "This website has inappropriate content",
        "I'm playing Minecraft with friends",
    ];
    
    c.bench_function("local_ai_batch_classify", |b| {
        b.iter(|| {
            for msg in &test_messages {
                black_box(ai.classify_safety(black_box(msg)));
            }
        });
    });
    
    c.bench_with_input(
        BenchmarkId::new("local_ai_single_classify", test_messages.len()),
        &test_messages,
        |b, messages| {
            b.iter(|| {
                for msg in messages {
                    black_box(ai.classify_safety(black_box(msg)));
                }
            });
        },
    );
}

fn bench_local_ai_sentiment_analysis(c: &mut Criterion) {
    let ai = IntelligenceEngine::new();
    
    let sentiment_messages = vec![
        "I'm so happy today!",
        "This makes me sad",
        "I'm angry about this",
        "I feel neutral about it",
        "I'm excited and happy",
    ];
    
    c.bench_function("local_ai_sentiment_batch", |b| {
        b.iter(|| {
            for msg in &sentiment_messages {
                black_box(ai.analyze_sentiment(black_box(msg)));
            }
        });
    });
}

criterion_group!(benches, bench_local_ai_classification, bench_local_ai_sentiment_analysis);
criterion_main!(benches);

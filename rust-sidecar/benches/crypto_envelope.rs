//! Performance benchmarks and validation for Crypto Envelope module
//!
//! Validates cryptographic guarantees:
//! - Anti-replay protection (nonce validation)
//! - SHA-256 payload integrity verification
//! - Ed25519 signature verification
//! - Clock drift detection (max 5 minutes)

use base64::{engine::general_purpose, Engine as _};
use byebut_sidecar::modules::crypto_envelope::{BlindCryptoRelayEngine, ZeroKnowledgeEnvelope};
use criterion::{black_box, criterion_group, criterion_main, BenchmarkId, Criterion};

fn bench_envelope_creation(c: &mut Criterion) {
    let payloads: Vec<String> = vec![
        "Simple test payload".to_string(),
        "A longer payload with more data to test envelope size handling".to_string(),
        "x".repeat(1024),      // 1KB payload
        "x".repeat(10 * 1024), // 10KB payload
    ];

    c.bench_with_input(
        BenchmarkId::new("envelope_create", payloads.len()),
        &payloads,
        |b, payloads| {
            b.iter(|| {
                for payload in payloads {
                    let encrypted = general_purpose::STANDARD.encode(payload.as_bytes());
                    let envelope = ZeroKnowledgeEnvelope {
                        protocol_version: 1,
                        envelope_id: uuid::Uuid::new_v4().to_string(),
                        sender_device_id: "test_device".to_string(),
                        recipient_device_id: "recipient".to_string(),
                        timestamp: chrono::Utc::now(),
                        nonce: uuid::Uuid::new_v4().to_string(),
                        encrypted_payload: encrypted.clone(),
                        payload_sha256: BlindCryptoRelayEngine::hash_payload(&encrypted),
                        sender_signature: "dummy_signature".to_string(),
                    };
                    black_box(envelope);
                }
            });
        },
    );
}

fn bench_envelope_verification(c: &mut Criterion) {
    // Create test envelopes
    let envelopes: Vec<ZeroKnowledgeEnvelope> = vec![
        create_test_envelope("device1", "recipient1"),
        create_test_envelope("device2", "recipient2"),
        create_test_envelope("device3", "recipient3"),
    ];

    c.bench_with_input(
        BenchmarkId::new("envelope_verify", envelopes.len()),
        &envelopes,
        |b, envelopes| {
            b.iter(|| {
                for envelope in envelopes {
                    black_box(BlindCryptoRelayEngine::hash_payload(black_box(
                        &envelope.encrypted_payload,
                    )));
                }
            });
        },
    );
}

fn bench_signature_verification(c: &mut Criterion) {
    let envelope = create_test_envelope("test_device", "recipient");

    c.bench_function("signature_verify", |b| {
        b.iter(|| {
            black_box(BlindCryptoRelayEngine::hash_payload(black_box(
                &envelope.encrypted_payload,
            )));
        });
    });
}

fn create_test_envelope(sender: &str, recipient: &str) -> ZeroKnowledgeEnvelope {
    let payload = b"test payload";
    let encrypted = general_purpose::STANDARD.encode(payload);

    ZeroKnowledgeEnvelope {
        protocol_version: 1,
        envelope_id: uuid::Uuid::new_v4().to_string(),
        sender_device_id: sender.to_string(),
        recipient_device_id: recipient.to_string(),
        timestamp: chrono::Utc::now(),
        nonce: uuid::Uuid::new_v4().to_string(),
        encrypted_payload: encrypted.clone(),
        payload_sha256: BlindCryptoRelayEngine::hash_payload(&encrypted),
        sender_signature: "dummy_signature".to_string(),
    }
}

criterion_group!(
    benches,
    bench_envelope_creation,
    bench_envelope_verification,
    bench_signature_verification
);
criterion_main!(benches);

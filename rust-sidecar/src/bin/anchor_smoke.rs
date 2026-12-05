//! Smoke test for the L1 attestation anchor (StateDb.attestations).
//! Exercises insert → get-by-(kind,ref) → get-by-hash → hash recompute,
//! including idempotency. Run: cargo run --bin anchor_smoke

use byebut_sidecar::modules::blockchain::state_db::{attestation_hash, StateDb};

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn main() {
    let dir = std::env::temp_dir().join(format!("anchor_smoke_{}.db", std::process::id()));
    let _ = std::fs::remove_file(&dir);

    let db = StateDb::new(&dir).expect("open state db");

    let kind = "smoke_test";
    let ref_id = "ref-001";
    let payload = br#"{"hello":"world","n":42}"#;

    // 1. Insert
    let rec = db
        .insert_attestation(kind, ref_id, payload)
        .expect("insert attestation");
    println!(
        "inserted anchor_id={} hash={}",
        rec.anchor_id,
        hex_encode(&rec.hash)
    );

    // 2. Idempotent re-insert → same hash/anchor
    let rec2 = db
        .insert_attestation(kind, ref_id, payload)
        .expect("re-insert attestation");
    assert_eq!(
        rec.hash, rec2.hash,
        "idempotent insert must return same hash"
    );
    println!("idempotent re-insert OK (same hash)");

    // 3. Get by (kind, ref_id)
    let records = db.get_attestations(kind, ref_id).expect("get attestations");
    assert_eq!(records.len(), 1, "expected exactly 1 attestation (dedup)");
    assert_eq!(records[0].payload, payload);
    println!("get_by_(kind,ref) OK: count={}", records.len());

    // 4. Get by hash + recompute proof
    let hash_hex = hex_encode(&rec.hash);
    let by_hash = db
        .get_attestation_by_hash(&hash_hex)
        .expect("get by hash")
        .expect("attestation found by hash");
    let recomputed = attestation_hash(&by_hash.kind, &by_hash.ref_id, &by_hash.payload);
    assert_eq!(recomputed, by_hash.hash, "hash recompute must match");
    println!("verify-by-hash OK: valid={}", recomputed == by_hash.hash);

    // 5. Different payload → different hash → second record allowed
    let rec3 = db
        .insert_attestation(kind, ref_id, br#"{"hello":"world","n":43}"#)
        .expect("insert second payload");
    assert_ne!(rec.hash, rec3.hash);
    let records2 = db
        .get_attestations(kind, ref_id)
        .expect("get attestations 2");
    assert_eq!(records2.len(), 2);
    println!(
        "distinct payload → distinct hash OK (count={})",
        records2.len()
    );

    // 6. Missing ref → empty
    let none = db
        .get_attestations("smoke_test", "nope")
        .expect("get missing");
    assert!(none.is_empty());
    let missing = db
        .get_attestation_by_hash(&hex_encode(&[0u8; 32]))
        .expect("get missing hash");
    assert!(missing.is_none());
    println!("missing lookups OK");

    let _ = std::fs::remove_file(&dir);
    println!("ALL ATTESTATION SMOKE TESTS PASSED");
}

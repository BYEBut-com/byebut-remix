//! Control-flow shape fingerprints — rename-proof structural signal.
//!
//! Instead of tracking *which* functions are called (fragile under
//! renaming), each token in the source is classified into a small alphabet
//! of event classes — CALL, BRANCH, LOOP, RET, AWAIT, UNSAFE, LOCK, CONC,
//! CRYPTO, ERR — and 4-gram shingles of that class sequence are hashed.
//! Two codebases with the same control-flow skeleton collide even when
//! every identifier was renamed.

use sha2::{Digest, Sha256};
use std::collections::BTreeSet;

/// Event classes forming the flow alphabet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FlowClass {
    Call,
    Branch,
    Loop,
    Ret,
    Await,
    Unsafe,
    Lock,
    Conc,
    Crypto,
    Err,
}

impl FlowClass {
    fn tag(self) -> u8 {
        self as u8
    }
}

const KEYWORDS: &[(&str, FlowClass)] = &[
    // branch
    ("if", FlowClass::Branch),
    ("else", FlowClass::Branch),
    ("match", FlowClass::Branch),
    ("switch", FlowClass::Branch),
    ("case", FlowClass::Branch),
    ("when", FlowClass::Branch),
    ("elif", FlowClass::Branch),
    // loop
    ("for", FlowClass::Loop),
    ("while", FlowClass::Loop),
    ("loop", FlowClass::Loop),
    ("foreach", FlowClass::Loop),
    ("repeat", FlowClass::Loop),
    // return-ish
    ("return", FlowClass::Ret),
    ("break", FlowClass::Ret),
    ("continue", FlowClass::Ret),
    ("yield", FlowClass::Ret),
    // async
    ("await", FlowClass::Await),
    ("async", FlowClass::Await),
    // unsafe/system
    ("unsafe", FlowClass::Unsafe),
    // locking
    ("lock", FlowClass::Lock),
    ("mutex", FlowClass::Lock),
    ("semaphore", FlowClass::Lock),
    ("synchronized", FlowClass::Lock),
    // concurrency
    ("spawn", FlowClass::Conc),
    ("thread", FlowClass::Conc),
    ("goroutine", FlowClass::Conc),
    ("channel", FlowClass::Conc),
    ("atomic", FlowClass::Conc),
    ("parallel", FlowClass::Conc),
    ("concurrent", FlowClass::Conc),
    // errors
    ("try", FlowClass::Err),
    ("catch", FlowClass::Err),
    ("throw", FlowClass::Err),
    ("except", FlowClass::Err),
    ("panic", FlowClass::Err),
    ("unwrap", FlowClass::Err),
];

const CRYPTO_WORDS: &[&str] = &[
    "sha256", "sha2", "sha1", "sha512", "md5", "blake", "keccak", "aes", "hmac",
    "ed25519", "rsa", "ecdsa", "encrypt", "decrypt", "sign", "verify", "digest",
    "bcrypt", "argon", "pbkdf", "hkdf", "merkle", "cipher", "nonce", "hash",
];

fn classify(word: &str, followed_by_call: bool) -> Option<FlowClass> {
    let w = word.to_ascii_lowercase();
    for (kw, cls) in KEYWORDS {
        if w == *kw {
            return Some(*cls);
        }
    }
    for cw in CRYPTO_WORDS {
        // Exact match always counts; substring match only for distinctive
        // stems (len ≥ 5) so "design"/"signature" don't trip on "sign".
        if w == *cw || (cw.len() >= 5 && w.contains(cw)) {
            return Some(FlowClass::Crypto);
        }
    }
    if followed_by_call {
        return Some(FlowClass::Call);
    }
    None
}

/// Extract the class-event sequence for a source file.
fn class_sequence(content: &str) -> Vec<FlowClass> {
    let ident_re = regex::Regex::new(r"\b[A-Za-z_][A-Za-z0-9_]*\b").unwrap();
    let bytes = content.as_bytes();
    let mut seq = Vec::new();
    for m in ident_re.find_iter(content) {
        let word = m.as_str();
        // Check whether the identifier is immediately followed by `(` —
        // a call site. Skip whitespace/comments cheaply.
        let mut i = m.end();
        while i < bytes.len() && (bytes[i] as char).is_whitespace() {
            i += 1;
        }
        let is_call = i < bytes.len() && bytes[i] == b'(';
        if let Some(cls) = classify(word, is_call) {
            seq.push(cls);
        }
    }
    seq
}

/// Hash a window of class tags into a u64.
fn hash_window(tags: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for t in tags {
        h ^= *t as u64;
        h = h.wrapping_mul(0x100000001b3);
        h ^= 0x9e3779b97f4a7c15;
        h = h.rotate_left(13);
    }
    h
}

/// 4-gram shingles of the control-flow class sequence for one file.
///
/// Returns a set of u64 hashes — codebase fingerprints union these across
/// files. Rename-proof: no identifiers survive, only event classes.
pub fn file_flow_shingles(content: &str) -> BTreeSet<u64> {
    let seq = class_sequence(content);
    let mut out = BTreeSet::new();
    if seq.len() < 4 {
        // Short sequences still contribute: pad-truncated windows.
        if !seq.is_empty() {
            let tags: Vec<u8> = seq.iter().map(|c| c.tag()).collect();
            out.insert(hash_window(&tags));
        }
        return out;
    }
    for w in seq.windows(4) {
        let tags: Vec<u8> = w.iter().map(|c| c.tag()).collect();
        out.insert(hash_window(&tags));
    }
    out
}

/// Convenience: hex-encoded shingles for serialization/reporting.
pub fn file_flow_shingles_hex(content: &str) -> Vec<String> {
    file_flow_shingles(content)
        .iter()
        .map(|h| hex::encode(Sha256::digest(h.to_le_bytes())))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_structure_different_names_collide() {
        let a = "fn alpha() { if x { for i in y { call_one() } } return sha256(d) }";
        let b = "fn beta() { if p { for j in q { call_two() } } return sha256(e) }";
        assert_eq!(file_flow_shingles(a), file_flow_shingles(b));
    }

    #[test]
    fn different_structure_diverges() {
        let a = "fn f() { if x { call() } }";
        let b = "fn f() { while x { call() } unsafe { spawn() } }";
        assert_ne!(file_flow_shingles(a), file_flow_shingles(b));
    }

    #[test]
    fn keywords_classified() {
        let seq = class_sequence("if a { for b { return await lock() foo() } }");
        assert!(seq.contains(&FlowClass::Branch));
        assert!(seq.contains(&FlowClass::Loop));
        assert!(seq.contains(&FlowClass::Await));
        assert!(seq.contains(&FlowClass::Lock)); // `lock` keyword wins over call
        assert!(seq.contains(&FlowClass::Call)); // `foo(` is a plain call
    }
}

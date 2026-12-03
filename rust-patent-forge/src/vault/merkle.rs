//! SHA-256 Merkle tree over ingested file content hashes.
//!
//! Leaves are `(rel_path, content_sha256)` pairs already sorted by path.
//! Each leaf is `SHA-256("PF-LEAF" || rel_path || content_hash)`; each
//! internal node is `SHA-256(left || right)`. An odd node is promoted
//! unchanged to the next level (Bitcoin-style).

use sha2::{Digest, Sha256};

const LEAF_PREFIX: &[u8] = b"PF-LEAF";
const NODE_PREFIX: &[u8] = b"PF-NODE";

fn sha256(data: &[u8]) -> [u8; 32] {
    let mut out = [0u8; 32];
    out.copy_from_slice(&Sha256::digest(data));
    out
}

fn leaf_hash(rel_path: &str, content_hash: &[u8; 32]) -> [u8; 32] {
    let mut buf = Vec::with_capacity(LEAF_PREFIX.len() + rel_path.len() + 32);
    buf.extend_from_slice(LEAF_PREFIX);
    buf.extend_from_slice(rel_path.as_bytes());
    buf.extend_from_slice(content_hash);
    sha256(&buf)
}

fn node_hash(left: &[u8; 32], right: &[u8; 32]) -> [u8; 32] {
    let mut buf = Vec::with_capacity(NODE_PREFIX.len() + 64);
    buf.extend_from_slice(NODE_PREFIX);
    buf.extend_from_slice(left);
    buf.extend_from_slice(right);
    sha256(&buf)
}

/// Compute the merkle root for `(rel_path, content_hash)` leaves.
///
/// Input order does not matter: leaves are sorted by `rel_path` internally.
/// Returns `[0; 32]` for an empty set.
pub fn merkle_root(leaves: &[(String, [u8; 32])]) -> [u8; 32] {
    if leaves.is_empty() {
        return [0u8; 32];
    }

    let mut level: Vec<[u8; 32]> = {
        let mut sorted: Vec<&(String, [u8; 32])> = leaves.iter().collect();
        sorted.sort_by(|a, b| a.0.cmp(&b.0));
        sorted.iter().map(|(p, h)| leaf_hash(p, h)).collect()
    };

    while level.len() > 1 {
        let mut next = Vec::with_capacity(level.len().div_ceil(2));
        let mut iter = level.chunks_exact(2);
        for pair in &mut iter {
            next.push(node_hash(&pair[0], &pair[1]));
        }
        if let Some(&odd) = iter.remainder().first() {
            next.push(odd);
        }
        level = next;
    }

    level[0]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn h(byte: u8) -> [u8; 32] {
        [byte; 32]
    }

    #[test]
    fn deterministic_regardless_of_order() {
        let a = vec![
            ("b.rs".to_string(), h(2)),
            ("a.rs".to_string(), h(1)),
            ("c.rs".to_string(), h(3)),
        ];
        let mut shuffled = a.clone();
        shuffled.reverse();
        assert_eq!(merkle_root(&a), merkle_root(&shuffled));
    }

    #[test]
    fn single_leaf_root() {
        let root = merkle_root(&[("only.rs".to_string(), h(9))]);
        assert_ne!(root, [0u8; 32]);
    }

    #[test]
    fn empty_is_zero() {
        assert_eq!(merkle_root(&[]), [0u8; 32]);
    }

    #[test]
    fn odd_leaf_count_works() {
        let leaves: Vec<(String, [u8; 32])> = (0..5)
            .map(|i| (format!("f{i}.rs"), h(i as u8)))
            .collect();
        let root = merkle_root(&leaves);
        assert_ne!(root, [0u8; 32]);
    }
}

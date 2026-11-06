//! Post-Quantum Lattice-Based Cryptography Module
//!
//! Implements post-quantum cryptographic primitives based on Ring Learning With Errors (Ring-LWE)
//! and Module Lattice structures (inspired by NIST FIPS 203 ML-KEM / CRYSTALS-Kyber and FIPS 204 ML-DSA).
//!
//! Moved from rust-sidecar to rust-shared-modules for access by all sidecars (2026-11-02)

mod lattice;

pub use lattice::*;

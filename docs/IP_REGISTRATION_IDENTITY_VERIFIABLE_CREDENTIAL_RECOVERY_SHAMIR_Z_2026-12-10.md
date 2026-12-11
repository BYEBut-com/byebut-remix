# IP Registration — System and method for auth-identity-request with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `identity,verifiable_credential,recovery,shamir,zkp,nullifier,web_attestation`

## Priority Anchor

- **Merkle root (SHA-256)**: `9052cb54ad5dca705239ceaa57778e568a72236a8c052911f4fa1c7b9f23f9a4`
- **Sealed at**: 2026-12-10T11:35:50.508913200+00:00
- **Files covered**: 1 (34024 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to auth-identity-request implemented across 25 source units in 1 file(s) under `identity,verifiable_credential,recovery,shamir,zkp,nullifier,web_attestation`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.97) and classified under CPC/IPC (G06F 11/14, G06F 11/36, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `identity,verifiable_credential,recovery,shamir,zkp,nullifier,web_attestation`: 25 public-layer invariants whose aggregate novelty score is 0.71, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for auth-identity-request (a) performing create auth request; (b) performing create persona; (c) performing get auth request; (d) performing respond auth request; (e) performing setup identity; (f) performing get identity; and (g) performing create presentation

2. A system for auth-identity-request comprising (a) a struct `RecoveryConfig`; (b) a struct `UserIdentity`; (c) a struct `Persona`; (d) a enum `AuthRequestStatus`; (e) a struct `AuthRequest`; (f) a struct `RecoveryEscrow`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for auth-identity-request

4. The method of claim 1, wherein the method further comprises a struct `RecoveryConfig` implemented in rust source (`mod.rs`), operative features including recovery, config

5. The method of claim 1, wherein the method further comprises a struct `UserIdentity` implemented in rust source (`mod.rs`), operative features including user, identity

6. The method of claim 1, wherein the method further comprises a struct `Persona` implemented in rust source (`mod.rs`), operative features including persona

7. The method of claim 1, wherein the method further comprises a enum `AuthRequestStatus` implemented in rust source (`mod.rs`), operative features including auth, request, status

8. The method of claim 1, wherein the method further comprises a struct `AuthRequest` implemented in rust source (`mod.rs`), operative features including auth, request

9. The method of claim 1, wherein the method further comprises a struct `RecoveryEscrow` implemented in rust source (`mod.rs`), operative features including recovery, escrow

10. The system of claim 2, wherein the system further comprises a struct `RecoveryConfig` (`mod.rs`)

11. The system of claim 2, wherein the system further comprises a struct `UserIdentity` (`mod.rs`)

12. The system of claim 2, wherein the system further comprises a struct `Persona` (`mod.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.972
- Novelty delta (semantic): 0.865
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

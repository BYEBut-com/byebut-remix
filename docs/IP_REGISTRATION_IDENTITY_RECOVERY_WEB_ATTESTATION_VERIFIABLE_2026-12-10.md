# IP Registration — System and method for recovery-identity-request with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `identity,recovery,web_attestation,verifiable`

## Priority Anchor

- **Merkle root (SHA-256)**: `37c1769f08e34575fbaca6672c6403ed978eb9fb9a570ec3c30f4fc300f8c106`
- **Sealed at**: 2026-12-10T11:44:33.306543500+00:00
- **Files covered**: 265 (5265403 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to recovery-identity-request implemented across 88 source units in 5 file(s) under `identity,recovery,web_attestation,verifiable`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (G06F 11/14, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `identity,recovery,web_attestation,verifiable`: 88 public-layer invariants whose aggregate novelty score is 0.48, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for recovery-identity-request (a) performing create auth request; (b) performing get auth request; (c) performing respond auth request; (d) performing setup identity; (e) performing get identity; (f) performing create persona; and (g) performing create presentation

2. A system for recovery-identity-request comprising (a) a struct `RecoveryConfig`; (b) a struct `UserIdentity`; (c) a struct `Persona`; (d) a enum `AuthRequestStatus`; (e) a struct `AuthRequest`; (f) a struct `RecoveryEscrow`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for recovery-identity-request

4. The method of claim 1, wherein the method further comprises a struct `RecoveryConfig` implemented in rust source (`identity/mod.rs`), operative features including recovery, config

5. The method of claim 1, wherein the method further comprises a struct `UserIdentity` implemented in rust source (`identity/mod.rs`), operative features including user, identity

6. The method of claim 1, wherein the method further comprises a struct `Persona` implemented in rust source (`identity/mod.rs`), operative features including persona

7. The method of claim 1, wherein the method further comprises a enum `AuthRequestStatus` implemented in rust source (`identity/mod.rs`), operative features including auth, request, status

8. The method of claim 1, wherein the method further comprises a struct `AuthRequest` implemented in rust source (`identity/mod.rs`), operative features including auth, request

9. The method of claim 1, wherein the method further comprises a struct `RecoveryEscrow` implemented in rust source (`identity/mod.rs`), operative features including recovery, escrow

10. The system of claim 2, wherein the system further comprises a struct `RecoveryConfig` (`identity/mod.rs`)

11. The system of claim 2, wherein the system further comprises a struct `UserIdentity` (`identity/mod.rs`)

12. The system of claim 2, wherein the system further comprises a struct `Persona` (`identity/mod.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.981
- Novelty delta (semantic): 0.860
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

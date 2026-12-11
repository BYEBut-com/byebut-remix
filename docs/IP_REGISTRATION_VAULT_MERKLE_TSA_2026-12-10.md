# IP Registration — System and method for merkle-timestamp-root with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `vault,merkle,tsa`

## Priority Anchor

- **Merkle root (SHA-256)**: `d040099bbbe46ade9e62ff84c86a98f6482b39fd00c4cde057e89768327746d0`
- **Sealed at**: 2026-12-10T11:14:15.860617900+00:00
- **Files covered**: 33 (269049 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to merkle-timestamp-root implemented across 14 source units in 4 file(s) under `vault,merkle,tsa`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (G06F 11/30, G06F 11/34, G06F 16/30, G06F 18/23, G06F 21/55, G06F 8/30, G06F 8/70, G06K 9/62, G06Q 20/00, G06Q 50/18, G06T 15/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `vault,merkle,tsa`: 14 public-layer invariants whose aggregate novelty score is 0.47, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for merkle-timestamp-root (a) performing build timestamp req; (b) performing merkle root; (c) performing merkle root for; (d) performing request timestamp; (e) performing imprint for; (f) performing seal repo; and (g) performing ledger path

2. A system for merkle-timestamp-root comprising (a) a struct `TsaInfo`; (b) a struct `SealRecord`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for merkle-timestamp-root

4. The method of claim 1, wherein the method further comprises a function `build_timestamp_req` implemented in rust source (`src/vault/tsa.rs`), documented as "TimeStampReq ::= SEQUENCE { version        INTEGER { v1(1) }, messageImprint MessageImprint, certReq        BOOLEAN { TRUE } } MessageImprint ::= SEQUENCE { has"

5. The method of claim 1, wherein the method further comprises a function `request_timestamp` implemented in rust source (`src/vault/tsa.rs`), documented as "POST a `TimeStampReq` to `tsa_url` and return the raw `TimeStampResp` bytes. Network access happens only when this function is explicitly invoked."

6. The method of claim 1, wherein the method further comprises a function `imprint_for` implemented in rust source (`src/vault/tsa.rs`), documented as "Convenience: hash arbitrary bytes and build the request (exposed for tests)."

7. The method of claim 1, wherein the method further comprises a struct `TsaInfo` implemented in rust source (`src/vault/tsa.rs`), operative features including tsa, info

8. The method of claim 1, wherein the method further comprises a function `merkle_root` implemented in rust source (`src/vault/merkle.rs`), documented as "Compute the merkle root for `(rel_path, content_hash)` leaves. Input order does not matter: leaves are sorted by `rel_path` internally. Returns `[0; 32]` for an"

9. The method of claim 1, wherein the method further comprises a module `ledger` implemented in rust source (`src/vault/mod.rs`), operative features including ledger

10. The system of claim 2, wherein the system further comprises a struct `TsaInfo` (`src/vault/tsa.rs`)

11. The system of claim 2, wherein the system further comprises a struct `SealRecord` (`src/vault/mod.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.982
- Novelty delta (semantic): 0.849
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

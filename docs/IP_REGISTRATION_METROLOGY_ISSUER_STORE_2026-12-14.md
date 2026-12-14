# IP Registration — System and method for list-issuer-point with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-14
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `metrology,issuer_store`

## Priority Anchor

- **Merkle root (SHA-256)**: `ba6947922db19c5ccaed368f2b02087c34dc30f4ca0260876f555779eff5b9bb`
- **Sealed at**: 2026-12-14T05:12:11.823791+00:00
- **Files covered**: 4259 (43342397 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to list-issuer-point implemented across 52 source units in 4 file(s) under `metrology,issuer_store`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `metrology,issuer_store`: 52 public-layer invariants whose aggregate novelty score is 0.57, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for list-issuer-point (a) performing set issuer status; (b) performing set accreditation status; (c) performing create issuer; (d) performing get issuer; (e) performing list issuers; (f) performing issuer id by did; and (g) performing add accreditation

2. A system for list-issuer-point comprising (a) a struct `IssuerStore`; (b) a enum `DecisionRule`; (d) a enum `PointStatus`; (f) a enum `Verdict`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for list-issuer-point

4. The method of claim 1, wherein the method further comprises a struct `IssuerStore` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), operative features including issuer, store

5. The method of claim 1, wherein the method further comprises a function `db` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), documented as "Store global. None = modo degradado (DB inaccesible)."

6. The method of claim 1, wherein the method further comprises a function `create_issuer` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), operative features including create, issuer

7. The method of claim 1, wherein the method further comprises a function `get_issuer` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), operative features including get, issuer

8. The method of claim 1, wherein the method further comprises a function `list_issuers` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), operative features including list, issuers

9. The method of claim 1, wherein the method further comprises a function `issuer_id_by_did` implemented in rust source (`rust-prediction-sidecar/src/api/issuer_store.rs`), documented as "issuer_id por DID (helper interno para verify)."

10. The system of claim 2, wherein the system further comprises a struct `IssuerStore` (`rust-prediction-sidecar/src/api/issuer_store.rs`)

11. The system of claim 2, wherein the system further comprises a impl `DecisionRule` (`rust-prediction-sidecar/src/api/metrology_engine.rs`)

12. The system of claim 2, wherein the system further comprises a impl `PointStatus` (`rust-prediction-sidecar/src/api/metrology_engine.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.985
- Novelty delta (semantic): 0.861
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

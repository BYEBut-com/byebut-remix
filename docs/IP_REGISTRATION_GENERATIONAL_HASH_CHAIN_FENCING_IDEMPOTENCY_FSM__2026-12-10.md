# IP Registration — System and method for chain-hash-clock with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `generational,hash_chain,fencing,idempotency,fsm,provenance`

## Priority Anchor

- **Merkle root (SHA-256)**: `f1644aff2b6d9912baa1496f39ee2136e69fce9104e6323e4958fc676930d74b`
- **Sealed at**: 2026-12-10T11:44:47.549380+00:00
- **Files covered**: 26 (274437 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to chain-hash-clock implemented across 137 source units in 6 file(s) under `generational,hash_chain,fencing,idempotency,fsm,provenance`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (G06F 11/34, G06F 16/22, G06F 16/245, G06F 21/55, G06F 8/30, G06F 9/50, G06F 9/54, G06N 20/00, G06Q 20/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `generational,hash_chain,fencing,idempotency,fsm,provenance`: 137 public-layer invariants whose aggregate novelty score is 0.51, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for chain-hash-clock (a) performing chain from jsonl lines; (b) performing genesis hash; (c) performing hash payload; (d) performing to jsonl line; (e) performing from jsonl line; (f) performing epoch; and (g) performing with clock

2. A system for chain-hash-clock comprising (a) a impl `InFlight<V>`; (b) a enum `BeginResult`; (c) a impl `Entry<V>`; (d) a struct `IdempotencyStore`; (e) a impl `IdempotencyStore<K, V>`; (f) a struct `HashChainEntry`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for chain-hash-clock

4. The method of claim 1, wherein the method further comprises a impl `InFlight<V>` implemented in rust source (`idempotency.rs`), operative features including in, flight, <

5. The method of claim 1, wherein the method further comprises a enum `BeginResult` implemented in rust source (`idempotency.rs`), operative features including begin, result

6. The method of claim 1, wherein the method further comprises a impl `Entry<V>` implemented in rust source (`idempotency.rs`), operative features including entry, <, v

7. The method of claim 1, wherein the method further comprises a method `is_expired` implemented in rust source (`idempotency.rs`), operative features including is, expired

8. The method of claim 1, wherein the method further comprises a struct `IdempotencyStore` implemented in rust source (`idempotency.rs`), documented as "Store run-once por key. `V` debe ser `Clone` (los waiters comparten el resultado) + `Send + Sync + 'static` para uso async."

9. The method of claim 1, wherein the method further comprises a impl `IdempotencyStore<K, V>` implemented in rust source (`idempotency.rs`), operative features including idempotency, store, <

10. The system of claim 2, wherein the system further comprises a impl `InFlight<V>` (`idempotency.rs`)

11. The system of claim 2, wherein the system further comprises a impl `Entry<V>` (`idempotency.rs`)

12. The system of claim 2, wherein the system further comprises a struct `IdempotencyStore` (`idempotency.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.993
- Novelty delta (semantic): 0.861
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

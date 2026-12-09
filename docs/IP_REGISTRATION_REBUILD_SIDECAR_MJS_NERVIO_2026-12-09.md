# IP Registration — System and method for nervio-path-emit with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-09
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `rebuild-sidecar.mjs,nervio`

## Priority Anchor

- **Merkle root (SHA-256)**: `f9e70b7b5e5f791bc5386cf6725022250b2fb1269ab840c5759043557ae2a83b`
- **Sealed at**: 2026-12-09T10:40:37.733053600+00:00
- **Files covered**: 4105 (41817221 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to nervio-path-emit implemented across 305 source units in 29 file(s) under `rebuild-sidecar.mjs,nervio`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `rebuild-sidecar.mjs,nervio`: 305 public-layer invariants whose aggregate novelty score is 0.47, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for nervio-path-emit (a) performing events path; (b) performing handoff path; (c) performing emit event; (d) performing emit event with decisions; (e) performing emit boot event; and (f) performing emit adjust event

2. A system for nervio-path-emit comprising (a) a struct `NervioBridgeError`; (b) a struct `NervioBridge`; (d) a struct `NervioConfig`; (e) a struct `Project`; (f) a struct `Verify`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for nervio-path-emit

4. The method of claim 1, wherein the method further comprises a struct `NervioBridgeError` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), operative features including nervio, bridge, error

5. The method of claim 1, wherein the method further comprises a struct `NervioBridge` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), documented as "Bridge de eventos Nervio sobre el crate `nervio`. Estado: un único `System` (config + body + graph + commitments + kill switch + events en memoria acotada a 10k"

6. The method of claim 1, wherein the method further comprises a impl `NervioBridge` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), operative features including nervio, bridge

7. The method of claim 1, wherein the method further comprises a method `open` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), documented as "Abre el `System` si todavía no está abierto. Idempotente."

8. The method of claim 1, wherein the method further comprises a method `emit_event` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), documented as "Persiste un `nervio::Event` arbitrario y corre la médula. API pública para emisores que necesitan `EventKind::Custom` o notes estructuradas (ej. el interceptor "

9. The method of claim 1, wherein the method further comprises a method `emit_event_with_decisions` implemented in rust source (`rust-sidecar/src/nervio_bridge.rs`), documented as "Igual que `emit_event` pero devuelve las `Decision` de la médula — lo usa `POST /api/swarm/nervio/event` para que gates (ej. el nervio_hook del enjambre autónom"

10. The system of claim 2, wherein the system further comprises a struct `NervioBridgeError` (`rust-sidecar/src/nervio_bridge.rs`)

11. The system of claim 2, wherein the system further comprises a struct `NervioBridge` (`rust-sidecar/src/nervio_bridge.rs`)

12. The system of claim 2, wherein the system further comprises a impl `NervioBridge` (`rust-sidecar/src/nervio_bridge.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.985
- Novelty delta (semantic): 0.861
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

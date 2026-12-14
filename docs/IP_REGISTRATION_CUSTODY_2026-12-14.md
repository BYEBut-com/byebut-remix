# IP Registration — System and method for hash-custody-chain with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-14
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `custody`

## Priority Anchor

- **Merkle root (SHA-256)**: `f511aada32917ac860684b1e4904fdd2c36b33a43e07353c3c070fd5f9209655`
- **Sealed at**: 2026-12-14T05:20:22.980685600+00:00
- **Files covered**: 4260 (43357456 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to hash-custody-chain implemented across 52 source units in 2 file(s) under `custody`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `custody`: 52 public-layer invariants whose aggregate novelty score is 0.72, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for hash-custody-chain (a) performing expectedPrevHash; (b) performing computePayloadHash; (c) performing prevHash; (d) performing payloadHash; (e) performing expectedPrev; (f) performing genesisHash; and (g) performing computeEventHash

2. A system for hash-custody-chain comprising (a) a interface `CustodyEventInput`; (b) a interface `ChainEvent`; (c) a interface `StateCheck`; (d) a interface `Anomaly`; (e) a interface `VerifyResult`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for hash-custody-chain

4. The method of claim 1, wherein the method further comprises a function `EVENT_TYPES` implemented in typescript source (`server/services/custodyChain.ts`), operative features including event, types

5. The method of claim 1, wherein the method further comprises a typealias `CustodyEventType` implemented in typescript source (`server/services/custodyChain.ts`), operative features including custody, event, type

6. The method of claim 1, wherein the method further comprises a function `SECTIONS` implemented in typescript source (`server/services/custodyChain.ts`), operative features including sections

7. The method of claim 1, wherein the method further comprises a typealias `CustodySection` implemented in typescript source (`server/services/custodyChain.ts`), operative features including custody, section

8. The method of claim 1, wherein the method further comprises a function `SHIPMENT_STATUSES` implemented in typescript source (`server/services/custodyChain.ts`), operative features including shipment, statuses

9. The method of claim 1, wherein the method further comprises a typealias `ShipmentStatus` implemented in typescript source (`server/services/custodyChain.ts`), operative features including shipment, status

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.985
- Novelty delta (semantic): 0.861
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

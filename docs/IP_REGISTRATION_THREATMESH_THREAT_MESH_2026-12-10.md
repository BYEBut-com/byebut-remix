# IP Registration — System and method for alert-mesh-threat with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `threatMesh,threat_mesh`

## Priority Anchor

- **Merkle root (SHA-256)**: `f0929be77ad75dc930e05fb3e9d6f1c938d9f4aca7764a82f12cc08b3b5e7fb1`
- **Sealed at**: 2026-12-10T12:22:32.891172600+00:00
- **Files covered**: 252 (2697990 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to alert-mesh-threat implemented across 36 source units in 1 file(s) under `threatMesh,threat_mesh`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/50, G06F 9/54, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `threatMesh,threat_mesh`: 36 public-layer invariants whose aggregate novelty score is 0.79, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for alert-mesh-threat (a) performing checkMeshKey; (b) performing ingestAlert; (c) performing getNodeIdentity; (d) performing getNodeId; (e) performing signAlert; (f) performing verifyAlert; and (g) performing listAlerts

2. A system for alert-mesh-threat comprising (a) a interface `ThreatAlert`; (b) a interface `IngestResult`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for alert-mesh-threat

4. The method of claim 1, wherein the method further comprises a typealias `ThreatSeverity` implemented in typescript source (`threatMesh.ts`), operative features including threat, severity

5. The method of claim 1, wherein the method further comprises a typealias `ThreatKind` implemented in typescript source (`threatMesh.ts`), operative features including threat, kind

6. The method of claim 1, wherein the method further comprises a interface `ThreatAlert` implemented in typescript source (`threatMesh.ts`), operative features including threat, alert

7. The method of claim 1, wherein the method further comprises a function `getNodeIdentity` implemented in typescript source (`threatMesh.ts`), operative features including get, node, identity

8. The method of claim 1, wherein the method further comprises a function `getNodeId` implemented in typescript source (`threatMesh.ts`), operative features including get, node, id

9. The method of claim 1, wherein the method further comprises a function `signAlert` implemented in typescript source (`threatMesh.ts`), operative features including sign, alert

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.990
- Novelty delta (semantic): 0.869
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

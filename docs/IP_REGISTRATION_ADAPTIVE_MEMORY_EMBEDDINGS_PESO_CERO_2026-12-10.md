# IP Registration — System and method for consult-distill-json with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `adaptive_memory,embeddings,peso_cero`

## Priority Anchor

- **Merkle root (SHA-256)**: `06240d5f1277dca60d410546d9a08dacf2a2bf8b17fb61578ba8a15078fbfb2d`
- **Sealed at**: 2026-12-10T12:22:13.620252200+00:00
- **Files covered**: 7 (218049 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to consult-distill-json implemented across 3 source units in 1 file(s) under `adaptive_memory,embeddings,peso_cero`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (G06F 11/30, G06F 16/21, G06F 16/22, G06F 16/30, G06F 8/30, G06F 8/70, G06N 20/00, G06Q 20/00, H04L 67/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `adaptive_memory,embeddings,peso_cero`: 3 public-layer invariants whose aggregate novelty score is 0.48, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for consult-distill-json (a) performing maybe distill; (b) performing status json; and (c) performing consult

2. A system for consult-distill-json comprising (a) a processing engine

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for consult-distill-json

4. The method of claim 1, wherein the method further comprises a function `consult` implemented in rust source (`adaptive_memory.rs`), documented as "Consulta la Adaptive Memory. Devuelve `Some(output)` solo en modo `live` con hit >= threshold. En `shadow` loguea el hit hipotético y devuelve `None` (el flujo "

5. The method of claim 1, wherein the method further comprises a function `maybe_distill` implemented in rust source (`adaptive_memory.rs`), documented as "Tras una respuesta del LLM en cache-miss, decide si el par (query → output) merece re-ingestarse al battery. Solo actúa con `BYEBUT_AM_DISTILL=on` y caller en `"

6. The method of claim 1, wherein the method further comprises a function `status_json` implemented in rust source (`adaptive_memory.rs`), documented as "Estado del Adaptive Memory para endpoints de observabilidad."

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.977
- Novelty delta (semantic): 0.841
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

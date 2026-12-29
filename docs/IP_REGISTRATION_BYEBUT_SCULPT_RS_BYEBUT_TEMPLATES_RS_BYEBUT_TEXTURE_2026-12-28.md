# IP Registration — System and method for script-generate-params with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-28
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `byebut_sculpt.rs,byebut_templates.rs,byebut_textures.rs,byebut_scene.rs,byebut_cad.rs,byebut_integration_tests.rs,three_d_gen.rs,model3d-generation.ts,Model3DViewer.tsx,showcase/models/page.tsx,preview_server.py`

## Priority Anchor

- **Merkle root (SHA-256)**: `de505b0d2ac80060d01d9aa9192d0d58230f07a9ae1dddf98d77155a21cdc0dd`
- **Sealed at**: 2026-12-28T06:00:40.112094100+00:00
- **Files covered**: 5012 (78093852 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to script-generate-params implemented across 147 source units in 9 file(s) under `byebut_sculpt.rs,byebut_templates.rs,byebut_textures.rs,byebut_scene.rs,byebut_cad.rs,byebut_integration_tests.rs,three_d_gen.rs,model3d-generation.ts,Model3DViewer.tsx,showcase/models/page.tsx,preview_server.py`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.97) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `byebut_sculpt.rs,byebut_templates.rs,byebut_textures.rs,byebut_scene.rs,byebut_cad.rs,byebut_integration_tests.rs,three_d_gen.rs,model3d-generation.ts,Model3DViewer.tsx,showcase/models/page.tsx,preview_server.py`: 147 public-layer invariants whose aggregate novelty score is 0.38, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for script-generate-params (a) performing generate gear script; (b) performing generate pipe script; (c) performing generate support script; (d) performing generate cabinet script; (e) performing generate shaft script; (f) performing generate bearing script; and (g) performing generate spring script

2. A system for script-generate-params comprising (a) a enum `CADPartType`; (b) a struct `GearParams`; (c) a struct `PipeParams`; (d) a struct `SupportParams`; (e) a struct `CabinetParams`; (f) a struct `ShaftParams`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for script-generate-params

4. The method of claim 1, wherein the method further comprises a enum `CADPartType` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including cad, part, type

5. The method of claim 1, wherein the method further comprises a struct `GearParams` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including gear, params

6. The method of claim 1, wherein the method further comprises a struct `PipeParams` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including pipe, params

7. The method of claim 1, wherein the method further comprises a struct `SupportParams` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including support, params

8. The method of claim 1, wherein the method further comprises a struct `CabinetParams` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including cabinet, params

9. The method of claim 1, wherein the method further comprises a struct `ShaftParams` implemented in rust source (`rust-media-sidecar/src/modules/byebut_cad.rs`), operative features including shaft, params

10. The system of claim 2, wherein the system further comprises a struct `GearParams` (`rust-media-sidecar/src/modules/byebut_cad.rs`)

11. The system of claim 2, wherein the system further comprises a struct `PipeParams` (`rust-media-sidecar/src/modules/byebut_cad.rs`)

12. The system of claim 2, wherein the system further comprises a struct `SupportParams` (`rust-media-sidecar/src/modules/byebut_cad.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.969
- Novelty delta (semantic): 0.766
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

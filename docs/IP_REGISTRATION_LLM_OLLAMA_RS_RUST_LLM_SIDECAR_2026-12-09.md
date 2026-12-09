# IP Registration — System and method for generate-model-session with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-09
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `llm/ollama.rs,rust-llm-sidecar`

## Priority Anchor

- **Merkle root (SHA-256)**: `f9e70b7b5e5f791bc5386cf6725022250b2fb1269ab840c5759043557ae2a83b`
- **Sealed at**: 2026-12-09T10:43:00.268346500+00:00
- **Files covered**: 4105 (41817221 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to generate-model-session implemented across 139 source units in 11 file(s) under `llm/ollama.rs,rust-llm-sidecar`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/20, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 18/2433, G06F 21/55, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 3/00, G06N 5/04, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/00, H04L 9/14, H04L 9/32, H04N 7/18), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `llm/ollama.rs,rust-llm-sidecar`: 139 public-layer invariants whose aggregate novelty score is 0.63, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for generate-model-session (a) performing auth required; (b) performing auth ctx; (c) performing auth guard; (d) performing generate; (e) performing chat; (f) performing admin create key; and (g) performing admin list keys

2. A system for generate-model-session comprising (a) a struct `AuthCtx`; (b) a struct `GenerateOptions`; (c) a struct `GenerateReq`; (d) a struct `ChatMessage`; (e) a struct `ChatReq`; (f) a struct `EmbedReq`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for generate-model-session

4. The method of claim 1, wherein the method further comprises a struct `AuthCtx` implemented in rust source (`rust-llm-sidecar/src/api.rs`), operative features including auth, ctx

5. The method of claim 1, wherein the method further comprises a function `resolve_plan` implemented in rust source (`rust-llm-sidecar/src/api.rs`), documented as "Resuelve key → plan. DB gana sobre env. None = key inválida."

6. The method of claim 1, wherein the method further comprises a function `auth_required` implemented in rust source (`rust-llm-sidecar/src/api.rs`), documented as "¿Hay autenticación configurada? (env o DB con keys)"

7. The method of claim 1, wherein the method further comprises a function `auth_ctx` implemented in rust source (`rust-llm-sidecar/src/api.rs`), operative features including auth, ctx

8. The method of claim 1, wherein the method further comprises a function `auth_guard` implemented in rust source (`rust-llm-sidecar/src/api.rs`), documented as "Middleware: 401 si auth requerida y key inválida/ausente."

9. The method of claim 1, wherein the method further comprises a function `check_quota` implemented in rust source (`rust-llm-sidecar/src/api.rs`), documented as "Chequeo de cuota diaria por plan. Devuelve Err(response) si excede."

10. The system of claim 2, wherein the system further comprises a struct `AuthCtx` (`rust-llm-sidecar/src/api.rs`)

11. The system of claim 2, wherein the system further comprises a struct `GenerateOptions` (`rust-llm-sidecar/src/api.rs`)

12. The system of claim 2, wherein the system further comprises a struct `GenerateReq` (`rust-llm-sidecar/src/api.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.985
- Novelty delta (semantic): 0.861
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

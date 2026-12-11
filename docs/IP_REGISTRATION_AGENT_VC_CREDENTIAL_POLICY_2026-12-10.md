# IP Registration — System and method for policy-scope-check with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `agent_vc,credential,policy`

## Priority Anchor

- **Merkle root (SHA-256)**: `aa647b11dda0e54a33584c355b526b37be7ce6e7448477a021f3d802b473ac2c`
- **Sealed at**: 2026-12-10T11:44:40.357360400+00:00
- **Files covered**: 197 (3632864 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to policy-scope-check implemented across 23 source units in 2 file(s) under `agent_vc,credential,policy`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 21/55, G06F 21/60, G06F 8/30, G06F 8/70, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 5/04, G06Q 20/00, G06T 9/00, G10L 19/00, H04L 67/00, H04L 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `agent_vc,credential,policy`: 23 public-layer invariants whose aggregate novelty score is 0.61, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for policy-scope-check (a) performing evaluate policy; (b) performing check agent scope; (c) performing check agent scope with payload; (d) performing gate; (e) performing issue duo pass; (f) performing duo pass valid; and (g) performing as str

2. A system for policy-scope-check comprising (a) a struct `AgentIdentity`; (b) a enum `PolicyMode`; (c) a struct `FileScope`; (d) a struct `PolicyLists`; (e) a enum `PolicyDecision`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for policy-scope-check

4. The method of claim 1, wherein the method further comprises a struct `AgentIdentity` implemented in rust source (`agent_vc.rs`), operative features including agent, identity

5. The method of claim 1, wherein the method further comprises a enum `PolicyMode` implemented in rust source (`agent_vc.rs`), operative features including policy, mode

6. The method of claim 1, wherein the method further comprises a struct `FileScope` implemented in rust source (`agent_vc.rs`), operative features including file, scope

7. The method of claim 1, wherein the method further comprises a struct `PolicyLists` implemented in rust source (`agent_vc.rs`), operative features including policy, lists

8. The method of claim 1, wherein the method further comprises a enum `PolicyDecision` implemented in rust source (`agent_vc.rs`), operative features including policy, decision

9. The method of claim 1, wherein the method further comprises a impl `PolicyDecision` implemented in rust source (`agent_vc.rs`), operative features including policy, decision

10. The system of claim 2, wherein the system further comprises a struct `AgentIdentity` (`agent_vc.rs`)

11. The system of claim 2, wherein the system further comprises a struct `FileScope` (`agent_vc.rs`)

12. The system of claim 2, wherein the system further comprises a struct `PolicyLists` (`agent_vc.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.977
- Novelty delta (semantic): 0.874
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

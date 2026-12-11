# IP Registration — System and method for registry-patterns-pattern with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-12-10
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `acp,session_new,terminal,permission`

## Priority Anchor

- **Merkle root (SHA-256)**: `aa647b11dda0e54a33584c355b526b37be7ce6e7448477a021f3d802b473ac2c`
- **Sealed at**: 2026-12-10T12:22:39.097146500+00:00
- **Files covered**: 197 (3632864 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to registry-patterns-pattern implemented across 2837 source units in 189 file(s) under `acp,session_new,terminal,permission`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (A63F 13/00, G06F 11/14, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 21/55, G06F 21/60, G06F 8/30, G06F 8/70, G06F 9/00, G06F 9/38, G06F 9/46, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06N 5/04, G06Q 20/00, G06T 9/00, G10L 19/00, H04L 67/00, H04L 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `acp,session_new,terminal,permission`: 2837 public-layer invariants whose aggregate novelty score is 0.52, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for registry-patterns-pattern (a) performing get patterns by category; (b) registry-related processing; (c) patterns-related processing; (d) pattern-related processing; (e) category-related processing; and (f) list-related processing

2. A system for registry-patterns-pattern comprising (a) a impl `SubagentOrchestrator`; (b) a impl `DuoTestGuard`; (c) a struct `PlanningRequest`; (d) a struct `PlanningConstraints`; (e) a struct `PlannedStep`; (f) a struct `GeneratedPlan`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for registry-patterns-pattern

4. The method of claim 1, wherein the method further comprises a impl `SubagentOrchestrator` implemented in rust source (`subagents/duo/orchestrator.rs`), operative features including subagent, orchestrator

5. The method of claim 1, wherein the method further comprises a method `execute_duo` implemented in rust source (`subagents/duo/orchestrator.rs`), documented as "Punto de entrada del DuoOrchestrator — invocado desde `execute()` cuando `is_duo_request(task)`."

6. The method of claim 1, wherein the method further comprises a method `validate_duo_spec` implemented in rust source (`subagents/duo/orchestrator.rs`), documented as "Existencia de agentes + scopes válidos. Devuelve `DUO_SPEC:` errors."

7. The method of claim 1, wherein the method further comprises a method `run_duo_rounds` implemented in rust source (`subagents/duo/orchestrator.rs`), documented as "Loop de rondas. Cada ronda: proposer → verifiers (paralelos) → judge. `duo_pass` es el nonce emitido por el gate a nivel dúo — viaja en el context del proposer "

8. The method of claim 1, wherein the method further comprises a method `persist_duo_trace` implemented in rust source (`subagents/duo/orchestrator.rs`), documented as "Persiste trace completo + línea JSONL. Devuelve path relativo."

9. The method of claim 1, wherein the method further comprises a method `publish_duo_completed` implemented in rust source (`subagents/duo/orchestrator.rs`), operative features including publish, duo, completed

10. The system of claim 2, wherein the system further comprises a impl `SubagentOrchestrator` (`subagents/duo/orchestrator.rs`)

11. The system of claim 2, wherein the system further comprises a impl `DuoTestGuard` (`subagents/duo/orchestrator.rs`)

12. The system of claim 2, wherein the system further comprises a struct `PlanningRequest` (`subagents/planning_agent.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.977
- Novelty delta (semantic): 0.874
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# IP Registration — System and method for observability-guardian-service with prior-art differentiation and cryptographic claim synthesis

**Date**: 2026-11-17
**Status**: DRAFT — attorney review required before any filing. Not a patent application; not legal advice.

**Scan focus**: `repair_policy,service_guardian,observability_agent,event_hub,event_reactor,auto_repair_loop`

## Priority Anchor

- **Merkle root (SHA-256)**: `aeac57c4943ecabe6ad5d379d11e4a20caaa54eabf740290640fcfbf1aafb2e9`
- **Sealed at**: 2026-11-17T20:36:24.561581800+00:00
- **Files covered**: 160 (2033439 bytes)

- **RFC 3161 timestamp token**: absent (local seal only)

## Abstract

A computer-implemented system and method directed to observability-guardian-service implemented across 48 source units in 6 file(s) under `repair_policy,service_guardian,observability_agent,event_hub,event_reactor,auto_repair_loop`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.98) and classified under CPC/IPC (G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/245, G06F 16/30, G06F 16/953, G06F 17/11, G06F 18/23, G06F 21/55, G06F 21/60, G06F 8/30, G06F 8/70, G06F 9/00, G06F 9/38, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06T 9/00, G10L 19/00, H04L 67/00, H04L 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Summary

The disclosed subject matter comprises the technical units clustered under `repair_policy,service_guardian,observability_agent,event_hub,event_reactor,auto_repair_loop`: 48 public-layer invariants whose aggregate novelty score is 0.46, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Claims (draft)

1. A computer-implemented method for observability-guardian-service (a) performing gate; (b) performing as str; (c) performing classify; (d) performing fingerprint; (e) performing list; (f) performing decide; and (g) performing create tasks

2. A system for observability-guardian-service comprising (a) a struct `ServiceGuardianAgent`; (b) a struct `ObservabilityAgent`; (d) a impl `EventStats`; (e) a struct `SidecarEvents`; (f) a enum `RiskLevel`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for observability-guardian-service

4. The method of claim 1, wherein the method further comprises a struct `ServiceGuardianAgent` implemented in rust source (`src/subagents/service_guardian_agent.rs`), operative features including service, guardian, agent

5. The method of claim 1, wherein the method further comprises a struct `ObservabilityAgent` implemented in rust source (`src/subagents/observability_agent.rs`), operative features including observability, agent

6. The method of claim 1, wherein the method further comprises a impl `ObservabilityAgent` implemented in rust source (`src/subagents/observability_agent.rs`), operative features including observability, agent

7. The method of claim 1, wherein the method further comprises a impl `EventStats` implemented in rust source (`src/event_hub.rs`), operative features including event, stats

8. The method of claim 1, wherein the method further comprises a struct `SidecarEvents` implemented in rust source (`src/event_hub.rs`), documented as "Hub global del sidecar: dispatcher in-process + stats agregadas. `stats` es Arc porque el subscriber de eventos y los snapshots comparten el mismo estado."

9. The method of claim 1, wherein the method further comprises a enum `RiskLevel` implemented in rust source (`src/repair_policy.rs`), operative features including risk, level

10. The system of claim 2, wherein the system further comprises a struct `ServiceGuardianAgent` (`src/subagents/service_guardian_agent.rs`)

11. The system of claim 2, wherein the system further comprises a struct `ObservabilityAgent` (`src/subagents/observability_agent.rs`)

12. The system of claim 2, wherein the system further comprises a impl `ObservabilityAgent` (`src/subagents/observability_agent.rs`)

## Prior-Art Position (preliminary)

- Novelty delta (lexical): 0.976
- Novelty delta (semantic): 0.876
- FTO risk (preliminary, not legal clearance): Low

## Honesty Notes for Attorney Review

- Novelty/FTO figures are heuristic scores, not legal determinations.
- The Merkle seal + optional RFC 3161 token evidence existence at a point in time; they are NOT a patent filing and confer no priority.
- Trade-secret-classified units were excluded from claims by design.
- Verify every quantitative statement against measured data before filing.

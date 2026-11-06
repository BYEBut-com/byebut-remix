# Contract — CI/CD prediction evidence, wave 3

**Estado**: ✅ COMPLETADO (2026-11-02)

## Goal

Prevent the registered CI/CD agent from publishing uncalibrated heuristic output as a failure probability.

## In scope

- `rust-sidecar/src/autonomous/subagents/cicd_prediction_agent.rs`
- `.harness/trace/contracts/ACTIVE.md`
- This contract

## Out of scope

- Building a historical CI outcome ingestion pipeline or trained/calibrated model
- GitHub deployment behavior, production state, migrations, and secrets
- Changes to other prediction modules

## Acceptance

- The agent scans real supported source files and reports scan counts.
- Until verified historical outcomes exist, it reports prediction unavailable and serializes no failure probability.
- The configured threshold is not applied to unavailable predictions.
- Focused Rust tests pass using the required serialized Cargo wrapper.

## Rollback

Revert only this contract, its active pointer, and the CI/CD prediction-agent changes.

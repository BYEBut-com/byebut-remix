# Contract — Automation source scanning, wave 4

**Estado**: ✅ COMPLETADO (2026-11-02)

## Goal

Ensure registered quality, security, and CI/CD agents inspect the requested source tree recursively and never pass an unrecognized language as a perfect quality result.

## In scope

- `rust-sidecar/src/autonomous/subagents/source_snapshot.rs`
- `rust-sidecar/src/autonomous/subagents/mod.rs`
- `rust-sidecar/src/autonomous/subagents/cicd_prediction_agent.rs`
- `rust-sidecar/src/autonomous/subagents/code_quality_agent.rs`
- `rust-sidecar/src/autonomous/subagents/security_agent.rs`
- `rust-sidecar/src/modules/code_quality.rs`
- `.harness/trace/contracts/ACTIVE.md`
- This contract

## Out of scope

- Implementing language-specific Rust, Go, Python, or Node validators
- Dependency audit providers, production deploys, migrations, and unrelated modules
- Changing automation/deploy policies

## Acceptance

- Shared source discovery recurses, excludes generated/vendor directories, and fails on unreadable or empty target trees.
- Quality, security, and CI/CD agents return explicit task failure when source discovery fails.
- Dead-code scanning uses the requested target directory.
- Unsupported languages are reported as unsupported, never as a perfect pass.
- Quality score weighting converts the validator's 0–1 scale to the agent's 0–100 threshold scale.
- Focused tests pass using the serialized Cargo wrapper.

## Rollback

Revert only this contract, its active pointer, the shared scanner, and the listed agent/quality-module hunks.

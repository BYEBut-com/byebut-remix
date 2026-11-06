# Contract — CI/CD subagent input validation, wave 2

**Estado**: ✅ COMPLETADO (2026-11-02)

## Goal

Make the registered CI/CD subagent inspect actual supported source files recursively and fail visibly when it cannot obtain evidence.

## In scope

- `rust-sidecar/src/autonomous/subagents/cicd_prediction_agent.rs`
- `.harness/trace/contracts/ACTIVE.md`
- This contract

## Out of scope

- Predictive model calibration and build-outcome data ingestion
- GitHub Actions deployment behavior, production state, migrations, and secrets
- Other autonomous agents or unrelated existing worktree changes

## Acceptance

- Recursive source discovery finds supported source files below the target directory.
- Non-source files and generated/vendor directories are excluded.
- Invalid or empty targets return a failed `SubagentResult`, not a successful prediction.
- Run the narrow Rust test through the repository's required serialized Cargo wrapper.

## Rollback

Revert only this contract, its active pointer, and the changes to the CI/CD subagent.

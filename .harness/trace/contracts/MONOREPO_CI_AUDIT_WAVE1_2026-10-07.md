# Contract — Monorepo CI audit, wave 1

**Fecha**: 2026-10-07
**Autor**: GitHub Copilot
**Reviewer**: Usuario
**Estado**: ✅ COMPLETADO (2026-11-02)

## Goal

Restore reliable active CI gates by ensuring lint runners check out source, build gates check the directory emitted by the current Next.js configuration, workflow YAML parses, and ESG coverage parsing fails closed.

## In-scope

- `.github/workflows/ci-simple.yml` — add checkout to the isolated lint job and align the artifact check with Next.js default output.
- `.github/workflows/vercel-deploy.yml` — preserve deployment-mode semantics while fixing invalid YAML quoting.
- `rust-sidecar/scripts/coverage.sh` — reject missing, malformed, and out-of-range coverage values before threshold evaluation.
- `.harness/trace/contracts/ACTIVE.md` — register this wave without replacing pre-existing contract content.

## Out-of-scope

- The user's existing changes to `.github/workflows/valuation.yml` and all unrelated dirty or staged files.
- Deploy execution, remote services, migrations, secrets, and production state.
- Broad CI redesign, dependency upgrades, and repository-wide cleanup.

## Non-goals

- Claiming that all workflows or the full monorepo are audited.
- Changing deployment triggers or credentials.
- Treating YAML parsing as evidence that a remote GitHub Actions run passed.

## Success criteria

1. The `lint` job contains `actions/checkout@v4` before installing dependencies.
2. The build artifact check expects `landing-next/.next`, matching `next build` and the absence of a custom `distDir`.
3. `vercel-deploy.yml` parses with the preview/production expression intact.
4. ESG coverage parsing rejects an absent or invalid percentage rather than reporting a pass.
5. The workflows parse successfully and this diff preserves the user's existing workflow changes.

## Validation

- Parse `.github/workflows/ci-simple.yml` and assert the checkout step and `.next` artifact path.
- Parse `.github/workflows/vercel-deploy.yml` without running the deployment.
- Run `bash -n rust-sidecar/scripts/coverage.sh`; do not run Cargo or generate coverage artifacts.
- No remote CI run or deployment is performed.

## Rollback

Revert only the workflow hunks listed in this contract; remove this wave's pointer and contract without changing the preserved contract text below the pointer.

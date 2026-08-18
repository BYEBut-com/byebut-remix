# Workspace Cleanup

This repo generates a lot of build and test artifacts. Use the cleanup script to remove only regenerable output without touching source code.

## Safe command

```bash
npm run cleanup:workspace
```

## Dry run

```bash
node scripts/cleanup-workspace.cjs --dry-run
```

## What it removes

- `rust-sidecar/target`
- `landing-next/.next`
- `landing-next/out`
- `playwright-report`
- `test-results`
- `e2e-test-results`
- `coverage`
- `dist`
- `build`
- `.vitest`

## Important note

- If `landing-next/.next` is locked, stop the running Next.js dev/build process and rerun the script.
- The script intentionally does not remove dependencies like `node_modules`.
- This is a cleanup of generated artifacts only, not a repo reset.

#!/usr/bin/env node

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const workspaceRoot = path.resolve(__dirname, '..');
const dryRun = process.argv.includes('--dry-run') || process.argv.includes('-n');

const targets = [
  { rel: 'target', reason: 'Cargo workspace build artifacts (shared target directory - 118GB)' },
  { rel: 'rust-sidecar/target', reason: 'Rust build artifacts (legacy, if exists)' },
  { rel: 'landing-next/.next', reason: 'Next.js build cache and dev artifacts' },
  { rel: 'landing-next/out', reason: 'Static export output' },
  { rel: 'playwright-report', reason: 'Playwright HTML report' },
  { rel: 'test-results', reason: 'Playwright test results' },
  { rel: 'e2e-test-results', reason: 'Legacy E2E test results' },
  { rel: 'coverage', reason: 'Coverage output' },
  { rel: 'dist', reason: 'Distribution build output' },
  { rel: 'build', reason: 'Build output' },
  { rel: '.vitest', reason: 'Vitest cache/output' },
];

function assertWorkspaceRoot(root) {
  const markers = ['package.json', 'server', 'landing-next', 'docs'];
  for (const marker of markers) {
    if (!fs.existsSync(path.join(root, marker))) {
      throw new Error(`Workspace root check failed: missing ${marker} under ${root}`);
    }
  }
}

function isInsideRoot(targetPath, root) {
  const relative = path.relative(root, targetPath);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

async function removePath(targetPath) {
  if (dryRun) {
    return;
  }

  await fsp.rm(targetPath, { recursive: true, force: true });
}

async function main() {
  assertWorkspaceRoot(workspaceRoot);

  console.log(`Workspace root: ${workspaceRoot}`);
  console.log(dryRun ? 'Mode: dry-run' : 'Mode: cleanup');

  let failed = false;

  for (const target of targets) {
    const absPath = path.resolve(workspaceRoot, target.rel);

    if (!isInsideRoot(absPath, workspaceRoot)) {
      console.log(`SKIP  ${target.rel} (outside workspace root)`);
      failed = true;
      continue;
    }

    if (!fs.existsSync(absPath)) {
      console.log(`MISS  ${target.rel} (${target.reason})`);
      continue;
    }

    if (dryRun) {
      console.log(`DRY   ${target.rel} (${target.reason})`);
      continue;
    }

    try {
      await removePath(absPath);
      console.log(`DONE  ${target.rel} (${target.reason})`);
    } catch (error) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      console.log(`LOCK  ${target.rel} (${target.reason}) -> ${message}`);
    }
  }

  if (failed) {
    process.exitCode = 1;
    console.log('');
    console.log('One or more paths could not be removed.');
    console.log('If landing-next/.next is locked, close the running Next.js process and rerun this script.');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

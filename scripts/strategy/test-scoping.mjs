#!/usr/bin/env node
/**
 * test-scoping.mjs
 *
 * Scoping por subdirectorio/módulo para tests.
 * Ejecuta cargo test -p <crate> <module>:: con presupuesto de tiempo
 * adaptativo por tamaño de crate, en background task + poll.
 * Sin LLM, código puro determinista.
 */

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function getCrateSize(crateName) {
  try {
    const stat = execSync(`cargo size --bins --lib ${crateName}`, {
      cwd: ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    });
    const lines = stat.split('\n');
    for (const line of lines) {
      if (line.includes('total')) {
        const parts = line.split(/\s+/);
        const size = parseInt(parts[parts.length - 2], 10);
        return size || 0;
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

function calculateTimeBudget(sizeBytes) {
  // Base: 10s para crates chicos, escalar linealmente
  const baseTime = 10_000;
  const sizeMB = sizeBytes / (1024 * 1024);
  return Math.min(baseTime + sizeMB * 1000, 300_000); // Max 5 min
}

async function runScopedTest(crate, module) {
  const size = getCrateSize(crate);
  const timeBudget = calculateTimeBudget(size);

  console.log(`[test-scoping] Crate: ${crate}, Size: ${size} bytes, Budget: ${timeBudget}ms`);

  const command = module
    ? `cargo test -p ${crate} ${module} --lib`
    : `cargo test -p ${crate} --lib`;

  try {
    execSync(command, {
      cwd: ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
      timeout: timeBudget,
    });
    return { success: true, crate, module, timeBudget };
  } catch (e) {
    return { success: false, crate, module, timeBudget, error: e.message };
  }
}

export async function runTestScoping(crate, module) {
  return await runScopedTest(crate, module);
}

// CLI interface
if (process.argv[2] === '--help') {
  console.log('Usage: node scripts/strategy/test-scoping.mjs <crate> [module]');
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const crate = process.argv[2];
  const module = process.argv[3];
  if (!crate) {
    console.error('Error: crate name required');
    process.exit(1);
  }
  runTestScoping(crate, module)
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

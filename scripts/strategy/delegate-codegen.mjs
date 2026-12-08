#!/usr/bin/env node
// Toda salida de codegen pasa por verificación y reparación antes de aceptarse.
// Uso: node scripts/strategy/delegate-codegen.mjs --instruction-file <f> --allowed <p1,p2> [--task <id>] [--timeout 600]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const instructionFile = arg('--instruction-file');
const allowedFiles = (arg('--allowed', arg('--allowed-files', '')) || '')
  .split(',').map((file) => file.trim()).filter(Boolean);
const evidenceFiles = (arg('--evidence-files', '') || '')
  .split(',').map((file) => file.trim()).filter(Boolean);
const task = arg('--task', `delegate-codegen-${Date.now()}`);
const timeout = arg('--timeout', '600');
const rounds = arg('--rounds', arg('--max-rounds', '3'));
const mode = arg('--mode', 'Create');

if (!instructionFile || allowedFiles.length === 0) {
  console.error('Uso: --instruction-file <f> --allowed <p1,p2> [--evidence-files <p1,p2>] [--task id] [--rounds 1..3] [--timeout segundos]');
  process.exitCode = 1;
} else if (!['Create', 'Overwrite'].includes(mode)) {
  console.error('--mode debe ser Create u Overwrite');
  process.exitCode = 1;
} else {
  const loopArgs = [
    '--instruction-file', instructionFile,
    '--allowed', allowedFiles.join(','),
    '--task-prefix', task,
    '--rounds', rounds,
    '--timeout', timeout,
    '--mode', mode,
  ];
  if (evidenceFiles.length > 0) {
    loopArgs.push('--evidence-files', evidenceFiles.join(','));
  }
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'strategy', 'delegate-verify-loop.mjs'),
    ...loopArgs,
  ], {
    cwd: ROOT,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`No se pudo iniciar delegate-verify-loop: ${result.error.message}`);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
}

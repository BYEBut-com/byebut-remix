import assert from 'node:assert/strict';
import test from 'node:test';
import { parseArgs } from './cargo-serial.mjs';

test('cargo-serial accepts multiple selected binary targets', () => {
  const args = parseArgs([
    'build',
    'rust-sidecar',
    '--release',
    '--bin',
    'byebut-sidecar',
    '--bin',
    'ws-server',
  ]);

  assert.deepEqual(args.bins, ['byebut-sidecar', 'ws-server']);
});

test('cargo-serial rejects an empty binary target', () => {
  assert.throws(() => parseArgs(['build', '--bin']), /--bin requiere un nombre/);
});

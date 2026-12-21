import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { resolveAutonomousSidecarBaseUrl } from './active-sidecar-url.mjs';

function createRoot(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'byebut-active-sidecar-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function writeActiveSlot(root, url) {
  const runtimeDir = path.join(root, '.local-runtime');
  mkdirSync(runtimeDir, { recursive: true });
  writeFileSync(
    path.join(runtimeDir, 'subagent-active.json'),
    JSON.stringify({ active: { 'rust-autonomous-sidecar': url } })
  );
}

test('active slot wins over the stale local environment fallback', (t) => {
  const root = createRoot(t);
  writeActiveSlot(root, 'http://127.0.0.1:9084');

  assert.equal(
    resolveAutonomousSidecarBaseUrl({
      root,
      envUrl: 'http://localhost:8084',
    }),
    'http://127.0.0.1:9084'
  );
});

test('explicit sidecar override preserves its base path and removes a trailing slash', (t) => {
  const root = createRoot(t);
  writeActiveSlot(root, 'http://127.0.0.1:9084');

  assert.equal(
    resolveAutonomousSidecarBaseUrl({
      root,
      explicitUrl: 'https://sidecar.example.test/custom/path/',
    }),
    'https://sidecar.example.test/custom/path'
  );
});

test('environment and default URLs are used only when no active pointer exists', (t) => {
  const root = createRoot(t);

  assert.equal(
    resolveAutonomousSidecarBaseUrl({ root, envUrl: 'http://localhost:8084' }),
    'http://localhost:8084'
  );
  assert.equal(resolveAutonomousSidecarBaseUrl({ root }), 'http://127.0.0.1:8084');
});

test('a malformed active pointer fails visibly instead of using a stale fallback', (t) => {
  const root = createRoot(t);
  const runtimeDir = path.join(root, '.local-runtime');
  mkdirSync(runtimeDir, { recursive: true });
  writeFileSync(path.join(runtimeDir, 'subagent-active.json'), '{');

  assert.throws(
    () => resolveAutonomousSidecarBaseUrl({ root, envUrl: 'http://localhost:8084' }),
    /No se pudo leer el slot autónomo activo/
  );
});

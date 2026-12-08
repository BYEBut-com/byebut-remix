import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

import {
  carbonPlan,
  forecastDebt,
  patternCodegen,
  scanSecrets,
  verifyCodeEnvelope,
} from './disruptive-pipelines.mjs';

test('secret scan detects and redacts sensitive values', async () => {
  const result = await scanSecrets({ dirs: ['scripts/strategy'], maxFiles: 100 });
  assert.equal(typeof result.scanned_files, 'number');
  assert.ok(Array.isArray(result.findings));
  for (const finding of result.findings) {
    assert.equal(finding.preview.includes('***REDACTED***'), true);
  }
});

test('code envelope has valid signature and rejects replay', async () => {
  const diff = 'diff --git a/a.ts b/a.ts\n+export const ok = true;\n';
  const nonce = `repeatable-test-nonce-${crypto.randomUUID()}`;
  const first = await verifyCodeEnvelope({ diff, nonce });
  assert.equal(first.valid_signature, true);
  assert.equal(first.verdict, 'pass');
  const replay = await verifyCodeEnvelope({ diff, nonce });
  assert.equal(replay.valid_signature, true);
  assert.equal(replay.replay_seen, true);
  assert.equal(replay.verdict, 'fail');
});

test('codegen pattern selection respects constraints', async () => {
  const result = await patternCodegen({
    language: 'rust',
    maxComplexity: 'Advanced',
    minSecurity: 'Medium',
  });
  assert.equal(result.language, 'rust');
  assert.ok(result.selected.every((pattern) => ['Beginner', 'Intermediate', 'Advanced'].includes(pattern.complexity)));
});

test('debt forecast is explicit and bounded', async () => {
  const result = await forecastDebt({ sweeps: 24 });
  assert.equal(result.sweeps, 24);
  assert.ok(Array.isArray(result.risks));
  for (const risk of result.risks) {
    assert.ok(risk.predicted_score >= 0 && risk.predicted_score <= 100);
  }
});

test('carbon plan reports estimate rather than measured savings', async () => {
  const result = await carbonPlan({ execute: false });
  assert.equal(result.execute, false);
  assert.ok(result.avoided_co2_kg >= 0);
  assert.match(result.methodology, /estimated/i);
});

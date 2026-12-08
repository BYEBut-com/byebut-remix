import assert from 'node:assert/strict';
import test from 'node:test';
import { writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { postWriteGate } from './post-write-gate.mjs';

test('post-write gate rejects invalid JS syntax', () => {
  const file = 'reports/post-write-gate-invalid-test.mjs';
  writeFileSync(file, 'const broken = {');
  try {
    const report = postWriteGate([file]);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some((error) => error.includes('node --check')));
  } finally {
    unlinkSync(file);
  }
});

test('post-write gate accepts valid JSON', () => {
  const file = 'reports/post-write-gate-valid-test.json';
  writeFileSync(file, JSON.stringify({ ok: true }));
  try {
    const report = postWriteGate([file]);
    assert.equal(report.ok, true);
  } finally {
    unlinkSync(file);
  }
});

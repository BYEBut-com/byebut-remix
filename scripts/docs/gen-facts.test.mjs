import assert from 'node:assert/strict';
import test from 'node:test';
import { factsSnapshotMatches } from './gen-facts.mjs';

test('facts snapshot ignores generated_at changes', () => {
  assert.equal(
    factsSnapshotMatches(
      { generated_at: '2026-12-19T00:00:00.000Z', services: [{ name: 'api' }] },
      { generated_at: '2026-12-20T00:00:00.000Z', services: [{ name: 'api' }] },
    ),
    true,
  );
});

test('facts snapshot detects factual drift', () => {
  assert.equal(
    factsSnapshotMatches(
      { generated_at: '2026-12-19T00:00:00.000Z', services: [{ name: 'api' }] },
      { generated_at: '2026-12-20T00:00:00.000Z', services: [{ name: 'api-v2' }] },
    ),
    false,
  );
});

test('facts snapshot rejects malformed values', () => {
  assert.equal(factsSnapshotMatches(null, { generated_at: '2026-12-20T00:00:00.000Z' }), false);
});

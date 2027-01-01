import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  computeSessionProof,
  persistSessionArtifacts,
  recordTaskStatus,
} from './session-proof.mjs';

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), 'session-proof-test-'));
}

test('write file without verify => block', () => {
  const dir = makeTempDir();
  try {
    const streamFile = join(dir, 'events-2026-12-31.jsonl');
    const events = [
      {
        session_id: 'sess-block-1',
        hook_event_name: 'PostToolUse',
        ts: '2026-12-31T10:00:00.000Z',
        tool_name: 'write',
        tool_input: { file_path: 'server/routes/claims.ts' },
        tool_response: { success: true },
      },
    ];
    writeFileSync(streamFile, events.map((e) => JSON.stringify(e)).join('\n'));

    const proof = computeSessionProof('sess-block-1', { files: [streamFile] });
    assert.equal(proof.verdict, 'block');
    assert.equal(proof.qualifying_writes, 1);
    assert.ok(proof.reason.includes('sin verificación posterior'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('write file with passing verify after => pass', () => {
  const dir = makeTempDir();
  try {
    const streamFile = join(dir, 'events-2026-12-31.jsonl');
    const events = [
      {
        session_id: 'sess-pass-1',
        hook_event_name: 'PostToolUse',
        ts: '2026-12-31T10:00:00.000Z',
        tool_name: 'edit',
        tool_input: { file_path: 'server/routes/claims.ts' },
        tool_response: { success: true },
      },
      {
        session_id: 'sess-pass-1',
        hook_event_name: 'PostToolUse',
        ts: '2026-12-31T10:01:00.000Z',
        tool_name: 'exec',
        tool_input: { command: 'cd server && npx tsc --noEmit' },
        tool_response: { success: true },
      },
    ];
    writeFileSync(streamFile, events.map((e) => JSON.stringify(e)).join('\n'));

    const proof = computeSessionProof('sess-pass-1', { files: [streamFile] });
    assert.equal(proof.verdict, 'pass');
    assert.equal(proof.qualifying_writes, 1);
    assert.equal(proof.verifies.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('persistSessionArtifacts writes last-writes, timestamp dir, and latest', () => {
  const dir = makeTempDir();
  try {
    const proof = {
      session_id: 'sess-persist-1',
      verdict: 'pass',
      writes: [{ ts: '2026-12-31T10:00:00.000Z', tool: 'write', path: 'server/routes/claims.ts', category: 'backend', check: 'cd server && npx tsc --noEmit' }],
      qualifying_writes: 1,
      verifies: [{ ts: '2026-12-31T10:01:00.000Z', cmd: 'npx tsc --noEmit', success: true }],
      delegated: [],
      last_write_ts: '2026-12-31T10:00:00.000Z',
      last_verify_ts: '2026-12-31T10:01:00.000Z',
      suggested_checks: ['cd server && npx tsc --noEmit'],
      note: 'verify post-write',
    };
    const res = persistSessionArtifacts(proof, {
      harnessDir: dir,
      timestamp: '2026-12-31T10-02-00-000Z',
      agent: 'test-agent',
      tasks: ['task-001'],
    });
    assert.ok(existsSync(res.lastWritesPath));
    assert.ok(existsSync(join(res.runDir, 'session-manifest.json')));
    assert.ok(existsSync(join(res.runDir, 'files-modified.json')));
    assert.ok(existsSync(join(res.runDir, 'verification-report.json')));
    assert.ok(existsSync(join(res.latestLink, 'session-manifest.json')));

    const lastWrites = JSON.parse(readFileSync(res.lastWritesPath, 'utf8'));
    assert.equal(lastWrites.count, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('recordTaskStatus writes task status.json', () => {
  const dir = makeTempDir();
  try {
    const { filePath } = recordTaskStatus(
      'task-001-generate-family-dashboard',
      { status: 'completed', evidence: ['server/routes/claims.ts'] },
      { tasksDir: dir }
    );
    assert.ok(existsSync(filePath));
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    assert.equal(parsed.status, 'completed');
    assert.deepEqual(parsed.evidence, ['server/routes/claims.ts']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

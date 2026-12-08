import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyExecutionOutcome, improvementWriteScope, matchesCapability, paramsFor } from './proposal-params.mjs';
import { submitAndPollTask } from './capability-loop-http.mjs';

test('matches system capabilities only to declared patterns or explicit tags', () => {
  const capability = {
    id: 'system:wiring',
    kind: 'system',
    improve_with: { patterns: ['orphan_module', 'dead_code_action'] },
  };
  assert.equal(matchesCapability(capability, { pattern_id: 'orphan_module' }), true);
  assert.equal(matchesCapability(capability, { capability_id: 'system:wiring' }), true);
  assert.equal(matchesCapability(capability, { pattern_id: 'missing_tests' }), false);
});

test('matches agent capabilities to the assigned executor', () => {
  const capability = { id: 'agent-E2ETestAgent', kind: 'agent', agents: ['E2ETestAgent'] };
  assert.equal(matchesCapability(capability, { suggested_executor: 'E2ETestAgent' }), true);
  assert.equal(matchesCapability(capability, { suggested_executor: 'UnitTestAgent' }), false);
});

test('maps proposals using proposal-loop executor contracts', () => {
  const mapped = paramsFor('AutoRepairAgent', {
    id: 'p-1',
    files: ['rust-sidecar/src/lib.rs'],
  }, 'C:\\repo');
  assert.equal(mapped.agent, 'AutoRepairAgent');
  assert.equal(mapped.type, 'auto_repair');
  assert.equal(mapped.params.mode, 'propose');
  assert.equal(mapped.params.file_path, 'rust-sidecar/src/lib.rs');
});

test('only records implemented when the executor confirms a write', () => {
  assert.equal(classifyExecutionOutcome({ ok: false }, {}), 'failed');
  assert.equal(classifyExecutionOutcome({ ok: true }, { suggested_patches: [{}] }), 'rejected');
  assert.equal(classifyExecutionOutcome({ ok: true }, { files_written: ['src/fix.rs'] }), 'implemented');
});

test('declares exact Nervio paths for discovery scans and outcome writes', () => {
  assert.deepEqual(improvementWriteScope({ mode: 'scan' }), {
    mode: 'scan',
    allowed_files: ['reports/improvements-latest.json'],
  });
  assert.deepEqual(improvementWriteScope({ mode: 'record_outcome', pattern_id: 'unwrap_in_production' }), {
    mode: 'record_outcome',
    pattern_id: 'unwrap_in_production',
    allowed_files: ['reports/improvement-pattern-stats.json'],
  });
  const catalog = { mode: 'catalog' };
  assert.equal(improvementWriteScope(catalog), catalog);
});

test('polling retries transient transport errors without resubmitting the task', async () => {
  let postCount = 0;
  let pollCount = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === 'POST') {
      postCount += 1;
      return new Response(JSON.stringify({ task_id: 'task-1' }), { status: 202 });
    }
    pollCount += 1;
    if (pollCount === 1) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({
      status: 'completed',
      response: { success: true },
    }), { status: 200 });
  };

  const result = await submitAndPollTask({
    base: 'http://127.0.0.1:8084',
    headers: {},
    agentName: 'ImprovementDiscoveryAgent',
    taskType: 'improvement',
    parameters: { mode: 'scan' },
    taskId: 'task-1',
    timeoutMs: 1000,
    fetchImpl,
    sleep: async () => {},
  });

  assert.equal(result.ok, true);
  assert.equal(postCount, 1);
  assert.equal(pollCount, 2);
});

test('ambiguous submit failure is reported without duplicating a potentially accepted task', async () => {
  let postCount = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === 'POST') {
      postCount += 1;
      throw new TypeError('socket closed');
    }
    return new Response(JSON.stringify({ error: 'task not found' }), { status: 404 });
  };

  const result = await submitAndPollTask({
    base: 'http://127.0.0.1:8084',
    headers: {},
    agentName: 'ImprovementDiscoveryAgent',
    taskType: 'improvement',
    parameters: { mode: 'scan' },
    taskId: 'task-ambiguous',
    fetchImpl,
  });

  assert.equal(result.ok, false);
  assert.equal(result.body.dispatch_ambiguous, true);
  assert.equal(result.body.task_id, 'task-ambiguous');
  assert.equal(postCount, 1);
});

test('recovers a task accepted before the submit connection closed', async () => {
  let postCount = 0;
  let lookupCount = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === 'POST') {
      postCount += 1;
      throw new TypeError('socket closed after request');
    }
    lookupCount += 1;
    return new Response(JSON.stringify({
      task_id: 'task-recovered',
      status: 'completed',
      response: { success: true },
    }), { status: 200 });
  };

  const result = await submitAndPollTask({
    base: 'http://127.0.0.1:8084',
    headers: {},
    agentName: 'ImprovementDiscoveryAgent',
    taskType: 'improvement',
    parameters: { mode: 'scan' },
    taskId: 'task-recovered',
    timeoutMs: 1000,
    fetchImpl,
    sleep: async () => {},
  });

  assert.equal(result.ok, true);
  assert.equal(postCount, 1);
  assert.equal(lookupCount, 2);
});

test('recovers an accepted task when the submit response body is unreadable', async () => {
  let postCount = 0;
  let lookupCount = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === 'POST') {
      postCount += 1;
      return new Response('not json', { status: 202 });
    }
    lookupCount += 1;
    return new Response(JSON.stringify({
      task_id: 'task-body-lost',
      status: 'completed',
      response: { success: true },
    }), { status: 200 });
  };

  const result = await submitAndPollTask({
    base: 'http://127.0.0.1:8084',
    headers: {},
    agentName: 'ImprovementDiscoveryAgent',
    taskType: 'improvement',
    parameters: { mode: 'scan' },
    taskId: 'task-body-lost',
    timeoutMs: 1000,
    fetchImpl,
    sleep: async () => {},
  });

  assert.equal(result.ok, true);
  assert.equal(postCount, 1);
  assert.equal(lookupCount, 2);
});

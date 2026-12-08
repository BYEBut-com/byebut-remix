import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateAgentFailures,
  correlateRetainedFailures,
  parseAgentRows,
  parseAsyncTasks,
  parseRegisteredAgents,
  renderReport,
} from './agent-failure-report.mjs';

test('preserves caller, agent, infra, and unclassified failure categories', () => {
  const rows = parseAgentRows([
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false, failure_kind: 'caller_error' }),
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false, failure_kind: 'agent_error' }),
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false, failure_kind: 'infra_error' }),
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false }),
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false, failure_kind: 'unclassified' }),
    JSON.stringify({ agent_name: 'E2ETestAgent', success: false, failure_kind: 'mystery_error' }),
  ].join('\n'));

  const [summary] = aggregateAgentFailures(rows, ['E2ETestAgent', 'NeverRunAgent']);

  assert.deepEqual({
    executions: summary.executions,
    failures: summary.failures,
    callerErrors: summary.callerErrors,
    agentErrors: summary.agentErrors,
    infraErrors: summary.infraErrors,
    unclassifiedErrors: summary.unclassifiedErrors,
    missingFailureKind: summary.missingFailureKind,
    explicitUnclassifiedKind: summary.explicitUnclassifiedKind,
    unknownFailureKind: summary.unknownFailureKind,
  }, {
    executions: 6,
    failures: 6,
    callerErrors: 1,
    agentErrors: 1,
    infraErrors: 1,
    unclassifiedErrors: 3,
    missingFailureKind: 1,
    explicitUnclassifiedKind: 1,
    unknownFailureKind: 1,
  });
  assert.equal(aggregateAgentFailures(rows, ['E2ETestAgent', 'NeverRunAgent'])[1].successPct, null);
});

test('reports registered agents without executions and does not attribute unclassified failures', () => {
  const report = renderReport({
    rows: [{ agent_name: 'E2ETestAgent', success: false }],
    agents: ['E2ETestAgent', 'NeverRunAgent'],
    date: '2026-12-04',
  });

  assert.match(report, /Agentes sin ejecuciones registradas: 1 — NeverRunAgent/);
  assert.match(report, /agent_error: 0/);
  assert.match(report, /sin clasificar: 1/);
  assert.match(report, /failure_kind ausente=1; explícito unclassified=0; valor no reconocido=0/);
  assert.match(report, /sin fallos clasificados/);
  assert.match(report, /Freshness temporal no verificable/);
});

test('reports timestamp coverage and the range among timestamped rows', () => {
  const report = renderReport({
    rows: [
      { agent_name: 'AgentA', success: true, timestamp: '2026-12-03T12:00:00Z' },
      { agent_name: 'AgentA', success: true, timestamp: '2026-12-04T12:00:00Z' },
      { agent_name: 'AgentA', success: false },
    ],
    agents: ['AgentA'],
    date: '2026-12-04',
  });

  assert.match(report, /Cobertura temporal: 2\/3 filas con timestamp; 1 filas históricas sin fecha verificable/);
  assert.match(report, /Periodo observable solo en filas timestamped: 2026-12-03T12:00:00\.000Z — 2026-12-04T12:00:00\.000Z/);
});

test('correlates retained failed tasks without upgrading generic errors to a root-cause class', () => {
  const rows = [
    { agent_name: 'CodeGenerationAgent', success: false, task_id: 'retained' },
    { agent_name: 'E2ETestAgent', success: false, task_id: 'evicted' },
    { agent_name: 'AgentA', success: false, failure_kind: 'caller_error', task_id: 'classified' },
    { agent_name: 'UnitTestAgent', success: false, failure_kind: 'unclassified', task_id: 'explicit-unknown' },
  ];
  const tasks = parseAsyncTasks(JSON.stringify([
    {
      task_id: 'retained',
      status: 'failed',
      created_at: '2026-12-04T20:00:00Z',
      completed_at: '2026-12-04T20:01:00Z',
      response: { error_code: 'EXECUTION_FAILED' },
    },
    {
      task_id: 'explicit-unknown',
      status: 'failed',
      created_at: '2026-12-04T20:01:00Z',
      completed_at: '2026-12-04T20:02:00Z',
      response: { error_code: 'TIMEOUT' },
    },
  ]));
  const summary = correlateRetainedFailures(rows, tasks);
  assert.deepEqual(summary, {
    retainedTaskCount: 2,
    matchedFailures: 2,
    unclassifiedWithTaskId: 3,
    byAgentAndErrorCode: {
      'CodeGenerationAgent/EXECUTION_FAILED': 1,
      'UnitTestAgent/TIMEOUT': 1,
    },
    byErrorCode: { EXECUTION_FAILED: 1, TIMEOUT: 1 },
    timestampedMatches: 2,
    period: ['2026-12-04T20:00:00.000Z', '2026-12-04T20:02:00.000Z'],
  });

  const report = renderReport({
    rows,
    agents: ['CodeGenerationAgent', 'E2ETestAgent', 'AgentA'],
    retainedTasks: tasks,
    date: '2026-12-04',
  });
  assert.match(report, /correlacionados por `task_id` con tareas fallidas retenidas: 2\/3/);
  assert.match(report, /`EXECUTION_FAILED`=1/);
  assert.match(report, /no se convierten en caller\/agent\/infra/);
});

test('parses unique agent names from the live Rust contract source', () => {
  const agents = parseRegisteredAgents([
    'AgentContract { agent: "FirstAgent", purpose: "a" },',
    'AgentContract { agent: "SecondAgent", purpose: "b" },',
  ].join('\n'));
  assert.deepEqual(agents, ['FirstAgent', 'SecondAgent']);
  assert.throws(
    () => parseRegisteredAgents('AgentContract { agent: "FirstAgent" }, AgentContract { agent: "FirstAgent" },'),
    /duplicados/,
  );
});

test('rejects malformed or incomplete execution rows instead of silently skipping them', () => {
  assert.throws(() => parseAgentRows('{invalid json}'), /línea 1: JSON inválido/);
  assert.throws(() => parseAgentRows(JSON.stringify({ success: false })), /agent_name o success válidos/);
});

test('parses adjacent JSON objects left on a single historical JSONL line', () => {
  const rows = parseAgentRows([
    '{"agent_name":"FirstAgent","success":true}',
    '{"agent_name":"SecondAgent","success":false}',
  ].join(''));
  assert.deepEqual(rows, [
    { agent_name: 'FirstAgent', success: true },
    { agent_name: 'SecondAgent', success: false },
  ]);
});

test('rejects malformed or structurally incomplete retained task history', () => {
  assert.throws(() => parseAsyncTasks('{invalid json}'), /async_tasks\.json inválido/);
  assert.throws(() => parseAsyncTasks(JSON.stringify([{ task_id: 'missing-status' }])), /task_id y status/);
});

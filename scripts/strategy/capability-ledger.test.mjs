import assert from 'node:assert/strict';
import test from 'node:test';
import {
  scoreAgentLeaderboard,
  summarizeAgentExecutionCoverage,
} from './capability-ledger.mjs';

test('leaderboard score uses agent error rate instead of raw success rate', () => {
  const callerMisusedAgent = {
    success_rate: 0.1,
    caller_error_rate: 0.75,
    agent_error_rate: 0.05,
  };
  const agentFailures = {
    success_rate: 0.85,
    caller_error_rate: 0.05,
    agent_error_rate: 0.65,
  };
  const sharedSignals = { capacityPct: 0.5, latencyScore: 0.5 };

  const callerMisusedScore = scoreAgentLeaderboard({
    ...sharedSignals,
    agentErrorRate: callerMisusedAgent.agent_error_rate,
  });
  const agentFailureScore = scoreAgentLeaderboard({
    ...sharedSignals,
    agentErrorRate: agentFailures.agent_error_rate,
  });

  assert.ok(callerMisusedScore > agentFailureScore);
});

test('missing agent error rate receives a neutral score input', () => {
  assert.equal(
    scoreAgentLeaderboard({ agentErrorRate: null, capacityPct: 0.5, latencyScore: 0.5 }),
    0.5,
  );
});

test('execution coverage distinguishes missing stats from zero executions', () => {
  assert.deepEqual(
    summarizeAgentExecutionCoverage([
      { agent: 'missing' },
      { agent: 'never-run', stats: { executions: 0 } },
      { agent: 'active', stats: { executions: 2 } },
    ]),
    {
      available: true,
      agents_without_stats: ['missing'],
      agents_with_zero_executions: ['never-run'],
    },
  );
  assert.equal(summarizeAgentExecutionCoverage(null).available, false);
});

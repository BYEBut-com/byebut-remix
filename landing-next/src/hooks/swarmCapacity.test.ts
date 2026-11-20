import { describe, expect, it } from 'vitest';
import { mapAgentCapacity } from './swarmCapacity';

describe('mapAgentCapacity', () => {
  it('preserves measured execution and latency metrics from the sidecar', () => {
    expect(
      mapAgentCapacity({
        agents: [
          {
            agent: 'RepoInspectorAgent',
            executions: 4,
            successes: 3,
            failures: 1,
            undecided: 0,
            success_rate: 0.75,
            avg_ms: 1250,
            p95_ms: 2100,
            last_event_at: '2026-11-20T06:15:01Z',
          },
        ],
      })
    ).toEqual([
      {
        agent_id: 'RepoInspectorAgent',
        total_tasks: 4,
        successful_tasks: 3,
        failed_tasks: 1,
        undecided_tasks: 0,
        avg_execution_time_ms: 1250,
        p95_execution_time_ms: 2100,
        success_rate: 0.75,
        last_updated_ms: Date.parse('2026-11-20T06:15:01Z'),
        last_event_at: '2026-11-20T06:15:01Z',
        metrics_status: 'measured',
      },
    ]);
  });

  it('keeps registered agents without samples explicitly unmeasured', () => {
    const [agent] = mapAgentCapacity({
      agents: [
        {
          agent: 'ContextAgent',
          executions: 0,
          successes: 0,
          failures: 0,
          success_rate: null,
          avg_ms: null,
          p95_ms: null,
          last_event_at: null,
          status: 'registered_no_data',
        },
      ],
    });

    expect(agent).toMatchObject({
      agent_id: 'ContextAgent',
      total_tasks: 0,
      success_rate: null,
      avg_execution_time_ms: null,
      metrics_status: 'registered_no_data',
    });
  });

  it('does not invent a success rate for executions without an outcome', () => {
    const [agent] = mapAgentCapacity({
      agents: [
        {
          agent: 'PlanningAgent',
          executions: 2,
          successes: 0,
          failures: 0,
          undecided: 2,
          success_rate: null,
          avg_ms: 300,
        },
      ],
    });

    expect(agent?.metrics_status).toBe('awaiting_outcome');
    expect(agent?.success_rate).toBeNull();
  });
});

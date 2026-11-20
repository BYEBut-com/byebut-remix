import type { AgentPerformanceMetrics } from '@/types/swarmIntelligence';

function asNonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Convert the autonomous sidecar's event-bus snapshot to the dashboard model. */
export function mapAgentCapacity(payload: unknown): AgentPerformanceMetrics[] {
  const root = asRecord(payload);
  if (!root || !Array.isArray(root.agents)) return [];

  return root.agents.flatMap((value) => {
    const agent = asRecord(value);
    if (!agent || typeof agent.agent !== 'string' || !agent.agent.trim()) return [];

    const totalTasks = asNonNegativeInteger(agent.executions);
    const successRate = asFiniteNumber(agent.success_rate);
    const lastEventAt = typeof agent.last_event_at === 'string' ? agent.last_event_at : null;
    const parsedTimestamp = lastEventAt ? Date.parse(lastEventAt) : Number.NaN;

    return [
      {
        agent_id: agent.agent,
        total_tasks: totalTasks,
        successful_tasks: asNonNegativeInteger(agent.successes),
        failed_tasks: asNonNegativeInteger(agent.failures),
        undecided_tasks: asNonNegativeInteger(agent.undecided),
        avg_execution_time_ms: asFiniteNumber(agent.avg_ms),
        p95_execution_time_ms: asFiniteNumber(agent.p95_ms),
        success_rate: successRate,
        last_updated_ms: Number.isFinite(parsedTimestamp) ? parsedTimestamp : null,
        last_event_at: lastEventAt,
        metrics_status:
          totalTasks === 0
            ? 'registered_no_data'
            : successRate === null
              ? 'awaiting_outcome'
              : 'measured',
      },
    ];
  });
}

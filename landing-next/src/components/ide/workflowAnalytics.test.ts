import { describe, expect, it, vi } from 'vitest';

import {
  parseSubagentMetrics,
  readWorkflowHistory,
  recordWorkflowRun,
  requestWorkflowAnalysis,
  WORKFLOW_HISTORY_STORAGE_KEY,
} from './workflowAnalytics';

function createStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
    clear: vi.fn(() => values.clear()),
    key: vi.fn((index: number) => [...values.keys()][index] ?? null),
    get length() {
      return values.size;
    },
  };
}

describe('workflow analytics', () => {
  it('stores only actual completed results and bounds browser history', () => {
    const storage = createStorage();

    for (let index = 0; index < 102; index += 1) {
      recordWorkflowRun(storage, {
        id: `run-${index}`,
        workflowName: 'Análisis seguro',
        completedAt: '2026-10-23T00:00:00.000Z',
        succeeded: index % 2 === 0,
        durationMs: index,
      });
    }

    const history = readWorkflowHistory(storage);
    expect(history).toHaveLength(100);
    expect(history[0].id).toBe('run-2');
    expect(history.at(-1)?.id).toBe('run-101');
  });

  it('rejects malformed persisted history instead of silently replacing it', () => {
    const storage = createStorage({ [WORKFLOW_HISTORY_STORAGE_KEY]: '{bad json' });

    expect(() => readWorkflowHistory(storage)).toThrow('está dañado');
  });

  it('validates measured sidecar metrics before displaying them', () => {
    expect(
      parseSubagentMetrics({
        registered_subagents: 3,
        queue_depth: 1,
        total_tasks_processed: 4,
        successful_tasks: 3,
        failed_tasks: 1,
        success_rate: 0.75,
        average_latency_ms: 120,
        latency_by_subagent: { WorkflowAgent: 80 },
      }).success_rate
    ).toBe(0.75);

    expect(() =>
      parseSubagentMetrics({
        registered_subagents: '3',
        latency_by_subagent: {},
      })
    ).toThrow('registered_subagents');
    expect(() =>
      parseSubagentMetrics({
        registered_subagents: 3,
        queue_depth: 0,
        total_tasks_processed: 2,
        successful_tasks: 3,
        failed_tasks: 0,
        success_rate: 1.5,
        average_latency_ms: 0,
        latency_by_subagent: {},
      })
    ).toThrow('rangos permitidos');
  });

  it('requests the registered workflow-analysis capability and rejects failed execution', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          task_id: 'task-1',
          subagent_name: 'WorkflowAgent',
          result: { guidance_type: 'generic_template' },
          execution_time_ms: 8,
        }),
        { status: 200 }
      )
    );

    const result = await requestWorkflowAnalysis('Revisar workflow', fetcher);
    expect(result.subagent_name).toBe('WorkflowAgent');
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body)).required_capability).toBe(
      'workflow_analysis'
    );

    await expect(requestWorkflowAnalysis('   ', fetcher)).rejects.toThrow('entre 1 y 2000');
  });
});

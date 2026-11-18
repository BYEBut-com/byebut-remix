/**
 * Swarm Intelligence Dashboard Page Tests
 */

import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSwarmIntelligence } from '../../../hooks/useSwarmIntelligence';

// Mock fetch
global.fetch = vi.fn();

describe('useSwarmIntelligence Hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
  });

  it('should initialize with loading state', () => {
    const { result } = renderHook(() => useSwarmIntelligence());

    expect(result.current.loading).toBe(true);
  });

  it('should fetch mesh status on mount', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        decisions: {
          total_agents: 8,
          active_nodes: [],
          feedback_stats: {
            total_feedback: 100,
            successful_feedback: 95,
            total_decisions: 100,
            active_agents: 8,
          },
        },
      }),
    });

    const { result } = renderHook(() => useSwarmIntelligence());

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.meshStatus).not.toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('should handle fetch errors', async () => {
    (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useSwarmIntelligence());

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.error).toBe('Network error');
    expect(result.current.loading).toBe(false);
  });

  it('should record feedback', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    });

    const { result } = renderHook(() => useSwarmIntelligence());

    await act(async () => {
      const success = await result.current.recordFeedback({
        task_id: 'test_task',
        agent_id: 'test_agent',
        capability: 'test',
        success: true,
        execution_time_ms: 100,
        timestamp_ms: Date.now(),
      });

      expect(success).toBe(true);
    });
  });

  it('should apply learning', async () => {
    (global.fetch as any).mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/learning')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            adjustments: {
              agent_1: 5.0,
              agent_2: -3.0,
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    const { result } = renderHook(() => useSwarmIntelligence());

    await act(async () => {
      const adjustments = await result.current.applyLearning();

      expect(adjustments).toEqual({
        agent_1: 5.0,
        agent_2: -3.0,
      });
    });
  });
});

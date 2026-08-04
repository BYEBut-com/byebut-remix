/**
 * useSwarmDecisions Hook Tests
 *
 * Tests Swarm decision polling and state management.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSwarmDecisions } from '../hooks/useSwarmDecisions';
import * as apiModule from '../lib/api';

// Mock API module
vi.mock('../lib/api', () => ({
  swarmApi: {
    getDecisions: vi.fn(),
    getAutonomy: vi.fn(),
    approveDecision: vi.fn(),
    submitFeedback: vi.fn(),
  },
}));

describe('useSwarmDecisions Hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with empty state', () => {
    const { result } = renderHook(() => useSwarmDecisions('user-123'));
    
    expect(result.current.latestDecision).toBeNull();
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('fetches decisions on mount', async () => {
    const mockDecisions = [
      {
        decision_id: 'dec-1',
        agent_role: 'CurfewAgent',
        action_proposed: 'Pause device',
        confidence: 0.9,
        created_at_ms: Date.now(),
        autonomy_level: 'shadow',
        was_executed: false,
        pending_approval: false,
        requires_user_approval: false,
        approved: false,
        tenant_id: 'user-123',
        rationale: 'Test',
      },
    ];
    (apiModule.swarmApi.getDecisions as any).mockResolvedValue({
      data: { decisions: mockDecisions },
      error: null,
      status: 200,
    });
    (apiModule.swarmApi.getAutonomy as any).mockResolvedValue({
      data: { level: 'shadow' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    await waitFor(() => {
      expect(result.current.latestDecision).toEqual(mockDecisions[0]);
      expect(result.current.loading).toBe(false);
    });

    expect(apiModule.swarmApi.getDecisions).toHaveBeenCalledWith('user-123');
  });

  it('handles fetch errors', async () => {
    (apiModule.swarmApi.getDecisions as any).mockResolvedValue({
      data: null,
      error: 'Failed to fetch decisions',
      status: 500,
    });
    (apiModule.swarmApi.getAutonomy as any).mockResolvedValue({
      data: { level: 'shadow' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    await waitFor(() => {
      expect(result.current.error).toBe('Failed to fetch decisions');
    });
  });

  it('approves decision successfully', async () => {
    (apiModule.swarmApi.approveDecision as any).mockResolvedValue({
      data: { success: true },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    await act(async () => {
      const response = await result.current.approveDecision('dec-1');
      expect(response).toBe(true);
    });

    expect(apiModule.swarmApi.approveDecision).toHaveBeenCalledWith('dec-1', 'user-123');
  });

  it('submits feedback successfully', async () => {
    (apiModule.swarmApi.submitFeedback as any).mockResolvedValue({
      data: { success: true },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    await act(async () => {
      const response = await result.current.submitFeedback('dec-1', 5);
      expect(response).toBe(true);
    });

    expect(apiModule.swarmApi.submitFeedback).toHaveBeenCalledWith('dec-1', 5, 'user-123');
  });

  it('refreshes decisions', async () => {
    const mockDecisions = [{ 
      decision_id: 'dec-1',
      created_at_ms: Date.now(),
      autonomy_level: 'shadow',
      was_executed: false,
      pending_approval: false,
      requires_user_approval: false,
      approved: false,
      tenant_id: 'user-123',
      agent_role: 'CurfewAgent',
      action_proposed: 'Test',
      rationale: 'Test',
      confidence: 0.9,
    }];
    (apiModule.swarmApi.getDecisions as any).mockResolvedValue({
      data: { decisions: mockDecisions },
      error: null,
      status: 200,
    });
    (apiModule.swarmApi.getAutonomy as any).mockResolvedValue({
      data: { level: 'shadow' },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    await act(async () => {
      await result.current.refresh();
    });

    expect(apiModule.swarmApi.getDecisions).toHaveBeenCalled();
  });

  it('ingests decisions from external source', () => {
    const { result } = renderHook(() => useSwarmDecisions('user-123'));

    const mockDecisions = [{
      decision_id: 'dec-2',
      created_at_ms: Date.now(),
      autonomy_level: 'shadow',
      was_executed: false,
      pending_approval: false,
      requires_user_approval: false,
      approved: false,
      tenant_id: 'user-123',
      agent_role: 'CurfewAgent',
      action_proposed: 'Test',
      rationale: 'Test',
      confidence: 0.9,
    }];

    act(() => {
      result.current.ingestDecisions(mockDecisions);
    });

    expect(result.current.latestDecision).toEqual(mockDecisions[0]);
  });
});

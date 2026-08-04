/**
 * useSwarmDecisions Hook Tests
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSwarmDecisions } from './useSwarmDecisions';
import * as apiLib from '../lib/api';

// Mock API
vi.mock('../lib/api', () => ({
  swarmApi: {
    getDecisions: vi.fn(),
    getAutonomy: vi.fn(),
    approveDecision: vi.fn(),
    submitFeedback: vi.fn(),
  },
}));

describe('useSwarmDecisions', () => {
  const mockDecision = {
    decision_id: '1',
    title: 'Test Decision',
    description: 'Test description',
    created_at_ms: 1234567890,
    pending_approval: true,
    was_executed: false,
    approved: false,
  };

  const mockAutonomyLevel = 'shadow' as const;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Mock window timers
    vi.spyOn(window, 'setInterval').mockImplementation(() => 12345 as any);
    vi.spyOn(window, 'clearInterval').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('initialization', () => {
    it('should initialize with loading state', () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      expect(result.current.loading).toBe(true);
    });

    it('should load decisions and autonomy on mount', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.latestDecision).toEqual(mockDecision);
      expect(result.current.autonomyLevel).toBe(mockAutonomyLevel);
      expect(apiLib.swarmApi.getDecisions).toHaveBeenCalledWith('tenant-1');
      expect(apiLib.swarmApi.getAutonomy).toHaveBeenCalledWith('tenant-1');
    });

    it('should handle loading errors', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: null,
        error: 'Swarm no disponible',
        status: 503,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Swarm no disponible');
      expect(result.current.latestDecision).toBe(null);
    });

    it('should detect sidecar unavailability', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: null,
        error: 'Sidecar no disponible',
        status: 503,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Swarm no disponible - Sidecar no responde');
    });

    it('should not load without tenantId', async () => {
      const { result } = renderHook(() => useSwarmDecisions());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.latestDecision).toBe(null);
      expect(result.current.decisions).toEqual([]);
      expect(apiLib.swarmApi.getDecisions).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('should refresh decisions and autonomy', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.refresh();
      });

      expect(apiLib.swarmApi.getDecisions).toHaveBeenCalledTimes(2);
      expect(apiLib.swarmApi.getAutonomy).toHaveBeenCalledTimes(2);
    });
  });

  describe('polling', () => {
    it('should poll for updates', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      // Fast-forward time
      act(() => {
        vi.advanceTimersByTime(5000);
      });

      await waitFor(() => {
        expect(apiLib.swarmApi.getDecisions).toHaveBeenCalledTimes(2);
      });
    });

    it('should stop polling on unmount', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result, unmount } = renderHook(() => useSwarmDecisions('tenant-1'));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      unmount();

      act(() => {
        vi.advanceTimersByTime(10000);
      });

      // Should not call again after unmount
      expect(apiLib.swarmApi.getDecisions).toHaveBeenCalledTimes(1);
    });
  });

  describe('approveDecision', () => {
    it('should approve decision successfully', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.approveDecision).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      await act(async () => {
        const approved = await result.current.approveDecision('1');
        
        expect(approved).toBe(true);
        expect(result.current.latestDecision?.approved).toBe(true);
        expect(result.current.latestDecision?.was_executed).toBe(true);
        expect(result.current.latestDecision?.pending_approval).toBe(false);
      });
    });

    it('should handle approval errors', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.approveDecision).mockResolvedValue({
        data: null,
        error: 'Approval failed',
        status: 400,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      await act(async () => {
        const approved = await result.current.approveDecision('1');
        
        expect(approved).toBe(false);
        expect(result.current.latestDecision?.approved).toBe(false);
      });
    });

    it('should not approve without tenantId', async () => {
      const { result } = renderHook(() => useSwarmDecisions());

      await act(async () => {
        const approved = await result.current.approveDecision('1');
        
        expect(approved).toBe(false);
      });
    });
  });

  describe('submitFeedback', () => {
    it('should submit feedback successfully', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.submitFeedback).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      await act(async () => {
        const submitted = await result.current.submitFeedback('1', 5);
        
        expect(submitted).toBe(true);
        expect(apiLib.swarmApi.submitFeedback).toHaveBeenCalledWith('1', 5, 'tenant-1');
      });
    });

    it('should handle feedback errors', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.submitFeedback).mockResolvedValue({
        data: null,
        error: 'Submission failed',
        status: 400,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      await act(async () => {
        const submitted = await result.current.submitFeedback('1', 3);
        
        expect(submitted).toBe(false);
      });
    });
  });

  describe('ingestDecisions', () => {
    it('should ingest new decisions', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      const newDecision = {
        ...mockDecision,
        decision_id: '2',
        created_at_ms: 1234567891,
      };

      act(() => {
        result.current.ingestDecisions([newDecision]);
      });

      expect(result.current.latestDecision?.decision_id).toBe('2');
      expect(result.current.decisions).toHaveLength(2);
    });

    it('should update existing decisions', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: { decisions: [mockDecision] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      const updatedDecision = {
        ...mockDecision,
        approved: true,
      };

      act(() => {
        result.current.ingestDecisions([updatedDecision]);
      });

      expect(result.current.decisions).toHaveLength(1);
      expect(result.current.latestDecision?.approved).toBe(true);
    });

    it('should clear error on ingest', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: null,
        error: 'Error loading',
        status: 500,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      }, { timeout: 10000 });

      expect(result.current.error).toBe('Error loading');

      act(() => {
        result.current.ingestDecisions([mockDecision]);
      });

      expect(result.current.error).toBe(null);
    });
  });
});
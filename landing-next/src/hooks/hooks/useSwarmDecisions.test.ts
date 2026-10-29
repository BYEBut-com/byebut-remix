// @ts-nocheck
/**
 * useSwarmDecisions Hook Tests
 */

import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSwarmDecisions } from './useSwarmDecisions';
import * as apiLib from '../../lib/api';

vi.mock('../../lib/api', () => ({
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      expect(result.current.latestDecision).toEqual(mockDecision);
      expect(result.current.autonomyLevel).toBe(mockAutonomyLevel);
    });

    it('should handle loading errors', async () => {
      vi.mocked(apiLib.swarmApi.getDecisions).mockResolvedValue({
        data: null,
        error: 'Swarm no disponible - Sidecar no responde',
        status: 503,
      });
      vi.mocked(apiLib.swarmApi.getAutonomy).mockResolvedValue({
        data: { level: mockAutonomyLevel },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSwarmDecisions('tenant-1', { disablePolling: true }));

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      expect(result.current.error).toContain('Swarm no disponible');
      expect(result.current.latestDecision).toBe(null);
    });

    it('should not load without tenantId', async () => {
      const { result } = renderHook(() => useSwarmDecisions());

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      expect(result.current.latestDecision).toBe(null);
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

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      const approved = await result.current.approveDecision('1');

      expect(approved).toBe(true);
    });

    it('should not approve without tenantId', async () => {
      const { result } = renderHook(() => useSwarmDecisions());

      const approved = await result.current.approveDecision('1');

      expect(approved).toBe(false);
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

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      const submitted = await result.current.submitFeedback('1', 5);

      expect(submitted).toBe(true);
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

      await waitFor(
        () => {
          expect(result.current.loading).toBe(false);
        },
        { timeout: 10000 }
      );

      await result.current.refresh();

      expect(apiLib.swarmApi.getDecisions).toHaveBeenCalled();
    });
  });
});

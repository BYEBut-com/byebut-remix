// @ts-nocheck
/**
 * useOrganization Hook Tests
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useOrganization } from './useOrganization';
import * as apiLib from '../../lib/api';

// Mock API
vi.mock('../../lib/api', () => ({
  organizationsApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getMetrics: vi.fn(),
    getEsgReport: vi.fn(),
    inviteMember: vi.fn(),
    updateMemberRole: vi.fn(),
    removeMember: vi.fn(),
  },
}));

describe('useOrganization', () => {
  const mockOrganization = {
    id: '1',
    name: 'Test Organization',
    industry: 'Technology',
    size: 100,
    country: 'US',
    timezone: 'UTC',
    settings: {},
    is_active: true,
    created_at: '2024-01-01',
    updated_at: '2024-01-01',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should load organizations on mount', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [mockOrganization] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.organizations).toEqual([mockOrganization]);
      expect(apiLib.organizationsApi.list).toHaveBeenCalled();
    });

    it('should handle load errors', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: null,
        error: 'Failed to load',
        status: 500,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Failed to load');
      expect(result.current.organizations).toEqual([]);
    });
  });

  describe('createOrganization', () => {
    it('should create organization successfully', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.create).mockResolvedValue({
        data: { organization: mockOrganization },
        error: null,
        status: 201,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const created = await result.current.createOrganization({
          name: 'Test Organization',
          industry: 'Technology',
        });
        
        expect(created).toEqual(mockOrganization);
      });

      // Verify that loadOrganizations was called after create
      expect(apiLib.organizationsApi.list).toHaveBeenCalled();
    });

    it('should handle create errors', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.create).mockResolvedValue({
        data: null,
        error: 'Creation failed',
        status: 400,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const created = await result.current.createOrganization({
          name: 'Test Organization',
          industry: 'Technology',
        });
        
        expect(created).toBe(null);
      });

      await waitFor(() => {
        expect(result.current.error).toBe('Creation failed');
      });
    });
  });

  describe('getOrganization', () => {
    it('should get organization by id', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.get).mockResolvedValue({
        data: { organization: mockOrganization },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const org = await result.current.getOrganization('1');
        
        expect(org).toEqual(mockOrganization);
        expect(apiLib.organizationsApi.get).toHaveBeenCalledWith('1');
      });
    });

    it('should handle get errors', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.get).mockResolvedValue({
        data: null,
        error: 'Not found',
        status: 404,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const org = await result.current.getOrganization('999');
        expect(org).toBe(null);
      });

      await waitFor(() => {
        expect(result.current.error).toBe('Not found');
      });
    });
  });

  describe('updateOrganization', () => {
    it('should update organization successfully', async () => {
      const updatedOrg = { ...mockOrganization, name: 'Updated Name' };
      
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [mockOrganization] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.update).mockResolvedValue({
        data: { organization: updatedOrg },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const updated = await result.current.updateOrganization('1', { name: 'Updated Name' });
        
        expect(updated).toEqual(updatedOrg);
      });
    });
  });

  describe('deleteOrganization', () => {
    it('should delete organization successfully', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [mockOrganization] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.delete).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const deleted = await result.current.deleteOrganization('1');
        
        expect(deleted).toBe(true);
      });
    });

    it('should handle delete errors', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [mockOrganization] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.delete).mockResolvedValue({
        data: null,
        error: 'Delete failed',
        status: 400,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const deleted = await result.current.deleteOrganization('1');
        expect(deleted).toBe(false);
      });

      await waitFor(() => {
        expect(result.current.error).toBe('Delete failed');
      });
    });
  });

  describe('getOrganizationMetrics', () => {
    it('should get organization metrics', async () => {
      const mockMetrics = [
        { date: '2024-01-01', value: 100 },
        { date: '2024-01-02', value: 150 },
      ];
      
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.getMetrics).mockResolvedValue({
        data: { metrics: mockMetrics },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const metrics = await result.current.getOrganizationMetrics('1', '2024-01-01', '2024-01-31');
        
        expect(metrics).toEqual(mockMetrics);
        expect(apiLib.organizationsApi.getMetrics).toHaveBeenCalledWith('1', '2024-01-01', '2024-01-31');
      });
    });
  });

  describe('getEsgReport', () => {
    it('should get ESG report', async () => {
      const mockReport = { id: '1', score: 85, data: {} };
      
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.getEsgReport).mockResolvedValue({
        data: { report: mockReport },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const report = await result.current.getEsgReport('1', '2024-Q1');
        
        expect(report).toEqual(mockReport);
        expect(apiLib.organizationsApi.getEsgReport).toHaveBeenCalledWith('1', '2024-Q1');
      });
    });
  });

  describe('member management', () => {
    it('should invite member successfully', async () => {
      const mockMember = { id: '1', email: 'member@example.com', role: 'admin' };
      
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.inviteMember).mockResolvedValue({
        data: { member: mockMember },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const member = await result.current.inviteMember('1', 'member@example.com', 'admin');
        
        expect(member).toEqual(mockMember);
        expect(apiLib.organizationsApi.inviteMember).toHaveBeenCalledWith('1', 'member@example.com', 'admin');
      });
    });

    it('should update member role', async () => {
      const mockMember = { id: '1', email: 'member@example.com', role: 'editor' };
      
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.updateMemberRole).mockResolvedValue({
        data: { member: mockMember },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const member = await result.current.updateMemberRole('1', 'user-1', 'editor');
        
        expect(member).toEqual(mockMember);
        expect(apiLib.organizationsApi.updateMemberRole).toHaveBeenCalledWith('1', 'user-1', 'editor');
      });
    });

    it('should remove member successfully', async () => {
      vi.mocked(apiLib.organizationsApi.list).mockResolvedValue({
        data: { organizations: [] },
        error: null,
        status: 200,
      });
      
      vi.mocked(apiLib.organizationsApi.removeMember).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useOrganization());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const removed = await result.current.removeMember('1', 'user-1');
        
        expect(removed).toBe(true);
        expect(apiLib.organizationsApi.removeMember).toHaveBeenCalledWith('1', 'user-1');
      });
    });
  });
});
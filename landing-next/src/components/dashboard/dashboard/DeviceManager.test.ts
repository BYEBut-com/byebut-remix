// @ts-nocheck
/**
 * DeviceManager Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useDeviceManager } from './DeviceManager';
import * as apiLib from '../../../lib/api';

// Mock the API
vi.mock('../../../lib/api', () => ({
  devicesApi: {
    list: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  },
}));

describe('useDeviceManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with loading state', async () => {
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: { devices: [] },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    
    expect(result.current.children).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('fetches devices on mount', async () => {
    const mockDevices = [
      {
        id: 'id-1',
        device_id: 'device-1',
        device_name: 'Test Device',
        device_type: 'android' as const,
        is_active: true,
        last_seen_at: '2024-01-01T00:00:00Z',
        registered_at: '2024-01-01T00:00:00Z',
        enforcement_status: 'active' as const,
      },
    ];
    
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: { devices: mockDevices },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(apiLib.devicesApi.list).toHaveBeenCalled();
    expect(result.current.children.length).toBe(1);
  });

  it('handles API errors gracefully', async () => {
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: null,
      error: 'Failed to fetch devices',
      status: 500,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('Failed to fetch devices');
  });

  it('refreshes devices when handleRefresh is called', async () => {
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: { devices: [] },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const initialCallCount = apiLib.devicesApi.list.mock.calls.length;

    await act(async () => {
      await result.current.handleRefresh();
    });

    await waitFor(() => {
      expect(apiLib.devicesApi.list.mock.calls.length).toBe(initialCallCount + 1);
    });
  });

  it('pauses device when handlePauseDevice is called', async () => {
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: { devices: [] },
      error: null,
      status: 200,
    });
    vi.mocked(apiLib.devicesApi).pause.mockResolvedValue({
      data: { success: true },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.handlePauseDevice('device-1');
    });

    expect(apiLib.devicesApi.pause).toHaveBeenCalledWith('device-1');
  });

  it('resumes device when handleResumeDevice is called', async () => {
    vi.mocked(apiLib.devicesApi).list.mockResolvedValue({
      data: { devices: [] },
      error: null,
      status: 200,
    });
    vi.mocked(apiLib.devicesApi).resume.mockResolvedValue({
      data: { success: true },
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.handleResumeDevice('device-1');
    });

    expect(apiLib.devicesApi.resume).toHaveBeenCalledWith('device-1');
  });
});
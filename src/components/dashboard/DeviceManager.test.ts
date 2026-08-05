// @ts-nocheck
/**
 * DeviceManager Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useDeviceManager } from './DeviceManager';
import * as apiLib from '../../lib/api';

// Mock the API
vi.mock('../../lib/api', () => ({
  devicesApi: {
    listDevices: vi.fn(),
    pauseDevice: vi.fn(),
    resumeDevice: vi.fn(),
  },
}));

describe('useDeviceManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with loading state', () => {
    const { result } = renderHook(() => useDeviceManager());
    
    expect(result.current.loading).toBe(true);
    expect(result.current.children).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('fetches devices on mount', async () => {
    const mockDevices = [
      {
        id: '1',
        device_id: 'device-1',
        device_name: 'Test Device',
        device_type: 'android' as const,
        is_active: true,
        last_seen_at: '2024-01-01T00:00:00Z',
        registered_at: '2024-01-01T00:00:00Z',
        enforcement_status: 'unlocked' as const,
      },
    ];
    
    vi.mocked(apiLib.devicesApi).listDevices.mockResolvedValue({
      data: mockDevices,
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(apiLib.devicesApi.listDevices).toHaveBeenCalled();
    expect(result.current.children.length).toBe(1);
  });

  it('handles API errors gracefully', async () => {
    vi.mocked(apiLib.devicesApi).listDevices.mockResolvedValue({
      data: null,
      error: 'API Error',
      status: 500,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('API Error');
  });

  it('refreshes devices when handleRefresh is called', async () => {
    vi.mocked(apiLib.devicesApi).listDevices.mockResolvedValue({
      data: [],
      error: null,
      status: 200,
    });

    const { result } = renderHook(() => useDeviceManager());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    const initialCallCount = apiLib.devicesApi.listDevices.mock.calls.length;

    await act(async () => {
      await result.current.handleRefresh();
    });

    await waitFor(() => {
      expect(apiLib.devicesApi.listDevices.mock.calls.length).toBe(initialCallCount + 1);
    });
  });

  it('pauses device when handlePauseDevice is called', async () => {
    vi.mocked(apiLib.devicesApi).listDevices.mockResolvedValue({
      data: [],
      error: null,
      status: 200,
    });
    vi.mocked(apiLib.devicesApi).pauseDevice.mockResolvedValue({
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

    expect(apiLib.devicesApi.pauseDevice).toHaveBeenCalledWith('device-1');
  });

  it('resumes device when handleResumeDevice is called', async () => {
    vi.mocked(apiLib.devicesApi).listDevices.mockResolvedValue({
      data: [],
      error: null,
      status: 200,
    });
    vi.mocked(apiLib.devicesApi).resumeDevice.mockResolvedValue({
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

    expect(apiLib.devicesApi.resumeDevice).toHaveBeenCalledWith('device-1');
  });
});
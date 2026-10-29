import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockUseRealtime } = vi.hoisted(() => ({
  mockUseRealtime: vi.fn(),
}));

vi.mock('@/hooks/useRealtime', () => ({ useRealtime: mockUseRealtime }));

import { DeviceStatusWidget } from './DeviceStatusWidget';

describe('DeviceStatusWidget', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    mockUseRealtime.mockReturnValue({ isConnected: false });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('labels fallback devices as demo when the API omits the device list', async () => {
    render(<DeviceStatusWidget accountId="account-1" />);

    expect(await screen.findByText('[DEMO] Datos ilustrativos; sin conexión al backend.')).toBeVisible();
    expect(screen.getByText('iPhone de Juan')).toBeVisible();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockUseAuth, mockUseRealtime } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUseRealtime: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('@/hooks/useRealtime', () => ({ useRealtime: mockUseRealtime }));

import { DeviceStatusWidget } from './DeviceStatusWidget';

describe('DeviceStatusWidget', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({
        devices: [
          {
            device_id: 'dev-1',
            device_name: 'Notebook de Ana',
            device_type: 'laptop',
            status: 'online',
            last_heartbeat: new Date().toISOString(),
          },
        ],
      }),
    });
    mockUseAuth.mockReturnValue({ session: { access_token: 'session-token' } });
    mockUseRealtime.mockReturnValue({ isConnected: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('fetches devices from the user-scoped list endpoint and renders them', async () => {
    render(<DeviceStatusWidget accountId="account-1" />);

    expect(await screen.findByText('Notebook de Ana')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/devices/list?limit=20',
      expect.objectContaining({
        headers: { Authorization: 'Bearer session-token' },
      })
    );
  });

  it('shows an honest empty state when the user has no devices', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ devices: [] }) });

    render(<DeviceStatusWidget accountId="account-1" />);

    expect(
      await screen.findByText('No hay dispositivos registrados aún.')
    ).toBeVisible();
  });

  it('prompts login when there is no session', async () => {
    mockUseAuth.mockReturnValue({ session: null });

    render(<DeviceStatusWidget />);

    expect(
      await screen.findByText('Iniciá sesión para ver tus dispositivos.')
    ).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

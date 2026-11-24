import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockUseAuth, mockUseRealtime } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUseRealtime: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: mockUseAuth }));
vi.mock('@/hooks/useRealtime', () => ({ useRealtime: mockUseRealtime }));

import { CarbonFootprintWidget } from './CarbonFootprintWidget';

describe('CarbonFootprintWidget', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({ carbon: { weekKg: 1.25, monthKg: 4.5 } }),
    });
    mockUseAuth.mockReturnValue({ session: { access_token: 'session-token' } });
    mockUseRealtime.mockReturnValue({ isConnected: false });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('fetches the authenticated dashboard stats route and refreshes on CarbonUpdate', async () => {
    render(<CarbonFootprintWidget accountId="account-1" />);

    await screen.findByText('1.25');
    const requestOptions = {
      headers: { Authorization: 'Bearer session-token' },
    };
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/v1/dashboard/stats',
      requestOptions
    );

    const realtimeOptions = mockUseRealtime.mock.calls.at(-1)?.[0] as {
      onEvent: (event: { type: string; data: unknown; timestamp: string }) => void;
    };
    await act(async () => {
      realtimeOptions.onEvent({
        type: 'CarbonUpdate',
        data: { co2_saved_kg: 0.1 },
        timestamp: new Date().toISOString(),
      });
    });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('does not present unavailable metrics as zero', async () => {
    fetchMock.mockResolvedValue({ ok: false });

    render(<CarbonFootprintWidget accountId="account-1" />);

    expect(await screen.findByRole('status')).toHaveTextContent('Métricas no disponibles');
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.queryByText('0.00')).not.toBeInTheDocument();
  });
});
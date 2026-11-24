import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { mockUseAuth } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: mockUseAuth }));

import { ScreenTimeWidget } from './ScreenTimeWidget';

describe('ScreenTimeWidget', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({
        screenTime: { todayMinutes: 145, weeklyAverageMinutes: 120 },
      }),
    });
    mockUseAuth.mockReturnValue({ session: { access_token: 'session-token' } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('fetches user-scoped dashboard stats and renders screen time', async () => {
    render(<ScreenTimeWidget accountId="account-1" />);

    expect(await screen.findByText('2h 25m')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/dashboard/stats',
      expect.objectContaining({
        headers: { Authorization: 'Bearer session-token' },
      })
    );
  });

  it('shows an honest unavailable state when the API omits screen-time data', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });

    render(<ScreenTimeWidget accountId="account-1" />);

    expect(
      await screen.findByText('Tiempo de pantalla no disponible.')
    ).toBeVisible();
  });

  it('prompts login when there is no session', async () => {
    mockUseAuth.mockReturnValue({ session: null });

    render(<ScreenTimeWidget />);

    expect(
      await screen.findByText('Iniciá sesión para ver tu tiempo de pantalla.')
    ).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

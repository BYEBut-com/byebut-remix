import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { ScreenTimeWidget } from './ScreenTimeWidget';

describe('ScreenTimeWidget', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('labels fallback metrics as demo when the API omits screen-time data', async () => {
    render(<ScreenTimeWidget accountId="account-1" />);

    expect(await screen.findByText('[DEMO] Datos ilustrativos; sin conexión al backend.')).toBeVisible();
    expect(screen.getByText('2h 25m')).toBeVisible();
  });
});

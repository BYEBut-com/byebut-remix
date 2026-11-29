// @vitest-environment jsdom

import { createElement } from 'react';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import nextConfig from '../../next.config.mjs';
import FamilyDashboard from '../app/dashboard/family/page';
import ChildProfileManager from '../components/dashboard/dashboard/ChildProfileManager';

vi.mock('@/contexts/AuthContext', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/contexts/AuthContext')>();
  return {
    ...mod,
    useAuth: () => ({
      session: {
        user: {
          app_metadata: { role: 'admin' },
          user_metadata: { full_name: 'Test Admin' },
        },
      },
    }),
  };
});

const realProfile = {
  id: 'profile-real',
  child_id: 'child-real',
  parent_user_id: 'parent-real',
  display_name: 'Perfil real',
  avatar_emoji: '🧒',
  theme_color: '#6366f1',
  grade_level: '6°',
  permissions: {
    can_request_extra_time: true,
    can_negotiate_curfew: false,
    can_see_family_stats: false,
    max_daily_screen_time_override: 30,
  },
  notification_preferences: {
    curfew_reminders: true,
    screen_time_warnings: true,
    achievement_alerts: true,
    parent_check_ins: true,
  },
  is_active: true,
  created_at: '2026-10-27T00:00:00.000Z',
};

describe('family profile integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('routes child profiles to the Express backend, not the Rust sidecar', async () => {
    const rewrites = await nextConfig.rewrites?.();
    const list = Array.isArray(rewrites) ? rewrites : [];
    const explicit = list.find((rewrite) => rewrite.source === '/api/v1/child-profiles/:path*');
    const catchAll = list.find((rewrite) => rewrite.source === '/api/v1/:path*');
    const effective = explicit ?? catchAll;

    expect(effective).toBeDefined();
    expect(effective?.destination).not.toContain('8080');
    expect(effective?.destination).toMatch(/localhost:3002|railway\.app/);
  });

  it('renders profiles returned by the authenticated backend endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ profiles: [realProfile] }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => {
      render(createElement(ChildProfileManager, {}));
    });

    expect(await screen.findByText('Perfil real')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/child-profiles'),
      expect.objectContaining({
        headers: expect.any(Headers),
        credentials: 'include',
      })
    );
  });

  it('shows an API error instead of substituting sample children', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => {
      render(createElement(ChildProfileManager, {}));
    });

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy();
    expect(screen.queryByText('Mateo')).toBeNull();
    expect(screen.queryByText('Sofía')).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /reintentar/i }));
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('renders the family dashboard with real DRP status', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        current_phase: 'Smoke',
        health_level: 'optimal',
        failure_count: 0,
        smoke_passed: true,
        core_passed: true,
        local_mode_active: true,
        estimated_recovery_minutes: 0,
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => {
      render(createElement(FamilyDashboard));
    });

    expect(screen.getByText('Dashboard Familiar')).toBeTruthy();
    expect(screen.getByText('Estado del sistema')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Administrar dispositivos/i }).getAttribute('href')
    ).toBe('/admin/internal/devices');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/drp\/status$/),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('shows backend failures instead of inventing a system status', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => {
      render(createElement(FamilyDashboard));
    });

    expect(await screen.findByText(/nota de conexión/i)).toBeTruthy();
    expect(screen.queryByText('Nominal')).toBeNull();
  });
});

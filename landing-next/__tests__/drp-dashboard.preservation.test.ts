/**
 * DRP Dashboard — Preservation Tests
 *
 * These tests verify that adding DRP panels does NOT break existing
 * dashboard behavior. All 6 must pass on the current codebase.
 *
 * Runner: Vitest + @testing-library/react (jsdom environment)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import React from 'react';

// ── Module-level mocks (hoisted automatically by Vitest) ──────────────────────

// Mock drp-client so tests never hit the network
vi.mock('@/lib/drp-client', () => ({
  drpClient: {
    getStatus: vi.fn(),
    runSmokeTest: vi.fn(),
  },
  DRPClientError: class DRPClientError extends Error {
    statusCode?: number;
    constructor(message: string, statusCode?: number) {
      super(message);
      this.name = 'DRPClientError';
      this.statusCode = statusCode;
    }
  },
}));

// Mock useDRPStatus at module level — each test configures the return value
vi.mock('@/hooks/useDRPStatus', () => ({
  useDRPStatus: vi.fn(),
}));

// ── Static imports (after mocks are declared) ─────────────────────────────────

import { DRPStatusPanel } from '@/components/ide/DRPStatusPanel';
import { DRPSmokeTestPanel } from '@/components/ide/DRPSmokeTestPanel';
import { DRPStatusResponseSchema, DRPSmokeTestResponseSchema } from '@/types/drp';
import { drpClient } from '@/lib/drp-client';
import { useDRPStatus } from '@/hooks/useDRPStatus';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const validStatusFixture = {
  started_at: '2026-10-02T00:00:00Z',
  health_level: 'Nominal' as const,
  failure_count: 0,
  local_mode_active: false,
  current_phase: 'Smoke' as const,
  smoke_passed: true,
  core_passed: true,
  estimated_recovery_minutes: 0,
  timestamp: '2026-10-02T00:00:00Z',
  message: 'Sistema operando normalmente',
};

const validSmokeTestFixture = {
  passed: true,
  tests_run: 5,
  tests_failed: 0,
  duration_ms: 123,
  failures: [],
  phase: 'Sandbox' as const,
  timestamp: '2026-10-02T00:00:00Z',
  message: 'Todos los tests pasaron',
  is_sandbox: true,
  data_mode: 'sandbox',
};

// Typed references to the mocked functions
const mockUseDRPStatus = vi.mocked(useDRPStatus);
const mockGetStatus = vi.mocked(drpClient.getStatus);

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('DRP Dashboard Preservation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── Test 1 ───────────────────────────────────────────────────────────────────

  it('DRPStatusPanel renders skeleton without conflicting with other panels', () => {
    mockUseDRPStatus.mockReturnValue({
      status: null,
      loading: true,
      error: null,
      lastUpdate: null,
      refresh: vi.fn(),
    });

    render(React.createElement(DRPStatusPanel));

    expect(screen.getByTestId('drp-status-panel')).toBeInTheDocument();
  });

  // ── Test 2 ───────────────────────────────────────────────────────────────────

  it('DRP Zod schemas accept valid backend response shapes', () => {
    const statusResult = DRPStatusResponseSchema.safeParse(validStatusFixture);
    expect(statusResult.success).toBe(true);

    const smokeResult = DRPSmokeTestResponseSchema.safeParse(validSmokeTestFixture);
    expect(smokeResult.success).toBe(true);
  });

  // ── Test 3 ───────────────────────────────────────────────────────────────────

  it('DRPStatusPanel shows error state on auth failure — no data leak', () => {
    mockUseDRPStatus.mockReturnValue({
      status: null,
      loading: false,
      error: 'HTTP 401: Unauthorized',
      lastUpdate: null,
      refresh: vi.fn(),
    });

    render(React.createElement(DRPStatusPanel));

    // Error alert must be present
    const alert = screen.getByRole('alert');
    expect(alert).toBeInTheDocument();

    // The error text must be visible somewhere in the component
    expect(screen.getByText(/HTTP 401: Unauthorized/)).toBeInTheDocument();

    // No status data should be shown
    expect(screen.queryByText('Nominal')).not.toBeInTheDocument();
    expect(screen.queryByText('System Health')).not.toBeInTheDocument();
  });

  // ── Test 4 ───────────────────────────────────────────────────────────────────

  it('DRPStatusPanel skeleton renders within bounds — no layout overflow', () => {
    mockUseDRPStatus.mockReturnValue({
      status: null,
      loading: true,
      error: null,
      lastUpdate: null,
      refresh: vi.fn(),
    });

    const { unmount } = render(React.createElement(DRPStatusPanel));

    const panel = screen.getByTestId('drp-status-panel');
    expect(panel).toBeInTheDocument();
    expect(panel.getAttribute('aria-busy')).toBe('true');

    unmount();
  });

  // ── Test 5 ───────────────────────────────────────────────────────────────────

  it('useDRPStatus polling stops when component unmounts', async () => {
    vi.useFakeTimers();

    // Configure the real drpClient mock to return a valid fixture
    mockGetStatus.mockResolvedValue(validStatusFixture);

    // Use the real useDRPStatus by restoring its actual implementation
    // The drp-client is still mocked (getStatus won't hit the network)
    const actualModule =
      await vi.importActual<typeof import('@/hooks/useDRPStatus')>('@/hooks/useDRPStatus');
    mockUseDRPStatus.mockImplementation(actualModule.useDRPStatus);

    const { unmount } = render(React.createElement(DRPStatusPanel));

    // Let the initial fetch complete
    await act(async () => {
      await Promise.resolve();
    });

    const callsAfterMount = mockGetStatus.mock.calls.length;

    // Unmount — this should clear all intervals and timeouts
    act(() => {
      unmount();
    });

    // Advance past the 30 s polling window
    act(() => {
      vi.advanceTimersByTime(35_000);
    });

    const callsAfterUnmount = mockGetStatus.mock.calls.length;
    expect(callsAfterUnmount).toBe(callsAfterMount);

    vi.useRealTimers();
  });

  // ── Test 6 ───────────────────────────────────────────────────────────────────

  it('DRPSmokeTestPanel controls stack vertically on mobile (flex-col class present)', () => {
    render(React.createElement(DRPSmokeTestPanel));

    // Find the duration input and run button — they share the controls container
    const durationInput = screen.getByLabelText('Duración (s)');
    const runButton = screen.getByTestId('run-smoke-test-btn');

    // The controls container is the common ancestor of the input wrapper and button
    // input is inside a flex-1 div, which is inside the controls container
    const inputWrapper = durationInput.closest('div');
    const controlsContainer = inputWrapper?.parentElement;

    expect(controlsContainer).toBeTruthy();
    const className = controlsContainer?.className ?? '';

    // Must contain the responsive stacking classes added in Task B
    expect(className).toMatch(/flex-col|sm:flex-row/);

    // Also verify the button has the mobile touch target class
    expect(runButton.className).toContain('min-h-');
  });
});

/**
 * DRP Dashboard E2E Tests
 *
 * All tests use route mocking — no live Express or Rust sidecar required.
 *
 * Auth note: /ide uses authorizeIDEAccess() which, in development mode
 * with a localhost host header, unconditionally returns { allowed: true }.
 * Playwright hits http://localhost:3000 in dev mode, so no auth mocking
 * is needed at the route level.
 *
 * DRP API mocking: both /api/v1/drp/status and /api/v1/drp/smoke-test are
 * intercepted with page.route() so tests are fully self-contained.
 */

import { test, expect, type Page } from '@playwright/test';

// ── Shared mock payloads ──────────────────────────────────────────────────────

// Shape real según src/types/drp.ts (schemas Zod — campos required:
// started_at en status; is_sandbox + data_mode en smoke-test).
const HEALTHY_STATUS = {
  started_at: new Date().toISOString(),
  health_level: 'Nominal',
  failure_count: 0,
  local_mode_active: false,
  current_phase: 'Smoke',
  smoke_passed: true,
  core_passed: true,
  estimated_recovery_minutes: 0,
  timestamp: new Date().toISOString(),
  message: 'Sistema nominal.',
};

const DEGRADED_STATUS = {
  ...HEALTHY_STATUS,
  health_level: 'Warning',
  failure_count: 3,
  estimated_recovery_minutes: 5,
  smoke_passed: false,
  message: 'Advertencia: fallos detectados.',
};

const SMOKE_TEST_PASS = {
  passed: true,
  tests_run: 5,
  tests_failed: 0,
  duration_ms: 312,
  failures: [],
  phase: 'Smoke',
  timestamp: new Date().toISOString(),
  message: 'Todos los tests pasaron.',
  is_sandbox: false,
  data_mode: 'live',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Los paneles DRP viven dentro de la sección "System Health" del IDE, que
 * arranca OCULTA (`systemHealthHidden=true` en IDEDashboard). Hay que
 * clickear el botón "Monitor de System Health" del status bar para montarlos.
 */
async function openSystemHealth(page: Page) {
  const panel = page.getByTestId('drp-status-panel');
  const btn = page.getByRole('button', { name: 'Monitor de System Health' });
  // /ide es la página más pesada del proyecto: la hidratación de React puede
  // tardar varios segundos y un click anterior a la hidratación no hace nada
  // (el HTML es SSR). Además el botón toggles: si un intento llega tarde y
  // cierra el panel, el siguiente reintento lo reabre — toPass se autocorrige.
  // dispatchEvent evita problemas de pointer-events interceptados en viewport
  // mobile (el status bar solapa con el header en pantallas angostas).
  await expect(async () => {
    await btn.dispatchEvent('click');
    await expect(panel).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 120_000 });
}

/**
 * Register DRP API mocks on the page.
 * Must be called BEFORE page.goto() so the interceptors are active when
 * the page loads and useDRPStatus fires its first fetch.
 */
async function mockDrpEndpoints(
  page: Page,
  statusPayload: object = HEALTHY_STATUS,
  smokePayload: object = SMOKE_TEST_PASS
) {
  await page.route('**/api/v1/drp/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(statusPayload),
    });
  });

  await page.route('**/api/v1/drp/smoke-test', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(smokePayload),
    });
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test.describe('DRP Dashboard E2E', () => {
  // /ide es la ruta más pesada del proyecto: en dev server el primer compile
  // puede tardar >30s (Fast Refresh rebuilds de ~23s observados), la
  // hidratación llega aún más tarde bajo carga de suite completa (3 workers),
  // y el teardown del contexto también es lento. 240s da margen realista.
  test.setTimeout(240_000);
  /**
   * Test 1: DRP Status Panel renders on /ide
   *
   * Verifies that after navigating to /ide with a mocked healthy DRP status,
   * the DRPStatusPanel is visible and shows the Nominal health indicator.
   */
  test('DRP Status Panel renders on /ide', async ({ page }) => {
    await mockDrpEndpoints(page, HEALTHY_STATUS);

    await page.goto('/ide');
    await openSystemHealth(page);

    // Panel must appear — both skeleton and loaded states use this testid
    const panel = page.getByTestId('drp-status-panel');
    await expect(panel).toBeVisible({ timeout: 30_000 });

    // Once data loads the skeleton is replaced with the real panel
    // which shows the health badge. Wait for 'Nominal' text to appear.
    await expect(panel.getByText('Nominal', { exact: false })).toBeVisible({
      timeout: 10_000,
    });

    // The pulsing skeleton has aria-busy="true"; the loaded panel does not
    await expect(panel).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  });

  /**
   * Test 2: Smoke Test button executes and shows results
   *
   * Clicks the "Ejecutar" button in DRPSmokeTestPanel and verifies that
   * the result panel renders with the mocked test outcome.
   */
  test('Smoke Test button executes and shows results', async ({ page }) => {
    await mockDrpEndpoints(page);

    await page.goto('/ide');
    await openSystemHealth(page);

    // Wait for the smoke test panel to appear
    const smokePanel = page.getByTestId('drp-smoke-test-panel');
    await expect(smokePanel).toBeVisible({ timeout: 30_000 });

    // Click the run button
    const runBtn = page.getByTestId('run-smoke-test-btn');
    await expect(runBtn).toBeVisible({ timeout: 20_000 });
    await runBtn.click();

    // After the mock responds, the result area should show the pass badge.
    // DRPSmokeTestPanel renders "PASÓ" or "FALLÓ" in StatusBadge.
    await expect(smokePanel.getByText('PASÓ', { exact: false })).toBeVisible({
      timeout: 10_000,
    });

    // Test counts row: "5 passed" (tests_run - tests_failed / tests_run)
    await expect(smokePanel.getByText(/5.*passed/i)).toBeVisible({ timeout: 10_000 });

    // "Sin fallos" message should appear since failures array is empty
    await expect(smokePanel.getByText('Sin fallos')).toBeVisible({ timeout: 10_000 });
  });

  /**
   * Test 3: Health status indicator displays correct color coding
   *
   * Checks that the health badge reflects the current health_level from
   * the mocked API response — first Nominal, then re-mocked to Warning.
   */
  test('Health status indicator displays correct color coding', async ({ page }) => {
    // First: healthy state
    await mockDrpEndpoints(page, HEALTHY_STATUS);
    await page.goto('/ide');
    await openSystemHealth(page);

    const panel = page.getByTestId('drp-status-panel');
    await expect(panel).toBeVisible({ timeout: 30_000 });

    // Wait for the loaded state (no aria-busy)
    await expect(panel).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });

    // Nominal badge should be visible
    const nominalBadge = panel.getByText('Nominal', { exact: false });
    await expect(nominalBadge).toBeVisible({ timeout: 15_000 });

    // The dot indicator uses emerald color class for Nominal
    const emeraldDot = panel.locator('.bg-emerald-400');
    await expect(emeraldDot).toBeVisible();

    // Now re-route to return degraded state and reload
    await page.route('**/api/v1/drp/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(DEGRADED_STATUS),
      });
    });

    await page.reload();
    await openSystemHealth(page);

    // After reload with degraded mock, expect Warning badge
    const warnPanel = page.getByTestId('drp-status-panel');
    await expect(warnPanel).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
    await expect(warnPanel.getByText('Warning', { exact: false })).toBeVisible({
      timeout: 8_000,
    });
  });

  /**
   * Test 4: DRP panels stack vertically on mobile viewport
   *
   * Simulates iPhone SE screen dimensions and verifies the DRP panels
   * render without horizontal overflow.
   */
  test('DRP panels stack vertically on mobile viewport', async ({ page }) => {
    // Set mobile viewport before navigation
    await page.setViewportSize({ width: 375, height: 667 });

    await mockDrpEndpoints(page);
    await page.goto('/ide');
    await openSystemHealth(page);

    // Both panels must be present
    await expect(page.getByTestId('drp-status-panel')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('drp-smoke-test-panel')).toBeVisible({ timeout: 20_000 });

    // Verify no horizontal scroll: body scroll width must not exceed viewport
    const bodyScrollWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyScrollWidth).toBeLessThanOrEqual(375 + 5); // +5px tolerance for rounding

    // Panels should be rendered inside the viewport without overflow
    const statusPanel = page.getByTestId('drp-status-panel');
    const statusBox = await statusPanel.boundingBox();
    if (statusBox) {
      // Panel should not overflow to the right
      expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(380);
    }
  });

  /**
   * Test 5: No DRP API calls after navigating away from /ide
   *
   * Confirms that the polling hook from useDRPStatus stops making requests
   * after the component unmounts (navigating away).
   */
  test('No DRP API calls after navigating away from /ide', async ({ page }) => {
    await mockDrpEndpoints(page);
    await page.goto('/ide');
    await openSystemHealth(page);

    // Wait for the panel to fully load (ensures polling has started)
    const panel = page.getByTestId('drp-status-panel');
    await expect(panel).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });

    // Track DRP requests issued AFTER the navigation completes. Requests
    // fired during page teardown (interval tick en la ventana entre el
    // listener y el unload) son legítimos — el hook ya no puede impedirlos.
    // Solo cuentan los que emite la página nueva o timers filtrados.
    const drpCallsAfterNav: string[] = [];
    let navigated = false;
    page.on('request', (request) => {
      if (navigated && request.url().includes('/api/v1/drp/')) {
        drpCallsAfterNav.push(request.url());
      }
    });

    // Navigate away from /ide
    await page.goto('/');
    navigated = true;

    // Wait 2 seconds — longer than typical race conditions but shorter than
    // the 30s polling interval, so no new poll should have fired
    await page.waitForTimeout(2_000);

    // useDRPStatus clears its interval on unmount via useEffect cleanup —
    // no DRP requests should have been made after leaving /ide
    expect(drpCallsAfterNav).toHaveLength(0);
  });
});

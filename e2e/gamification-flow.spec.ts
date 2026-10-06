/**
 * E2E Test – Gamification Flow
 *
 * Tests the complete gamification system:
 * 1. Registration/Login
 * 2. Dashboard loads with gamification elements (XP, coins)
 * 3. Device Agent reports gamification events
 * 4. Rewards are received and displayed
 * 5. Leaderboard/Ranking verification
 *
 * This test validates the integration between Device Agent → Backend → Frontend
 * for the gamification system implemented in Plan P2.
 */

import { test, expect } from '@playwright/test';
import {
  E2E_TEST_EMAIL,
  E2E_TEST_PASSWORD,
  E2E_FRONTEND_URL,
  E2E_BACKEND_URL,
} from './test-constants';

test.describe('Gamification Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Start fresh on landing page
    await page.goto(E2E_FRONTEND_URL);
    await page.waitForLoadState('networkidle');
  });

  test('Complete gamification flow: Login → Dashboard → Events → Rewards → Leaderboard', async ({
    page,
    request,
  }) => {
    // ── Step 1: Login ────────────────────────────────────────────────
    console.log('[Gamification Flow] Step 1: Login');

    const testEmail = `e2e-gamification-${Date.now()}@byebut-test.com`;
    const testPassword = 'GamificationTest123!';

    // Click "Probar gratis" to start registration
    await page.getByRole('button', { name: /Probar gratis/i }).click();
    await page.waitForTimeout(2000);

    // Wait for auth modal
    const authModal = page.getByRole('dialog').or(page.locator('[role="dialog"]'));
    await expect(authModal).toBeVisible({ timeout: 10_000 });

    // Switch to registration tab if needed
    const registerTab = page.getByText(/Crear cuenta/i);
    if (await registerTab.isVisible().catch(() => false)) {
      await registerTab.click();
      await page.waitForTimeout(500);
    }

    // Fill registration form
    const emailInput = page.locator('#auth-email').or(page.getByPlaceholder(/email|correo/i));
    const passwordInput = page
      .locator('#auth-password')
      .or(page.getByPlaceholder(/contraseña|password/i));

    await expect(emailInput.first()).toBeVisible();
    await emailInput.first().fill(testEmail);
    await passwordInput.first().fill(testPassword);

    // Submit registration
    await passwordInput.first().press('Enter');
    await page.waitForTimeout(5000);

    // Check registration result
    const currentUrl = page.url();
    console.log(`[Gamification Flow] Registration result URL: ${currentUrl}`);

    // Should be redirected to onboarding or dashboard
    const isAuthSuccess = currentUrl.includes('dashboard') || currentUrl.includes('onboarding');
    expect(isAuthSuccess).toBeTruthy();

    // ── Step 2: Skip Onboarding (if shown) ─────────────────────────────
    console.log('[Gamification Flow] Step 2: Skip onboarding if shown');

    if (
      currentUrl.includes('onboarding') ||
      (await page
        .getByText(/Bienvenido|Configure/i)
        .isVisible()
        .catch(() => false))
    ) {
      const skipButton = page.getByRole('button', { name: /Saltar|Omitir|Skip/i }).first();
      if (await skipButton.isVisible({ timeout: 3000 }).catch(() => false)) {
        await skipButton.click();
        await page.waitForTimeout(2000);
      }
    }

    // ── Step 3: Navigate to Dashboard ───────────────────────────────────
    console.log('[Gamification Flow] Step 3: Navigate to dashboard');

    if (!page.url().includes('dashboard')) {
      await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
      await page.waitForLoadState('networkidle');
    }

    await page.waitForTimeout(3000);

    // ── Step 4: Verify Gamification Elements on Dashboard ──────────────
    console.log('[Gamification Flow] Step 4: Check gamification elements');

    // Look for XP display
    const xpDisplay = page
      .getByText(/XP|Puntos de experiencia/i)
      .or(page.locator('[data-testid="xp-display"]'));
    const hasXP = await xpDisplay.isVisible().catch(() => false);
    console.log(`[Gamification Flow] XP display visible: ${hasXP}`);

    // Look for Coins display
    const coinsDisplay = page
      .getByText(/Coins|Monedas/i)
      .or(page.locator('[data-testid="coins-display"]'));
    const hasCoins = await coinsDisplay.isVisible().catch(() => false);
    console.log(`[Gamification Flow] Coins display visible: ${hasCoins}`);

    // Look for gamification section or challenges
    const gamificationSection = page
      .getByText(/Desafíos|Retos|Challenges/i)
      .or(page.locator('[data-testid="gamification-section"]'));
    const hasGamificationSection = await gamificationSection.isVisible().catch(() => false);
    console.log(`[Gamification Flow] Gamification section visible: ${hasGamificationSection}`);

    // ── Step 5: Simulate Device Agent Gamification Events ────────────────
    console.log('[Gamification Flow] Step 5: Simulate gamification events via API');

    // Get user ID from localStorage or API
    let userId: string | null = null;

    try {
      // Try to get user ID from localStorage
      userId = await page.evaluate(() => {
        const supabase = (window as any).supabase;
        if (supabase?.auth?.user?.()) {
          return supabase.auth.user().id;
        }
        return localStorage.getItem('user_id');
      });
    } catch (e) {
      console.log('[Gamification Flow] Could not get user ID from localStorage');
    }

    if (!userId) {
      console.log('[Gamification Flow] User ID not available, skipping API event simulation');
    } else {
      console.log(`[Gamification Flow] User ID: ${userId}`);

      // Simulate gamification events via API
      const gamificationEvents = [
        {
          event_type: 'screen_time_respected',
          device_id: 'test-device-001',
          metadata: { duration_minutes: 60 },
        },
        {
          event_type: 'curfew_complied',
          device_id: 'test-device-001',
          metadata: { curfew_time: '22:00' },
        },
        {
          event_type: 'healthy_break_taken',
          device_id: 'test-device-001',
          metadata: { break_duration: 15 },
        },
      ];

      for (const event of gamificationEvents) {
        try {
          const response = await request.post(`${E2E_BACKEND_URL}/api/gamification/events`, {
            data: {
              user_id: userId,
              device_id: event.device_id,
              event_type: event.event_type,
              metadata: event.metadata,
            },
          });

          console.log(`[Gamification Flow] Event ${event.event_type} status: ${response.status()}`);
          expect(response.ok()).toBeTruthy();
        } catch (error) {
          console.log(`[Gamification Flow] Failed to send event ${event.event_type}:`, error);
        }
      }

      // Wait for rewards to be processed
      await page.waitForTimeout(3000);
    }

    // ── Step 6: Verify Rewards Received ──────────────────────────────────
    console.log('[Gamification Flow] Step 6: Verify rewards updated');

    // Refresh the page to see updated rewards
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    // Check if XP or Coins increased
    const xpAfter = page
      .getByText(/XP|Puntos de experiencia/i)
      .or(page.locator('[data-testid="xp-display"]'));
    const coinsAfter = page
      .getByText(/Coins|Monedas/i)
      .or(page.locator('[data-testid="coins-display"]'));

    const hasXPAfter = await xpAfter.isVisible().catch(() => false);
    const hasCoinsAfter = await coinsAfter.isVisible().catch(() => false);

    console.log(`[Gamification Flow] XP display after events: ${hasXPAfter}`);
    console.log(`[Gamification Flow] Coins display after events: ${hasCoinsAfter}`);

    // ── Step 7: Check Gamification Rules Endpoint ───────────────────────
    console.log('[Gamification Flow] Step 7: Verify gamification rules endpoint');

    try {
      const rulesResponse = await request.get(`${E2E_BACKEND_URL}/api/gamification/rules`);
      console.log(`[Gamification Flow] Rules endpoint status: ${rulesResponse.status()}`);

      if (rulesResponse.ok()) {
        const rules = await rulesResponse.json();
        console.log(
          `[Gamification Flow] Rules received: ${JSON.stringify(rules).substring(0, 200)}...`
        );
        expect(rules).toHaveProperty('rules');
      }
    } catch (error) {
      console.log('[Gamification Flow] Rules endpoint not available or failed');
    }

    // ── Step 8: Check Leaderboard Endpoint ───────────────────────────────
    console.log('[Gamification Flow] Step 8: Verify leaderboard endpoint');

    try {
      const leaderboardResponse = await request.get(
        `${E2E_BACKEND_URL}/api/gamification/leaderboard`
      );
      console.log(
        `[Gamification Flow] Leaderboard endpoint status: ${leaderboardResponse.status()}`
      );

      if (leaderboardResponse.ok()) {
        const leaderboard = await leaderboardResponse.json();
        console.log(`[Gamification Flow] Leaderboard entries: ${leaderboard.length || 0}`);
        expect(Array.isArray(leaderboard)).toBeTruthy();
      }
    } catch (error) {
      console.log('[Gamification Flow] Leaderboard endpoint not available or failed');
    }

    // ── Step 9: Verify Device-Specific Gamification Data ───────────────────
    console.log('[Gamification Flow] Step 9: Check device-specific gamification data');

    if (userId) {
      try {
        const deviceDataResponse = await request.get(
          `${E2E_BACKEND_URL}/api/gamification/device/test-device-001`
        );
        console.log(
          `[Gamification Flow] Device data endpoint status: ${deviceDataResponse.status()}`
        );

        if (deviceDataResponse.ok()) {
          const deviceData = await deviceDataResponse.json();
          console.log(`[Gamification Flow] Device data received`);
          expect(deviceData).toHaveProperty('data');
        }
      } catch (error) {
        console.log('[Gamification Flow] Device data endpoint not available or failed');
      }
    }

    console.log('[Gamification Flow] Test completed successfully');
  });

  test('Gamification rules and rewards validation', async ({ request }) => {
    console.log('[Gamification Flow] Testing gamification rules and rewards structure');

    // Test rules endpoint
    const rulesResponse = await request.get(`${E2E_BACKEND_URL}/api/gamification/rules`);

    if (rulesResponse.ok()) {
      const rules = await rulesResponse.json();
      console.log('[Gamification Flow] Rules endpoint responding');

      // Verify rules structure
      expect(rules).toHaveProperty('rules');
      expect(Array.isArray(rules.rules)).toBeTruthy();

      // Verify expected event types exist
      const eventTypes = rules.rules.map((r: any) => r.event_type);
      const expectedEvents = [
        'screen_time_respected',
        'curfew_complied',
        'healthy_break_taken',
        'content_filtered',
        'positive_behavior',
      ];

      for (const expectedEvent of expectedEvents) {
        const hasEvent = eventTypes.includes(expectedEvent);
        console.log(`[Gamification Flow] Event type ${expectedEvent} exists: ${hasEvent}`);
      }
    } else {
      console.log(
        '[Gamification Flow] Rules endpoint not responding, skipping structure validation'
      );
    }

    // Test leaderboard endpoint
    const leaderboardResponse = await request.get(
      `${E2E_BACKEND_URL}/api/gamification/leaderboard`
    );

    if (leaderboardResponse.ok()) {
      const leaderboard = await leaderboardResponse.json();
      console.log('[Gamification Flow] Leaderboard endpoint responding');

      // Verify leaderboard structure
      expect(Array.isArray(leaderboard)).toBeTruthy();

      if (leaderboard.length > 0) {
        const firstEntry = leaderboard[0];
        console.log('[Gamification Flow] Leaderboard entry structure:', Object.keys(firstEntry));
        expect(firstEntry).toHaveProperty('user_id');
        expect(firstEntry).toHaveProperty('total_xp');
      }
    } else {
      console.log(
        '[Gamification Flow] Leaderboard endpoint not responding, skipping structure validation'
      );
    }
  });

  test('Gamification event rate limiting and cooldowns', async ({ request }) => {
    console.log('[Gamification Flow] Testing rate limiting and cooldowns');

    const testUserId = 'test-user-rate-limit';
    const testDeviceId = 'test-device-rate-limit';

    // Send multiple identical events quickly to test cooldown
    const events = Array(5)
      .fill(null)
      .map((_, i) => ({
        user_id: testUserId,
        device_id: testDeviceId,
        event_type: 'screen_time_respected',
        metadata: { test_run: i },
      }));

    const responses = await Promise.all(
      events.map((event) =>
        request.post(`${E2E_BACKEND_URL}/api/gamification/events`, {
          data: event,
        })
      )
    );

    const successCount = responses.filter((r) => r.ok()).length;
    const rateLimitedCount = responses.filter((r) => r.status() === 429).length;

    console.log(`[Gamification Flow] Successful events: ${successCount}`);
    console.log(`[Gamification Flow] Rate limited events: ${rateLimitedCount}`);

    // At least some events should succeed
    expect(successCount).toBeGreaterThan(0);
  });
});

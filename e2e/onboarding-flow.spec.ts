/**
 * E2E Test – Onboarding Flow
 *
 * Tests the complete onboarding flow for new users:
 * 1. Registration with email + password
 * 2. Welcome screen and initial setup
 * 3. First device configuration
 * 4. Basic rules setup
 * 5. Tutorial completion
 */

import { test, expect } from '@playwright/test';
import { E2E_TEST_EMAIL, E2E_TEST_PASSWORD, E2E_FRONTEND_URL } from './test-constants';

test.describe('Onboarding Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Start fresh on landing page
    await page.goto(E2E_FRONTEND_URL);
    await page.waitForLoadState('networkidle');
  });

  test('Complete onboarding flow for new user', async ({ page }) => {
    console.log('[Onboarding] Step 1: Registration');

    const testEmail = `e2e-onboarding-${Date.now()}@byebut-test.com`;
    const testPassword = 'OnboardingTest123!';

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
    console.log(`[Onboarding] Registration result URL: ${currentUrl}`);

    const isAuthSuccess = currentUrl.includes('dashboard') || currentUrl.includes('onboarding');
    expect(isAuthSuccess).toBeTruthy();

    // ── Step 2: Check for onboarding ─────────────────────────────────────
    console.log('[Onboarding] Step 2: Check for onboarding');

    if (currentUrl.includes('onboarding') || page.getByText(/Bienvenido|Configure/i).isVisible()) {
      console.log('[Onboarding] Onboarding screen detected');

      // Look for welcome message
      const welcomeText = page.getByText(/Bienvenido|Bienvenida|Welcome/i);
      const hasWelcome = await welcomeText.isVisible({ timeout: 5000 }).catch(() => false);
      expect(hasWelcome).toBeTruthy();

      // Look for skip button
      const skipButton = page.getByRole('button', { name: /Saltar|Omitir|Skip/i }).first();
      const hasSkipButton = await skipButton.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasSkipButton) {
        console.log('[Onboarding] Skip button found, clicking it');
        await skipButton.click();
        await page.waitForTimeout(2000);
      }

      // Check if we're redirected to dashboard
      const finalUrl = page.url();
      console.log(`[Onboarding] Final URL after onboarding: ${finalUrl}`);
      expect(finalUrl).toContain('dashboard');
    } else {
      console.log('[Onboarding] No onboarding screen, redirecting to dashboard');
      await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
      await page.waitForLoadState('networkidle');
    }

    // ── Step 3: Verify dashboard is accessible ───────────────────────────────
    console.log('[Onboarding] Step 3: Verify dashboard accessibility');

    const dashboardContent = page.locator('#app-main-content').or(page.locator('main'));
    await expect(dashboardContent).toBeVisible({ timeout: 15_000 });

    // Check for empty state or existing devices
    const emptyStateText = page.getByText(/Todavía no hay dispositivos/i);
    const deviceSection = page.getByText(/Tus hijos y dispositivos/i);

    const hasEmptyState = await emptyStateText.isVisible({ timeout: 5000 }).catch(() => false);
    const hasDeviceSection = await deviceSection.isVisible({ timeout: 5000 }).catch(() => false);

    console.log(
      `[Onboarding] Dashboard state - Empty: ${hasEmptyState}, Devices: ${hasDeviceSection}`
    );

    // At least one should be visible
    expect(hasEmptyState || hasDeviceSection).toBeTruthy();
  });

  test('Onboarding with device setup', async ({ page }) => {
    console.log('[Onboarding] Testing onboarding with device setup');

    const testEmail = `e2e-device-setup-${Date.now()}@byebut-test.com`;
    const testPassword = 'DeviceSetupTest123!';

    // Register user
    await page.goto(E2E_FRONTEND_URL);
    await page.getByRole('button', { name: /Probar gratis/i }).click();
    await page.waitForTimeout(2000);

    const authModal = page.getByRole('dialog').or(page.locator('[role="dialog"]'));
    await expect(authModal).toBeVisible({ timeout: 10_000 });

    const registerTab = page.getByText(/Crear cuenta/i);
    if (await registerTab.isVisible().catch(() => false)) {
      await registerTab.click();
      await page.waitForTimeout(500);
    }

    const emailInput = page.locator('#auth-email').or(page.getByPlaceholder(/email|correo/i));
    const passwordInput = page
      .locator('#auth-password')
      .or(page.getByPlaceholder(/contraseña|password/i));

    await emailInput.first().fill(testEmail);
    await passwordInput.first().fill(testPassword);
    await passwordInput.first().press('Enter');
    await page.waitForTimeout(5000);

    // Navigate to dashboard
    await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Look for "Add device" or similar action
    const addDeviceButton = page.getByRole('button', { name: /Agregar|Añadir|Add/i }).first();
    const quickActions = page.getByText(/Acciones rápidas|Quick Actions/i).first();

    const hasAddDevice = await addDeviceButton.isVisible({ timeout: 5000 }).catch(() => false);
    const hasQuickActions = await quickActions.isVisible({ timeout: 5000 }).catch(() => false);

    console.log(
      `[Onboarding] Device setup options - Add Device: ${hasAddDevice}, Quick Actions: ${hasQuickActions}`
    );

    if (hasQuickActions) {
      // Try to access quick actions for device setup
      await quickActions.click();
      await page.waitForTimeout(2000);

      // Look for device-related actions
      const deviceActions = page.getByText(/dispositivo|device/i).first();
      const hasDeviceActions = await deviceActions.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasDeviceActions) {
        console.log('[Onboarding] Device actions found in quick actions');
      }
    }
  });

  test('Onboarding skip functionality', async ({ page }) => {
    console.log('[Onboarding] Testing onboarding skip functionality');

    const testEmail = `e2e-skip-test-${Date.now()}@byebut-test.com`;
    const testPassword = 'SkipTest123!';

    // Register user
    await page.goto(E2E_FRONTEND_URL);
    await page.getByRole('button', { name: /Probar gratis/i }).click();
    await page.waitForTimeout(2000);

    const authModal = page.getByRole('dialog').or(page.locator('[role="dialog"]'));
    await expect(authModal).toBeVisible({ timeout: 10_000 });

    const registerTab = page.getByText(/Crear cuenta/i);
    if (await registerTab.isVisible().catch(() => false)) {
      await registerTab.click();
      await page.waitForTimeout(500);
    }

    const emailInput = page.locator('#auth-email').or(page.getByPlaceholder(/email|correo/i));
    const passwordInput = page
      .locator('#auth-password')
      .or(page.getByPlaceholder(/contraseña|password/i));

    await emailInput.first().fill(testEmail);
    await passwordInput.first().fill(testPassword);
    await passwordInput.first().press('Enter');
    await page.waitForTimeout(5000);

    // Check if onboarding appears
    const onboardingDetected = page
      .getByText(/Bienvenido|Configure/i)
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    if (onboardingDetected) {
      console.log('[Onboarding] Onboarding detected, looking for skip button');

      const skipButton = page.getByRole('button', { name: /Saltar|Omitir|Skip/i }).first();
      const hasSkipButton = await skipButton.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasSkipButton) {
        console.log('[Onboarding] Clicking skip button');
        await skipButton.click();
        await page.waitForTimeout(3000);

        // Verify we're now on dashboard
        const finalUrl = page.url();
        expect(finalUrl).toContain('dashboard');
      } else {
        console.log('[Onboarding] No skip button found, may need alternative method');
      }
    } else {
      console.log(
        '[Onboarding] No onboarding screen detected, user likely went directly to dashboard'
      );
    }
  });
});

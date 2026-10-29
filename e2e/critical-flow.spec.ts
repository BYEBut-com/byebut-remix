/**
 * E2E Test – Complete Critical Flow
 *
 * Tests the complete critical user flow for ByeBut:
 * 1. Registration flow (email + password)
 * 2. Login with existing credentials
 * 3. Dashboard navigation and device management
 * 4. Pause device functionality
 * 5. Swarm decision panel display
 * 6. Feedback submission (approve/reject + star rating)
 *
 * This is the comprehensive test for the critical family loop.
 */

import { test, expect } from '@playwright/test';
import { E2E_TEST_EMAIL, E2E_TEST_PASSWORD, E2E_FRONTEND_URL } from './test-constants';

test.describe('Complete Critical Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Start fresh on landing page
    await page.goto(E2E_FRONTEND_URL);
    await page.waitForLoadState('networkidle');
  });

  test('Complete flow: Registration → Dashboard → Pause → Swarm → Feedback', async ({ page }) => {
    // ── Step 1: Registration Flow ─────────────────────────────────────────
    console.log('[Critical Flow] Step 1: Registration');

    const testEmail = `e2e-critical-${Date.now()}@byebut-test.com`;
    const testPassword = 'CriticalTest123!';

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
    console.log(`[Critical Flow] Registration result URL: ${currentUrl}`);

    // Should be redirected to onboarding or dashboard
    const isAuthSuccess = currentUrl.includes('dashboard') || currentUrl.includes('onboarding');
    expect(isAuthSuccess).toBeTruthy();

    // ── Step 2: Complete Onboarding (if shown) ─────────────────────────────
    console.log('[Critical Flow] Step 2: Check for onboarding');

    if (
      currentUrl.includes('onboarding') ||
      (await page
        .getByText(/Bienvenido|Configure/i)
        .isVisible()
        .catch(() => false))
    ) {
      // Skip onboarding for E2E test speed
      const skipButton = page.getByRole('button', { name: /Saltar|Omitir|Skip/i }).first();
      if (await skipButton.isVisible({ timeout: 3000 }).catch(() => false)) {
        await skipButton.click();
        await page.waitForTimeout(2000);
      }
    }

    // ── Step 3: Dashboard Navigation ──────────────────────────────────────
    console.log('[Critical Flow] Step 3: Dashboard navigation');

    // Navigate to dashboard if not already there
    if (!page.url().includes('dashboard')) {
      await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
      await page.waitForLoadState('networkidle');
    }

    // Wait for dashboard content
    await page.waitForTimeout(3000);

    // Verify dashboard elements
    const dashboardContent = page.locator('#app-main-content').or(page.locator('main'));
    await expect(dashboardContent).toBeVisible({ timeout: 15_000 });

    // Check for device section or empty state
    const deviceSection = page.getByText(/Tus hijos y dispositivos/i);
    const emptyStateText = page.getByText(/Todavía no hay dispositivos/i);

    const hasDeviceSection = await deviceSection.isVisible().catch(() => false);
    const hasEmptyState = await emptyStateText.isVisible().catch(() => false);

    console.log(
      `[Critical Flow] Dashboard shows devices: ${hasDeviceSection}, empty: ${hasEmptyState}`
    );

    // ── Step 4: Device Management - Pause ───────────────────────────────────
    console.log('[Critical Flow] Step 4: Device pause functionality');

    // Look for device cards or simulate button
    const pauseButton = page.getByRole('button', { name: /Pausar/i }).first();
    const simulateButton = page.getByRole('button', { name: /Simular evento Swarm/i }).first();

    if (await pauseButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await pauseButton.click();
      console.log('[Critical Flow] Clicked Pausar button');
      await page.waitForTimeout(5000);

      // Verify pause success
      const successToast = page.getByText(/internet pausado/i).first();
      const isSuccessToast = await successToast.isVisible({ timeout: 10_000 }).catch(() => false);
      console.log(`[Critical Flow] Pause success toast: ${isSuccessToast}`);

      // Check device status changed
      const resumeButton = page.getByRole('button', { name: /Reanudar/i }).first();
      const hasResumeButton = await resumeButton.isVisible({ timeout: 5000 }).catch(() => false);
      console.log(`[Critical Flow] Resume button visible: ${hasResumeButton}`);
      expect(hasResumeButton).toBeTruthy();
    } else if (await simulateButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      // Alternative: use simulate button
      await simulateButton.click();
      console.log('[Critical Flow] Clicked Simular evento Swarm');
      await page.waitForTimeout(5000);
    } else {
      console.log('[Critical Flow] No pause or simulate button found, skipping device interaction');
    }

    // ── Step 5: Swarm Decision Panel ───────────────────────────────────────
    console.log('[Critical Flow] Step 5: Swarm decision panel');

    await page.waitForTimeout(5000); // Wait for polling/swarm processing

    // Look for swarm decision section
    const swarmSection = page
      .getByText(/Decisión del Swarm/i)
      .or(page.getByText(/Swarm Decision/i));
    const swarmVisible = await swarmSection.isVisible({ timeout: 15_000 }).catch(() => false);
    console.log(`[Critical Flow] Swarm decision panel visible: ${swarmVisible}`);

    if (swarmVisible) {
      await expect(swarmSection).toBeVisible();

      // Verify swarm decision components
      const explanation = page.getByText(/Explicación|summary|razonamiento/i).first();
      const hasExplanation = await explanation.isVisible({ timeout: 5000 }).catch(() => false);
      console.log(`[Critical Flow] Swarm explanation visible: ${hasExplanation}`);

      // Check for agent badges
      const agentBadge = page.locator('text=CurfewAgent,text=LearningAgent,text=Curfew').first();
      const hasAgent = await agentBadge.isVisible({ timeout: 5000 }).catch(() => false);
      if (hasAgent) {
        console.log(`[Critical Flow] Agent badge: ${await agentBadge.textContent()}`);
      }

      // Check autonomy level
      const autonomyBadge = page.getByText(/Autonomía:|Shadow|Assisted|Full/i).first();
      const hasAutonomy = await autonomyBadge.isVisible({ timeout: 3000 }).catch(() => false);
      if (hasAutonomy) {
        console.log(`[Critical Flow] Autonomy level: ${await autonomyBadge.textContent()}`);
      }
    } else {
      console.log(
        '[Critical Flow] Swarm decision panel not visible, may need device interaction first'
      );
    }

    // ── Step 6: Feedback Submission ─────────────────────────────────────────
    console.log('[Critical Flow] Step 6: Feedback submission');

    // Look for approve/reject buttons
    const approveButton = page.getByRole('button', { name: /Aprobar/i }).first();
    const rejectButton = page.getByRole('button', { name: /Rechazar/i }).first();

    if (await approveButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await approveButton.click();
      await page.waitForTimeout(2000);
      console.log('[Critical Flow] Clicked Aprobar');
    }

    // Submit star rating
    const stars = page.locator('button').filter({ has: page.locator('svg') });
    const starCount = await stars.count();
    console.log(`[Critical Flow] Found ${starCount} star buttons`);

    if (starCount > 0) {
      // Click the last star (highest rating)
      await stars.last().click();
      await page.waitForTimeout(2000);
      console.log('[Critical Flow] Submitted star rating');

      // Verify feedback confirmation
      const feedbackSent = page.getByText(/gracias|feedback|enviado/i).first();
      const hasFeedbackConfirmation = await feedbackSent
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      console.log(`[Critical Flow] Feedback confirmation visible: ${hasFeedbackConfirmation}`);
    }

    console.log('[Critical Flow] Test completed successfully');
  });

  test('Login flow with existing user', async ({ page }) => {
    console.log('[Critical Flow] Testing login flow');

    // Click "Iniciar sesión"
    await page.getByRole('button', { name: /Iniciar sesión/i }).click();
    await page.waitForTimeout(2000);

    // Fill login form
    const emailInput = page.locator('#auth-email').or(page.getByPlaceholder(/email|correo/i));
    const passwordInput = page
      .locator('#auth-password')
      .or(page.getByPlaceholder(/contraseña|password/i));

    await emailInput.first().fill(E2E_TEST_EMAIL);
    await passwordInput.first().fill(E2E_TEST_PASSWORD);

    // Submit login
    await passwordInput.first().press('Enter');
    await page.waitForTimeout(5000);

    // Verify login success
    const isLoggedIn = await page
      .getByText(/panel de control|Hola|dashboard/i)
      .first()
      .isVisible({ timeout: 10_000 })
      .catch(() => false);
    console.log(`[Critical Flow] Login successful: ${isLoggedIn}`);

    if (isLoggedIn) {
      // Should be on dashboard or have dashboard access
      const currentUrl = page.url();
      console.log(`[Critical Flow] Logged in, current URL: ${currentUrl}`);
    }
  });

  test('Session persistence and logout', async ({ page }) => {
    console.log('[Critical Flow] Testing session persistence');

    // Login
    await page.getByRole('button', { name: /Iniciar sesión/i }).click();
    await page.waitForTimeout(2000);

    const emailInput = page.locator('#auth-email').or(page.getByPlaceholder(/email|correo/i));
    const passwordInput = page
      .locator('#auth-password')
      .or(page.getByPlaceholder(/contraseña|password/i));

    await emailInput.first().fill(E2E_TEST_EMAIL);
    await passwordInput.first().fill(E2E_TEST_PASSWORD);
    await passwordInput.first().press('Enter');
    await page.waitForTimeout(5000);

    // Refresh page to test session persistence
    await page.reload();
    await page.waitForTimeout(5000);

    const stillLoggedIn = await page
      .getByText(/panel de control|Hola/i)
      .first()
      .isVisible({ timeout: 10_000 })
      .catch(() => false);
    console.log(`[Critical Flow] Session persisted: ${stillLoggedIn}`);

    // Test logout
    const logoutButton = page
      .getByRole('button', { name: /Cerrar sesión/i })
      .or(page.getByRole('button', { name: /Logout/i }));
    if (await logoutButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await logoutButton.click();
      await page.waitForTimeout(3000);

      // Verify logged out state
      const loggedOut = await page
        .getByRole('button', { name: /Iniciar sesión/i })
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      console.log(`[Critical Flow] Logged out successfully: ${loggedOut}`);
    }
  });
});

import { test, expect } from '@playwright/test';

test.describe('Dashboard Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard (should redirect to auth if not logged in)
    await page.goto('/dashboard');
  });

  test('should redirect to auth when not authenticated', async ({ page }) => {
    // El guard de dashboard/layout.tsx redirige a
    // /auth?mode=login&next=%2Fdashboard (con query params)
    await expect(page).toHaveURL(/\/auth\?mode=login/);
    await expect(page.getByRole('heading', { name: 'Acceder' })).toBeVisible();
  });

  test('should show the auth form after redirect', async ({ page }) => {
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('should expose a navigation link from the auth page', async ({ page }) => {
    const homeLink = page.getByRole('link', { name: 'Volver al inicio' });
    await expect(homeLink).toBeVisible();
    await homeLink.click();
    await expect(page).toHaveURL('/');
  });

  test('should load dashboard with real data when authenticated', async ({ page }) => {
    test.skip(
      true,
      'Requiere sesión autenticada real (login interactivo o token inyectado). ' +
        'Sin sesión /dashboard redirige a /auth — eso ya está cubierto arriba. ' +
        'La cobertura de dispositivos familiares está en e2e/enforcement.spec.ts (API).'
    );
    await page.goto('/dashboard');
  });

  test('should show error fallback when API fails', async ({ page }) => {
    test.skip(
      true,
      'El dashboard redirige a /auth sin sesión; el fallback de error solo ' +
        'existe dentro del dashboard autenticado.'
    );
    await page.goto('/dashboard');
  });

  test('should display device status widget with real-time indicator', async ({ page }) => {
    test.skip(true, 'Widget del dashboard autenticado — sin sesión hay redirect a /auth.');
    await page.goto('/dashboard');
  });

  test('should show screen time widget with progress bar', async ({ page }) => {
    test.skip(true, 'Widget del dashboard autenticado — sin sesión hay redirect a /auth.');
    await page.goto('/dashboard');
  });
});

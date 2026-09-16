import { test, expect } from '@playwright/test';

test.describe('Dashboard Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard (should redirect to auth if not logged in)
    await page.goto('/dashboard');
  });

  test('should redirect to auth when not authenticated', async ({ page }) => {
    await expect(page).toHaveURL('/auth');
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
});

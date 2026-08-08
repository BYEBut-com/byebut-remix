import { test, expect } from '@playwright/test';

test.describe('Dashboard Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard (should redirect to auth if not logged in)
    await page.goto('/dashboard');
  });

  test('should redirect to auth when not authenticated', async ({ page }) => {
    // Should be redirected to auth
    await expect(page).toHaveURL('/auth');
    await expect(page.locator('text=/No autenticado/')).toBeVisible();
  });

  test('should show auth prompt with link', async ({ page }) => {
    await expect(page.locator('text=/Debes iniciar sesión/')).toBeVisible();
    await expect(page.locator('a:has-text("Ir a autenticación")')).toBeVisible();
  });

  test('should have accessible auth link', async ({ page }) => {
    const authLink = page.locator('a:has-text("Ir a autenticación")');
    await authLink.click();
    await expect(page).toHaveURL('/auth');
  });
});

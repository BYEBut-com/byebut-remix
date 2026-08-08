import { test, expect } from '@playwright/test';

test.describe('Landing Page', () => {
  test('should load landing page successfully', async ({ page }) => {
    await page.goto('/');
    
    // Verificar que la landing cargó
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('text=/Transforma tus hábitos/')).toBeVisible();
  });

  test('should have working CTA button', async ({ page }) => {
    await page.goto('/');
    
    // Encontrar botón "Empezar gratis"
    const ctaButton = page.locator('button:has-text("Empezar gratis")');
    await expect(ctaButton).toBeVisible();
    
    // Click y verificar redirección a /auth
    await ctaButton.click();
    await expect(page).toHaveURL('/auth');
  });

  test('should have responsive design', async ({ page }) => {
    await page.goto('/');
    
    // Test mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator('h1')).toBeVisible();
    
    // Test desktop viewport
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(page.locator('h1')).toBeVisible();
  });
});

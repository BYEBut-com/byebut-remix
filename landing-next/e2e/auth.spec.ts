import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  test('should show auth form', async ({ page }) => {
    await page.goto('/auth');

    // Verificar que el form de auth está visible
    // (hay h1 + botón submit con el mismo texto → role heading exacto)
    await expect(page.getByRole('heading', { name: 'Iniciar Sesión' })).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('should toggle between login and register', async ({ page }) => {
    await page.goto('/auth');

    // Toggle a register
    await page.click('text=¿No tienes cuenta? Regístrate');
    await expect(page.getByRole('heading', { name: 'Crear Cuenta' })).toBeVisible();

    // Toggle de vuelta a login
    await page.click('text=¿Ya tienes cuenta? Iniciar Sesión');
    await expect(page.getByRole('heading', { name: 'Iniciar Sesión' })).toBeVisible();
  });

  test('should validate email format', async ({ page }) => {
    await page.goto('/auth');

    // Enter invalid email
    await page.fill('input[type="email"]', 'invalid-email');
    await page.fill('input[type="password"]', 'password123');
    await page.click('button:has-text("Iniciar Sesión")');

    // Should show validation error
    await expect(page.locator('form p').filter({ hasText: 'Email inválido' })).toBeVisible();
  });

  test('should validate password length', async ({ page }) => {
    await page.goto('/auth');

    // Enter short password
    await page.fill('input[type="email"]', 'test@example.com');
    await page.fill('input[type="password"]', '123');
    await page.click('button:has-text("Iniciar Sesión")');

    // Should show validation error
    await expect(page.locator('form p').filter({ hasText: 'Mínimo 8 caracteres' })).toBeVisible();
  });

  test('should select user type in register mode', async ({ page }) => {
    await page.goto('/auth');
    await page.click('text=¿No tienes cuenta? Regístrate');

    // Seleccionar tipo de usuario — el estado activo usa bg-emerald-500/15
    // (authentication-form.tsx USER_TYPE_OPTIONS, label 'Empresa' = enterprise)
    await page.click('button:has-text("Empresa")');
    await expect(page.locator('button:has-text("Empresa")')).toHaveClass(/bg-emerald-500\/15/);
  });
});

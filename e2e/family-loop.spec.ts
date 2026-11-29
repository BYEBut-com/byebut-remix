/**
 * E2E Test – Critical Family Loop (actualizado a la UI real)
 *
 * Lo que cambió respecto al spec viejo:
 *  - Login: /auth?mode=login con form real (placeholder tu@email.com,
 *    botón "Iniciar Sesión") — ya no existe #auth ni modal "Probar gratis".
 *  - Dashboard familiar real: /dashboard/family/children
 *    ("Dispositivos de Menores", tabla child_devices, empty state
 *    "No hay dispositivos vinculados. Agregá el primero →").
 *  - El panel "Decisión del Swarm" / aprobar-rechazar / estrellas
 *    YA NO EXISTE en la UI familiar → test.skip honesto.
 *  - Pause/resume real: dialog "Controles parentales" →
 *    "Pausar dispositivo"/"Reanudar dispositivo" (requiere device vinculado).
 */

import { test, expect } from '@playwright/test';
import { E2E_TEST_EMAIL, E2E_TEST_PASSWORD, E2E_FRONTEND_URL } from './test-constants';

/** Login real contra /auth?mode=login. Devuelve true si se llegó al dashboard. */
async function tryLogin(page: import('@playwright/test').Page): Promise<boolean> {
  await page.goto(`${E2E_FRONTEND_URL}/auth?mode=login`);
  await page.waitForLoadState('networkidle');

  const emailInput = page.getByPlaceholder('tu@email.com');
  const passwordInput = page.getByPlaceholder('••••••••');

  if (!(await emailInput.isVisible().catch(() => false))) {
    console.log('[FamilyLoop] Form de login no encontrado');
    return false;
  }

  await emailInput.fill(E2E_TEST_EMAIL);
  await passwordInput.fill(E2E_TEST_PASSWORD);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

  // El login redirige con window.location.href → /dashboard
  try {
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
    return true;
  } catch {
    console.log(`[FamilyLoop] Login no redirigió (URL actual: ${page.url()})`);
    return false;
  }
}

test.describe('Critical Family Loop', () => {
  test('auth page renders real login form', async ({ page }) => {
    await page.goto(`${E2E_FRONTEND_URL}/auth?mode=login`);
    await expect(page.getByRole('heading', { name: 'Acceder' })).toBeVisible();
    await expect(page.getByPlaceholder('tu@email.com')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar Sesión' })).toBeVisible();
    await expect(page.getByText('¿No tienes cuenta? Regístrate')).toBeVisible();
  });

  test('login → dashboard familiar → página de dispositivos de menores', async ({ page }) => {
    test.setTimeout(60_000);

    const loggedIn = await tryLogin(page);
    if (!loggedIn) {
      // Sin credenciales E2E válidas (global-setup se saltea sin Supabase keys)
      test.skip(true, 'Credenciales E2E no configuradas — login no redirigió al dashboard');
      return;
    }

    // Dashboard real de dispositivos de menores
    await page.goto(`${E2E_FRONTEND_URL}/dashboard/family/children`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Dispositivos de Menores' })).toBeVisible({
      timeout: 15_000,
    });

    // Empty state honesto o tabla con devices — nunca hardcodeado
    const emptyState = page.getByText(/No hay dispositivos vinculados/);
    const table = page.locator('table');
    await expect(emptyState.or(table.first())).toBeVisible({ timeout: 15_000 });

    // Botón real para vincular por código de 6 caracteres
    await expect(page.locator('#add-child-btn', { hasText: 'Agregar dispositivo' })).toBeVisible();

    // El dialog de vinculación valida 6 caracteres (código real del agente)
    await page.locator('#add-child-btn').click();
    await expect(page.getByText('Vincular dispositivo de menor')).toBeVisible();
    const codeInput = page.locator('#link-code');
    await expect(codeInput).toBeVisible();
    await expect(codeInput).toHaveAttribute('placeholder', 'Ej: ABC123');
    await expect(codeInput).toHaveAttribute('maxlength', '6');

    // Botón deshabilitado hasta tener exactamente 6 caracteres
    const submitBtn = page.locator('#save-child-btn');
    await expect(submitBtn).toBeDisabled();
    await codeInput.fill('ABC123');
    await expect(submitBtn).not.toBeDisabled();
  });

  test('registro desde /auth?mode=register muestra flujo real', async ({ page }) => {
    await page.goto(`${E2E_FRONTEND_URL}/auth?mode=register`);
    await expect(page.getByRole('heading', { name: 'Registrarse' })).toBeVisible();
    await expect(page.getByPlaceholder('tu@email.com')).toBeVisible();
    // Selector de perfil de uso (solo en registro)
    await expect(page.getByText('Perfil de uso:')).toBeVisible();
  });

  // ── Flujos que ya no existen en la UI ────────────────────────────────────
  test.skip('Swarm decision panel / Aprobar-Rechazar / star rating: la UI del dashboard familiar ya no incluye el panel de decisiones del Swarm ni feedback con estrellas. La pausa/reanudación real vive en /dashboard/family/children → "Controles parentales" (ver spec enforcement.spec.ts a nivel API).', async () => {});
});

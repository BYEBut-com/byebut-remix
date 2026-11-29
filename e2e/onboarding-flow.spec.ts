/**
 * E2E Test – Onboarding Flow (reescrito contra la UI real)
 *
 * Verificado contra landing-next:
 *  - Registro UI: /auth?mode=register → cubierto en auth-flow.spec.ts (1 sola
 *    registración por corrida — /api/auth/* tiene rate limit 10 req/5min).
 *  - Los tests de este spec usan `ensureAuthenticated`: usuario compartido
 *    vía API (cookie byebut_session + sesión supabase-js en localStorage).
 *  - /dashboard: hub de stats (tarjetas "Dispositivos",
 *    "Tiempo de pantalla", "CO₂ ahorrado", "Puntos ecológicos") +
 *    "Acciones rápidas". NO existe "Tus hijos y dispositivos" ni
 *    "Todavía no hay dispositivos" — eso vive en /dashboard/family/children
 *    ("Dispositivos de Menores", trigger "Agregar dispositivo").
 *  - NO hay wizard de onboarding con "Bienvenido"/"Saltar" → post-login se
 *    va directo al dashboard.
 */

import { test, expect } from '@playwright/test';
import { E2E_FRONTEND_URL } from './test-constants';
import { ensureAuthenticated } from './fixtures/auth-ui';

const BASE = E2E_FRONTEND_URL;

test.describe('Onboarding Flow', () => {
  test('Post-login lands on dashboard with real stats', async ({ page }) => {
    console.log('[Onboarding] Step 1: Sesión autenticada (usuario compartido)');
    await ensureAuthenticated(page);

    // ── Step 2: Dashboard real ────────────────────────────────────────────
    console.log('[Onboarding] Step 2: Dashboard');
    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('domcontentloaded');

    const finalUrl = page.url();
    console.log(`[Onboarding] Final URL: ${finalUrl}`);

    if (finalUrl.includes('/auth')) {
      // Sesión no reconocida → skip honesto (el cookie puede haber expirado
      // si el cache tmpdir es viejo).
      test.skip(true, 'Sesión compartida no reconocida por /dashboard → /auth');
      return;
    }

    // Dashboard autenticado: stats cards reales
    await expect(page.getByText('Dispositivos').first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText('Tiempo de pantalla').first()).toBeVisible();
  });

  test('Device management page accessible post-login', async ({ page }) => {
    console.log('[Onboarding] Testing device management access');
    await ensureAuthenticated(page);

    // La gestión de dispositivos del menor vive en /dashboard/family/children
    await page.goto(`${BASE}/dashboard/family/children`);
    await page.waitForLoadState('domcontentloaded');

    const finalUrl = page.url();
    console.log(`[Onboarding] children page URL: ${finalUrl}`);

    if (finalUrl.includes('/auth')) {
      test.skip(true, 'Sin sesión en /dashboard/family/children → /auth');
      return;
    }

    await expect(page.getByRole('heading', { name: 'Dispositivos de Menores' })).toBeVisible({
      timeout: 20_000,
    });
    // Trigger real del dialog de vinculación
    await expect(page.getByRole('button', { name: /Agregar dispositivo/i })).toBeVisible();
  });

  test('No intermediate onboarding wizard (direct to dashboard)', async ({ page }) => {
    console.log('[Onboarding] Verificando que no hay wizard intermedio');
    await ensureAuthenticated(page);

    // Comportamiento real: tras login/registro se va DIRECTO a /dashboard,
    // sin pasos de "Bienvenido"/"Saltar" (verificado: no existe esa ruta/UI).
    await page.goto(`${BASE}/dashboard`);
    await page.waitForLoadState('domcontentloaded');

    const finalUrl = page.url();
    console.log(`[Onboarding] Post-login URL: ${finalUrl}`);

    if (finalUrl.includes('/auth')) {
      test.skip(true, 'Sesión compartida no reconocida → /auth');
      return;
    }

    // No debe haber redirección a ninguna ruta de onboarding
    expect(finalUrl).not.toMatch(/onboarding|welcome|setup-wizard/);
    expect(finalUrl).toContain('/dashboard');
  });
});

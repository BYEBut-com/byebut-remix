import { test, expect } from '@playwright/test';

/**
 * Payment Flow E2E (reescrito contra la realidad)
 *
 * Lo que cambió:
 *  - NO hay formulario de tarjeta propio. El checkout es hosted:
 *    /checkout (CheckoutContent.tsx) → POST /api/payments/family-subscription
 *    (Mercado Pago) o /api/v1/dlocal/checkout → redirect a initPoint/checkout_url.
 *  - /dashboard/billing (BillingContent.tsx) muestra planes
 *    Plan Free / Premium Anual / Premium Mensual y "Métodos de pago"
 *    ("Tarjeta administrada por Mercado Pago"), pero requiere sesión:
 *    sin auth muestra "No autenticado".
 *  - Los tests de suscripción activa/cancelación/upgrade requieren login
 *    → skip honesto (misma limitación que family-loop.spec.ts).
 */

test.describe('Checkout público (/checkout)', () => {
  test('muestra resumen del plan Premium Familiar', async ({ page }) => {
    await page.goto('/checkout?plan=family-premium&segment=family&cycle=annual');

    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
    await expect(page.getByText('Completa tu suscripción a ByeBut Premium')).toBeVisible();

    // Resumen del plan real
    await expect(page.getByText('Resumen del Plan')).toBeVisible();
    await expect(page.getByText('Premium Familiar')).toBeVisible();
    await expect(page.getByText('Ciclo de facturación')).toBeVisible();
    await expect(page.getByText('Anual', { exact: true })).toBeVisible();
    await expect(page.getByText(/Ahorrás \d+% con el plan anual/)).toBeVisible();
  });

  test('ofrece Mercado Pago y dLocal como métodos de pago (sin tarjeta propia)', async ({
    page,
  }) => {
    await page.goto('/checkout?plan=family-premium&cycle=monthly');

    await expect(page.getByText('Método de Pago')).toBeVisible();
    await expect(page.getByText('Mercado Pago (Uruguay)')).toBeVisible();
    await expect(page.getByText('dLocal')).toBeVisible();

    // NO existe formulario de tarjeta — el pago se tokeniza en la pasarela hosted
    await expect(page.locator('input[name="cardNumber"]')).toHaveCount(0);
  });

  test('botón de pago deshabilitado sin email; con email intenta checkout real', async ({
    page,
  }) => {
    await page.goto('/checkout?plan=family-premium&cycle=monthly');

    const payButton = page.getByRole('button', { name: /Pagar \$/ });
    await expect(payButton).toBeDisabled();

    // Con email el botón se habilita y llama al backend real.
    // Sin sesión → el backend responde 401 → se muestra el error honesto.
    await page.getByPlaceholder('tu@email.com').fill('e2e-checkout@byebut-test.com');
    await expect(payButton).toBeEnabled();
    await payButton.click();

    // El checkout requiere auth (Bearer de localStorage) → error visible
    await expect(page.locator('div.bg-red-50').first()).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('Billing dashboard (/dashboard/billing)', () => {
  test('sin sesión el layout redirige a /auth', async ({ page }) => {
    await page.goto('/dashboard/billing');

    // dashboard/layout.tsx: con Supabase configurado, el guard server-side
    // hace redirect (307) a /auth?mode=login&next=/dashboard/billing.
    // El estado "No autenticado" de BillingContent solo se ve si Supabase
    // NO está configurado en el entorno.
    await expect(page).toHaveURL(/\/auth\?mode=login/, { timeout: 15_000 });
  });
});

test.describe('Pricing público (/pricing)', () => {
  test('muestra planes de precios reales', async ({ page }) => {
    await page.goto('/pricing');

    await expect(page.getByRole('heading', { name: /Precios claros/i }).first()).toBeVisible();

    // Audiencias del PricingExplorer
    await expect(page.getByRole('tab', { name: /Personas y familias/i }).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /Escuelas/i }).first()).toBeVisible();
    await expect(page.getByRole('tab', { name: /Organizaciones/i }).first()).toBeVisible();
  });
});

// ── Flujo autenticado (requiere sesión de browser) ─────────────────────────
test.describe('Suscripción activa (requiere login)', () => {
  test.skip('Planes Premium Anual/Mensual, "Métodos de pago" con tarjeta MP, cancelar/upgrade de suscripción: requieren sesión autenticada en /dashboard/billing. La cobertura API de payments está en e2e/mercado-pago-webhook.spec.ts (config + auth requerida en checkout/family-subscription).', async () => {});
});

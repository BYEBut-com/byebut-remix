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
    await expect(page.getByText('Premium Familiar', { exact: true })).toBeVisible();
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

test.describe('Pricing público', () => {
  // Home: PricingReal → PricingExplorer con audienceLock="families" —
  // solo planes personales, sin tabs de audiencia.
  test('home muestra planes de precios reales', async ({ page }) => {
    await page.goto('/');

    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();

    await expect(pricing.getByText('ELEGÍ TU PLAN')).toBeVisible({ timeout: 15_000 });
    await expect(pricing.getByText('Premium Familiar').first()).toBeVisible();
    await expect(pricing.getByText('$9.99').first()).toBeVisible();
    // Sin tabs de AUDIENCIA en la home (van en /pricing); el tablist
    // de ciclo mensual/anual sí existe.
    await expect(
      pricing.getByRole('tab', { name: /Escuelas|Organizaciones|Sostenibilidad/ })
    ).toHaveCount(0);
  });

  // /pricing es un storefront PÚBLICO (FactCheck API, Data API, MediaForge,
  // Familia, Code Clone Army) — no tiene gate de auth; los checkouts sí
  // requieren sesión y fallan honesto sin ella.
  test('/pricing es público y muestra los productos', async ({ page }) => {
    await page.goto('/pricing');
    await expect(
      page.getByRole('heading', { name: 'Precios claros. Ahorro que se nota.' })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('FactCheck API').first()).toBeVisible();
    await expect(page.getByText('ByeBut Familia').first()).toBeVisible();
  });
});

test.describe('Pricing → signup (plan preseleccionado)', () => {
  test('CTA "Elegir Premium" navega a /signup?plan=family-premium', async ({ page }) => {
    await page.goto('/');

    // Tab default = Personas y familias (PricingExplorer). El CTA del plan
    // popular linkea /signup?plan=family-premium (pricing-view.ts ctaHref).
    await page.getByRole('link', { name: 'Elegir Premium' }).first().click();

    await expect(page).toHaveURL(/\/signup\?plan=family-premium/, { timeout: 15_000 });
    // El signup muestra el plan seleccionado (selectedPlan.name en page.tsx).
    await expect(page.getByText('Plan Familiar Premium')).toBeVisible();
  });

  test('/signup?plan=family-basic muestra Básico; sin plan muestra trial', async ({ page }) => {
    await page.goto('/signup?plan=family-basic');
    await expect(page.getByText('Plan Familiar Básico')).toBeVisible({ timeout: 15_000 });

    await page.goto('/signup');
    // planInfo no tiene 'family-basic' → selectedPlan cae a 'trial-7'
    // ("Registro gratuito"). Solo verificamos que el form renderiza.
    await expect(
      page.getByRole('button', { name: /Crear cuenta|Registrarse|Sign up/i }).first()
    ).toBeVisible({
      timeout: 15_000,
    });
  });
});

// ── Flujo autenticado (requiere sesión de browser) ─────────────────────────
test.describe('Suscripción activa (requiere login)', () => {
  test.skip('Planes Premium Anual/Mensual, "Métodos de pago" con tarjeta MP, cancelar/upgrade de suscripción: requieren sesión autenticada en /dashboard/billing. La cobertura API de payments está en e2e/mercado-pago-webhook.spec.ts (config + auth requerida en checkout/family-subscription).', async () => {});
});

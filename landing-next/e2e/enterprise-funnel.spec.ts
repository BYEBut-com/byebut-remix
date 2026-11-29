import { test, expect } from '@playwright/test';

/**
 * Enterprise Sales Funnel E2E (corregido contra la UI real)
 *
 *  - /enterprise h1: "Bienestar Digital Empresarial" ✓
 *  - Pricing enterprise real: modelo híbrido "$300 + $8/persona/mes"
 *    y "Arquitectura Híbrida Flexible" — NO hay cards "Plan Startup /
 *    Scale-Up / Enterprise" (eso era del spec viejo).
 *  - /contact select "Plan preferido" opciones reales:
 *    enterprise-startup | enterprise-scaleup | enterprise-custom | schools-pilot
 *    (VALID_PLANS también acepta schools-institution, schools-district,
 *    families-premium pero no se renderizan como <option>).
 *  - "Pagar Licencia Online" abre GlobalUniversalCheckoutModal con plan
 *    'enterprise' → "Plan Enterprise — contrato a medida: desde $X USD"
 *    + link "Hablar con un especialista". NO existe "Checkout Universal Seguro".
 *  - /api/metrics es público (salvo METRICS_BEARER_TOKEN configurado) y
 *    expone los contadores Prometheus verificados en src/lib/metrics.ts.
 */

test.describe('Enterprise Sales Funnel Flow', () => {
  // /enterprise es una ruta pesada: en dev server el primer hit compila y
  // puede superar los 30s default.
  test.setTimeout(60_000);

  test('should display enterprise page with real pricing model', async ({ page }) => {
    await page.goto('/enterprise');
    await expect(page.locator('h1')).toContainText('Bienestar Digital Empresarial');

    // Modelo de precios real: base + por persona/mes
    await expect(page.getByText(/\$300 \+ \$8\/persona\/mes/)).toBeVisible();
    await expect(page.getByText(/Arquitectura Híbrida Flexible/)).toBeVisible();

    // CTAs reales hacia /contact con plan
    await expect(page.locator('a[href*="/contact?type=enterprise"]').first()).toBeVisible();
  });

  test('should navigate to /contact and autocomplete plan from query params', async ({ page }) => {
    // El select "Plan preferido" es el único <select> que contiene la option
    // enterprise-startup (el otro es "Tamaño de flota / empleados").
    const planSelect = page.locator('select').filter({
      has: page.locator('option[value="enterprise-startup"]'),
    });

    // Plan Startup
    await page.goto('/contact?type=enterprise&plan=enterprise-startup');
    await expect(planSelect).toHaveValue('enterprise-startup');

    // Plan Scale-Up
    await page.goto('/contact?type=enterprise&plan=enterprise-scaleup');
    await expect(planSelect).toHaveValue('enterprise-scaleup');

    // Corporativo Personalizado
    await page.goto('/contact?type=enterprise&plan=enterprise-custom');
    await expect(planSelect).toHaveValue('enterprise-custom');
  });

  test('should display friendly warning and fallback when plan query param is unrecognized', async ({
    page,
  }) => {
    await page.goto('/contact?type=enterprise&plan=invalid-plan-xyz');

    // Warning real: `El plan "X" no fue reconocido. Se seleccionó...`
    await expect(page.getByText(/no fue reconocido/)).toBeVisible();

    // Fallback real a enterprise-custom
    const planSelect = page.locator('select').filter({
      has: page.locator('option[value="enterprise-startup"]'),
    });
    await expect(planSelect).toHaveValue('enterprise-custom');
  });

  test('should open checkout modal with enterprise custom plan', async ({ page }) => {
    await page.goto('/contact?type=enterprise');

    const checkoutButton = page.locator('button', { hasText: 'Pagar Licencia Online' });
    await expect(checkoutButton).toBeVisible();
    await checkoutButton.click();

    // Modal real: GlobalUniversalCheckoutModal con plan enterprise
    await expect(
      page.getByRole('heading', { name: /Elige tu Plan & Método de Pago/i })
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Plan Enterprise — contrato a medida/)).toBeVisible();
    await expect(page.getByText(/desde \$\d+ USD/)).toBeVisible();
    await expect(page.getByRole('link', { name: /Hablar con un especialista/ })).toBeVisible();
  });

  test('should expose Prometheus metrics via /api/metrics', async ({ request }) => {
    const response = await request.get('/api/metrics');
    expect(response.status()).toBe(200);

    const body = await response.text();
    expect(body).toContain('# HELP');
    expect(body).toContain('lead_submission_success');
    expect(body).toContain('checkout_intent_success');
    expect(body).toContain('byebut_enterprise_inquiries_total');
  });
});

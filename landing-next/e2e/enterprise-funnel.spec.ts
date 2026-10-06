import { test, expect } from '@playwright/test';

test.describe('Enterprise Sales Funnel Flow', () => {
  test('should display enterprise page with plan links', async ({ page }) => {
    await page.goto('/enterprise');
    await expect(page.locator('h1')).toContainText('Bienestar Digital Empresarial');

    // Verify pricing plans are displayed
    await expect(page.locator('text=Plan Startup')).toBeVisible();
    await expect(page.locator('text=Plan Scale-Up')).toBeVisible();
    await expect(page.locator('text=Plan Enterprise')).toBeVisible();
  });

  test('should navigate to /contact and autocomplete plan from query params', async ({ page }) => {
    // Navigate with Startup plan
    await page.goto('/contact?type=enterprise&plan=enterprise-startup');
    const select = page.locator('select').filter({ hasText: /Startup/ });
    await expect(select).toHaveValue('enterprise-startup');

    // Navigate with Scale-Up plan
    await page.goto('/contact?type=enterprise&plan=enterprise-scaleup');
    await expect(page.locator('select').filter({ hasText: /Scale-Up/ })).toHaveValue(
      'enterprise-scaleup'
    );

    // Navigate with Custom Enterprise plan
    await page.goto('/contact?type=enterprise&plan=enterprise-custom');
    await expect(page.locator('select').filter({ hasText: /Corporativo/ })).toHaveValue(
      'enterprise-custom'
    );
  });

  test('should display friendly warning and fallback when plan query param is unrecognized', async ({
    page,
  }) => {
    await page.goto('/contact?type=enterprise&plan=invalid-plan-xyz');

    // Warning alert is visible
    await expect(page.locator('text=/no fue reconocido/')).toBeVisible();

    // Fallback to enterprise-custom
    const select = page.locator('select').filter({ hasText: /Corporativo/ });
    await expect(select).toHaveValue('enterprise-custom');
  });

  test('should open GlobalUniversalCheckoutModal with enterprise plan when clicking Pagar Licencia Online', async ({
    page,
  }) => {
    await page.goto('/contact?type=enterprise');

    // Fast Action Banner button
    const checkoutButton = page.locator('button', { hasText: 'Pagar Licencia Online' });
    await expect(checkoutButton).toBeVisible();
    await checkoutButton.click();

    // Verify checkout modal is displayed with Enterprise plan
    await expect(page.locator('text=/Checkout Universal Seguro/')).toBeVisible();
    await expect(page.locator('text=/Enterprise/')).toBeVisible();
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

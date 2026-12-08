import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

const frontendUrl = process.env.E2E_SANDBOX_FRONTEND_URL;
const backendUrl = process.env.E2E_BACKEND_URL;
const supabaseUrl = process.env.E2E_SUPABASE_URL;
const serviceRoleKey = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY;
const sandboxConfirmed = process.env.E2E_MP_SANDBOX_CONFIRMED === 'true';

test('signup → paywall → Mercado Pago sandbox → active subscription + conversion', async ({
  page,
  request,
}) => {
  test.skip(
    !frontendUrl || !backendUrl || !supabaseUrl || !serviceRoleKey || !sandboxConfirmed,
    'Requires staging URLs, read-only-after-payment Supabase service access, and explicit Mercado Pago sandbox confirmation.'
  );
  test.setTimeout(15 * 60 * 1000);

  const configResponse = await request.get(`${backendUrl}/api/payments/config`);
  expect(configResponse.ok()).toBeTruthy();
  const paymentConfig = await configResponse.json();
  expect(paymentConfig.publicKey).toMatch(/^TEST-/);
  expect(paymentConfig.sandboxMode).toBe(true);
  expect(paymentConfig.simulationMode).toBe(false);

  const checkoutResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/checkout') &&
      response.request().method() === 'POST'
  );
  const email = `e2e-revenue-${Date.now()}@byebut-test.com`;

  await page.goto('/signup?plan=family-premium');
  await page.locator('#signup-fullname').fill('Revenue Sandbox E2E');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill('SandboxE2e!2026');
  await page.locator('#agreeToTerms').check();
  await page.getByRole('button', { name: 'Crear Cuenta Gratis' }).click();
  await expect(page).toHaveURL(/\/dashboard\/billing/, { timeout: 60_000 });

  const checkoutResponse = await checkoutResponsePromise;
  expect(checkoutResponse.status()).toBe(200);
  const checkout = await checkoutResponse.json();
  expect(checkout.external_reference).toMatch(/^BB-FAM-/);
  expect(checkout.checkout_url).toMatch(/^https:\/\/[^/]*mercadopago\.com\//);

  await page.goto(checkout.checkout_url);
  console.info(
    'Complete this checkout using a Mercado Pago test buyer and test card; the test will verify webhook activation and the durable conversion event.'
  );

  await expect
    .poll(
      async () => {
        const statusResponse = await request.get(
          `${backendUrl}/api/payments/subscription/status?external_reference=${encodeURIComponent(checkout.external_reference)}`
        );
        if (!statusResponse.ok()) return null;
        const status = await statusResponse.json();
        return status.subscription?.status ?? null;
      },
      { timeout: 10 * 60 * 1000, intervals: [5_000, 10_000] }
    )
    .toBe('active');

  const statusResponse = await request.get(
    `${backendUrl}/api/payments/subscription/status?external_reference=${encodeURIComponent(checkout.external_reference)}`
  );
  expect(statusResponse.ok()).toBeTruthy();
  const subscriptionStatus = await statusResponse.json();
  expect(subscriptionStatus.subscription).toMatchObject({
    status: 'active',
    amount: expect.any(Number),
    currency: expect.any(String),
  });
  expect(subscriptionStatus.subscription.amount).toBeGreaterThan(0);

  const supabase = createClient(supabaseUrl!, serviceRoleKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: conversion, error } = await supabase
    .from('revenue_conversion_events')
    .select('plan_id, amount, currency, billing_cycle')
    .eq('external_reference', checkout.external_reference)
    .eq('event_type', 'first_paid_conversion')
    .single();

  expect(error).toBeNull();
  expect(conversion).toMatchObject({
    plan_id: 'family-premium',
    amount: subscriptionStatus.subscription.amount,
    currency: subscriptionStatus.subscription.currency,
  });
});

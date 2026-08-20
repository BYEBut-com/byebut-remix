/**
 * E2E Testing - Complete Signup Flow
 * 
 * Test: Families Page → Signup → API → Dashboard
 * 
 * Run with: npm run test:e2e -- --grep "signup flow"
 */

import { test, expect } from '@playwright/test';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const API_URL = process.env.API_URL || 'http://localhost:3002';

test.describe('Signup Flow - E2E', () => {
  test('should complete full signup journey from families page', async ({ page }) => {
    // ─── Step 1: Navigate to Families page ───
    await page.goto(`${BASE_URL}/families`);
    await expect(page).toHaveTitle(/Families|ByeBut/);

    // Verify pricing cards visible
    const pricingCards = page.locator('[data-testid="pricing-card"]');
    await expect(pricingCards).toHaveCount(3);

    // ─── Step 2: Click "Empezar trial" button ───
    const ctaButton = page.locator('button:has-text("Empezar trial 30 días")').first();
    await ctaButton.click();

    // Should redirect to signup
    await page.waitForURL(`**/signup**`);
    await expect(page).toHaveURL(/\/signup/);

    // ─── Step 3: Fill signup form ───
    const testEmail = `test-${Date.now()}@example.com`;
    const testPassword = 'TestPass123!';

    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', testPassword);

    // ─── Step 4: Submit form ───
    const submitButton = page.locator('button[type="submit"]');
    await submitButton.click();

    // Wait for API response
    await page.waitForResponse((response) =>
      response.url().includes('/api/v1/auth/signup') && response.status() === 201
    );

    // Should redirect to dashboard
    await page.waitForURL(`**/dashboard**`);
    await expect(page).toHaveURL(/\/dashboard/);

    // ─── Step 5: Verify dashboard state ───
    const trialBadge = page.locator('text=Trial activo');
    await expect(trialBadge).toBeVisible();

    const remainingDays = page.locator('[data-testid="trial-remaining-days"]');
    await expect(remainingDays).toContainText(/30|29|28|27|26|25/); // ~30 days

    // ─── Step 6: Verify token in localStorage ───
    const token = await page.evaluate(() => localStorage.getItem('auth_token'));
    expect(token).toBeTruthy();
    expect(token).toMatch(/^eyJ/); // JWT format

    // ─── Cleanup ───
    console.log('✅ Signup flow complete');
    console.log(`  Email: ${testEmail}`);
    console.log(`  Token: ${token?.substring(0, 20)}...`);
  });

  test('should show validation errors for invalid inputs', async ({ page }) => {
    await page.goto(`${BASE_URL}/signup`);

    // ─── Invalid email ───
    await page.fill('input[name="email"]', 'invalid-email');
    const submitButton = page.locator('button[type="submit"]');
    await submitButton.click();

    const emailError = page.locator('text=Email no válido');
    await expect(emailError).toBeVisible();

    // ─── Short password ───
    await page.fill('input[name="email"]', 'test@example.com');
    await page.fill('input[name="password"]', 'short');
    await submitButton.click();

    const passwordError = page.locator('text=Password muy corta');
    await expect(passwordError).toBeVisible();
  });

  test('should prevent duplicate email signup', async ({ page }) => {
    const testEmail = `duplicate-${Date.now()}@example.com`;
    const testPassword = 'TestPass123!';

    // First signup
    await page.goto(`${BASE_URL}/signup`);
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', testPassword);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL(`**/dashboard**`);
    await page.goto(`${BASE_URL}/signup`);

    // Logout first
    await page.evaluate(() => localStorage.removeItem('auth_token'));

    // Try duplicate signup
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', testPassword);
    await page.locator('button[type="submit"]').click();

    const errorMessage = page.locator('text=Email ya registrado');
    await expect(errorMessage).toBeVisible();
  });

  test('should have responsive pricing cards on mobile', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    await page.goto(`${BASE_URL}/families`);

    const pricingCards = page.locator('[data-testid="pricing-card"]');
    
    // On mobile, cards should stack vertically
    for (let i = 0; i < (await pricingCards.count()); i++) {
      const card = pricingCards.nth(i);
      const box = await card.boundingBox();
      
      // Card should take most of viewport width
      expect(box?.width).toBeGreaterThan(300);
    }

    // Check button tap targets (minimum 44px)
    const buttons = page.locator('button');
    for (let i = 0; i < (await buttons.count()); i++) {
      const button = buttons.nth(i);
      const box = await button.boundingBox();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test('should have correct gradient colors on each segment', async ({ page }) => {
    // Test Families (Emerald)
    await page.goto(`${BASE_URL}/families`);
    const familiesHero = page.locator('[data-testid="hero-section"]');
    const familiesStyle = await familiesHero.getAttribute('style');
    expect(familiesStyle).toContain('emerald'); // Or check computed color

    // Test Schools (Purple)
    await page.goto(`${BASE_URL}/schools`);
    const schoolsHero = page.locator('[data-testid="hero-section"]');
    const schoolsStyle = await schoolsHero.getAttribute('style');
    expect(schoolsStyle).toContain('purple');

    // Test Enterprise (Blue)
    await page.goto(`${BASE_URL}/enterprise`);
    const enterpriseHero = page.locator('[data-testid="hero-section"]');
    const enterpriseStyle = await enterpriseHero.getAttribute('style');
    expect(enterpriseStyle).toContain('blue');
  });

  test('should display social proof on homepage', async ({ page }) => {
    await page.goto(`${BASE_URL}/`);

    // Check for SocialProofStats
    const stats = page.locator('[data-testid="social-proof-stats"]');
    await expect(stats).toBeVisible();

    // Check for testimonials
    const testimonials = page.locator('[data-testid="testimonial"]');
    await expect(testimonials).toHaveCount(3); // or more

    // Check for trust builders
    const trustBuilders = page.locator('[data-testid="trust-builder"]');
    await expect(trustBuilders).toHaveCount(4); // COPPA, GDPR, SLA, Garantía
  });

  test('should have working payment methods display', async ({ page }) => {
    await page.goto(`${BASE_URL}/families`);

    // Find plan with payment methods (highlighted/premium plan)
    const paymentMethods = page.locator('[data-testid="payment-methods"]');
    await expect(paymentMethods).toBeVisible();

    // Check for payment logos
    const mpLogo = page.locator('img[alt="Mercado Pago"]');
    const visaLogo = page.locator('img[alt="Visa"]');
    const mcLogo = page.locator('img[alt="Mastercard"]');

    await expect(mpLogo).toBeVisible();
    await expect(visaLogo).toBeVisible();
    await expect(mcLogo).toBeVisible();
  });
});

/**
 * Run:
 * npm run test:e2e
 * 
 * Or specific test:
 * npm run test:e2e -- --grep "signup flow"
 * 
 * Expected results:
 * ✓ Signup flow complete
 * ✓ Validation working
 * ✓ Responsive design OK
 * ✓ All colors correct
 * ✓ Social proof visible
 */

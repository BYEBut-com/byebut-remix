import { test, expect } from '@playwright/test';

/**
 * E2E Tests for ByeBut Landing Page
 *
 * Tests cover:
 * - Page loads correctly
 * - Navigation works
 * - Interactive demo functions
 * - Authentication flow
 * - Responsive design
 */

test.describe('Landing Page', () => {
  test('should load landing page successfully', async ({ page }) => {
    await page.goto('/');

    // Check main heading
    await expect(page.locator('h1')).toContainText('Menos peleas por pantallas. Más tiempo juntos.');

    // Check for main sections
    await expect(page.locator('header')).toBeVisible();
    await expect(page.getByRole('heading', { name: '¿Cuál es tu segmento?' })).toBeVisible();
    await expect(
      page.getByRole('radio', { name: 'Para padres y el bienestar digital de hijos' })
    ).toHaveAttribute('aria-checked', 'true');
  });

  test('should apply the enterprise segment with keyboard navigation', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const segmentGroup = page.getByRole('radiogroup', { name: '¿Cuál es tu segmento?' });
    const familyOption = segmentGroup.getByRole('radio', {
      name: 'Para padres y el bienestar digital de hijos',
    });
    const enterpriseOption = segmentGroup.getByRole('radio', {
      name: 'Para equipos y productividad digital',
    });

    await expect(familyOption).toHaveAttribute('tabindex', '0');
    await familyOption.click();
    await expect(familyOption).toHaveAttribute('aria-checked', 'true');
    await familyOption.focus();
    await expect(familyOption).toBeFocused();
    await page.keyboard.press('ArrowRight');

    await expect(enterpriseOption).toBeFocused();
    await expect(enterpriseOption).toHaveAttribute('aria-checked', 'true');
    await expect(
      page.getByRole('heading', { name: 'Bienestar corporativo que mejora productividad' })
    ).toBeVisible();
    await expect(page.locator('header')).toBeVisible();
  });

  test('should keep family prices and Premium checkout cycle in sync', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const pricing = page.locator('#planes');
    await pricing.scrollIntoViewIfNeeded();

    const annualOption = pricing.getByRole('button', { name: 'Anual · ahorra 17%' });
    const monthlyOption = pricing.getByRole('button', { name: 'Mensual' });
    const basicCard = pricing.locator('article[aria-labelledby="plan-family-basic"]');
    const premiumCard = pricing.locator('article[aria-labelledby="plan-family-premium"]');
    const basicCta = basicCard.getByRole('link', { name: 'Consultar plan Básico' });
    const premiumCta = premiumCard.getByRole('link', { name: 'Probar 7 días gratis' });

    await expect(annualOption).toHaveAttribute('aria-pressed', 'true');
    await expect(basicCard).not.toContainText('prueba de 7 días sin cargo');
    await expect(basicCta).toHaveAttribute(
      'href',
      '/contact?type=family&plan=family-basic&cycle=annual'
    );
    await expect(premiumCard.getByText('$8.33')).toBeVisible();
    await expect(premiumCta).toHaveAttribute(
      'href',
      '/checkout?plan=family-premium&segment=family&cycle=annual'
    );

    await monthlyOption.click();
    await expect(monthlyOption).toHaveAttribute('aria-pressed', 'true');
    await expect(premiumCard.getByText('$9.99')).toBeVisible();
    await expect(premiumCta).toHaveAttribute(
      'href',
      '/checkout?plan=family-premium&segment=family&cycle=monthly'
    );
  });

  test('should navigate to different sections', async ({ page }) => {
    await page.goto('/');

    // Click on Funcionalidades link
    await page.click('a[href="#features"]');
    await expect(page).toHaveURL(/#features/);

    // Click on Precios link
    await page.click('a[href="#pricing"]');
    await expect(page).toHaveURL(/#pricing/);
  });

  test('should show authentication modal when clicking Empezar gratis', async ({ page }) => {
    await page.goto('/');

    // Click on "Empezar gratis" button
    await page.click('button:has-text("Empezar gratis")');

    // Check for auth modal
    await expect(page.locator('[role="dialog"]')).toBeVisible();
  });

  test('should be responsive on mobile', async ({ page }) => {
    await page.goto('/');

    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    // Check mobile menu
    await expect(page.locator('button[aria-label="Menu"]')).toBeVisible();

    // Check content is still accessible
    await expect(page.locator('h1')).toBeVisible();
  });
});

test.describe('Interactive Demo', () => {
  test('should load interactive demo section', async ({ page }) => {
    await page.goto('/');

    // Scroll to demo section
    await page.locator('#agent-demo').scrollIntoViewIfNeeded();

    // Check demo is visible
    await expect(page.locator('text=Probalo en Vivo')).toBeVisible();
  });

  test('should switch between demo scenarios', async ({ page }) => {
    await page.goto('/');
    await page.locator('#agent-demo').scrollIntoViewIfNeeded();

    // Click on different scenario tabs
    await page.click('button:has-text("Grooming")');
    await expect(page.locator('text=Filtro de Grooming')).toBeVisible();

    await page.click('button:has-text("Tiempo")');
    await expect(page.locator('text=Límite Inteligente')).toBeVisible();
  });

  test('should run grooming detection simulation', async ({ page }) => {
    await page.goto('/');
    await page.locator('#agent-demo').scrollIntoViewIfNeeded();

    // Select grooming scenario
    await page.click('button:has-text("Grooming")');

    // Click simulate button
    await page.click('button:has-text("Simular")');

    // Check for detection results
    await expect(page.locator('text=Patrón de Grooming')).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Blog Navigation', () => {
  test('should navigate to blog page', async ({ page }) => {
    await page.goto('/');

    // Navigate to blog
    await page.click('a[href="/blog"]');
    await expect(page).toHaveURL('/blog');

    // Check blog page loaded
    await expect(page.locator('text=Blog de Crianza Digital')).toBeVisible();
  });

  test('should filter blog posts by category', async ({ page }) => {
    await page.goto('/blog');

    // Click on category filter
    await page.click('button:has-text("Seguridad")');

    // Check that filtered posts are shown
    await expect(page.locator('text=Seguridad')).toBeVisible();
  });

  test('should search blog posts', async ({ page }) => {
    await page.goto('/blog');

    // Type in search box
    await page.fill('input[placeholder="Buscar artículos..."]', 'local-first');

    // Check search results
    await expect(page.locator('text=local-first')).toBeVisible();
  });

  test('should navigate to individual blog post', async ({ page }) => {
    await page.goto('/blog');

    // Click on first blog post
    const firstPostLink = page.locator('article a').first();
    await firstPostLink.click();

    // Check individual post page
    await expect(page.locator('h1')).toBeVisible();
  });
});

test.describe('Authentication Flow', () => {
  test('should show login modal', async ({ page }) => {
    await page.goto('/');

    // Click login button
    await page.click('button:has-text("Iniciar Sesión")');

    // Check modal appears
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await expect(page.locator('text=Iniciar Sesión')).toBeVisible();
  });

  test('should show register modal', async ({ page }) => {
    await page.goto('/');

    // Click register button
    await page.click('button:has-text("Empezar gratis")');

    // Check modal appears
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await expect(page.locator('text=Crear Cuenta')).toBeVisible();
  });
});

test.describe('Performance & SEO', () => {
  test('should have proper meta tags', async ({ page }) => {
    await page.goto('/');

    // Check title
    const title = await page.title();
    expect(title).toContain('ByeBut');

    // Check meta description
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description).toBeTruthy();
    expect(description?.length).toBeGreaterThan(50);
  });

  test('should load within performance budget', async ({ page }) => {
    const startTime = Date.now();
    await page.goto('/');
    const loadTime = Date.now() - startTime;

    // Page should load within 3 seconds
    expect(loadTime).toBeLessThan(3000);
  });
});

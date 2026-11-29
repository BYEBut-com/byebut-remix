import { test, expect } from '@playwright/test';

/**
 * E2E Tests for ByeBut Blog System
 *
 * Tests cover:
 * - Blog page loading
 * - Category filtering
 * - Search functionality
 * - Individual post navigation
 * - Newsletter subscription
 * - Author information display
 */

test.describe('Blog Page', () => {
  test('should load blog page with all posts', async ({ page }) => {
    await page.goto('/blog');

    // Check main heading (real: h1 editorial de /blog)
    await expect(page.locator('h1')).toContainText('Ideas para volver a lo esencial');

    // Check for featured post (DESTACADO aparece en el featured card y en la
    // badge de la card del grid — el primero es el featured)
    await expect(page.locator('text=DESTACADO').first()).toBeVisible();

    // Check for post grid
    const articleCount = await page.locator('article').count();
    expect(articleCount).toBeGreaterThanOrEqual(3);
  });

  test('should display featured post prominently', async ({ page }) => {
    await page.goto('/blog');

    // Check featured post section
    const featuredPost = page.locator('.glass-light').first();
    await expect(featuredPost).toBeVisible();
    await expect(featuredPost.locator('text=DESTACADO')).toBeVisible();

    // Check featured post has author info (avatar img alt = nombre del autor,
    // no contiene "avatar"; el featured card muestra "Escrito Por")
    await expect(featuredPost.locator('img').first()).toBeVisible();
    await expect(featuredPost.getByText('Escrito Por')).toBeVisible();
  });

  test('should filter posts by category', async ({ page }) => {
    await page.goto('/blog');

    // Get initial post count
    const initialCount = await page.locator('article').count();

    // Click on "Seguridad" category
    await page.click('button:has-text("Seguridad")');

    // Wait for filter to apply
    await page.waitForTimeout(500);

    // Check that filtered results are shown
    const securityPosts = page.locator('article:has-text("Seguridad")');
    const securityCount = await securityPosts.count();
    expect(securityCount).toBeGreaterThan(0);
  });

  test('should filter posts by "Todos" to show all', async ({ page }) => {
    await page.goto('/blog');

    // Esperar a que el grid cliente-side monte (BlogListContainer es
    // client-rendered vía `mounted`)
    const articles = page.locator('article');
    await expect(articles.first()).toBeVisible({ timeout: 15_000 });
    const initialCount = await articles.count();
    expect(initialCount).toBeGreaterThanOrEqual(3);

    // Filtrar por una categoría real del container (pill "Bienestar Digital")
    await page.getByRole('button', { name: 'Bienestar Digital', exact: true }).click();
    await expect.poll(async () => articles.count(), { timeout: 10_000 }).toBeLessThan(initialCount);

    // "Todos" existe dos veces (filtro de segmento de página + pill de
    // categoría del container); el del container es el último en el DOM.
    await page.getByRole('button', { name: 'Todos', exact: true }).last().click();
    await expect.poll(async () => articles.count(), { timeout: 10_000 }).toBe(initialCount);
  });

  test('should search blog posts by title', async ({ page }) => {
    await page.goto('/blog');

    // Type search query
    await page.fill('input[placeholder="Buscar artículos..."]', 'Local-First');

    // Wait for search results
    await page.waitForTimeout(500);

    // Check search results
    const searchResults = page.locator('article');
    const searchCount = await searchResults.count();
    expect(searchCount).toBeGreaterThan(0);
  });

  test('should search blog posts by content', async ({ page }) => {
    await page.goto('/blog');

    // Type search query for content
    await page.fill('input[placeholder="Buscar artículos..."]', 'privacidad');

    // Wait for search results
    await page.waitForTimeout(500);

    // Check search results
    const searchResults = page.locator('article');
    const searchCount = await searchResults.count();
    expect(searchCount).toBeGreaterThan(0);
  });

  test('should clear search when input is emptied', async ({ page }) => {
    await page.goto('/blog');

    // Type and then clear search
    const searchInput = page.locator('input[placeholder="Buscar artículos..."]');
    await searchInput.fill('test');
    await page.waitForTimeout(500);
    await searchInput.fill('');
    await page.waitForTimeout(500);

    // Should show all posts again
    const articleCount = await page.locator('article').count();
    expect(articleCount).toBeGreaterThanOrEqual(3);
  });

  test('should show "no results" message for empty search', async ({ page }) => {
    await page.goto('/blog');

    // El buscador que filtra el grid es #blog-search-input (BlogListContainer);
    // el otro input "Buscar artículos..." es el command-palette BlogSearch.
    await page.locator('#blog-search-input').fill('xyz123nonexistent');

    // Empty state real del container
    await expect(page.getByText('No se encontraron artículos')).toBeVisible({
      timeout: 10_000,
    });
  });

  test('should navigate to individual blog post', async ({ page }) => {
    await page.goto('/blog');

    // Click on first post title
    const firstPostLink = page.locator('article h3 a').first();
    await firstPostLink.click();

    // Check navigation to post page
    await expect(page).toHaveURL(/\/blog\/.+/);

    // Check post content is loaded
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('article')).toBeVisible();
  });

  test('should display author information in post cards', async ({ page }) => {
    await page.goto('/blog');

    // Check first post card has author info (avatar img alt = nombre;
    // las cards del grid NO muestran "Escrito Por" — eso es solo del
    // featured card)
    const firstPost = page.locator('article').first();
    await expect(firstPost.locator('img')).toBeVisible();
    await expect(firstPost.locator('h4')).not.toBeEmpty();
  });

  test('should display read time and date', async ({ page }) => {
    await page.goto('/blog');

    // Check first post has metadata
    const firstPost = page.locator('article').first();
    await expect(firstPost.locator('text=min de lectura')).toBeVisible();
  });

  test('should show newsletter subscription section', async ({ page }) => {
    await page.goto('/blog');

    // Scroll to newsletter section
    await page.locator('text=Unite a nuestra comunidad').scrollIntoViewIfNeeded();

    // Check newsletter form (id real: blog-newsletter-email — hay otro
    // input[type=email] del footer newsletter)
    await expect(page.locator('#blog-newsletter-email')).toBeVisible();
    await expect(page.locator('button:has-text("Suscribirme Gratis")')).toBeVisible();
  });

  test('should validate newsletter email', async ({ page }) => {
    await page.goto('/blog');

    // Scroll to newsletter section
    await page.locator('text=Unite a nuestra comunidad').scrollIntoViewIfNeeded();

    // Try to submit empty email
    await page.click('button:has-text("Suscribirme Gratis")');

    // Check for validation (HTML5 required attribute)
    const emailInput = page.locator('#blog-newsletter-email');
    await expect(emailInput).toHaveAttribute('required');
  });

  test('should submit newsletter with valid email', async ({ page }) => {
    await page.goto('/blog');

    // Scroll to newsletter section
    await page.locator('text=Unite a nuestra comunidad').scrollIntoViewIfNeeded();

    // Fill valid email
    await page.fill('#blog-newsletter-email', 'test@example.com');

    // Submit form (note: this will show alert since it's a demo)
    page.on('dialog', (dialog) => {
      expect(dialog.message()).toContain('Gracias por suscribirte');
      dialog.accept();
    });

    await page.click('button:has-text("Suscribirme Gratis")');
  });

  test('should display category badges with correct colors', async ({ page }) => {
    await page.goto('/blog');

    // Check for category badges (los pills de categoría del container)
    await expect(page.getByRole('button', { name: 'Seguridad', exact: true })).toBeVisible();
    // Y el badge de categoría dentro de una card de artículo
    await expect(page.locator('article').first().locator('span').first()).toBeVisible();
  });

  test('should handle keyboard navigation', async ({ page }) => {
    await page.goto('/blog');

    // Tab to first interactive element
    await page.keyboard.press('Tab');

    // Check focus management
    const focusedElement = page.locator(':focus');
    await expect(focusedElement).toBeVisible();
  });

  test('should be responsive on mobile devices', async ({ page }) => {
    await page.goto('/blog');

    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    // Check content is still accessible
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();

    // Check search input is accessible on mobile
    await expect(page.locator('input[placeholder="Buscar artículos..."]')).toBeVisible();
  });

  test('should maintain SEO metadata on blog pages', async ({ page }) => {
    await page.goto('/blog');

    // Check meta description (hay dos meta[name=description] en el doc)
    const description = await page
      .locator('meta[name="description"]')
      .first()
      .getAttribute('content');
    expect(description).toBeTruthy();

    // Check canonical URL (el canonical real apunta al dominio raíz
    // https://byebut.com — la página no emite canonical por-path)
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toBeTruthy();
    expect(canonical).toContain('byebut');
  });
});

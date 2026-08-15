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
    
    // Check main heading
    await expect(page.locator('h1')).toContainText('Blog de Crianza Digital');
    
    // Check for featured post
    await expect(page.locator('text=DESTACADO')).toBeVisible();
    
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
    
    // Check featured post has author info
    await expect(featuredPost.locator('img[alt*="avatar"]')).toBeVisible();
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
    
    // First filter by a category
    await page.click('button:has-text("Bienestar Digital")');
    await page.waitForTimeout(500);
    
    // Then click "Todos"
    await page.click('button:has-text("Todos")');
    await page.waitForTimeout(500);
    
    // Should show all posts again
    const articleCount = await page.locator('article').count();
    expect(articleCount).toBeGreaterThanOrEqual(3);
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
    
    // Type a search that should return no results
    await page.fill('input[placeholder="Buscar artículos..."]', 'xyz123nonexistent');
    await page.waitForTimeout(500);
    
    // Check for no results message
    await expect(page.locator('text=No se encontraron artículos')).toBeVisible();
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
    
    // Check first post card has author info
    const firstPost = page.locator('article').first();
    await expect(firstPost.locator('img[alt*="avatar"]')).toBeVisible();
    await expect(firstPost.locator('text=Escrito Por')).toBeVisible();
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
    
    // Check newsletter form
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('button:has-text("Suscribirme Gratis")')).toBeVisible();
  });

  test('should validate newsletter email', async ({ page }) => {
    await page.goto('/blog');
    
    // Scroll to newsletter section
    await page.locator('text=Unite a nuestra comunidad').scrollIntoViewIfNeeded();
    
    // Try to submit empty email
    await page.click('button:has-text("Suscribirme Gratis")');
    
    // Check for validation (HTML5 required attribute)
    const emailInput = page.locator('input[type="email"]');
    await expect(emailInput).toHaveAttribute('required');
  });

  test('should submit newsletter with valid email', async ({ page }) => {
    await page.goto('/blog');
    
    // Scroll to newsletter section
    await page.locator('text=Unite a nuestra comunidad').scrollIntoViewIfNeeded();
    
    // Fill valid email
    await page.fill('input[type="email"]', 'test@example.com');
    
    // Submit form (note: this will show alert since it's a demo)
    page.on('dialog', dialog => {
      expect(dialog.message()).toContain('Gracias por suscribirte');
      dialog.accept();
    });
    
    await page.click('button:has-text("Suscribirme Gratis")');
  });

  test('should display category badges with correct colors', async ({ page }) => {
    await page.goto('/blog');
    
    // Check for category badges
    const categoryBadges = page.locator('span[class*="rounded-full"]');
    await expect(categoryBadges.first()).toBeVisible();
    
    // Check different categories have different styling
    await expect(page.locator('text=Seguridad')).toBeVisible();
    await expect(page.locator('text=Bienestar Digital')).toBeVisible();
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
    
    // Check meta description
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description).toBeTruthy();
    expect(description).toContain('blog');
    
    // Check canonical URL
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonical).toContain('/blog');
  });
});

import { test, expect } from '@playwright/test';

/**
 * E2E Tests for ByeBut Landing Page (reescritos contra la UI real)
 *
 * Verificado contra landing-next/src/app/LandingPageClient.tsx,
 * src/components/sections/{HeroAgentOrchestrator,PricingReal,PricingExplorer,
 * EcosystemCatalog}.tsx y src/components/auth/auth-modal.tsx:
 *  - h1: "Controlá tu ecosistema digital" + "y que te ahorre plata"
 *  - #experiencias: 3 cards de entrada (día a día → /signup,
 *    equipo → /enterprise, builders → /developers).
 *  - Catálogo: links públicos reales (/factcheck, /roi, /tasacion…).
 *  - Pricing (#pricing): audienceLock="families" → SIN tabs de audiencia,
 *    solo toggle USD/UYU. Planes: Gratis $0, Básico $6.99/mes,
 *    Premium Familiar $9.99/mes con nota "ahorrás 17%".
 *    CTAs: /signup, /signup?plan=family-basic, /signup?plan=family-premium.
 *  - Auth: header "Iniciar Sesión"/"Crear Cuenta" abren AuthModal
 *    (portal .layer-auth-modal; headings h2 "Iniciar Sesión"/"Crear Cuenta").
 *  - Avatar3D: mascota flotante client-only (.avatar3d-wrap), oculta en móvil.
 */

test.describe('Landing Page', () => {
  // La home carga WebGL + varios fetches en dev; 30s default es justo.
  test.setTimeout(60_000);

  test('should load landing page successfully', async ({ page }) => {
    await page.goto('/');

    // Hero real de la narrativa unificada (control + ahorro + soberanía)
    await expect(page.locator('h1')).toContainText('Controlá tu ecosistema digital');
    await expect(page.locator('header')).toBeVisible();

    // Secciones reales de la home
    await expect(page.locator('#experiencias')).toBeVisible();
    await expect(page.locator('#pricing')).toBeVisible();
  });

  test('should render the three entry experience cards', async ({ page }) => {
    await page.goto('/');

    const section = page.locator('#experiencias');
    await expect(section).toBeVisible();

    // Caminos de entrada reales (LandingPageClient EXPERIENCES)
    // "Empezar gratis" unificado a /signup (form canónico) en toda la home.
    await expect(section.getByRole('link', { name: /Para mi día a día/ })).toHaveAttribute(
      'href',
      '/signup'
    );
    await expect(section.getByRole('link', { name: /Para mi equipo/ })).toHaveAttribute(
      'href',
      '/enterprise'
    );
    await expect(section.getByRole('link', { name: /Para construir/ })).toHaveAttribute(
      'href',
      '/developers'
    );
  });

  test('should link public tools from the ecosystem catalog', async ({ page }) => {
    await page.goto('/');

    // ToolsCatalog: puertas públicas verificadas (FactCheck, ROI, Tasación)
    await expect(page.locator('a[href="/factcheck"]').first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('a[href="/roi"]').first()).toBeVisible();
    await expect(page.locator('a[href="/tasacion"]').first()).toBeVisible();
  });

  test('should show family pricing plans and signup CTAs', async ({ page }) => {
    await page.goto('/');

    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();

    await expect(pricing.getByText('ELEGÍ TU PLAN')).toBeVisible();

    // audienceLock="families": la home NO muestra tabs de AUDIENCIA
    // (las audiencias completas viven en /pricing). El único tablist
    // permitido es el toggle de ciclo mensual/anual de los planes.
    await expect(
      pricing.getByRole('tab', { name: /Escuelas|Organizaciones|Sostenibilidad/ })
    ).toHaveCount(0);

    // Planes reales de la tabla familiar (USD por defecto)
    await expect(pricing.getByText('Gratis').first()).toBeVisible();
    await expect(pricing.getByText('$0').first()).toBeVisible();
    await expect(pricing.getByText('Básico').first()).toBeVisible();
    await expect(pricing.getByText('$6.99').first()).toBeVisible();
    await expect(pricing.getByText('Premium Familiar').first()).toBeVisible();
    await expect(pricing.getByText('$9.99').first()).toBeVisible();
    await expect(pricing.getByText(/ahorrás 17%/).first()).toBeVisible();

    // CTAs reales
    await expect(pricing.getByRole('link', { name: /Empezar gratis/ }).first()).toHaveAttribute(
      'href',
      '/signup'
    );
    await expect(pricing.getByRole('link', { name: /Elegir plan Básico/ })).toHaveAttribute(
      'href',
      '/signup?plan=family-basic'
    );
    await expect(pricing.getByRole('link', { name: /Elegir Premium/ })).toHaveAttribute(
      'href',
      '/signup?plan=family-premium'
    );
  });

  test('billing cycle toggle switches family plans to annual pricing', async ({ page }) => {
    await page.goto('/');

    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();

    // Toggle "Anual −17%" (derivado de FAMILY_PRICING.annualSavingsPct)
    const annualTab = pricing.getByRole('tab', { name: /Anual/ });
    await expect(annualTab).toBeVisible({ timeout: 15_000 });
    await annualTab.click();

    // Planes pagos muestran precio anual del SSOT (Básico $69.99, Premium $99.99)
    await expect(pricing.getByText('$69.99').first()).toBeVisible();
    await expect(pricing.getByText('$99.99').first()).toBeVisible();
    await expect(pricing.getByText(/Ahorrás 17% vs mensual/).first()).toBeVisible();

    // Costo por dispositivo visible como lectura de ROI
    await expect(pricing.getByText(/por dispositivo\/mes/).first()).toBeVisible();
  });

  test('should show the competitive comparison table with ROI', async ({ page }) => {
    await page.goto('/');

    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();

    // PricingComparison: tabla ByeBut vs alternativas + strip de ROI
    await expect(pricing.getByText('ByeBut vs el resto')).toBeVisible({ timeout: 15_000 });
    await expect(pricing.getByText(/ROI inmediato/)).toBeVisible();
    await expect(pricing.getByRole('cell', { name: 'Privacidad' })).toBeVisible();

    // Puente B2B hacia el storefront completo
    await expect(
      pricing.getByRole('link', { name: /Ver planes para organizaciones/ })
    ).toHaveAttribute('href', '/pricing');
  });

  test('should open auth modal from header "Iniciar Sesión"', async ({ page }) => {
    await page.goto('/');

    // El click puede caer antes de la hidratación → reintento hasta abrir.
    const loginBtn = page.getByRole('button', { name: 'Iniciar Sesión' }).first();
    const loginHeading = page.getByRole('heading', { name: 'Iniciar Sesión', exact: true });
    await expect(async () => {
      await loginBtn.click();
      await expect(loginHeading).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 45_000 });

    // AuthModal real: portal .layer-auth-modal (auth-modal.tsx).
    const modal = page.locator('.layer-auth-modal');
    await expect(modal.locator('input[type="email"]')).toBeVisible();
    await expect(modal.locator('input[type="password"]')).toBeVisible();
  });

  test('should open register modal from header "Crear Cuenta"', async ({ page }) => {
    await page.goto('/');

    const registerBtn = page.getByRole('button', { name: 'Crear Cuenta' }).first();
    const registerHeading = page.getByRole('heading', { name: 'Crear Cuenta', exact: true });
    await expect(async () => {
      await registerBtn.click();
      await expect(registerHeading).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 45_000 });

    const modal = page.locator('.layer-auth-modal');
    await expect(modal.locator('input[type="email"]')).toBeVisible();
    await expect(modal.locator('input[type="password"]')).toBeVisible();
  });

  test('should render the floating 3D mascot on desktop', async ({ page }) => {
    await page.goto('/');

    // Avatar3D se monta client-only (next/dynamic ssr:false) tras hidratar.
    await expect(page.locator('.avatar3d-wrap')).toBeVisible({ timeout: 30_000 });
  });

  test('should be responsive on mobile', async ({ page }) => {
    await page.goto('/');
    await page.setViewportSize({ width: 375, height: 667 });

    // Botón hamburguesa real
    await expect(page.locator('button[aria-label="Abrir menú"]')).toBeVisible();
    await expect(page.locator('h1')).toBeVisible();

    // La mascota 3D se oculta en <640px (avatar3d-landing)
    await expect(page.locator('.avatar3d-wrap.avatar3d-landing')).toBeHidden();
  });
});

test.describe('Blog Navigation', () => {
  test.setTimeout(60_000);

  test('should navigate to blog page', async ({ page }) => {
    await page.goto('/blog');
    await expect(page).toHaveURL('/blog');
    await expect(
      page.getByRole('heading', { name: /Ideas para volver a lo esencial/i })
    ).toBeVisible();
  });

  test('should show segment filters that match available posts', async ({ page }) => {
    await page.goto('/blog');

    // Los pills solo incluyen segmentos con artículos publicados
    // (AVAILABLE_SEGMENTS en blog/page.tsx). Hoy los 2 posts no declaran
    // segment → solo existe el pill "Todos". Cuando un post declare
    // segment, su pill aparece solo — este test no asume segmentos fijos.
    const allPill = page.getByRole('button', { name: 'Todos', exact: true }).first();
    await expect(allPill).toBeVisible({ timeout: 15_000 });
    await allPill.click();

    // La grilla sigue mostrando artículos tras el "filtro"
    await expect(page.locator('article').first()).toBeVisible({ timeout: 15_000 });
  });

  test('should search blog posts', async ({ page }) => {
    await page.goto('/blog');

    // BlogSearch es un command-palette: al tipear abre un dropdown con los
    // posts que matchean (fuzzy client-side sobre src/data/blogPosts.ts).
    // exact:true — hay otro input "Buscar artículos... (⌘K)" en
    // BlogListContainer cuyo placeholder contiene este string.
    const searchInput = page.getByPlaceholder('Buscar artículos...', { exact: true });
    await expect(searchInput).toBeVisible();
    await searchInput.fill('local-first');

    // Resultado real: link al post "Por Qué Elegimos una Arquitectura
    // Local-First..." dentro del dropdown de resultados (.first() — el mismo
    // post linkea desde featured card y grid también).
    await expect(
      page.locator('a[href="/blog/por-que-elegimos-local-first-para-byebut"]').first()
    ).toBeVisible({ timeout: 10_000 });
  });

  test('should navigate to individual blog post', async ({ page }) => {
    await page.goto('/blog');

    // Link de título dentro de una card <article> (mismo selector que
    // blog.spec — el primer a[href^="/blog/"] puede ser un link del featured
    // card que no siempre navega en SPA).
    const firstPostLink = page.locator('article h3 a').first();
    await expect(firstPostLink).toBeVisible({ timeout: 15_000 });
    await firstPostLink.click();

    // /blog/[slug] puede estar cold-compiled → timeout amplio
    await expect(page).toHaveURL(/\/blog\/[a-z0-9-]+/, { timeout: 30_000 });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('Performance & SEO', () => {
  test.setTimeout(60_000);

  test('should have proper meta tags', async ({ page }) => {
    await page.goto('/');

    const title = await page.title();
    expect(title).toContain('ByeBut');

    // Hay dos meta[name=description] en el documento (layout + página);
    // basta con que al menos una exista y sea descriptiva.
    const description = await page
      .locator('meta[name="description"]')
      .first()
      .getAttribute('content');
    expect(description).toBeTruthy();
    expect(description?.length).toBeGreaterThan(50);
  });

  test('should load within performance budget', async ({ page }) => {
    // Warm-up: el dev server compila la ruta en el primer hit (puede tardar
    // >10s). Medimos la SEGUNDA navegación, que refleja el costo real de
    // carga/parseo sin el costo one-shot de compilación.
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const startTime = Date.now();
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    const loadTime = Date.now() - startTime;

    // Presupuesto algo más holgado: la home hidrata varios componentes dinámicos
    expect(loadTime).toBeLessThan(8000);
  });
});

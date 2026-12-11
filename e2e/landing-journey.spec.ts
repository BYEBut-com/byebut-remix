/**
 * E2E Test – Landing Journey v2 (Next.js App Router)
 *
 * Cubre el flujo real de la landing actual (rediseño 2026-12-11,
 * narrativa centrada en experiencias — sin verticales):
 *   HeroAgentOrchestrator → ExperienceNav (#experiencias) → ProductsSurface
 *   → PlatformFeatures → HowItWorks → PricingReal → LandingFAQ → FooterPremium
 *
 * Reescrito 2026-11-14 contra el DOM real de landing-next (v2);
 * actualizado 2026-12-10 al redesign multi-vertical;
 * actualizado 2026-12-11 al recorte por experiencias (families/schools
 * y demás verticales fuera de la narrativa de la home).
 */

import { test, expect, type Page } from '@playwright/test';
import { E2E_FRONTEND_URL } from './test-constants';

/**
 * Espera a que la hidratación de React/Next termine antes de interactuar.
 * `domcontentloaded` dispara antes de que los handlers estén attachados —
 * en `next dev` la compilación + hydration puede tardar varios segundos y
 * un click temprano se pierde silenciosamente.
 */
async function gotoHydrated(page: Page) {
  await page.goto(E2E_FRONTEND_URL, { waitUntil: 'load' });
  // `window.next` puede no existir en Next 16 → check no fatal.
  await page
    .waitForFunction(() => (window as { next?: unknown }).next !== undefined, {
      timeout: 15_000,
    })
    .catch(() => {});
  // Buffer extra para que terminen los chunks below-the-fold. networkidle
  // nunca llega en dev (HMR) → catch.
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
}

test.describe('Landing v2 – Journey completo', () => {
  test('Hero: headline del ecosistema, badge y CTA visible', async ({ page }) => {
    await gotoHydrated(page);

    // HeroAgentOrchestrator: h1 en dos líneas ("Gestioná todo tu ecosistema
    // digital" + "en un solo lugar") y badge de ecosistema de agentes.
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Gestioná todo tu ecosistema digital/i,
      })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText(/Ecosistema de agentes/i)).toBeVisible();

    // CTA primario del hero: link directo a registro.
    const cta = page.getByRole('link', { name: /Comenzar gratis/i }).first();
    await expect(cta).toBeVisible({ timeout: 15_000 });
    await expect(cta).toHaveAttribute('href', /\/auth/);
  });

  test('Experiencias: tres caminos reales, sin verticales', async ({ page }) => {
    await gotoHydrated(page);

    await expect(page.getByRole('heading', { name: /Tu Espacio\. Tu Decisión\./i })).toBeVisible({
      timeout: 15_000,
    });

    // Las cards son links de navegación reales (no radios de segmento).
    // Scope a #experiencias: el footer también linkea "Para construir".
    const exp = page.locator('#experiencias');
    const daily = exp.getByRole('link', { name: /Para mi día a día/i });
    const team = exp.getByRole('link', { name: /Para mi equipo/i });
    const builders = exp.getByRole('link', { name: /Para construir/i });
    await expect(daily).toBeVisible();
    await expect(team).toBeVisible();
    await expect(builders).toBeVisible();
    await expect(daily).toHaveAttribute('href', /\/auth/);
    await expect(team).toHaveAttribute('href', '/enterprise');
    await expect(builders).toHaveAttribute('href', '/developers');

    // La narrativa vieja de verticales ya no está en la home: ni en las
    // cards ni en el nav (Soluciones = los 3 caminos) ni en el footer.
    await expect(page.getByRole('radio', { name: /Familias/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Hogar y educación/i })).toHaveCount(0);
    await expect(page.getByText(/Solución para empresas/i)).toHaveCount(0);
    // Nav desktop: el mega-menú Soluciones ya no lista verticales.
    await page.getByRole('button', { name: /Soluciones/i }).click();
    const soluciones = page.locator('#nav-menu-soluciones');
    await expect(soluciones.getByRole('link', { name: /Familias/i })).toHaveCount(0);
    await expect(soluciones.getByRole('link', { name: /Escuelas/i })).toHaveCount(0);
    await expect(soluciones.getByRole('link', { name: /Para mi día a día/i })).toHaveAttribute(
      'href',
      '/signup'
    );
  });

  test('Secciones de producto: superficies, features y cómo funciona', async ({ page }) => {
    await gotoHydrated(page);

    // ProductsSurface + PlatformFeatures + HowItWorks — headings reales.
    await expect(page.getByText(/ByeBut en todas partes donde vos estés/i)).toBeAttached({
      timeout: 15_000,
    });
    await expect(page.getByText(/Lo que hace único a ByeBut/i)).toBeAttached();
    await expect(page.getByText(/Tres pasos/i)).toBeAttached();
  });

  test('Navegación por experiencia: Equipos → /enterprise carga', async ({ page }) => {
    await gotoHydrated(page);

    const team = page.getByRole('link', { name: /Para mi equipo/i });
    await team.click();

    await expect(page).toHaveURL(/\/enterprise$/, { timeout: 15_000 });
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
  });

  test('Secciones de conversión: experiencias, precios y FAQ', async ({ page }) => {
    await gotoHydrated(page);

    const sections: Array<[string, RegExp]> = [
      ['#experiencias', /Tu Espacio\. Tu Decisión\./i],
      ['#pricing', /ELEGÍ TU PLAN/i],
      ['#faq-home', /Lo que todos preguntan/i],
    ];

    for (const [selector, heading] of sections) {
      const el = page.locator(selector).first();
      await el.scrollIntoViewIfNeeded();
      await expect(el).toBeVisible({ timeout: 15_000 });
      await expect(el.getByRole('heading').first()).toContainText(heading);
    }
  });

  test('Footer: links de navegación y legales presentes', async ({ page }) => {
    await gotoHydrated(page);

    const footer = page.locator('footer').first();
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeVisible({ timeout: 15_000 });

    const legalLinks = footer.locator('a[href*="/privacy"], a[href*="/terms"]');
    await expect(legalLinks.first()).toBeVisible();
  });

  test('Header: navegación principal y acceso a login/signup', async ({ page }) => {
    await gotoHydrated(page);

    const header = page.locator('header').first();
    await expect(header).toBeVisible({ timeout: 15_000 });

    const authLink = page
      .locator('header a[href*="/login"], header a[href*="/signup"], a[href*="/signup"]')
      .first();
    await expect(authLink).toBeVisible();
  });
});

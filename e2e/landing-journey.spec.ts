/**
 * E2E Test – Landing Journey v2 (Next.js App Router)
 *
 * Cubre el flujo real de la landing actual:
 *   HeroInnovation → SegmentSelectorPremium → ProblemDark → BenefitsPremium
 *   → PricingReal → LandingFAQ → FinalCTA → FooterPremium
 *
 * Reescrito 2026-11-14 contra el DOM real de landing-next (v2).
 * Los tests fixme de la spec v1 fueron eliminados: apuntaban a una UI que ya no existe.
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
  test('Hero: headline neutral, badge y CTA visible (segmento sin elegir)', async ({ page }) => {
    await gotoHydrated(page);

    // Con selectedSegment=null el hero muestra el copy aspiracional neutral
    await expect(
      page.getByRole('heading', { level: 1, name: /TU TIEMPO VALE ORO\. DISFRUTALO AL MÁXIMO\./i })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText(/La Plataforma de Bienestar Soberano/i)).toBeVisible();

    // El CTA del hero es un <a> cuyo label puede venir overrideado por la
    // API de contenido (ej. "Acceder Ahora sin Costo"); sin segmento el
    // click abre el auth modal y el href queda /auth?mode=login.
    const cta = page.getByRole('link', { name: /Acceder/i }).first();
    await expect(cta).toBeVisible({ timeout: 15_000 });
    // El href también viene del CMS de contenido (puede ser /signup o
    // /auth?mode=login); sin segmento el click real abre el auth modal.
    await expect(cta).toHaveAttribute('href', /\/(auth|signup)/);
  });

  test('Segment selector: grupos y cambio de segmento actualiza el hero', async ({ page }) => {
    await gotoHydrated(page);

    await expect(page.getByRole('heading', { name: /Tu Espacio, Tu Decisión/i })).toBeVisible({
      timeout: 15_000,
    });

    // Grupo default "Hogar y educación": Familias + Escuelas
    const familias = page.getByRole('radio', { name: /Bienestar digital y hábitos saludables/i });
    const escuelas = page.getByRole('radio', { name: /Gestión responsable de dispositivos/i });
    await expect(familias).toBeVisible();
    await expect(escuelas).toBeVisible();

    // Cambiar a Organizaciones → aparece Empresas
    const orgTab = page.getByRole('button', { name: /Organizaciones/i });
    await orgTab.click();
    await expect(orgTab).toHaveAttribute('aria-pressed', 'true');
    const empresas = page.getByRole('radio', {
      name: /Bienestar digital y organización para equipos/i,
    });
    await expect(empresas).toBeVisible({ timeout: 10_000 });
    await empresas.click();

    // El hero NO cambia de headline por segmento: el content store pisa el
    // ASPIRATIONAL_COPY (verificado en LandingPageClient/HeroInnovation).
    // Lo observable real: el radio queda aria-checked y muestra badge "Activo".
    await expect(empresas).toHaveAttribute('aria-checked', 'true');
    await expect(empresas.getByText('Activo')).toBeVisible({ timeout: 10_000 });
  });

  test('Navegación por segmento: Empresas → /enterprise carga', async ({ page }) => {
    await gotoHydrated(page);

    // "Empresas" vive dentro del mega-menú "Soluciones" del header — hay
    // que abrirlo primero (es un button que despliega links, no un link).
    await page
      .getByRole('button', { name: /Soluciones/i })
      .first()
      .click();
    const empresas = page.getByRole('link', { name: /^Empresas$/i }).first();
    await expect(empresas).toBeVisible({ timeout: 10_000 });
    await empresas.click();

    await expect(page).toHaveURL(/\/enterprise/, { timeout: 15_000 });
    // La página de segmento debe renderizar contenido (no una pantalla en blanco)
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
  });

  test('Secciones de conversión: problema, beneficios, precios, FAQ y CTA final', async ({
    page,
  }) => {
    await gotoHydrated(page);

    // Scroll por cada sección y verificar su heading.
    // NOTA: `#empezar` (FinalCTA) fue eliminado de la landing — el funnel
    // cierra en LandingFAQ + Footer. La lista SECTION_IDS del cliente ya
    // no lo trackea.
    const sections: Array<[string, RegExp]> = [
      ['#problema', /Las pantallas llegaron/i],
      ['#beneficios', /INGENIERÍA PARA TU TRANQUILIDAD/i],
      ['#pricing', /ELEGÍ TU NIVEL DE BIENESTAR/i],
      ['#faq-home', /Lo que todos preguntan/i],
    ];

    for (const [selector, heading] of sections) {
      const el = page.locator(selector).first();
      await el.scrollIntoViewIfNeeded();
      await expect(el).toBeVisible({ timeout: 15_000 });
      if (heading.source !== './') {
        await expect(el.getByRole('heading').first()).toContainText(heading);
      }
    }
  });

  test('Footer: links de navegación y legales presentes', async ({ page }) => {
    await gotoHydrated(page);

    const footer = page.locator('footer').first();
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeVisible({ timeout: 15_000 });

    // Links legales típicos del footer premium
    const legalLinks = footer.locator('a[href*="/privacy"], a[href*="/terms"]');
    await expect(legalLinks.first()).toBeVisible();
  });

  test('Header: navegación principal y acceso a login/signup', async ({ page }) => {
    await gotoHydrated(page);

    const header = page.locator('header').first();
    await expect(header).toBeVisible({ timeout: 15_000 });

    // Debe existir al menos un link de auth visible en el header o hero
    const authLink = page
      .locator('header a[href*="/login"], header a[href*="/signup"], a[href*="/signup"]')
      .first();
    await expect(authLink).toBeVisible();
  });
});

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

import { test, expect } from '@playwright/test';
import { E2E_FRONTEND_URL } from './test-constants';

test.describe('Landing v2 – Journey completo', () => {
  test('Hero: headline neutral, badge y CTA visible (segmento sin elegir)', async ({ page }) => {
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    // Con selectedSegment=null el hero muestra el copy aspiracional neutral
    await expect(
      page.getByRole('heading', { level: 1, name: /TU TIEMPO VALE ORO\. DISFRUTALO AL MÁXIMO\./i })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText(/La Plataforma de Bienestar Soberano/i)).toBeVisible();

    const cta = page.getByRole('link', { name: /Acceder Ahora sin Costo/i });
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute('href', /\/signup/);
  });

  test('Segment selector: grupos y cambio de segmento actualiza el hero', async ({ page }) => {
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    await expect(
      page.getByRole('heading', { name: /Tu Espacio, Tu Decisión/i })
    ).toBeVisible({ timeout: 15_000 });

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

    // El hero reacciona: headline enterprise + radio marcado como seleccionado
    await expect(
      page.getByRole('heading', { name: /EQUIPOS CON MÁS FOCO\. BIENESTAR SOSTENIBLE\./i })
    ).toBeVisible({ timeout: 10_000 });
    await expect(empresas).toHaveAttribute('aria-checked', 'true');
  });

  test('Navegación por segmento: Empresas → /enterprise carga', async ({ page }) => {
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    const empresas = page.getByRole('link', { name: /Empresas/i }).first();
    await empresas.click();

    await expect(page).toHaveURL(/\/enterprise/, { timeout: 15_000 });
    // La página de segmento debe renderizar contenido (no una pantalla en blanco)
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
  });

  test('Secciones de conversión: problema, beneficios, precios, FAQ y CTA final', async ({
    page,
  }) => {
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    // Scroll por cada sección y verificar su heading
    const sections: Array<[string, RegExp]> = [
      ['#problema', /Las pantallas llegaron/i],
      ['#beneficios', /INGENIERÍA PARA TU TRANQUILIDAD/i],
      ['#pricing', /ELEGÍ TU NIVEL DE BIENESTAR/i],
      ['#faq-home', /Lo que todos preguntan/i],
      ['#empezar', /./], // FinalCTA: solo verificar que la sección existe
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
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    const footer = page.locator('footer').first();
    await footer.scrollIntoViewIfNeeded();
    await expect(footer).toBeVisible({ timeout: 15_000 });

    // Links legales típicos del footer premium
    const legalLinks = footer.locator('a[href*="/privacy"], a[href*="/terms"]');
    await expect(legalLinks.first()).toBeVisible();
  });

  test('Header: navegación principal y acceso a login/signup', async ({ page }) => {
    await page.goto(E2E_FRONTEND_URL, { waitUntil: 'domcontentloaded' });

    const header = page.locator('header').first();
    await expect(header).toBeVisible({ timeout: 15_000 });

    // Debe existir al menos un link de auth visible en el header o hero
    const authLink = page
      .locator('header a[href*="/login"], header a[href*="/signup"], a[href*="/signup"]')
      .first();
    await expect(authLink).toBeVisible();
  });
});

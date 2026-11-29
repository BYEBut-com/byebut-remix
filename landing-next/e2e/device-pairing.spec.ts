import { test, expect } from '@playwright/test';

/**
 * Device Pairing Flow E2E (reescrito contra la realidad)
 *
 * El flujo real de vinculación es:
 *  1. Padre: /dashboard/family → "Gestionar dispositivos de menores"
 *     → /dashboard/family/children → "Agregar dispositivo" → código de 6 chars
 *     (POST /api/child-devices/link-by-code)
 *  2. Agente/hijo: POST /api/v1/devices/enrollment/start (padre) genera
 *     enrollment_token + manual_code (6 dígitos, 15 min, un solo uso);
 *     el agente claimea con POST /api/v1/devices/enrollment/claim.
 *  3. Página pública /enroll?code=XXXXXX muestra el código en grande
 *     y el link "Descargar agente para Windows".
 *
 * El spec viejo asumía un dashboard con "Vincular dispositivo", tipos
 * Android/iOS/Windows y "Copiar código" — esa UI no existe.
 * Los pasos autenticados quedan en skip honesto (requieren sesión).
 */

test.describe('Device Pairing — página pública /enroll', () => {
  test('muestra el código de vinculación de 6 dígitos', async ({ page }) => {
    await page.goto('/enroll?code=123456');

    await expect(
      page
        .getByRole('heading', { name: 'Vincular tu dispositivo' })
        .or(page.getByRole('heading', { name: 'Vinculá tu dispositivo' }))
    ).toBeVisible();

    // El código se muestra en grande (solo dígitos del query param)
    await expect(page.locator('p.font-mono')).toHaveText('123456');
  });

  test('muestra instrucciones paso a paso y descarga del agente', async ({ page }) => {
    await page.goto('/enroll?code=654321');

    await expect(page.getByText(/Descargá e instalá el agente ByeBut/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Descargar agente para Windows' })).toHaveAttribute(
      'href',
      '/api/v1/downloads/windows/exe'
    );
  });

  test('sin código muestra aviso honesto', async ({ page }) => {
    await page.goto('/enroll');

    await expect(page.getByText(/No encontramos un código en este enlace/)).toBeVisible();
    // El botón de descarga sigue disponible
    await expect(page.getByRole('link', { name: 'Descargar agente para Windows' })).toBeVisible();
  });

  test('ignora caracteres no numéricos del código', async ({ page }) => {
    await page.goto('/enroll?code=AB-12-34');
    await expect(page.locator('p.font-mono')).toHaveText('1234');
  });
});

test.describe('Device Pairing — dashboard autenticado', () => {
  test.skip('Listado de dispositivos, "Agregar dispositivo" (código de 6 chars → /api/child-devices/link-by-code), "Controles parentales" (pausar/reanudar), eliminar dispositivo: todo vive en /dashboard/family/children y requiere sesión. Cobertura API equivalente en e2e/enforcement.spec.ts (enrollment → claim → list → pause → resume → delete).', async () => {});
});

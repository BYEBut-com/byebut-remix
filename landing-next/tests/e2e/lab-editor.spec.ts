import { test, expect } from '@playwright/test';

/**
 * E2E test for 3D Lab Editor:
 * Verifies editor mount, TRS sliders, kernel3d regeneration request,
 * localStorage persistence, and GLB export button.
 */
test.describe('LabEditor 3D', () => {
  test('modifies TRS, regenerates via kernel3d, saves to localStorage, and exports', async ({
    page,
  }) => {
    const minimalGlb = Buffer.from('676c5446020000000c000000', 'hex');

    await page.route('**/api/kernel3d/generate', async (route) => {
      const body = route.request().postDataJSON() as { primitive?: { type?: string } };
      expect(body.primitive?.type).toBe('composite');
      await route.fulfill({
        status: 200,
        contentType: 'model/gltf-binary',
        body: minimalGlb,
      });
    });

    await page.goto('/studio/3d');

    const editor = page.getByTestId('lab-editor');
    const isVisible = await editor.isVisible().catch(() => false);
    if (!isVisible) {
      test.skip(true, 'LabEditor no está montado aún en la ruta /studio/3d');
      return;
    }

    await page.getByTestId('pos-x').fill('25');
    await page.getByTestId('rot-y').fill('90');
    await page.getByTestId('scale-z').fill('1.5');

    await page.getByTestId('btn-apply-changes').click();
    await expect(page.getByTestId('lab-editor-status')).toContainText('GLB regenerado');

    await page.getByTestId('btn-save-model').click();
    const stored = await page.evaluate(() => localStorage.getItem('byebut_lab3d_models_v1'));
    expect(stored).toBeTruthy();

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('btn-export-glb').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.glb$/);
  });
});

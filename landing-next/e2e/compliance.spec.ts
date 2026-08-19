import { test, expect } from '@playwright/test';

test.describe('Compliance Flow', () => {
  test('should show privacy policy page', async ({ page }) => {
    await page.goto('/privacy');
    
    // Verificar que la página de privacidad está visible
    await expect(page.locator('text=/Política de Privacidad/')).toBeVisible();
  });

  test('should show GDPR compliance information', async ({ page }) => {
    await page.goto('/gdpr');
    
    // Verificar que la información de GDPR está presente
    await expect(page.locator('text=/GDPR/')).toBeVisible();
    await expect(page.locator('text=/General Data Protection Regulation/')).toBeVisible();
  });

  test('should show COPPA compliance information', async ({ page }) => {
    await page.goto('/coppa');
    
    // Verificar que la información de COPPA está presente
    await expect(page.locator('text=/COPPA/')).toBeVisible();
    await expect(page.locator('text=/Children\'s Online Privacy Protection Act/')).toBeVisible();
  });

  test('should show terms of service page', async ({ page }) => {
    await page.goto('/terms');
    
    // Verificar que los términos de servicio están visibles
    await expect(page.locator('text=/Términos de Servicio/')).toBeVisible();
  });

  test('should show refund policy page', async ({ page }) => {
    await page.goto('/refund-policy');
    
    // Verificar que la política de reembolso está visible
    await expect(page.locator('text=/Política de Reembolso/')).toBeVisible();
  });

  test('should show security policy page', async ({ page }) => {
    await page.goto('/security');
    
    // Verificar que la política de seguridad está visible
    await expect(page.locator('text=/Política de Seguridad/')).toBeVisible();
  });

  test('should show cookie consent banner', async ({ page }) => {
    await page.goto('/');
    
    // Verificar que el banner de cookies está presente
    await expect(page.locator('text=/Cookies/')).toBeVisible();
  });

  test('should handle cookie consent acceptance', async ({ page }) => {
    await page.goto('/');
    
    // Aceptar cookies
    await page.click('text=/Aceptar cookies/');
    
    // Verificar que el banner desaparece
    await expect(page.locator('text=/Cookies/')).not.toBeVisible();
  });

  test('should show privacy center', async ({ page }) => {
    await page.goto('/privacy-center');
    
    // Verificar que el centro de privacidad está visible
    await expect(page.locator('text=/Centro de Privacidad/')).toBeVisible();
  });

  test('should handle data export request', async ({ page }) => {
    await page.goto('/privacy-center');
    
    // Verificar que hay opción de exportar datos
    await expect(page.locator('text=/Exportar mis datos/')).toBeVisible();
  });

  test('should handle data deletion request', async ({ page }) => {
    await page.goto('/privacy-center');
    
    // Verificar que hay opción de eliminar cuenta
    await expect(page.locator('text=/Eliminar cuenta/')).toBeVisible();
  });

  test('should show data retention policy', async ({ page }) => {
    await page.goto('/privacy');
    
    // Verificar que la política de retención de datos está presente
    await expect(page.locator('text=/Retención de datos/')).toBeVisible();
  });

  test('should show children privacy protection policy', async ({ page }) => {
    await page.goto('/coppa');
    
    // Verificar que la política de protección de menores está presente
    await expect(page.locator('text=/Protección de menores/')).toBeVisible();
  });

  test('should show parental consent requirements', async ({ page }) => {
    await page.goto('/coppa');
    
    // Verificar que los requisitos de consentimiento parental están presentes
    await expect(page.locator('text=/Consentimiento parental/')).toBeVisible();
  });

  test('should show data processing activities', async ({ page }) => {
    await page.goto('/gdpr');
    
    // Verificar que las actividades de procesamiento de datos están listadas
    await expect(page.locator('text=/Actividades de procesamiento/')).toBeVisible();
  });

  test('should show data subject rights', async ({ page }) => {
    await page.goto('/gdpr');
    
    // Verificar que los derechos del titular de datos están listados
    await expect(page.locator('text=/Derechos del titular/')).toBeVisible();
  });

  test('should show contact information for privacy inquiries', async ({ page }) => {
    await page.goto('/privacy');
    
    // Verificar que hay información de contacto para privacidad
    await expect(page.locator('text=/Contacto/')).toBeVisible();
    await expect(page.locator('text=/privacy@byebut.com/')).toBeVisible();
  });

  test('should show security measures implemented', async ({ page }) => {
    await page.goto('/security');
    
    // Verificar que las medidas de seguridad implementadas están listadas
    await expect(page.locator('text=/Medidas de seguridad/')).toBeVisible();
  });

  test('should show encryption information', async ({ page }) => {
    await page.goto('/security');
    
    // Verificar que la información de encriptación está presente
    await expect(page.locator('text=/Encriptación/')).toBeVisible();
    await expect(page.locator('text=/AES-256/')).toBeVisible();
  });

  test('should show PCI DSS compliance information', async ({ page }) => {
    await page.goto('/security');
    
    // Verificar que la información de PCI DSS está presente
    await expect(page.locator('text=/PCI DSS/')).toBeVisible();
  });

  test('should show incident response procedure', async ({ page }) => {
    await page.goto('/security');
    
    // Verificar que el procedimiento de respuesta a incidentes está presente
    await expect(page.locator('text=/Respuesta a incidentes/')).toBeVisible();
  });
});
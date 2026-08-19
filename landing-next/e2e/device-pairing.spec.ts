import { test, expect } from '@playwright/test';

test.describe('Device Pairing Flow', () => {
  test('should show device pairing page', async ({ page }) => {
    await page.goto('/dashboard');
    
    // Verificar que hay opción de vincular dispositivo
    await expect(page.locator('text=/Vincular dispositivo/')).toBeVisible();
  });

  test('should show pairing code', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    
    // Verificar que se muestra el código de emparejamiento
    await expect(page.locator('text=/Código de emparejamiento/')).toBeVisible();
  });

  test('should handle device type selection', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    
    // Verificar que hay opciones de tipo de dispositivo
    await expect(page.locator('text=/Android/')).toBeVisible();
    await expect(page.locator('text=/iOS/')).toBeVisible();
    await expect(page.locator('text=/Windows/')).toBeVisible();
  });

  test('should handle Android device pairing', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    await page.click('text=/Android/');
    
    // Verificar que se muestran instrucciones específicas para Android
    await expect(page.locator('text=/Descargar app Android/')).toBeVisible();
  });

  test('should handle iOS device pairing', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    await page.click('text=/iOS/');
    
    // Verificar que se muestran instrucciones específicas para iOS
    await expect(page.locator('text=/Descargar app iOS/')).toBeVisible();
  });

  test('should handle Windows device pairing', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    await page.click('text=/Windows/');
    
    // Verificar que se muestran instrucciones específicas para Windows
    await expect(page.locator('text=/Descargar app Windows/')).toBeVisible();
  });

  test('should show pairing instructions', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    
    // Verificar que se muestran instrucciones paso a paso
    await expect(page.locator('text=/Instrucciones/')).toBeVisible();
  });

  test('should handle pairing code copy', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    
    // Verificar que hay botón para copiar código
    await expect(page.locator('button:has-text("Copiar código")')).toBeVisible();
  });

  test('should show pairing status', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Vincular dispositivo/');
    
    // Verificar que se muestra el estado de emparejamiento
    await expect(page.locator('text=/Estado de emparejamiento/')).toBeVisible();
  });

  test('should handle paired device list', async ({ page }) => {
    await page.goto('/dashboard');
    
    // Verificar que se muestra la lista de dispositivos vinculados
    await expect(page.locator('text=/Dispositivos vinculados/')).toBeVisible();
  });

  test('should show device management options', async ({ page }) => {
    await page.goto('/dashboard');
    
    // Verificar que hay opciones de gestión de dispositivos
    await expect(page.locator('text=/Gestionar dispositivos/')).toBeVisible();
  });

  test('should handle device unpairing', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    
    // Verificar que hay opción de desvincular
    await expect(page.locator('text=/Desvincular/')).toBeVisible();
  });

  test('should show device status indicators', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    
    // Verificar que se muestran indicadores de estado de dispositivos
    await expect(page.locator('text=/Conectado/')).toBeVisible();
    await expect(page.locator('text=/Desconectado/')).toBeVisible();
  });

  test('should handle device naming', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    
    // Verificar que hay opción de renombrar dispositivo
    await expect(page.locator('text=/Renombrar/')).toBeVisible();
  });

  test('should show device activity monitoring', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    
    // Verificar que se muestra el monitoreo de actividad
    await expect(page.locator('text=/Actividad del dispositivo/')).toBeVisible();
  });

  test('should handle parental controls setup', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    
    // Verificar que hay opción de configurar controles parentales
    await expect(page.locator('text=/Controles parentales/')).toBeVisible();
  });

  test('should show device time limits configuration', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    await page.click('text=/Controles parentales/');
    
    // Verificar que hay configuración de límites de tiempo
    await expect(page.locator('text=/Límites de tiempo/')).toBeVisible();
  });

  test('should handle content filtering settings', async ({ page }) => {
    await page.goto('/dashboard');
    await page.click('text=/Gestionar dispositivos/');
    await page.click('text=/Controles parentales/');
    
    // Verificar que hay configuración de filtrado de contenido
    await expect(page.locator('text=/Filtrado de contenido/')).toBeVisible();
  });
});
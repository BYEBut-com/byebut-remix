/**
 * ByeBut Remix - Enforcement E2E Test
 * 
 * Tests the child device enforcement system:
 * 1. Device registration (via API)
 * 2. Device linking via registration code
 * 3. Pause enforcement
 * 4. Resume enforcement
 */

import { test, expect } from '@playwright/test';
import { EnforcementFixtures } from './fixtures/enforcement-fixtures';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Test credentials
const TEST_EMAIL = 'enforcement-test@byebut.local';
const TEST_PASSWORD = 'TestPassword123!';

test.describe('Child Device Enforcement', () => {
  test.beforeEach(async ({ page, request }) => {
    // Ensure test user exists
    await EnforcementFixtures.ensureTestUser(request, TEST_EMAIL, TEST_PASSWORD);
    
    // Navigate to login page
    await page.goto(FRONTEND_URL);
    
    // Login with test user
    await page.click('button:has-text("Iniciar sesión")');
    
    // Fill login form
    await page.fill('input[type="email"]', TEST_EMAIL);
    await page.fill('input[type="password"]', TEST_PASSWORD);
    await page.click('button:has-text("Ingresar")');
    
    // Wait for dashboard to load
    await page.waitForURL('**/dashboard', { timeout: 10000 });
  });

  test('should display child devices section', async ({ page }) => {
    // Navigate to family dashboard
    await page.goto(`${FRONTEND_URL}/dashboard`);
    
    // Wait for page to load
    await page.waitForSelector('text=Dispositivos de menores (Enforcement)', { timeout: 10000 });
    
    // Verify section is visible
    const section = page.locator('text=Dispositivos de menores (Enforcement)');
    await expect(section).toBeVisible();
  });

  test('should show empty state when no child devices', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/dashboard`);
    
    // Wait for empty state
    await page.waitForSelector('text=No hay dispositivos de menores vinculados', { timeout: 10000 });
    
    // Verify empty state message
    const emptyState = page.locator('text=No hay dispositivos de menores vinculados');
    await expect(emptyState).toBeVisible();
    
    // Verify link button is present
    const linkButton = page.locator('button:has-text("Vincular dispositivo por código")');
    await expect(linkButton).toBeVisible();
  });

  test('should open link device modal', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/dashboard`);
    
    // Click link button
    await page.click('button:has-text("Vincular dispositivo por código")');
    
    // Verify modal is open
    const modal = page.locator('.fixed.inset-0');
    await expect(modal).toBeVisible();
    
    // Verify modal content
    await expect(page.locator('text=Vincular dispositivo')).toBeVisible();
    await expect(page.locator('text=Ingresa el código de registro de 6 caracteres')).toBeVisible();
    await expect(page.locator('input[placeholder="Ej: ABC123"]')).toBeVisible();
  });

  test('should validate registration code format', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/dashboard`);
    
    // Open modal
    await page.click('button:has-text("Vincular dispositivo por código")');
    
    // Try to submit with invalid code
    const input = page.locator('input[placeholder="Ej: ABC123"]');
    await input.fill('ABC');
    
    const submitButton = page.locator('button:has-text("Vincular")');
    await expect(submitButton).toBeDisabled();
    
    // Try with valid format
    await input.fill('ABC123');
    await expect(submitButton).not.toBeDisabled();
  });

  test('should close modal on cancel', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/dashboard`);
    
    // Open modal
    await page.click('button:has-text("Vincular dispositivo por código")');
    
    // Click cancel
    await page.click('button:has-text("Cancelar")');
    
    // Verify modal is closed
    const modal = page.locator('.fixed.inset-0');
    await expect(modal).not.toBeVisible();
  });

  test('should display child device card when linked', async ({ page, request }) => {
    // Setup: Register and link a child device
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device UI');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // Refresh the page to see the new device
    await page.reload();
    
    // Wait for device card to appear
    await page.waitForSelector(`text=${device.device_name}`, { timeout: 10000 });
    
    // Verify device card is visible
    const deviceCard = page.locator(`text=${device.device_name}`);
    await expect(deviceCard).toBeVisible();
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should pause child device', async ({ page, request }) => {
    // Setup: Register and link a child device
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device Pause');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // Refresh the page to see the new device
    await page.reload();
    
    // Find the pause button for the device
    const pauseButton = page.locator(`button:has-text("Pausar")`).first();
    await expect(pauseButton).toBeVisible();
    
    // Click pause button
    await pauseButton.click();
    
    // Verify status changes to paused
    await page.waitForSelector('text=Pausado', { timeout: 5000 });
    const status = page.locator('text=Pausado');
    await expect(status).toBeVisible();
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should resume child device', async ({ page, request }) => {
    // Setup: Register and link a child device
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device Resume');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // Refresh the page to see the new device
    await page.reload();
    
    // First pause the device
    const pauseButton = page.locator(`button:has-text("Pausar")`).first();
    await pauseButton.click();
    await page.waitForSelector('text=Pausado', { timeout: 5000 });
    
    // Now resume the device
    const resumeButton = page.locator(`button:has-text("Reanudar")`).first();
    await expect(resumeButton).toBeVisible();
    await resumeButton.click();
    
    // Verify status changes back to active
    await page.waitForSelector('text=Activo', { timeout: 5000 });
    const status = page.locator('text=Activo');
    await expect(status).toBeVisible();
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });
});

test.describe('Child Device API', () => {
  test('should register child device', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/register`, {
      data: {
        device_name: 'Test Device',
        platform: 'windows'
      }
    });
    
    expect(response.ok()).toBeTruthy();
    
    const data = await response.json();
    expect(data).toHaveProperty('device_id');
    expect(data).toHaveProperty('device_token');
    expect(data).toHaveProperty('registration_code');
    expect(data.registration_code).toHaveLength(6);
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, data.device_token, data.device_id);
  });

  test('should require device_name and platform', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/register`, {
      data: {}
    });
    
    expect(response.status()).toBe(400);
  });

  test('should reject invalid platform', async ({ request }) => {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/register`, {
      data: {
        device_name: 'Test Device',
        platform: 'invalid'
      }
    });
    
    expect(response.status()).toBe(400);
  });

  test('should list child devices with auth', async ({ request }) => {
    // Setup authentication
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    
    // Register and link a test device
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device List');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // List devices
    const response = await request.get(`${API_BASE_URL}/api/child-devices`, {
      headers: {
        'Authorization': `Bearer ${auth.accessToken}`
      }
    });
    
    expect(response.ok()).toBeTruthy();
    
    const data = await response.json();
    expect(Array.isArray(data.devices)).toBeTruthy();
    expect(data.devices.length).toBeGreaterThan(0);
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should link device with valid code', async ({ request }) => {
    // Setup authentication
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    
    // Register child device
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device Link');
    
    // Link device with registration code
    const response = await EnforcementFixtures.linkChildDevice(
      request, 
      auth.accessToken, 
      device.registration_code
    );
    
    expect(response.success).toBeTruthy();
    expect(response.device_id).toBe(device.device_id);
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should reject invalid registration code', async ({ request }) => {
    // Setup authentication
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    
    // Try to link with invalid code
    const response = await request.post(`${API_BASE_URL}/api/child-devices/link`, {
      headers: {
        'Authorization': `Bearer ${auth.accessToken}`
      },
      data: { registration_code: 'INVALID' }
    });
    
    expect(response.status()).toBe(400);
    
    const data = await response.json();
    expect(data).toHaveProperty('error');
  });

  test('should pause device', async ({ request }) => {
    // Setup authentication and device
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device API Pause');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // Pause device via API
    const response = await request.post(`${API_BASE_URL}/api/child-devices/${device.device_id}/pause`, {
      headers: {
        'Authorization': `Bearer ${auth.accessToken}`
      }
    });
    
    expect(response.ok()).toBeTruthy();
    
    const data = await response.json();
    expect(data.enforcement_status).toBe('paused');
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should resume device', async ({ request }) => {
    // Setup authentication and device
    const auth = await EnforcementFixtures.setupAuth(request, TEST_EMAIL, TEST_PASSWORD);
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device API Resume');
    await EnforcementFixtures.linkChildDevice(request, auth.accessToken, device.registration_code);
    
    // First pause the device
    await request.post(`${API_BASE_URL}/api/child-devices/${device.device_id}/pause`, {
      headers: {
        'Authorization': `Bearer ${auth.accessToken}`
      }
    });
    
    // Resume device via API
    const response = await request.post(`${API_BASE_URL}/api/child-devices/${device.device_id}/resume`, {
      headers: {
        'Authorization': `Bearer ${auth.accessToken}`
      }
    });
    
    expect(response.ok()).toBeTruthy();
    
    const data = await response.json();
    expect(data.enforcement_status).toBe('active');
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, auth.accessToken, device.device_id);
  });

  test('should require device token for enforcement rules', async ({ request }) => {
    const response = await request.get(`${API_BASE_URL}/api/enforcement/rules?device_id=test`);
    
    expect(response.status()).toBe(401);
  });

  test('should accept device token for enforcement rules', async ({ request }) => {
    // Register device to get token
    const device = await EnforcementFixtures.registerChildDevice(request, 'Test Device Rules');
    
    // Call enforcement rules endpoint with device token
    const response = await request.get(`${API_BASE_URL}/api/enforcement/rules?device_id=${device.device_id}`, {
      headers: {
        'X-Device-Token': device.device_token
      }
    });
    
    expect(response.ok()).toBeTruthy();
    
    const data = await response.json();
    expect(data).toHaveProperty('rules');
    expect(Array.isArray(data.rules)).toBeTruthy();
    
    // Cleanup
    await EnforcementFixtures.cleanup(request, device.device_token, device.device_id);
  });
});

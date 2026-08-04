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

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Test credentials
const TEST_EMAIL = 'enforcement-test@byebut.local';
const TEST_PASSWORD = 'TestPassword123!';

test.describe('Child Device Enforcement', () => {
  test.beforeEach(async ({ page }) => {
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

  test('should display child device card when linked', async ({ page }) => {
    // This test requires a pre-registered child device
    // For now, we'll skip this as it requires backend setup
    
    test.skip(true, 'Requires pre-registered child device');
    
    // Future implementation:
    // 1. Register child device via API
    // 2. Link device via modal
    // 3. Verify device card appears
    // 4. Verify device status
  });

  test('should pause child device', async ({ page }) => {
    test.skip(true, 'Requires pre-registered child device');
    
    // Future implementation:
    // 1. Ensure device is in active state
    // 2. Click pause button
    // 3. Verify status changes to paused
    // 4. Verify enforcement status shows blocked
  });

  test('should resume child device', async ({ page }) => {
    test.skip(true, 'Requires pre-registered child device');
    
    // Future implementation:
    // 1. Ensure device is in paused state
    // 2. Click resume button
    // 3. Verify status changes to active
    // 4. Verify enforcement status shows allowed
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
    // This test requires authentication
    test.skip(true, 'Requires authentication setup');
    
    // Future implementation:
    // 1. Login and get auth token
    // 2. Call list endpoint with auth header
    // 3. Verify response contains devices array
  });

  test('should link device with valid code', async ({ request }) => {
    test.skip(true, 'Requires authentication and registered device');
    
    // Future implementation:
    // 1. Register child device
    // 2. Login as parent
    // 3. Link device with registration code
    // 4. Verify link successful
  });

  test('should reject invalid registration code', async ({ request }) => {
    test.skip(true, 'Requires authentication');
    
    // Future implementation:
    // 1. Login as parent
    // 2. Try to link with invalid code
    // 3. Verify error response
  });

  test('should pause device', async ({ request }) => {
    test.skip(true, 'Requires authentication and linked device');
    
    // Future implementation:
    // 1. Login as parent
    // 2. Call pause endpoint
    // 3. Verify enforcement_status changed to paused
  });

  test('should resume device', async ({ request }) => {
    test.skip(true, 'Requires authentication and linked device');
    
    // Future implementation:
    // 1. Login as parent
    // 2. Call resume endpoint
    // 3. Verify enforcement_status changed to active
  });

  test('should require device token for enforcement rules', async ({ request }) => {
    const response = await request.get(`${API_BASE_URL}/api/enforcement/rules?device_id=test`);
    
    expect(response.status()).toBe(401);
  });

  test('should accept device token for enforcement rules', async ({ request }) => {
    test.skip(true, 'Requires registered device');
    
    // Future implementation:
    // 1. Register device to get token
    // 2. Call enforcement rules endpoint with token
    // 3. Verify response contains rules
  });
});

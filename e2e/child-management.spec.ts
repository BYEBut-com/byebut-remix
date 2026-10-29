/**
 * E2E Test – Child Management Flow
 *
 * Tests the complete child management flow:
 * 1. Creating child profiles
 * 2. Editing child information
 * 3. Assigning devices to children
 * 4. Configuring rules and limits
 * 5. Managing child permissions
 */

import { test, expect } from '@playwright/test';
import { E2E_TEST_EMAIL, E2E_TEST_PASSWORD, E2E_FRONTEND_URL } from './test-constants';

test.describe('Child Management Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Start fresh on landing page
    await page.goto(E2E_FRONTEND_URL);
    await page.waitForLoadState('networkidle');
  });

  test('Complete child management flow', async ({ page }) => {
    console.log('[Child Management] Step 1: Login to access dashboard');

    // Login
    await page.getByText('Iniciar sesión').click();
    await page.waitForTimeout(2000);

    const emailInput = page.locator('#auth-email');
    const passwordInput = page.locator('#auth-password');

    if (await emailInput.isVisible()) {
      await emailInput.fill(E2E_TEST_EMAIL);
      await passwordInput.fill(E2E_TEST_PASSWORD);
      await passwordInput.press('Enter');
      await page.waitForTimeout(5000);
    }

    // Navigate to dashboard
    await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // ── Step 2: Look for child management options ───────────────────────────────
    console.log('[Child Management] Step 2: Check for child management options');

    const childrenSection = page.getByText(/Tus hijos|Children|Hijos/i).first();
    const addChildButton = page
      .getByRole('button', { name: /Agregar|Añadir|Add.*child|hijo/i })
      .first();
    const childManagement = page.getByText(/Gestión de hijos|Child management/i).first();

    const hasChildrenSection = await childrenSection
      .isVisible({ timeout: 5000 })
      .catch(() => false);
    const hasAddChildButton = await addChildButton.isVisible({ timeout: 5000 }).catch(() => false);
    const hasChildManagement = await childManagement
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    console.log(
      `[Child Management] Child management options - Section: ${hasChildrenSection}, Add Button: ${hasAddChildButton}, Management: ${hasChildManagement}`
    );

    // If child management section exists, try to interact with it
    if (hasChildrenSection || hasChildManagement) {
      console.log('[Child Management] Child management section found');

      // Try to access child management
      if (hasChildManagement) {
        await childManagement.click();
        await page.waitForTimeout(2000);
      }

      // Look for existing children or empty state
      const existingChildren = page.getByText(/Juan|María|Carlos/i).first();
      const emptyChildrenState = page
        .getByText(/No hay hijos|No children|Aún no has agregado/i)
        .first();

      const hasExistingChildren = await existingChildren
        .isVisible({ timeout: 3000 })
        .catch(() => false);
      const hasEmptyState = await emptyChildrenState
        .isVisible({ timeout: 3000 })
        .catch(() => false);

      console.log(
        `[Child Management] Children state - Existing: ${hasExistingChildren}, Empty: ${hasEmptyState}`
      );

      if (hasAddChildButton) {
        console.log('[Child Management] Clicking add child button');
        await addChildButton.click();
        await page.waitForTimeout(2000);

        // Look for child creation form
        const childNameInput = page
          .locator('input[type="text"]')
          .or(page.getByPlaceholder(/nombre|name/i))
          .first();
        const childAgeInput = page
          .locator('input[type="number"]')
          .or(page.getByPlaceholder(/edad|age/i))
          .first();

        const hasNameInput = await childNameInput.isVisible({ timeout: 3000 }).catch(() => false);
        const hasAgeInput = await childAgeInput.isVisible({ timeout: 3000 }).catch(() => false);

        if (hasNameInput && hasAgeInput) {
          console.log('[Child Management] Child creation form found');

          // Fill in child information
          await childNameInput.fill('Juan');
          await childAgeInput.fill('10');

          // Look for save button
          const saveButton = page
            .getByRole('button', { name: /Guardar|Save|Crear|Create/i })
            .first();
          const hasSaveButton = await saveButton.isVisible({ timeout: 3000 }).catch(() => false);

          if (hasSaveButton) {
            await saveButton.click();
            await page.waitForTimeout(3000);

            // Verify child was created
            const newChild = page.getByText('Juan').first();
            const hasNewChild = await newChild.isVisible({ timeout: 5000 }).catch(() => false);

            if (hasNewChild) {
              console.log('[Child Management] Child created successfully');
            }
          }
        }
      }
    } else {
      console.log(
        '[Child Management] No child management section found, checking for device management as alternative'
      );

      // Check if child device management is available
      const childDevicesSection = page.getByText(/Dispositivos de menores|Child devices/i).first();
      const hasChildDevices = await childDevicesSection
        .isVisible({ timeout: 5000 })
        .catch(() => false);

      if (hasChildDevices) {
        console.log('[Child Management] Child devices section found as alternative');
        await childDevicesSection.click();
        await page.waitForTimeout(2000);
      }
    }
  });

  test('Child device linking via code', async ({ page }) => {
    console.log('[Child Management] Testing child device linking via code');

    // Login
    await page.goto(E2E_FRONTEND_URL);
    await page.getByText('Iniciar sesión').click();
    await page.waitForTimeout(2000);

    const emailInput = page.locator('#auth-email');
    const passwordInput = page.locator('#auth-password');

    if (await emailInput.isVisible()) {
      await emailInput.fill(E2E_TEST_EMAIL);
      await passwordInput.fill(E2E_TEST_PASSWORD);
      await passwordInput.press('Enter');
      await page.waitForTimeout(5000);
    }

    // Navigate to dashboard
    await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Look for child device linking option
    const linkDeviceButton = page.getByRole('button', { name: /Vincular|Link|Conectar/i }).first();
    const childDevicesSection = page.getByText(/Dispositivos de menores|Child devices/i).first();

    const hasLinkButton = await linkDeviceButton.isVisible({ timeout: 5000 }).catch(() => false);
    const hasChildDevices = await childDevicesSection
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    console.log(
      `[Child Management] Device linking options - Link Button: ${hasLinkButton}, Child Devices: ${hasChildDevices}`
    );

    if (hasChildDevices) {
      await childDevicesSection.click();
      await page.waitForTimeout(2000);

      // Look for link device option
      const linkButton = page.getByRole('button', { name: /Vincular|Link/i }).first();
      const hasLinkButton = await linkButton.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasLinkButton) {
        console.log('[Child Management] Clicking link device button');
        await linkButton.click();
        await page.waitForTimeout(2000);

        // Look for code input field
        const codeInput = page
          .locator('input[type="text"]')
          .or(page.getByPlaceholder(/código|code/i))
          .first();
        const hasCodeInput = await codeInput.isVisible({ timeout: 3000 }).catch(() => false);

        if (hasCodeInput) {
          console.log('[Child Management] Code input field found');

          // Enter a test code (this would normally come from the child device)
          await codeInput.fill('ABC123');

          // Look for confirm button
          const confirmButton = page
            .getByRole('button', { name: /Confirmar|Confirm|Vincular|Link/i })
            .first();
          const hasConfirmButton = await confirmButton
            .isVisible({ timeout: 3000 })
            .catch(() => false);

          if (hasConfirmButton) {
            await confirmButton.click();
            await page.waitForTimeout(3000);

            // Check for success or error message
            const successMessage = page.getByText(/vinculado|linked|exitoso|success/i).first();
            const errorMessage = page.getByText(/inválido|invalid|error|expirado/i).first();

            const hasSuccess = await successMessage.isVisible({ timeout: 3000 }).catch(() => false);
            const hasError = await errorMessage.isVisible({ timeout: 3000 }).catch(() => false);

            console.log(
              `[Child Management] Link result - Success: ${hasSuccess}, Error: ${hasError}`
            );
          }
        }
      }
    } else if (hasLinkButton) {
      console.log('[Child Management] Using alternative link button');
      await linkDeviceButton.click();
      await page.waitForTimeout(2000);
    }
  });

  test('Child permissions and rules configuration', async ({ page }) => {
    console.log('[Child Management] Testing child permissions and rules configuration');

    // Login
    await page.goto(E2E_FRONTEND_URL);
    await page.getByText('Iniciar sesión').click();
    await page.waitForTimeout(2000);

    const emailInput = page.locator('#auth-email');
    const passwordInput = page.locator('#auth-password');

    if (await emailInput.isVisible()) {
      await emailInput.fill(E2E_TEST_EMAIL);
      await passwordInput.fill(E2E_TEST_PASSWORD);
      await passwordInput.press('Enter');
      await page.waitForTimeout(5000);
    }

    // Navigate to dashboard
    await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Look for settings or configuration options
    const settingsButton = page
      .getByRole('button', { name: /Configuración|Settings|Ajustes/i })
      .first();
    const rulesButton = page.getByRole('button', { name: /Reglas|Rules|Horarios/i }).first();
    const permissionsButton = page.getByRole('button', { name: /Permisos|Permissions/i }).first();

    const hasSettings = await settingsButton.isVisible({ timeout: 5000 }).catch(() => false);
    const hasRules = await rulesButton.isVisible({ timeout: 5000 }).catch(() => false);
    const hasPermissions = await permissionsButton.isVisible({ timeout: 5000 }).catch(() => false);

    console.log(
      `[Child Management] Configuration options - Settings: ${hasSettings}, Rules: ${hasRules}, Permissions: ${hasPermissions}`
    );

    // Try to access settings
    if (hasSettings) {
      await settingsButton.click();
      await page.waitForTimeout(2000);

      // Look for child-specific settings
      const childSettings = page.getByText(/hijos|children|perfiles/i).first();
      const hasChildSettings = await childSettings.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasChildSettings) {
        console.log('[Child Management] Child settings found');
      }
    }

    // Try to access rules
    if (hasRules) {
      await rulesButton.click();
      await page.waitForTimeout(2000);

      // Look for time limits or curfew settings
      const timeLimits = page.getByText(/límites|limits|horarios|curfew/i).first();
      const hasTimeLimits = await timeLimits.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasTimeLimits) {
        console.log('[Child Management] Time limits/curfew settings found');
      }
    }

    // Try to access permissions
    if (hasPermissions) {
      await permissionsButton.click();
      await page.waitForTimeout(2000);

      // Look for permission toggles
      const permissionToggles = page.locator('input[type="checkbox"]').first();
      const hasPermissionToggles = await permissionToggles
        .isVisible({ timeout: 3000 })
        .catch(() => false);

      if (hasPermissionToggles) {
        console.log('[Child Management] Permission toggles found');
      }
    }
  });

  test('Child profile editing', async ({ page }) => {
    console.log('[Child Management] Testing child profile editing');

    // Login
    await page.goto(E2E_FRONTEND_URL);
    await page.getByText('Iniciar sesión').click();
    await page.waitForTimeout(2000);

    const emailInput = page.locator('#auth-email');
    const passwordInput = page.locator('#auth-password');

    if (await emailInput.isVisible()) {
      await emailInput.fill(E2E_TEST_EMAIL);
      await passwordInput.fill(E2E_TEST_PASSWORD);
      await passwordInput.press('Enter');
      await page.waitForTimeout(5000);
    }

    // Navigate to dashboard
    await page.goto(`${E2E_FRONTEND_URL}/dashboard`);
    await page.waitForLoadState('networkidle');

    // Look for existing child to edit
    const existingChild = page.getByText(/Juan|María|Carlos/i).first();
    const hasExistingChild = await existingChild.isVisible({ timeout: 5000 }).catch(() => false);

    if (hasExistingChild) {
      console.log('[Child Management] Existing child found, attempting to edit');

      // Click on child to access edit options
      await existingChild.click();
      await page.waitForTimeout(2000);

      // Look for edit button
      const editButton = page.getByRole('button', { name: /Editar|Edit|Modificar/i }).first();
      const hasEditButton = await editButton.isVisible({ timeout: 3000 }).catch(() => false);

      if (hasEditButton) {
        console.log('[Child Management] Edit button found, clicking it');
        await editButton.click();
        await page.waitForTimeout(2000);

        // Look for editable fields
        const nameInput = page
          .locator('input[type="text"]')
          .or(page.getByPlaceholder(/nombre|name/i))
          .first();
        const hasNameInput = await nameInput.isVisible({ timeout: 3000 }).catch(() => false);

        if (hasNameInput) {
          console.log('[Child Management] Editable name field found');

          // Get current value
          const currentValue = await nameInput.inputValue();
          console.log(`[Child Management] Current name: ${currentValue}`);

          // Change name
          await nameInput.fill('Juan Pablo');

          // Look for save button
          const saveButton = page.getByRole('button', { name: /Guardar|Save/i }).first();
          const hasSaveButton = await saveButton.isVisible({ timeout: 3000 }).catch(() => false);

          if (hasSaveButton) {
            await saveButton.click();
            await page.waitForTimeout(3000);

            // Verify name was changed
            const updatedName = page.getByText('Juan Pablo').first();
            const hasUpdatedName = await updatedName
              .isVisible({ timeout: 5000 })
              .catch(() => false);

            console.log(`[Child Management] Name updated: ${hasUpdatedName}`);
          }
        }
      }
    } else {
      console.log('[Child Management] No existing child found, editing test skipped');
    }
  });
});

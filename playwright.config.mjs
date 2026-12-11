// @ts-check
import { defineConfig, devices } from '@playwright/test';

/**
 * Configuración de Playwright para E2ETestAgent y BrowserAgent.
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    // Specs navegan con URLs relativas (/auth, /dashboard) — sin baseURL
    // Playwright aborta con "Cannot navigate to invalid URL" (20/60
    // fallos E2E del 2026-12-10 eran solo esto).
    baseURL: process.env.E2E_FRONTEND_URL || 'http://localhost:3100',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});